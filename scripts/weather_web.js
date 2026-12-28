// THE WEATHER FOR WEB PAGES. Do not change web/weather.js: it is put together from this file, weather.js and files/shaders by build_web.py.
//
//   <script src="weather/weather.js"></script>
//   <script>const sky = WeatherSky({ horizon: 0.25 });</script>
//
// Everything that can be set is listed in DEFAULTS; the instructions explain it
(() => {
	/*WEATHER*/
	const SHADERS = /*SHADERS*/{};
	const PICTURES = /*PICTURES*/{};

	const DEFAULTS = {
		canvas: null,           // draw the sky on this canvas instead of a new one behind the page
		horizon: 0.25,          // how high up the picture the horizon is, 0 to 1
		lens: 0.62,             // how much sky fits into the picture's height: smaller = closer
		detail: 1,              // how finely the clouds are worked out: 0.7 is lighter, 1.4 finer
		rain: 'front',          // 'front' over the whole page, 'back' only over the sky, false = none
		time: 'clock',          // 'clock', 'loop' or an hour from 0 to 24
		loopMinutes: 12,
		mode: 'auto', every: 12, lightning: true,
		night: true,            // stars and moon
		fps: 0,                 // at most this many pictures a second, 0 = as many as the page gets
		onframe: null,          // (w, t) => {} : here everything else on the page can react
	};

	const clamp = x => Math.min(1, Math.max(0, x)), mod = (a, b) => ((a % b) + b) % b;
	const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define saturate(x) clamp(x, 0.0, 1.0)
#define frac fract
#define CAST2 vec2
#define CAST3 vec3
#define CAST4 vec4
#define HINT_LOOP
#define texSample2D texture
#define texSample2DLod textureLod
#define mul(a, b) ((b) * (a))
`;

	async function unpack(p) {
		// one byte per point, each stored as the difference from the one before it, squeezed
		const raw = Uint8Array.from(atob(p.data), c => c.charCodeAt(0));
		const d = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
		for (let i = 1; i < d.length; i++) d[i] += d[i - 1];
		if (!p.slices) return { ...p, bytes: d };
		// green holds the next slice of the noise, so that one look gives both
		const rg = new Uint8Array(d.length * 2), T = 256, W = p.w;
		for (let y = 0; y < p.h; y++) for (let x = 0; x < W; x++) {
			const n = ((y / T | 0) * 8 + (x / T | 0) + 1) % 32, i = y * W + x;
			rg[2 * i] = d[i];
			rg[2 * i + 1] = d[((n / 8 | 0) * T + y % T) * W + (n % 8) * T + x % T];
		}
		return { ...p, bytes: rg };
	}

	function program(gl, name, combos) {
		const make = (type, text) => {
			const s = gl.createShader(type), front = type === gl.FRAGMENT_SHADER;
			const defs = Object.entries({ MASK: 0, NIGHT: 0, SPLASH: 0, FLAT: 1, ...combos }).map(([k, v]) => `#define ${k} ${v}\n`).join('');
			gl.shaderSource(s, HEAD + defs + (front ? '#define varying in\n#define gl_FragColor wxOut\nout vec4 wxOut;\n' : '#define varying out\n#define attribute in\n') + text);
			gl.compileShader(s);
			if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('weather, ' + name + ': ' + gl.getShaderInfoLog(s));
			return s;
		};
		const p = gl.createProgram(), q = SHADERS[name];
		gl.attachShader(p, make(gl.VERTEX_SHADER, q.vert));
		gl.attachShader(p, make(gl.FRAGMENT_SHADER, q.frag));
		['a_Position', 'a_Normal', 'a_TexCoord'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
		gl.linkProgram(p);
		if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('weather, ' + name + ': ' + gl.getProgramInfoLog(p));
		const at = {};
		for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const u = gl.getActiveUniform(p, i); at[u.name] = { at: gl.getUniformLocation(p, u.name), type: u.type }; }
		return {
			use(values) {
				gl.useProgram(p);
				for (const n in at) {
					const u = at[n], v = n in values ? values[n] : q.values[n];
					if (v === undefined) continue;
					if (u.type === gl.SAMPLER_2D) gl.uniform1i(u.at, v);
					else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.at, false, v);
					else if (u.type === gl.FLOAT) gl.uniform1f(u.at, v);
					else gl['uniform' + v.length + 'fv'](u.at, v);
				}
			}
		};
	}

	function texture(gl, w, h, format, kind, bytes, small) {
		const t = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, t);
		gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
		gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, kind, gl.UNSIGNED_BYTE, bytes);
		if (small) gl.generateMipmap(gl.TEXTURE_2D);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		return t;
	}

	const sheet = (under, z) => {
		const c = document.createElement('canvas');
		c.style.cssText = `position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:${z}`;
		(document.body || document.documentElement)[under ? 'prepend' : 'append'](c);
		return c;
	};
	const CARD = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);

	function Sky(canvas, set) {
		const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
		if (!gl) throw new Error('weather: this browser has no WebGL 2');
		const P = { part: program(gl, 'clouds'), join: program(gl, 'join'), show: program(gl, 'show', { NIGHT: set.night ? 1 : 0 }) };
		const card = gl.createVertexArray();
		gl.bindVertexArray(card);
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, CARD, gl.STATIC_DRAW);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
		const pics = {};
		let W = 0, H = 0, part, now, old, view, ready = false;
		const target = (w, h) => {
			const t = texture(gl, w, h, gl.RGBA8, gl.RGBA, null), f = gl.createFramebuffer();
			gl.bindFramebuffer(gl.FRAMEBUFFER, f);
			gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
			gl.clearColor(0, 0, 0, 0);
			gl.clear(gl.COLOR_BUFFER_BIT);
			return { t, f, w, h };
		};
		const shape = () => {
			const a = canvas.width / canvas.height;
			const w = Math.round(1280 * set.detail / 2) * 2, h = Math.round(w / a / 2) * 2;
			view = [0, set.lens * (0.5 - set.horizon), set.lens * a, set.lens];
			if (w === W && h === H) return;
			[part, now, old].forEach(q => { if (q) { gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); } });
			W = w; H = h;
			part = target(W / 2, H / 2); now = target(W, H); old = target(W, H);
		};
		const pass = (p, to, pictures, values) => {
			pictures.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
			gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null);
			gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height);
			p.use({ g_Texture0: 0, g_Texture1: 1, g_Texture2: 2, g_Texture3: 3, wx_Flip: to ? 1 : -1, u_View: view, u_Size: [W, H], ...values });
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		};
		return {
			gl,
			async load() {
				for (const n in PICTURES) {
					const p = await unpack(PICTURES[n]);
					pics[n] = p.slices ? texture(gl, p.w, p.h, gl.RG8, gl.RG, p.bytes) : texture(gl, p.w, p.h, gl.R8, gl.RED, p.bytes, true);
				}
				ready = true;
			},
			draw(values) {
				if (!ready) return;
				shape();
				gl.disable(gl.BLEND);
				gl.bindVertexArray(card);
				pass(P.part, part, [null, pics.cells, pics.noise], values);
				pass(P.join, now, [part.t, old.t], values);
				pass(P.show, null, [now.t, part.t, pics.noise, pics.moon], values);
				[now, old] = [old, now];
			}
		};
	}

	function Rain(gl, canvas, many) {
		const p = program(gl, 'rain'), v = new Float32Array(many * 4 * 8), idx = new Uint16Array(many * 6);
		for (let i = 0; i < many; i++) {
			const a = [Math.random(), Math.random(), Math.random(), Math.random(), (i + 0.5) / many, Math.random()];
			for (let k = 0; k < 4; k++) v.set([...a, k === 1 || k === 2 ? 1 : 0, k > 1 ? 1 : 0], (i * 4 + k) * 8);
			idx.set([0, 1, 2, 0, 2, 3].map(k => i * 4 + k), i * 6);
		}
		const mesh = gl.createVertexArray();
		gl.bindVertexArray(mesh);
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
		gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
		[3, 3, 2].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, [0, 12, 24][i]); });
		return (w, day, time, lens) => {
			gl.bindFramebuffer(gl.FRAMEBUFFER, null);
			gl.viewport(0, 0, canvas.width, canvas.height);
			gl.enable(gl.BLEND);
			gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
			gl.bindVertexArray(mesh);
			p.use({ g_Time: time, g_EyePosition: [0, 0, 0], g_Screen: [canvas.width, canvas.height, canvas.width / canvas.height], u_Lens: lens / 2,
				g_ModelMatrix: [1 + w.wind, 0, 0, 0, 0, 1 + w.flash, 0, 0, 0, 0, 1, 0, day, w.gloom, w.rain, 1] });
			// as many as it rains: they are sorted by how rare they are
			gl.drawElements(gl.TRIANGLES, 6 * Math.ceil(many * Math.min(1, w.rain)), gl.UNSIGNED_SHORT, 0);
		};
	}

	function WeatherSky(options) {
		const set = { ...DEFAULTS, ...options };
		const canvas = set.canvas || sheet(true, -1);
		const sky = Sky(canvas, set), w = Weather;
		w.set(set);
		let front = null, rain = null, clock = -1, day = 1, first = true, last = 0, runtime = 0, going = true, paused = false;
		const api = { set, weather: w, canvas, time: { day: 1, night: 0 }, stop() { going = false; if (!set.canvas) canvas.remove(); if (front) front.remove(); } };

		function time(dt) {
			// the same day as in the scenes: light from 6:30 to 19:30
			let c, all = 86400, light = 13 * 3600, dusk = 3000;
			if (set.time === 'loop') {
				all = Math.max(2, set.loopMinutes) * 60; light = 0.60 * all; dusk = 0.10 * all;
				c = clock = clock < 0 ? 0.13 * all : mod(clock + dt, all);
			} else {
				const d = new Date(), h = set.time === 'clock' ? d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 : Number(set.time) || 0;
				c = mod((h - 6.5) * 3600, all);
			}
			const early = c > all - dusk ? c - all : c;
			return { day: clamp(Math.min((early + dusk / 2) / dusk, (light + dusk / 2 - early) / dusk)), night: c > light - dusk ? clamp((c - light) / (all - light)) : 1 };
		}
		function fit(c) {
			const s = Math.min(window.devicePixelRatio || 1, 2), a = Math.max(1, Math.round(c.clientWidth * s)), b = Math.max(1, Math.round(c.clientHeight * s));
			if (c.width !== a || c.height !== b) { c.width = a; c.height = b; }
		}
		function frame(ms) {
			if (!going) return;
			requestAnimationFrame(frame);
			if (paused || (set.fps && last && ms - last < 1000 / set.fps - 2)) return;
			const dt = last ? Math.min((ms - last) / 1000, 0.5) : 0.016;
			last = ms;
			runtime += dt;
			const t = time(dt);
			day = first ? t.day : day + Math.min(dt * 0.4, Math.max(-dt * 0.4, t.day - day));
			first = false;
			t.day = day;
			api.time = t;
			w.step(dt);
			if (!set.canvas) fit(canvas);
			sky.draw({ g_Time: runtime, g_Screen: [canvas.width, canvas.height, canvas.width / canvas.height], u_Day: day, u_Night: t.night, u_Cover: w.cover, u_Gloom: w.gloom, u_Rain: w.rain, u_Flash: w.flash,
				u_Drift: w.drift, u_Held: w.held, u_Step: w.moved, u_Churn: w.churn, u_Strike: w.strike[0], u_Shape: w.strike[1], u_Bolt: w.strike[2] });
			if (set.rain && w.rain > 0) {
				if (!rain) {
					if (set.rain === 'front') front = sheet(false, 2147483000);
					const c = front || canvas;
					rain = Rain(front ? front.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false }) : sky.gl, c, 2600);
				}
				if (front) { fit(front); front.style.display = ''; }
				rain(w, day, runtime, set.lens);
			} else if (front && front.style.display !== 'none') front.style.display = 'none';
			if (set.onframe) set.onframe(w, t);
		}
		sky.load().then(() => requestAnimationFrame(frame));

		// Wallpaper Engine's panel. The page's own listener keeps working: whatever it sets is called as well
		const mine = {
			applyUserProperties(p) {
				const v = n => p[n] === undefined ? undefined : p[n].value;
				if (v('timemode') !== undefined) { api.kind = String(v('timemode')); set.time = api.kind === 'hour' ? (api.hour === undefined ? 12 : api.hour) : api.kind; }
				if (v('hour') !== undefined) { api.hour = Number(v('hour')) || 0; if (api.kind === 'hour') set.time = api.hour; }
				if (v('daylength') !== undefined) set.loopMinutes = Number(v('daylength')) || 12;
				w.set({ mode: v('weather'), every: v('rainevery'), lightning: v('lightning') });
			},
			applyGeneralProperties(p) { if (p.fps !== undefined) set.fps = Number(p.fps) || 0; },
			setPaused(x) { paused = !!x; last = 0; },
		};
		let theirs = window.wallpaperPropertyListener || null;
		const both = new Proxy({}, {
			get: (_, n) => {
				const a = mine[n], b = theirs && theirs[n];
				if (typeof a !== 'function') return typeof b === 'function' ? b.bind(theirs) : b;
				return (...q) => { a(...q); if (typeof b === 'function') return b.apply(theirs, q); };
			},
			has: (_, n) => n in mine || !!(theirs && n in theirs),
			set: (_, n, v) => { theirs = theirs || {}; theirs[n] = v; return true; },
		});
		Object.defineProperty(window, 'wallpaperPropertyListener', { configurable: true, enumerable: true, get: () => both, set: v => { theirs = v; } });
		return api;
	}
	window.WeatherSky = WeatherSky;
})();

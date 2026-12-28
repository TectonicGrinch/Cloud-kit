// ===== WEATHER: START =====
// Decides what the weather does and hands out plain numbers. It draws nothing and knows nothing about the scene, so it works anywhere
// JavaScript does. Copy everything down to WEATHER: END into a script of your own, or use weather_layer.js, which has it built in.
//
//   Weather.set({ mode: 'auto', every: 10, lightning: true });     mode: auto, sunny, cloudy, rain or storm. every: minutes between showers
//   Weather.wait = true;                                           holds back the first drops, for at most half a minute (ants still out?)
//   const w = Weather.step(engine.frametime);                      once per frame
//   Weather.dress(clouds.getEffect(0), day, night);                hands the numbers to the clouds
//
//   w.soon    true as soon as animals would notice that rain is coming, until a little after the last drops
//   w.rain    0 to 1, how hard it rains            w.wet    0 to 1, how wet the ground is; dries slowly afterwards
//   w.wind    0 to 1, calm to gale                 w.gloom  0 to 1, how dark the clouds make it
//   w.cover   how much of the sky is cloud         w.flash  0 to 1, lightning at this moment
const Weather = (() => {
	// what each kind of weather looks like. Change these to taste
	const LOOK = {
		sunny:  { cover: 0.23, gloom: 0.00, wind: 0.00, rain: 0.00 },
		cloudy: { cover: 0.38, gloom: 0.26, wind: 0.20, rain: 0.00 },
		rain:   { cover: 0.56, gloom: 0.70, wind: 0.42, rain: 0.60 },
		storm:  { cover: 0.62, gloom: 1.00, wind: 1.00, rain: 1.00 },
	};
	const CALM = 9, GALE = 62;                       // how fast the clouds drift, metres a second
	const SLOW = 0.012, WILD = 0.034;                // how fast their shapes change
	const GATHER = 38, NOTICE = 7, LATE = 30;        // seconds: clouds gather, animals notice, longest wait for them
	const STAY = 24;                                 // seconds after the rain begins to stop (it takes up to 16) until animals trust it
	const RAIN = [90, 190], CLEAR = 40;              // how long it rains, how long it takes to clear up
	const STORMY = 0.35, GREY = 0.25;                // how often rain comes as a storm; how often it is just grey for a while first
	const STRIKES = [5, 15];                         // seconds between two flashes of lightning
	const w = { mode: 'auto', every: 10, lightning: true, wait: false, stage: '', look: 'sunny', soon: false,
		cover: LOOK.sunny.cover, gloom: 0, wind: 0, rain: 0, wet: 0, flash: 0, strike: [0.2, 0, 0], drift: 0, moved: 0, held: 0, churn: 0 };
	const speed = { cover: 0, gloom: 0, wind: 0 };   // so changes start and end gently
	let left = 0, age = 0, first = true, next = 8, pulses = [];
	const pick = (a, b) => a + Math.random() * (b - a);

	function go(stage, look, seconds) { w.stage = stage; w.look = look; left = seconds; age = 0; }

	function plan() {
		// auto: fair -> gather -> rain -> clear -> fair, now and then only grey. A fixed choice stops at the stage it asks for
		if (w.mode === 'auto') {
			if (w.stage === 'fair' || w.stage === 'grey') Math.random() < GREY && w.stage === 'fair' ? go('grey', 'cloudy', pick(50, 110)) : go('gather', Math.random() < STORMY ? 'storm' : 'rain', GATHER);
			else if (w.stage === 'gather') go('rain', w.look, pick(RAIN[0], RAIN[1]));
			else if (w.stage === 'rain') go('clear', 'cloudy', CLEAR);
			else go('fair', 'sunny', pick(0.7, 1.3) * w.every * 60);
		} else if (w.mode === 'rain' || w.mode === 'storm') {
			if (w.stage === 'gather' || w.stage === 'rain') go('rain', w.mode, Infinity);
			else go('gather', w.mode, GATHER);
		} else go(w.mode === 'cloudy' ? 'grey' : 'fair', w.mode === 'cloudy' ? 'cloudy' : 'sunny', Infinity);
	}

	w.set = o => {
		if (o.every !== undefined) w.every = Math.max(1, Number(o.every) || 10);
		if (o.lightning !== undefined) w.lightning = !!o.lightning;
		if (o.mode === undefined || String(o.mode) === w.mode) return;
		w.mode = String(o.mode);
		if (first) return;
		if (w.mode === 'auto') { if (w.stage === 'rain') left = pick(20, 60); else go('fair', 'sunny', pick(0.4, 0.8) * w.every * 60); }
		else if (w.stage === 'rain' && w.mode !== 'rain' && w.mode !== 'storm') { go('clear', 'cloudy', CLEAR * 0.6); }
		else plan();
	};

	function start() {
		// straight into the weather that was chosen, without the build-up
		if (w.mode === 'auto') go('fair', 'sunny', pick(0.35, 0.8) * w.every * 60);
		else { plan(); if (w.stage === 'gather') plan(); }
		const l = LOOK[w.look];
		w.cover = l.cover; w.gloom = l.gloom; w.wind = l.wind;
		w.rain = w.stage === 'rain' ? l.rain : 0;
		w.wet = w.rain > 0 ? 1 : 0;
		w.drift = 3600; w.churn = 4.8;
	}

	function ease(name, to, seconds, dt) {           // a spring that never overshoots, for any length of frame
		const k = 2 / seconds, d = w[name] - to, q = (speed[name] + k * d) * dt, e = Math.exp(-k * dt);
		w[name] = to + (d + q) * e;
		speed[name] = (speed[name] - k * q) * e;
		if (Math.abs(w[name] - to) < 0.0004 && Math.abs(speed[name]) < 0.0004) { w[name] = to; speed[name] = 0; }
	}

	function thunder(dt) {
		// never more than three flashes a second. Most light up a cloud from inside, some show the bolt
		if (w.stage === 'rain' && w.look === 'storm' && w.lightning && w.rain > 0.5) next -= dt;
		else next = Math.max(next, 3);
		if (next <= 0) {
			next = pick(STRIKES[0], STRIKES[1]);
			w.strike = [pick(-0.6, 0.6), Math.random(), Math.random() < 0.45 ? 1 : 0];
			pulses = [{ t: 0, p: pick(0.75, 1) }];
			if (Math.random() < 0.6) pulses.push({ t: -pick(0.36, 0.5), p: pick(0.45, 0.8) });
		}
		w.flash = 0;
		pulses.forEach(p => { p.t += dt; if (p.t > 0) w.flash = Math.max(w.flash, p.p * Math.min(1, p.t / 0.04) * Math.exp(-Math.max(0, p.t - 0.04) / 0.16)); });
		pulses = pulses.filter(p => p.t < 1.2);
		if (w.flash < 0.004) w.flash = 0;
	}

	w.step = dt => {
		dt = Math.min(Math.max(Number(dt) || 0, 0), 0.5);
		if (first) { start(); first = false; }
		left -= dt;
		age += dt;
		if (left <= 0 && !(w.stage === 'gather' && w.wait && left > -LATE)) plan();
		w.soon = (w.stage === 'gather' && age > NOTICE) || w.stage === 'rain' || (w.stage === 'clear' && age < STAY);
		const l = LOOK[w.look], raining = w.stage === 'rain';
		// while clouds gather it only gets nearly as bad as it will be: the rest comes with the rain
		const near = w.stage === 'gather' ? 0.82 : 1;
		ease('cover', l.cover, 13, dt);
		ease('gloom', l.gloom * near, 13, dt);
		ease('wind', l.wind * near, 9, dt);
		const want = raining ? l.rain : 0;
		w.rain += Math.min(dt / 11, Math.max(-dt / 16, want - w.rain));
		w.wet = Math.min(1, Math.max(0, w.wet + dt * (w.rain > 0.05 ? w.rain / 14 : -1 / 80)));
		thunder(dt);
		// the clouds move on by at least a metre at a time; what is still held back is only shown (wx_clouds_show)
		w.held += dt * (CALM + (GALE - CALM) * w.wind);
		w.moved = w.held >= 1 ? w.held : 0;
		w.drift += w.moved;
		if (w.moved) w.held = 0;
		w.churn += dt * (SLOW + (WILD - SLOW) * w.wind);
		if (TESTWEATHER) Object.assign(w, TESTWEATHER);
		return w;
	};

	// gloom, wind and lightning in a single number, for a model's depth scale: the only way to tell a model's shader (see wx_object.h)
	w.pack = () => 1 + (Math.round(w.gloom * 255) + 256 * Math.round(w.wind * 255) + 65536 * Math.round(w.flash * 31)) / 2097152;

	w.dress = (effect, day, night) => {
		if (!effect) return;
		const s = (n, v) => effect.setMaterialProperty(n, v);
		s('day', day);
		s('night', night);
		['cover', 'gloom', 'rain', 'flash', 'drift', 'held', 'churn'].forEach(n => s(n, w[n]));
		s('step', w.moved);
		s('strike', w.strike[0]);
		s('shape', w.strike[1]);
		s('bolt', w.strike[2]);
	};
	return w;
})();
const TESTWEATHER = /*TESTWEATHER*/null;
// ===== WEATHER: END =====

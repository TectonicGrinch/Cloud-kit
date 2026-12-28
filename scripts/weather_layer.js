'use strict';
// THE WEATHER, READY TO USE. add_to_project.py puts this on the layer "Weather clouds" and fills in the part between the WEATHER lines.
// In Wallpaper Engine's editor: click that layer, then the cog next to its origin, "Edit script".

// What else should notice the weather. One line per layer: its name, and how clearly it should be seen, 0 to 1 (changes are faded).
// w = the weather, all 0 to 1: w.soon (rain is coming or here) w.rain w.wet w.wind w.gloom w.flash. t.day = 0 night to 1 day
const REACT = {
	// 'Birds':     w => w.soon ? 0 : 1,                        // gone before the first drop, back when it is over
	// 'Puddles':   w => w.wet,
	// 'Dark veil': (w, t) => 0.45 * w.gloom * t.day,           // a black layer over a flat picture, darker with the clouds
	// 'Fireflies': (w, t) => t.day < 0.4 && !w.soon ? 1 : 0,
};
// Models whose own shader knows about the weather (see shaders/wx_object.h). Their place and size carry the numbers
const MODELS = [];
const FADE = 1.5;                                                         // seconds a layer takes to appear or go

/*WEATHER*/

let mode = 'clock', minutes = 12, hour = 12, clock = -1, day = 1, first = true;
let clouds = null, drops = [], others = [], models = [];
const clamp = x => Math.min(1, Math.max(0, x));
const mod = (a, b) => ((a % b) + b) % b;

export function applyUserProperties(p) {
	if (p.timemode !== undefined) mode = String(p.timemode);
	if (p.daylength !== undefined) minutes = Math.max(2, Number(p.daylength) || 12);
	if (p.hour !== undefined) hour = Number(p.hour) || 0;
	Weather.set({ mode: p.weather, every: p.rainevery, lightning: p.lightning });
}

export function init(value) {
	clouds = thisLayer.getEffect(0);
	drops = ['Weather rain', 'Weather splashes'].map(n => thisScene.getLayer(n)).filter(l => l);
	others = Object.keys(REACT).map(n => ({ layer: thisScene.getLayer(n), want: REACT[n], a: -1 })).filter(o => o.layer);
	models = MODELS.map(n => thisScene.getLayer(n)).filter(l => l);
	applyUserProperties(engine.userProperties || {});
	return value;
}

// how light it is, and how far the night has got (that is where the moon stands)
function time(dt) {
	let c, all = 86400, light = 13 * 3600, dusk = 3000;                    // by the clock: day from 6:30 to 19:30
	if (mode === 'loop') {
		all = minutes * 60; light = 0.60 * all; dusk = 0.10 * all;
		clock = clock < 0 ? 0.13 * all : mod(clock + dt, all);
		c = clock;
	} else c = mod((mode === 'hour' ? hour * 3600 : engine.timeOfDay * 86400) - 6.5 * 3600, all);
	const early = c > all - dusk ? c - all : c;
	return { day: clamp(Math.min((early + dusk / 2) / dusk, (light + dusk / 2 - early) / dusk)), night: c > light - dusk ? clamp((c - light) / (all - light)) : 1 };
}

export function update(value) {
	const dt = Math.min(engine.frametime, 0.5);
	const t = time(dt);
	day = first ? t.day : day + Math.min(dt * 0.4, Math.max(-dt * 0.4, t.day - day));
	t.day = day;
	const w = Weather.step(dt);
	Weather.dress(clouds, day, t.night);
	drops.forEach(l => {
		if (l.visible !== w.rain > 0) l.visible = w.rain > 0;               // costs nothing while it is dry
		if (w.rain > 0) { l.origin = new Vec3(day, w.gloom, w.rain); l.scale = new Vec3(1 + w.wind, 1 + w.flash, 1); }
	});
	models.forEach(l => { l.origin = new Vec3(day, w.wet, w.rain); l.scale = new Vec3(1, 1, w.pack()); });
	others.forEach(o => {
		const want = clamp(Number(o.want(w, t)) || 0);
		const a = o.a < 0 ? want : o.a + Math.min(dt / FADE, Math.max(-dt / FADE, want - o.a));
		if (a === o.a) return;
		o.a = a;
		o.layer.alpha = a;
		if (o.layer.visible !== a > 0) o.layer.visible = a > 0;
	});
	first = false;
	return value;
}

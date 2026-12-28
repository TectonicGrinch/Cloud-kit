
// Stars, a band of far-off ones, shooting stars and the moon. Needs Hash2, Soft, u_Night, g_Time and WX_MOON (the moon's picture)
#include "wx_moon.h"
#define PX 0.0004

vec3 Stars(vec2 p, float cell, float few, float bright) {
	vec2 q = p / cell;
	vec2 id = floor(q);
	vec2 h = Hash2(id + 19.0);
	vec2 g = Hash2(id + 71.7);
	if (g.x > few)
		return CAST3(0.0);
	vec2 d = (q - id - 0.15 - 0.7 * h) * cell / PX;
	float b = g.y * g.y;
	b *= b * g.y;
	float s = 0.65 + 0.75 * b;
	float v = exp(-dot(d, d) / (2.0 * s * s)) * (0.05 + 1.7 * b) * bright;
	v *= 0.78 + 0.22 * sin(g_Time * (1.6 + 4.0 * h.y) + h.x * 60.0);
	return v * mix(vec3(0.72, 0.86, 1.15), vec3(1.15, 0.92, 0.70), frac(h.x * 7.7));
}

// a soft blot on the moon
float Blot(vec2 m, vec2 at, float size) { vec2 d = (m - at) / size; return exp(-dot(d, d)); }

vec3 WxNight(vec2 p, float clear, float gloom) {
	// everything turns slowly about a point high up
	vec2 pole = vec2(-0.12, 0.95);
	float a = u_Night * 0.32;
	vec2 q = p - pole;
	q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)) + 7.0;
	float low = smoothstep(0.0, 0.10, p.y);
	// a pale band of far-off stars
	float along = dot(q - 7.0, vec2(0.83, 0.56));
	float off = dot(q - 7.0, vec2(-0.56, 0.83)) + 0.62 + 0.03 * sin(along * 7.0);
	float band = exp(-off * off / 0.012);
	float dust = Soft(q * 1.1) * 0.6 + Soft(q * 3.7 + 0.31) * 0.4;
	float lane = smoothstep(0.30, 0.62, Soft(q * 1.9 + 0.57) + abs(off) * 2.2);
	vec3 c = vec3(0.022, 0.026, 0.040) * band * dust * (0.35 + 0.65 * lane);
	c += Stars(q, 0.0270, 0.80, 1.0);
	c += Stars(q + 3.1, 0.0120, 0.34 + 0.5 * band, 0.36);
	c += Stars(q + 5.3, 0.0062, 0.15 + 0.7 * band, 0.20);
	c *= low;
	// now and then a shooting star
	float slot = floor(g_Time / 17.0);
	vec2 h = Hash2(vec2(slot, 3.3));
	float t = (g_Time - slot * 17.0 - 6.0 * h.x) / 0.75;
	if (t > 0.0 && t < 1.0 && h.y > 0.35) {
		vec2 h2 = Hash2(vec2(slot, 9.1));
		vec2 dir = normalize(vec2(h2.x > 0.5 ? 1.0 : -1.0, -0.34 - 0.3 * h.y));
		vec2 e = p - vec2(mix(-0.5, 0.55, h2.y), 0.27 + 0.08 * h.x) - dir * t * 0.26;
		float back = -dot(e, dir);
		float side = abs(dot(e, vec2(-dir.y, dir.x)));
		c += vec3(0.9, 1.0, 1.15) * exp(-side * side / (2.2 * PX * PX)) * step(0.0, back) * exp(-back / 0.030) * sin(3.1416 * t);
	}
	// a huge blue-white moon that rises from behind the hills, crosses the right-hand half and sinks again
	vec2 m = (p - MoonAt(u_Night)) / MOON_SIZE;
	float r = length(m);
	float disc = 1.0 - smoothstep(0.985, 1.006, r);
	c *= smoothstep(0.98, 1.45, r);                              // its glare drowns the stars around it
	if (disc > 0.0) {
		// the real thing's dark plains, bright ground and rays (Terrain/scripts/moon.py), in blue-white light
		float tone = texSample2DLod(WX_MOON, vec2(m.x, -m.y) * 0.5 + CAST2(0.5), MOON_COARSE).r;
		vec3 face = mix(vec3(0.235, 0.330, 0.585), vec3(0.475, 0.600, 0.820), smoothstep(0.28, 0.66, tone));
		face = mix(face, vec3(0.930, 0.965, 1.0), smoothstep(0.58, 0.92, tone));
		face *= 1.0 + 0.28 * Blot(m, vec2(-0.05, -0.28), 0.62);                          // a gentle glare low in the middle
		face = mix(face, vec3(0.33, 0.42, 0.74), 0.50 * smoothstep(0.62, 1.0, r));       // and bluer toward the rim
		c = mix(c, face, disc);
	}
	float away = max(r - 0.99, 0.0);
	c += (vec3(0.37, 0.44, 0.86) * 0.32 * exp(-away * 11.0) + vec3(0.19, 0.22, 0.54) * 0.120 * exp(-away * 3.6) + vec3(0.12, 0.14, 0.36) * 0.030 * exp(-away * 1.25)) * (1.0 - disc);
	// thin cloud hides the stars but only veils the moon
	// and so does bad weather, moon and all
	return c * mix(pow(max(clear, 0.001), 0.28), clear, smoothstep(0.95, 2.2, r)) * (1.0 - WxOvercast(gloom)) * (1.0 - WxOvercast(gloom));
}

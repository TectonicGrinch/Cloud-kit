
// [COMBO] {"material":"Skip sky that is always hidden","combo":"MASK","default":0}
// Volumetric clouds ported from the monstropolis_factory wallpaper. The method (coverage and height profile, short march
// to the light, haze folded into the cover) comes from the "volumetric clouds" effect shared by seekay on Discord.

varying vec2 v_TexCoord;
uniform sampler2D g_Texture0; // {"hidden":true}
uniform sampler2D g_Texture1; // {"label":"Puffs","default":"wx/cloud_cells","hidden":true}
uniform sampler2D g_Texture2; // {"label":"Noise","default":"wx/cloud_noise","hidden":true}
#if MASK
uniform sampler2D g_Texture3; // {"label":"Where sky can be seen","default":"util/white","hidden":true}
#endif
uniform float g_Time;
uniform vec3 g_Screen;
// which part of the view the layer covers, as slopes from the eye: middle right and up, width, height (see the instructions)
uniform vec4 u_View; // {"material":"view","default":"0 0.18838 1.58317 0.44088"}
uniform vec2 u_Size; // {"material":"size","default":"1580 440"}
uniform float u_Lens; // {"material":"lens","label":"Half the height of the picture as a slope, 0 = work out everything","default":0,"range":[0,2]}
uniform float u_Cover; // {"material":"cover","label":"Cloud cover","default":0.26,"range":[0,0.6]}
uniform float u_Speed; // {"material":"speed","label":"Cloud speed without the weather script","default":0,"range":[0,60]}
uniform float u_Drift; // {"material":"drift","label":"Metres the wind has carried them (weather script)","default":0}
uniform float u_Churn; // {"material":"churn","label":"How far their shapes have changed (weather script)","default":0}
uniform float u_Gloom; // {"material":"gloom","label":"Bad weather","default":0,"range":[0,1]}

uniform float u_Day; // {"material":"day","label":"Daylight","default":1,"range":[0,1]}

#include "wx_turn.h"
#include "wx_palette.h"

#define STEPS 32
#define LIGHTS 3
#define HIGH 1150.0
#define DEEP 1500.0
#define WIDE 1800.0
#define EDGE 6.0
#define ZONE 9000.0
#define ZONES 0.13
#define SQUASH 0.62
#define BASE 0.1
#define TOP 0.62
#define THICK 7.0
#define HAZE 15000.0
#define SKYFAR 60000.0
#define G 0.62
#define LOBE 0.3
#define ROUGH 0.58
#define SUN vec3(0.6544, 0.5796, 0.4861)

// Building blocks baked by scripts/make_noise.py: 32 level slices, 8 by 4, each 254 pixels plus a rim.
// They repeat every 32 cells sideways and 4 cells upwards
vec2 Slice(vec3 q, out float up) {
	vec2 at = frac(q.xz / 32.0) * 254.0 + 1.0;
	float s = frac(q.y / 4.0) * 32.0;
	float i = min(floor(s), 31.0);
	up = s - i;
	float row = floor(i / 8.0);
	return (vec2(i - row * 8.0, row) * 256.0 + at) / vec2(2048.0, 1024.0);
}
float cells(vec3 q) { float up; vec2 at = Slice(q, up); vec2 c = texSample2DLod(g_Texture1, at, 0.0).rg; return mix(c.x, c.y, up) * 1.2; }
float noises(vec3 q) { float up; vec2 at = Slice(q, up); vec2 c = texSample2DLod(g_Texture2, at, 0.0).rg; return mix(c.x, c.y, up) * 3.16 - 1.58; }

vec3 lean(vec3 q) { return vec3(0.8, -0.36, 0.48) * q.x + vec3(0.6, 0.48, -0.64) * q.y + vec3(0.0, 0.8, 0.6) * q.z; }

// Three layers of detail drift their own way, so the shapes change instead of only sliding along
// less: what the clouds must exceed to show at all. MOST = the largest number the noise picture holds; where even that much in
// the finer layers could not make a cloud, they are not looked up: the answer is no cloud either way
#define MOST 1.532
float puffs(vec3 q, int n, float evo, float less) {
	float s = 1.0 - cells(q + vec3(0.29, 0.13, -0.22) * evo);
	float f = 0.5 * noises(q * 2.0 + vec3(-0.21, 0.30, 0.42) * evo);
	if (n > 2 && (s + 0.6 * (f + (n > 4 ? 0.225 : 0.168) * MOST) + 0.0035) * 1.027 < less)
		return -1.0;
	if (n > 2)
		f += 0.168 * noises(lean(q) * 8.24 + vec3(0.83, -0.55, 0.31) * evo + 7.7);
	if (n > 4)
		f += 0.057 * noises(lean(q.zxy) * 33.9 + vec3(1.31, 0.78, -1.14) * evo + 3.1);
	return s + 0.6 * f;
}

float cloud(vec3 p, float h, float less, int n, vec3 wind, float evo) {
	float t = saturate((1.0 - h) / TOP);
	float k = saturate(h / BASE) * t * t;
	if (k < 0.002)
		return 0.0;
	vec3 q = (p + wind) / WIDE;
	q.y *= SQUASH;
	return saturate((saturate((puffs(q, n, evo, less) + 0.003) * 1.027) - less) * EDGE) * k;
}

// Where a ray is inside the layer. The layer sinks away with distance, as if the world were round
vec2 inside(float y, float d, float a, float lo, float hi) {
	float t = d * d - 4.0 * a * (y - hi);
	if (t < 0.0)
		return vec2(0.0, -1.0);
	float k = 0.5 / a;
	float s = sqrt(t);
	float g1 = (-d - s) * k;
	float g2 = (-d + s) * k;
	float b = d * d - 4.0 * a * (y - lo);
	if (b < 0.0)
		return vec2(max(g1, 0.0), g2);
	s = sqrt(b);
	float f1 = (-d - s) * k;
	float f2 = (-d + s) * k;
	if (f1 > max(g1, 0.0))
		return vec2(max(g1, 0.0), f1);
	return g2 > max(f2, 0.0) ? vec2(max(f2, 0.0), g2) : vec2(0.0, -1.0);
}

void main() {
	vec3 eye = vec3(0.0, 12.0, 0.0);
	vec2 cell = floor(v_TexCoord * u_Size * 0.5) * 2.0 + WxTurn(g_Time);
	vec2 uv = (cell + 0.5) / u_Size;
	vec2 slope = vec2(u_View.x + (uv.x - 0.5) * u_View.z, u_View.y + (0.5 - uv.y) * u_View.w);
	// always behind something or above the picture (the mask), or beside it on this screen: nobody can see it, so it is not worked out
	// (the engine does not allow leaving main early, so the march below is skipped instead)
	float seen = 1.0;
#if MASK
	seen = texSample2DLod(g_Texture3, (floor(cell * 0.5) + 0.5) / (u_Size * 0.5), 0.0).r;
#endif
	if (u_Lens > 0.0 && abs(slope.x - u_View.x) > u_Lens * 1.024 * g_Screen.z + 0.014)
		seen = 0.0;
	vec3 rd = normalize(vec3(slope, -1.0));
	vec3 L = CAST3(0.0);
	float A = 0.0;

	float time = g_Time + 400.0;
	float drift = u_Drift + u_Speed * time;
	vec3 wind = vec3(-drift, 0.0, 0.35 * drift);
	float evo = u_Churn + (u_Speed > 0.0 ? 0.012 * time : 0.0);
	float rh = length(rd.xz);
	float droop = HIGH / (SKYFAR * SKYFAR);
	vec2 r = inside(eye.y, rd.y, max(rh * rh * droop, 1e-12), HIGH, HIGH + DEEP);
	float t = r.x;
	float end = min(r.y, r.x + 4.0 * HAZE);
	if (seen > 0.5 && rd.y > -0.004 && end > t && t < 6.0 * HAZE) {
		vec3 beam = WxThree(u_Day, vec3(0.0042, 0.0050, 0.0070), vec3(1.30, 0.58, 0.27), vec3(1.65, 1.50, 1.27));
		// in a thunderstorm the sun no longer gets through: then nobody needs to know where its light would fall, which was half the work
		float sunny = 1.0 - smoothstep(0.05, 0.85, u_Gloom);
		vec3 over = WxThree(u_Day, vec3(0.0009, 0.0013, 0.0023), vec3(0.36, 0.23, 0.30), vec3(0.58, 0.70, 0.84));
		over = mix(over, dot(over, vec3(0.3, 0.5, 0.2)) * vec3(0.72, 0.82, 0.92), smoothstep(0.1, 0.9, u_Gloom));
		vec3 under = WxThree(u_Day, vec3(0.0004, 0.0006, 0.0012), vec3(0.30, 0.15, 0.18), vec3(0.36, 0.47, 0.60));
		under = mix(under, dot(under, vec3(0.3, 0.5, 0.2)) * vec3(0.150, 0.178, 0.212), smoothstep(0.1, 0.9, u_Gloom));
		float storm = 1.0 - WX_STORM * smoothstep(0.75, 1.0, u_Gloom);
		over *= storm;
		under *= storm;
		float sigma = THICK * (1.0 + 0.5 * u_Gloom) / DEEP;
		float zones = ZONES * (1.0 + 0.35 * u_Gloom);
		float c = dot(rd, SUN);
		float dd = 1.0 + G * G - 2.0 * G * c;
		float phase = mix(1.0, (1.0 - G * G) / (dd * sqrt(dd)), LOBE);
		float grow = pow(12.0, 1.0 / float(STEPS));
		float dt = (end - t) * (grow - 1.0) / 11.0;
		float jit = frac(52.9829189 * frac(dot(cell, vec2(0.06711056, 0.00583715))) + frac(g_Time) * 41.618);
		float ls = DEEP * 0.6 / float(LIGHTS);
		float T = 1.0;
		HINT_LOOP
		for (int i = 0; i < STEPS; i++) {
			if (t >= end || T < 0.02)
				break;
			float d = min(dt, end - t);
			float s = t + d * jit;
			vec3 p = eye + rd * s;
			p.y += s * s * rh * rh * droop;
			float h = (p.y - HIGH) / DEEP;
			vec2 w = (p.xz + wind.xz) / ZONE;
			float less = 1.0 - u_Cover + 0.07 * (1.0 - u_Day) - zones * noises(vec3(w.x, 1.3, w.y)) / 1.5;
			float den = cloud(p, h, less, s < 14000.0 ? 5 : 4, wind, evo);
			if (den > 0.01) {
				float lit = 0.0;
				if (sunny > 0.0) {
					float o = 0.0;
					vec3 lp = p + SUN * ls * 0.5;
					float lh = h + 0.5796 * ls * 0.5 / DEEP;
					for (int j = 0; j < LIGHTS; j++) {
						o += cloud(lp, lh, less, 2, wind, evo);
						lp += SUN * ls;
						lh += 0.5796 * ls / DEEP;
					}
					lit = sunny * exp(-o * sigma * ls) * mix(1.0, 1.0 - exp(-den * 4.0), saturate(c * 0.5 + 0.5));
				}
				lit += 0.012 * (1.0 - sunny) * storm;
				float q = exp(-den * sigma * d);
				// storm clouds have lumpy bellies: dark folds between paler bulges, in two sizes
				float lump = 1.0;
				if (u_Gloom > 0.02) {
					vec3 b = (p + wind) / WIDE;
					lump = mix(1.0, 0.30 + 1.05 * saturate(1.15 - cells(vec3(b.x * 2.3, 0.7 + evo * 0.5, b.z * 2.3) + 0.35 * noises(b * 3.0))) + 0.62 * saturate(0.5 + 0.7 * noises(vec3(b.x * 0.8, 2.1, b.z * 0.8))), smoothstep(0.02, 0.6, u_Gloom));
				}
				float k = T * (1.0 - q) * exp(-s / HAZE);
				L += k * (beam * lit * phase + mix(under, over, saturate(h)) * lump);
				A += k;
				T *= q;
			}
			t += d;
			dt *= grow;
		}
	}
	// only the clouds: the sky behind them is drawn at full sharpness by wx_clouds_show. alpha 0.55 to 1 = how clear it is, 0 = not worked out
	gl_FragColor = seen > 0.5 ? vec4(pow(saturate(L), CAST3(0.4545)), 0.55 + 0.45 * (1.0 - saturate(A))) : CAST4(0.0);
}

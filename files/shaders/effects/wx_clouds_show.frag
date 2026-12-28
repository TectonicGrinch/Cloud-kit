
// [COMBO] {"material":"Stars and moon at night","combo":"NIGHT","default":1}
// Draws the sky (day, sunset, stars and moon, bad weather) and lays the clouds over it, slightly softened. Also rain in the distance and lightning.
// Cloud points not worked out yet borrow the coarse picture
varying vec2 v_TexCoord;
uniform sampler2D g_Texture0; // {"hidden":true}
uniform sampler2D g_Texture1; // {"hidden":true}
uniform sampler2D g_Texture2; // {"label":"Noise","default":"wx/cloud_noise","hidden":true}
#if NIGHT
uniform sampler2D g_Texture3; // {"label":"Moon","default":"wx/moon","hidden":true}
#define WX_MOON g_Texture3
#endif
uniform float g_Time;
// which part of the view the layer covers, as slopes from the eye: middle right and up, width, height (see the instructions)
uniform vec4 u_View; // {"material":"view","default":"0 0.18838 1.58317 0.44088"}
uniform vec2 u_Size; // {"material":"size","default":"1580 440"}
uniform float u_Day; // {"material":"day","label":"Daylight","default":1,"range":[0,1]}
uniform float u_Night; // {"material":"night","label":"How far the night has got","default":0.4,"range":[0,1]}
uniform float u_Gloom; // {"material":"gloom","label":"Bad weather","default":0,"range":[0,1]}
uniform float u_Rain; // {"material":"rain","label":"Rain in the distance","default":0,"range":[0,1]}
uniform float u_Drift; // {"material":"drift","label":"Metres the wind has carried the clouds","default":0}
uniform float u_Held; // {"material":"held","label":"Metres they have moved since the last whole step (weather script)","default":0}
uniform float u_Flash; // {"material":"flash","label":"Lightning","default":0,"range":[0,1]}
uniform float u_Strike; // {"material":"strike","label":"Where it strikes, as a slope from the eye","default":0.2,"range":[-1,1]}
uniform float u_Shape; // {"material":"shape","label":"Shape of the bolt","default":0,"range":[0,1]}
uniform float u_Bolt; // {"material":"bolt","label":"1 = the bolt itself can be seen","default":0,"range":[0,1]}
#include "wx_palette.h"
#include "wx_turn.h"

vec2 Hash2(vec2 p) {
	vec3 q = frac(p.xyx * vec3(0.1031, 0.1030, 0.0973));
	q += dot(q, q.yzx + 33.33);
	return frac((q.xx + q.yz) * q.zy);
}

// one level slice of the baked noise, about 0 to 1
float Soft(vec2 p) { return texSample2DLod(g_Texture2, (frac(p) * 254.0 + 1.0) / vec2(2048.0, 1024.0), 0.0).r; }

#if NIGHT
#include "wx_night.h"
#endif

float One(float n) { return Hash2(vec2(n, 7.7)).x; }
// a crooked line: how far to the side it is at height y
float Crook(float y, float seed) {
	float x = 0.0;
	float f = 14.0;
	float a = 0.030;
	for (int i = 0; i < 4; ++i) {
		float k = y * f;
		float n = floor(k);
		x += a * (mix(One(n + seed * 91.0 + float(i) * 17.0), One(n + 1.0 + seed * 91.0 + float(i) * 17.0), k - n) - 0.5);
		f *= 2.3;
		a *= 0.46;
	}
	return x;
}
// brightness of one bolt from height top down to low, leaning by lean
float Bolt(vec2 p, float at, float top, float low, float lean, float seed, float thin, float fade) {
	if (p.y > top || p.y < low)
		return 0.0;
	float d = abs(p.x - at - lean * (top - p.y) - Crook(p.y, seed) + Crook(top, seed));
	return (exp(-d * d / (thin * thin)) + 0.16 * exp(-d / (thin * 7.0))) * saturate((top - p.y) / fade);
}

void main() {
	vec2 p = vec2(u_View.x + (v_TexCoord.x - 0.5) * u_View.z, u_View.y + (0.5 - v_TexCoord.y) * u_View.w);
	vec2 e = 0.75 / u_Size;
	vec2 at = v_TexCoord - u_Held * WxMoves(p, u_Size, u_View.zw) / u_Size;
	vec4 a = texSample2DLod(g_Texture0, at + vec2(e.x, e.y), 0.0);
	vec4 b = texSample2DLod(g_Texture0, at + vec2(-e.x, e.y), 0.0);
	vec4 c = texSample2DLod(g_Texture0, at + vec2(e.x, -e.y), 0.0);
	vec4 d = texSample2DLod(g_Texture0, at + vec2(-e.x, -e.y), 0.0);
	vec4 cloud = (a + b + c + d) * 0.25;
	if (min(min(a.a, b.a), min(c.a, d.a)) < 0.52)
		cloud = texSample2DLod(g_Texture1, v_TexCoord, 0.0);
	float clear = cloud.a < 0.5 ? 1.0 : saturate((cloud.a - 0.55) / 0.45);

	vec3 rd = normalize(vec3(p, -1.0));
	float h = max(rd.y, 0.0);
	vec3 back = WxSkyColor(h, rd.x * 1.6, u_Day, u_Gloom);
	vec3 sky = back * clear;
#if NIGHT
	float dark = 1.0 - smoothstep(0.08, 0.50, u_Day);
	if (dark > 0.0)
		sky += WxNight(p, clear * clear, u_Gloom) * dark;
#endif
	vec3 puff = pow(max(cloud.rgb, CAST3(0.0)), CAST3(2.2));
	sky += puff;
	if (u_Rain > 0.0) {
		// rain in the distance: mist below the clouds, thicker in some wide places than in others. Only wide, soft shapes: fine ones look like rays
		float x = p.x * 0.20 - u_Drift * 0.0000026;
		float mist = 0.74 + 0.52 * (Soft(vec2(x + h * 0.12, h * 0.16 + 0.31)) - 0.5);
		sky = mix(sky, WxGreySky(0.05, u_Day, u_Gloom) * 0.96, saturate(u_Rain * mist * exp(-h * 6.5)));
	}
	if (u_Flash > 0.0) {
		// lightning lights the clouds from inside, most of all around the strike
		float side = p.x - u_Strike;
		float glow = exp(-side * side / 0.055) + 0.22;
		float body = 0.25 + 0.75 * saturate(dot(puff, CAST3(0.3333)) / max(0.24 * WxThree(u_Day, CAST3(0.004), CAST3(0.4), CAST3(1.0)).x, 0.0005));
		sky += WX_FLASH * u_Flash * glow * mix(0.07, 0.32 * body, saturate(1.0 - clear + 0.15)) * mix(1.0, 0.8, u_Day);
		if (u_Bolt > 0.5) {
			float seed = u_Shape;
			float top = 0.235 + 0.07 * One(seed + 3.0);
			float b = Bolt(p, u_Strike, top, -0.02, 0.10 * (One(seed) - 0.5), seed, 0.0013, 0.03);
			float fork = 0.12 + 0.06 * One(seed + 5.0);
			float lean = One(seed + 7.0) > 0.5 ? 0.62 : -0.62;
			float at = u_Strike + 0.10 * (One(seed) - 0.5) * (top - fork) + Crook(fork, seed) - Crook(top, seed);
			b += 0.55 * Bolt(p, at, fork, fork - 0.085, lean, seed + 11.0, 0.0009, 0.0015) * smoothstep(fork - 0.085, fork, p.y);
			sky += vec3(0.80, 0.88, 1.15) * b * min(u_Flash * 1.6, 1.0) * mix(1.0, 0.35, 1.0 - clear);
		}
	}
	// a touch of noise keeps the dark gradient from showing steps
	vec2 n = Hash2(floor(v_TexCoord * u_Size * 2.6) + 0.5);
	gl_FragColor = vec4(pow(saturate(sky), CAST3(0.4545)) + (n.x + n.y - 1.0) / 255.0, 1.0);
}

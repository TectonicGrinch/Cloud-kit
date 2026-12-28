// Rain. Every streak is four corners at one random point of a block of air in front of the eye; it falls, slants with the wind and starts
// again somewhere else. A splash is four corners at a point on the ground that flashes up for a moment.
// The weather script leaves its numbers in the layer: position = (day, gloom, rain), width scale = 1 + wind, height scale = 1 + lightning.
// The layer has to be turned the way the camera looks (only left and right); add_to_project.py does that
// [COMBO] {"material":"Splashes on the ground","combo":"SPLASH","default":0}
// [COMBO] {"material":"Flat scene without a 3D camera","combo":"FLAT","default":0}
uniform mat4 g_ModelMatrix;
uniform mat4 g_ViewProjectionMatrix;
uniform vec3 g_EyePosition;
uniform vec3 g_Screen;
uniform float g_Time;
uniform vec3 u_Air; // {"material":"air","label":"Block of air: width, height, depth","default":"150 66 100"}
uniform vec3 u_From; // {"material":"from","label":"Its lowest corner in the middle, from the eye: right, up, nearest distance","default":"0 -22 12"}
uniform float u_Fall; // {"material":"fall","label":"Speed of the drops","default":34,"range":[5,80]}
uniform float u_Long; // {"material":"long","label":"Length of a streak in seconds","default":0.042,"range":[0.005,0.1]}
uniform float u_Wide; // {"material":"wide","label":"Width of a streak","default":0.026,"range":[0.005,0.2]}
uniform float u_Lens; // {"material":"lens","label":"Half the height of the picture as a slope","default":0.2876,"range":[0.05,2]}

attribute vec3 a_Position;
attribute vec3 a_Normal;
attribute vec2 a_TexCoord;

varying vec4 v_Card;                                         // across, along, strength, random
varying vec3 v_Colour;

#include "wx_palette.h"

vec4 Place(vec3 w)
{
#if FLAT
	vec3 v = w - g_EyePosition;
	float far1 = max(-v.z, 0.01);
	return vec4(v.x / (u_Lens * g_Screen.z), v.y / u_Lens, 0.5 * far1, far1);
#else
	return mul(vec4(w, 1.0), g_ViewProjectionMatrix);
#endif
}

void main() {
	vec3 post = mul(vec4(0.0, 0.0, 0.0, 1.0), g_ModelMatrix).xyz;
	float wind = length(g_ModelMatrix[0].xyz) - 1.0;
	float flash = g_ModelMatrix[1][1] - 1.0;
	float rain = post.z;
	vec2 card = a_TexCoord;
	// water shows the light of the sky around it
	vec3 light = WxThree(post.x, vec3(0.020, 0.028, 0.044), vec3(0.42, 0.33, 0.35), vec3(0.78, 0.88, 0.96)) * mix(1.0, 0.72, post.y) + WX_FLASH * flash * 0.8;
	v_Colour = pow(saturate(light), CAST3(0.4545));
#if SPLASH
	// normal = (when, rarity, size). Each has one splash per turn, in a turn of its own length
	float turn = g_Time / (0.55 + 0.75 * frac(a_Normal.x * 57.3)) + a_Normal.x * 41.0;
	float life = (turn - floor(turn)) * 3.2;
	float chance = frac(sin(floor(turn) * 12.9898 + a_Normal.x * 78.233) * 43758.5453);
	float on = life < 1.0 && a_Normal.y < rain && chance < 0.75 ? 1.0 : 0.0;
	vec4 at = Place(a_Position);
	float size = a_Normal.z * (0.75 + 0.5 * chance) * on;
	at.xy += (card * vec2(2.0, 1.0) - vec2(1.0, 0.12)) * size * vec2(1.0 / (u_Lens * g_Screen.z), 1.0 / u_Lens);
	// tested against the scene a little nearer than it is, so the ground it stands on does not cut it off
	vec4 near1 = Place(a_Position + normalize(g_EyePosition - a_Position) * 1.2);
	at.z = near1.z / near1.w * at.w;
	gl_Position = on > 0.5 ? at : vec4(2.0, 2.0, 2.0, 1.0);
	v_Card = vec4(card.x * 2.0 - 1.0, card.y, life, chance);
#else
	// position = where in the block, normal = (speed, rarity, random)
	float fall = u_Fall * (0.85 + 0.3 * a_Normal.x);
	float down = g_Time * fall / u_Air.y + a_Position.y;
	float n = floor(down);
	n -= floor(n / 512.0) * 512.0;
	vec2 again = frac(a_Position.xz + n * vec2(0.618034, 0.754878));
	float gone = (down - floor(down)) * u_Air.y;             // how far it has fallen
	float slant = 0.03 + 0.42 * wind + 0.05 * (a_Normal.z - 0.5);
	vec3 right = normalize(g_ModelMatrix[0].xyz);
	vec3 ahead = vec3(right.z, 0.0, -right.x);
	vec3 w = g_EyePosition + right * (u_From.x + (again.x - 0.5) * u_Air.x + slant * (gone - 0.5 * u_Air.y)) + ahead * (u_From.z + again.y * u_Air.z);
	w.y += u_From.y + u_Air.y - gone;
	float on = a_Normal.y < rain ? 1.0 : 0.0;
	vec3 way = (right * slant - vec3(0.0, 1.0, 0.0)) * fall * u_Long;
	vec4 a = Place(w);
	vec4 b = Place(w - way);
	vec2 along = (a.xy / max(a.w, 0.01) - b.xy / max(b.w, 0.01)) * vec2(g_Screen.z, 1.0);
	along = normalize(along + vec2(0.0, -0.00001));
	// never thinner than a screen point: a thin one gets fainter instead
	float real = u_Wide / (u_Lens * max(a.w, 0.01));
	float least = 2.4 / g_Screen.y;
	float wide = max(real, least);
	vec4 at = card.y > 0.5 ? b : a;
	at.xy += vec2(along.y / g_Screen.z, -along.x) * (card.x - 0.5) * 2.0 * wide * at.w;
	gl_Position = on > 0.5 ? at : vec4(2.0, 2.0, 2.0, 1.0);
	// close ones are a blur, far ones melt into the grey behind them
	v_Card = vec4(card.x * 2.0 - 1.0, card.y, min(real / wide, 1.0) * smoothstep(4.0, 22.0, a.w) * mix(1.0, 0.7, saturate(a.w / 110.0)), a_Normal.z);
#endif
}

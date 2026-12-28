// Puts the fresh quarter in its place and blends it with what was there. What was there is first carried along by the wind, so the
// clouds stay sharp however fast they move. The whole sky moves at the same moment, a metre of wind at a time, and wx_clouds_show glides
// in between: if every point jumped when its own turn came, those jumps would travel over the picture and drag a hard edge along
varying vec2 v_TexCoord;
uniform sampler2D g_Texture0; // {"hidden":true}
uniform sampler2D g_Texture1; // {"hidden":true}
uniform float g_Time;
// which part of the view the layer covers, as slopes from the eye: middle right and up, width, height (see the instructions)
uniform vec4 u_View; // {"material":"view","default":"0 0.18838 1.58317 0.44088"}
uniform vec2 u_Size; // {"material":"size","default":"1580 440"}
uniform float u_Step; // {"material":"step","label":"Metres the clouds move in this frame (weather script)","default":0}
#include "wx_turn.h"

// a sharp filter (Catmull-Rom), because the picture goes through it again and again
float Sharp(float x) {
	x = abs(x);
	return x < 1.0 ? (1.5 * x - 2.5) * x * x + 1.0 : (x < 2.0 ? ((2.5 - 0.5 * x) * x - 4.0) * x + 2.0 : 0.0);
}

void main() {
	vec2 c = floor(v_TexCoord * u_Size);
	vec2 uv = (c + 0.5) / u_Size;
	vec4 o = CAST4(0.0);
	if (u_Step > 0.0) {
		vec2 from = c - u_Step * WxMoves(vec2(u_View.x + (uv.x - 0.5) * u_View.z, u_View.y + (0.5 - uv.y) * u_View.w), u_Size, u_View.zw);
		vec2 base = floor(from);
		float sum = 0.0;
		for (int j = -1; j < 3; ++j) {
			for (int i = -1; i < 3; ++i) {
				vec2 q = base + vec2(float(i), float(j));
				vec4 t = texSample2DLod(g_Texture1, (q + 0.5) / u_Size, 0.0);
				// only points that were worked out and lie in the picture
				float k = t.a > 0.5 && min(q.x, q.y) > -0.5 && q.x < u_Size.x && q.y < u_Size.y ? Sharp(q.x - from.x) * Sharp(q.y - from.y) : 0.0;
				o += t * k;
				sum += k;
			}
		}
		o = sum > 0.4 ? saturate(o / sum) : CAST4(0.0);
		if (sum > 0.4)
			o.a = max(o.a, 0.55);
	} else {
		o = texSample2DLod(g_Texture1, uv, 0.0);
	}
	vec2 d = (c - WxTurn(g_Time)) * 0.5;
	vec2 left = abs(d - floor(d));
	if (left.x < 0.25 && left.y < 0.25) {
		vec4 f = texSample2DLod(g_Texture0, (floor(d) + 0.5) / (u_Size * 0.5), 0.0);
		o = o.a > 0.5 ? mix(f, o, 0.86) : f;
	}
	gl_FragColor = o;
}

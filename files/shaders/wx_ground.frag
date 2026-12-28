
// Example: ground that takes part in the weather. Copy the lines you need into a shader of your own
#include "wx_object.h"
#include "wx_palette.h"
uniform vec3 g_EyePosition;
uniform sampler2D g_Texture0; // {"label":"Noise","default":"wx/cloud_noise","hidden":true}
varying vec3 v_Normal;
varying vec3 v_Pos;
float Grain(vec2 p) { return texSample2D(g_Texture0, (frac(p) * 254.0 + 1.0) / vec2(2048.0, 1024.0)).r; }

void main() {
	vec3 time = WxTime();
	vec3 wx = WxWeather();
	float day = time.x;
	vec3 n = normalize(v_Normal);
	vec3 colour = mix(vec3(0.10, 0.22, 0.035), vec3(0.21, 0.30, 0.055), Grain(v_Pos.xz * 0.013)) * (0.65 + 0.7 * Grain(v_Pos.xz * 0.31));
	colour *= mix(1.0, 0.62, time.y);                                                  // wet ground is darker
	vec3 sun = vec3(3.6, 3.2, 2.6) * WxSunTint(day) * WxSunLeft(wx.x);                 // gone when clouds cover it
	vec3 sky = vec3(0.24, 0.44, 0.66) * WxSkyTint(day) * WxDome(day, wx.x) + WX_FLASH * wx.z * 0.34;      // and lightning lights everything up
	vec3 light = sky * (0.5 + 0.5 * n.y) + sun * max(dot(n, vec3(0.6544, 0.5796, 0.4861)), 0.0);
	vec3 c = colour * light;
	vec3 view = v_Pos - g_EyePosition;
	c = mix(WxSkyColor(0.0, normalize(view).x * 1.6, day, wx.x), c, exp(-length(view) * mix(0.0012, 0.0040, time.z)));      // far things fade into the air, sooner in rain
	gl_FragColor = vec4(pow(saturate(c), CAST3(0.4545)), 1.0);
}


// Weather for the shaders of your own models. A script can only set a model's place and size, so that is how the numbers get here: name the
// model in MODELS at the top of the weather script, and do not use its place and size for anything else (wx_ground shows how).
//   WxTime().x = daylight (0 night, 1 day)    .y = how wet it is    .z = how hard it rains
//   WxWeather().x = gloom (0 fair, 1 thunderstorm)    .y = wind (0 calm, 1 gale)    .z = lightning
#ifndef HAS_MODEL_MATRIX
uniform mat4 g_ModelMatrix;
#endif
vec3 WxTime() { return mul(vec4(0.0, 0.0, 0.0, 1.0), g_ModelMatrix).xyz; }
vec3 WxWeather()
{
	float n = floor((g_ModelMatrix[2][2] - 1.0) * 2097152.0 + 0.5);
	float flash = floor(n / 65536.0);
	n -= flash * 65536.0;
	float wind = floor(n / 256.0);
	return vec3((n - wind * 256.0) / 255.0, wind / 255.0, flash / 31.0);
}


// ALL COLOURS OF SKY AND LIGHT ARE HERE. In linear light. day = 1 noon, one half sunset, 0 night. gloom = 0 fair weather to 1 thunderstorm
vec3 WxThree(float day, vec3 night, vec3 dusk, vec3 noon)
{
	return day < 0.5 ? mix(night, dusk, smoothstep(0.0, 0.5, day)) : mix(dusk, noon, smoothstep(0.5, 1.0, day));
}

// Fair weather: how the sun's light and the sky's light on the ground change from their colour at noon
vec3 WxSunTint(float day) { return WxThree(day, vec3(0.024, 0.050, 0.120), vec3(0.42, 0.185, 0.075), CAST3(1.0)); }
vec3 WxSkyTint(float day) { return WxThree(day, vec3(0.052, 0.085, 0.185), vec3(0.62, 0.42, 0.44), CAST3(1.0)); }

// What clouds make of it: the sun goes, the sky's light turns grey and then dark, and less light comes back up from the ground
float WxSunLeft(float gloom) { return 1.0 - smoothstep(0.04, 0.62, gloom); }
vec3 WxDome(float day, float gloom) { return mix(CAST3(1.0), vec3(1.55, 1.08, 0.84), smoothstep(0.0, 0.4, gloom)) * mix(1.0, mix(0.80, 0.50, day), smoothstep(0.35, 1.0, gloom)); }
float WxBounce(float gloom) { return 1.0 - 0.62 * smoothstep(0.04, 0.7, gloom); }
#define WX_FLASH vec3(0.62, 0.74, 1.10)

// The clear sky. h = height of the view direction, side = -1 left to 1 right
vec3 WxClearSky(float h, float side, float day)
{
	vec3 c = mix(vec3(0.3250, 0.6121, 0.7175), vec3(0.1811, 0.4854, 0.6636), saturate(h / 0.10));
	c = mix(c, vec3(0.0872, 0.2683, 0.5467), saturate((h - 0.10) / 0.22));
	c = mix(c, vec3(0.0290, 0.1056, 0.3494), saturate((h - 0.32) / 0.48)) * 1.15;
	if (day > 0.9999)                                        // noon needs none of the other hours
		return c;
	vec3 e = mix(vec3(0.98, 0.42, 0.13), vec3(0.72, 0.20, 0.13), saturate(h / 0.10));
	e = mix(e, vec3(0.26, 0.105, 0.17), saturate((h - 0.07) / 0.15));
	e = mix(e, vec3(0.045, 0.045, 0.14), saturate((h - 0.18) / 0.24));
	e *= 0.80 - 0.30 * side * exp(-h * 9.0);
	vec3 n = mix(vec3(0.0013, 0.0022, 0.0046), vec3(0.0005, 0.0008, 0.0018), saturate(h / 0.12));
	n = mix(n, vec3(0.0002, 0.0003, 0.0007), saturate((h - 0.10) / 0.22));
	return WxThree(day, n, e, c);
}

// How much darker the clouds of a thunderstorm are than plain rain clouds, 0 to 1
#define WX_STORM 0.80

// The far grey sky of bad weather, lighter along the horizon
vec3 WxGreySky(float h, float day, float gloom)
{
	vec3 low = WxThree(day, vec3(0.0030, 0.0040, 0.0062), vec3(0.200, 0.128, 0.122), vec3(0.330, 0.400, 0.440));
	vec3 high = WxThree(day, vec3(0.0009, 0.0012, 0.0021), vec3(0.070, 0.052, 0.068), vec3(0.120, 0.150, 0.180));
	return mix(low, high, smoothstep(0.0, 0.20, h)) * mix(1.0, 0.52, smoothstep(0.4, 1.0, gloom)) * (1.0 - 0.70 * WX_STORM * smoothstep(0.75, 1.0, gloom));
}
float WxOvercast(float gloom) { return smoothstep(0.10, 0.70, gloom); }
vec3 WxSkyColor(float h, float side, float day, float gloom)
{
	vec3 c = WxClearSky(h, side, day);
	if (gloom > 0.10)
		c = mix(c, WxGreySky(h, day, gloom), WxOvercast(gloom));
	return c;
}

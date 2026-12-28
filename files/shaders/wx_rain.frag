// [COMBO] {"material":"Splashes on the ground","combo":"SPLASH","default":0}
uniform float u_Strength; // {"material":"strength","label":"How clearly the rain can be seen","default":1,"range":[0,3]}
varying vec4 v_Card;
varying vec3 v_Colour;

void main() {
	float a;
#if SPLASH
	// a little crown: drops thrown up and out, and the ring they came from
	float t = v_Card.z;
	vec2 p = vec2(v_Card.x, v_Card.y - 0.12);
	float s = 0.0;
	for (int i = 0; i < 3; ++i) {
		float k = float(i) - 1.0;
		float r = frac(v_Card.w * 17.3 + float(i) * 0.618);
		vec2 q = vec2((k * 0.50 + (r - 0.5) * 0.30) * t, (0.40 + 0.45 * r) * 4.0 * t * (1.0 - t)) - p;
		s += 0.7 * exp(-dot(q, q) / 0.0060);
	}
	float ring = length(vec2(p.x, p.y * 3.0)) - 0.62 * sqrt(t);
	s += 0.75 * exp(-ring * ring / 0.010) + 0.6 * exp(-(p.x * p.x / 0.020 + p.y * p.y / 0.030)) * (1.0 - t) * (1.0 - t);
	a = saturate(s) * (1.0 - t * t) * 0.44;
#else
	a = (1.0 - v_Card.x * v_Card.x) * smoothstep(0.0, 0.12, v_Card.y) * (1.0 - v_Card.y) * v_Card.z * 0.34;            // thin, clear water: most of what is behind it shows through
#endif
	gl_FragColor = vec4(v_Colour, saturate(a * u_Strength));
}

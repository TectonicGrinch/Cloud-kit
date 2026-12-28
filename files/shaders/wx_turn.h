
// Which quarter of the cloud points is worked out this frame. Steps by an uneven amount so every frame rate visits all four
vec2 WxTurn(float time)
{
	float n = floor(frac(frac(time) * 12.3607) * 4.0);
	return n < 0.5 ? vec2(0, 0) : (n < 1.5 ? vec2(1, 1) : (n < 2.5 ? vec2(1, 0) : vec2(0, 1)));
}

// Points a cloud moves for every metre of wind, seen from below: far ones hardly, high ones quickly.
// s = the point as a slope from the eye, size = points across and down, view = the same as slopes
vec2 WxMoves(vec2 s, vec2 size, vec2 view)
{
	float a = 3.194e-7 * (1.0 + s.x * s.x);
	float y = max(s.y, 0.0);
	float away = (-y + sqrt(y * y + 5400.0 * a)) / (2.0 * a);
	return vec2(1.0 - 0.35 * s.x, 0.35 * y) / away * size / view;
}

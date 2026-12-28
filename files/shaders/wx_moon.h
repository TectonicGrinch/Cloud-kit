
// Where the moon is (slope right and up from the camera) as the night goes from 0 to 1, and how big. Shared by the sky and by the card with its fine detail
#define MOON_SIZE 0.0784
#define MOON_COARSE 2.8
vec2 MoonAt(float night) { return vec2(mix(0.265, 0.54, night), 0.255 * sin(3.1416 * saturate(0.04 + 0.92 * night)) - 0.045); }

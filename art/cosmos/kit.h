// The drawing kit for the cosmic cosmetics (art/cosmos): small vector maths, noise, stars and space clouds. Everything is computed per
// pixel in light (values above 1 glow), so black holes and exploding stars come out of the maths, not out of a picture.
#include <math.h>
#include <stdlib.h>
#include <stdio.h>
#include <string.h>
#include <stdint.h>
#include <pthread.h>
typedef struct { float x, y, z; } v3; typedef struct { float x, y; } v2; typedef struct { v3 c; float a; } px;
#define PI 3.14159265f
#define TAU 6.2831853f
static inline v3 V(float x, float y, float z) { v3 r = {x, y, z}; return r; }
static inline v3 add(v3 a, v3 b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline v3 sub(v3 a, v3 b) { return V(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline v3 mul(v3 a, v3 b) { return V(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline v3 sc(v3 a, float k) { return V(a.x * k, a.y * k, a.z * k); }
static inline v3 mad(v3 a, v3 b, float k) { return V(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k); }
static inline float dot(v3 a, v3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline v3 cross(v3 a, v3 b) { return V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline float len(v3 a) { return sqrtf(dot(a, a)); }
static inline v3 norm(v3 a) { return sc(a, 1.f / (len(a) + 1e-9f)); }
static inline float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float sat(float x) { return cl(x, 0, 1); }
static inline float mix(float a, float b, float k) { return a + (b - a) * k; }
static inline v3 mix3(v3 a, v3 b, float k) { return V(mix(a.x, b.x, k), mix(a.y, b.y, k), mix(a.z, b.z, k)); }
static inline float ss(float a, float b, float x) { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); }
static inline float frac(float x) { return x - floorf(x); }
static inline v3 rotx(v3 p, float a) { float c = cosf(a), s = sinf(a); return V(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
static inline v3 roty(v3 p, float a) { float c = cosf(a), s = sinf(a); return V(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
static inline v3 rotz(v3 p, float a) { float c = cosf(a), s = sinf(a); return V(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }
static inline v3 reflect(v3 d, v3 n) { return mad(d, n, -2 * dot(d, n)); }
static inline v3 hsv(float h, float s, float v) { float r = fabsf(frac(h) * 6 - 3) - 1, g = 2 - fabsf(frac(h) * 6 - 2), b = 2 - fabsf(frac(h) * 6 - 4); return V(v * mix(1, sat(r), s), v * mix(1, sat(g), s), v * mix(1, sat(b), s)); }
static inline v3 pal(float t, v3 a, v3 b, v3 c, v3 d) { return V(a.x + b.x * cosf(TAU * (c.x * t + d.x)), a.y + b.y * cosf(TAU * (c.y * t + d.y)), a.z + b.z * cosf(TAU * (c.z * t + d.z))); }
static inline uint32_t hu(uint32_t x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
static inline uint32_t h3(int x, int y, int z) { return hu((uint32_t)x * 73856093u ^ hu((uint32_t)y * 19349663u ^ hu((uint32_t)z * 83492791u))); }
static inline float hf(uint32_t h) { return (h & 0xffffff) / 16777216.f; }
// smooth value noise, 0..1
static inline float vn(v3 p) {
  int xi = (int)floorf(p.x), yi = (int)floorf(p.y), zi = (int)floorf(p.z); float fx = p.x - xi, fy = p.y - yi, fz = p.z - zi;
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10); fz = fz * fz * fz * (fz * (fz * 6 - 15) + 10); float r[2];
  for (int k = 0; k < 2; k++) { float a = mix(hf(h3(xi, yi, zi + k)), hf(h3(xi + 1, yi, zi + k)), fx), b = mix(hf(h3(xi, yi + 1, zi + k)), hf(h3(xi + 1, yi + 1, zi + k)), fx); r[k] = mix(a, b, fy); }
  return mix(r[0], r[1], fz);
}
static inline v3 turnp(v3 p) { return V(1.6f * p.y + 1.2f * p.z, -1.6f * p.x + .72f * p.y - .96f * p.z, -1.2f * p.x - .96f * p.y + 1.28f * p.z); }
static inline float fbm(v3 p, int o) { float a = .5f, s = 0, n = 0; for (int i = 0; i < o; i++) { s += a * vn(p); n += a; a *= .5f; p = add(turnp(p), V(3.1f, 1.7f, 5.3f)); } return s / n; }
// ridged: bright threads, like the filaments of a nebula
static inline float ridge(v3 p, int o) { float a = .5f, s = 0, n = 0, w = 1; for (int i = 0; i < o; i++) { float r = 1 - fabsf(2 * vn(p) - 1); r *= r; s += a * r * w; n += a; w = sat(r * 1.6f); a *= .55f; p = add(turnp(p), V(1.3f, 4.1f, 2.7f)); } return s / n; }
// stars on the sky in a direction; size about one pixel wide (pxw = the angle one pixel covers)
static v3 stars(v3 d, float dens, float pxw, float bright) {
  v3 out = V(0, 0, 0);
  for (int L = 0; L < 3; L++) {
    float S = dens * (1 + L * .9f); v3 p = sc(d, S); int xi = (int)floorf(p.x), yi = (int)floorf(p.y), zi = (int)floorf(p.z);
    for (int dx = -1; dx <= 1; dx++) for (int dy = -1; dy <= 1; dy++) for (int dz = -1; dz <= 1; dz++) {
      uint32_t h = h3(xi + dx + L * 91, yi + dy, zi + dz); if ((h & 1023) > 330) continue;
      v3 c = V(xi + dx + hf(hu(h + 1)), yi + dy + hf(hu(h + 2)), zi + dz + hf(hu(h + 3))); float lc = len(c); if (fabsf(lc - S) > .5f) continue; c = sc(c, 1 / lc);
      float m = hf(hu(h + 4)); m = m * m * m * m * m * 3.2f + .05f; float r = pxw * (.62f + m * .55f), q = len(sub(d, c)) / r; if (q > 7) continue;
      float g = expf(-q * q) + (m > 1 ? .05f * m / (1 + q * q * 2) : 0); float tc = hf(hu(h + 5));
      v3 col = tc < .25f ? V(.62f, .76f, 1.25f) : tc < .55f ? V(1, 1, 1) : tc < .8f ? V(1.15f, .95f, .75f) : V(1.25f, .72f, .62f); out = mad(out, col, g * m * bright);
    }
  }
  return out;
}
typedef struct { v3 ro, f, r, u; float z; } cam;
static cam look(v3 ro, v3 at, float roll, float z) { cam c; c.ro = ro; c.f = norm(sub(at, ro)); v3 up = V(sinf(roll), cosf(roll), 0); c.r = norm(cross(c.f, up)); c.u = cross(c.r, c.f); c.z = z; return c; }
static inline v3 ray(const cam *c, float x, float y) { return norm(add(add(sc(c->r, x), sc(c->u, y)), sc(c->f, c->z))); }
// two copies of a flowing pattern, half a loop apart, faded into each other: the flow never ends and the loop has no seam
#define FLOW(t, ph, w) float ph[2] = { frac(t), frac((t) + .5f) }, w[2]; w[0] = 1 - fabsf(2 * ph[0] - 1); w[1] = 1 - w[0];

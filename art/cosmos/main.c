// cosmos: renders the cosmic cosmetics. ./cosmos <scene> <kind> <width> <height> <frames> <aa> <out.rgba> [from] [to]
// kind: p picture (portal with things breaking out of it), g profile background, n nameplate, b avatar frame, s sprite (clear background)
#include "kit.h"
typedef px (*scene)(float x, float y, float t, char kind, float pxw);
#include "scenes.h"
static struct { const char *n; scene f; float bloom, expo; } S[] = SCENES;
static int W, H, AA; static scene SC; static char K; static float T; static v3 *buf; static float *al; static int next; static pthread_mutex_t mu = PTHREAD_MUTEX_INITIALIZER;
static void *work(void *_) { for (;;) { pthread_mutex_lock(&mu); int y = next++; pthread_mutex_unlock(&mu); if (y >= H) return 0;
    for (int x = 0; x < W; x++) { v3 c = V(0, 0, 0); float a = 0; for (int j = 0; j < AA; j++) for (int i = 0; i < AA; i++) { float u = (x + (i + .5f) / AA - W * .5f) / (H * .5f), v = -(y + (j + .5f) / AA - H * .5f) / (H * .5f); px p = SC(u, v, T, K, 2.f / H);
          float m = fmaxf(p.c.x, fmaxf(p.c.y, p.c.z)); if (!(m >= 0)) { p.c = V(0, 0, 0); m = 0; } if (m > 12) p.c = sc(p.c, 12 / m); c = add(c, p.c); a += p.a; } // one very bright sample can't turn into a square
      float n = 1.f / (AA * AA); buf[y * W + x] = sc(c, n); al[y * W + x] = a * n; } } }
static void blur(v3 *s, int w, int h, float sg) { int R = (int)(sg * 2.6f) + 1; float k[256], n = 0; for (int i = 0; i <= R; i++) { k[i] = expf(-.5f * i * i / (sg * sg)); n += i ? 2 * k[i] : k[i]; } for (int i = 0; i <= R; i++) k[i] /= n; v3 *t = malloc(sizeof(v3) * w * h);
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { v3 c = V(0, 0, 0); for (int i = -R; i <= R; i++) { int q = x + i; if (q < 0 || q >= w) continue; c = mad(c, s[y * w + q], k[abs(i)]); } t[y * w + x] = c; }
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { v3 c = V(0, 0, 0); for (int i = -R; i <= R; i++) { int q = y + i; if (q < 0 || q >= h) continue; c = mad(c, t[q * w + x], k[abs(i)]); } s[y * w + x] = c; } free(t); }
static inline float aces(float x) { x = fmaxf(0, x); return sat((x * (2.51f * x + .03f)) / (x * (2.43f * x + .59f) + .14f)); }
int main(int n, char **v) {
  if (n < 8) return 1; int si = -1; for (int i = 0; S[i].n; i++) if (!strcmp(S[i].n, v[1])) si = i; if (si < 0) return 2; SC = S[si].f; K = v[2][0]; W = atoi(v[3]); H = atoi(v[4]); int F = atoi(v[5]); AA = atoi(v[6]);
  int from = n > 8 ? atoi(v[8]) : 0, to = n > 9 ? atoi(v[9]) : F; buf = malloc(sizeof(v3) * W * H); al = malloc(4 * W * H); FILE *o = fopen(v[7], "wb"); uint8_t *row = malloc(4 * W);
  for (int f = from; f < to; f++) { T = (float)f / F; next = 0; pthread_t th[2]; for (int i = 0; i < 2; i++) pthread_create(th + i, 0, work, 0); for (int i = 0; i < 2; i++) pthread_join(th[i], 0);
    v3 *g[4]; int gw[4], gh[4]; v3 *sr = buf; int sw = W, sh = H; // the glow: light spilling out of the bright parts, in four sizes
    for (int l = 0; l < 4; l++) { int w = (sw + 1) / 2, h = (sh + 1) / 2; v3 *d = malloc(sizeof(v3) * w * h); for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { v3 c = V(0, 0, 0); int m = 0; for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { int a = 2 * x + i, b = 2 * y + j; if (a < sw && b < sh) { v3 q = sr[b * sw + a]; if (!l) { float mx = fmaxf(q.x, fmaxf(q.y, q.z)); q = sc(q, sat((mx - .7f) / (mx + .001f) * 1.3f)); } c = add(c, q); m++; } } d[y * w + x] = sc(c, 1.f / m); }
      blur(d, w, h, l == 0 ? 1.4f : 2.2f); g[l] = d; gw[l] = w; gh[l] = h; sr = d; sw = w; sh = h; }
    float B = S[si].bloom, E = S[si].expo, wl[4] = { .34f, .28f, .24f, .30f };
    for (int y = 0; y < H; y++) { for (int x = 0; x < W; x++) { v3 c = buf[y * W + x], b = V(0, 0, 0);
        for (int l = 0; l < 4; l++) { float fx = (x + .5f) / (2 << l) - .5f, fy = (y + .5f) / (2 << l) - .5f; int xi = (int)floorf(fx), yi = (int)floorf(fy); float ax = fx - xi, ay = fy - yi; v3 s = V(0, 0, 0); for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { int a = xi + i, q = yi + j; a = a < 0 ? 0 : a >= gw[l] ? gw[l] - 1 : a; q = q < 0 ? 0 : q >= gh[l] ? gh[l] - 1 : q; s = mad(s, g[l][q * gw[l] + a], (i ? ax : 1 - ax) * (j ? ay : 1 - ay)); } b = mad(b, s, wl[l]); }
        c = sc(mad(c, b, B), E); float a = al[y * W + x], r[3] = { aces(c.x), aces(c.y), aces(c.z) };
        for (int i = 0; i < 3; i++) r[i] = powf(r[i], 1 / 2.2f);
        if (K == 'g' || K == 'n') a = 1; else { float m = fmaxf(r[0], fmaxf(r[1], r[2])); a = fmaxf(a, m); if (al[y * W + x] >= .999f) a = 1; else { float a0 = a; a = sat((a - .085f) / .915f); a *= sat(a * 5 + .35f); if (a0 > 1e-4f) for (int i = 0; i < 3; i++) r[i] *= a / a0; } // the faintest glow is cut off, or a whole square would shimmer round the picture // a clear background: the light itself is the picture's opacity
          float ed = 1; if (K != 's' || 1) { float ex = fminf(x, W - 1 - x) / (.045f * W), ey = fminf(y, H - 1 - y) / (.045f * H); ed = ss(0, 1, fminf(ex, ey)); } a *= ed; float k = a > 1e-3f ? 1 : 0; float lift = a > 1e-3f ? fminf(1 / a, 1 / fmaxf(m, 1e-3f)) : 0; if (al[y * W + x] >= .999f) lift = 1; for (int i = 0; i < 3; i++) r[i] = sat(r[i] * fmaxf(lift, k)); }
        float dn = (hf(h3(x, y, 7)) - .5f) / 255.f; for (int i = 0; i < 3; i++) row[4 * x + i] = (uint8_t)(sat(r[i] + dn) * 255 + .5f); row[4 * x + 3] = (uint8_t)(sat(a) * 255 + .5f); } fwrite(row, 4, W, o); }
    for (int l = 0; l < 4; l++) free(g[l]); fprintf(stderr, "."); }
  fclose(o); return 0; }

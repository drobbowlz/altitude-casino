// Pai Gow Poker (face up): the Fortune side bet counted over all 154,143,080 seven-card hands of the 53-card deck, and the main game plus the
// Ace High side bet dealt millions of times with the same house way as src/engine.js (pgHouse) and the coach's best set.
//   gcc -O3 -march=native -o /tmp/paigow test/paigow.c && /tmp/paigow count && /tmp/paigow sim 200000000 7
//   /tmp/paigow check < deals.txt   prints house set, best result for each line of 14 cards (test/paigow.js compares them with the engine)
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#define JK 52
typedef struct { int cat, k[5], s; } R;
static int PA[21], PB[21];
static int straight(int m) { for (int h = 12; h >= 4; h--) if (((m >> (h - 4)) & 31) == 31) return h; return (m & 0x100f) == 0x100f ? 3 : -1; }
static inline int pack(int cat, const int *k, int n) { int v = cat; for (int i = 0; i < 5; i++) v = v * 13 + (i < n ? k[i] : 0); return v; }
static inline void up(R *b, int cat, const int *k, int n) { int s = pack(cat, k, n); if (s > b->s) { b->s = s; b->cat = cat; for (int i = 0; i < 5; i++) b->k[i] = i < n ? k[i] : 0; } }
static R five(const int *c) {
  R b; b.s = -1; int J = 0, m = 0, su = -1, fl = 1, cnt[13] = {0}; for (int i = 0; i < 5; i++) { if (c[i] == JK) { J = 1; continue; } int r = c[i] % 13, q = c[i] / 13; cnt[r]++; m |= 1 << r; if (su < 0) su = q; else if (q != su) fl = 0; }
  int uniq = __builtin_popcount(m), non = J ? 4 : 5, st = -1; if (uniq == non) { if (!J) st = straight(m); else for (int r = 12; r >= 0; r--) if (!((m >> r) & 1)) { int t = straight(m | 1 << r); if (t > st) st = t; } }
  if (st >= 0 && fl) up(&b, st == 12 ? 9 : 8, &st, 1); int A = 12; if (J && cnt[12] == 4) up(&b, 10, &A, 1);
  if (fl && uniq == non) { int k[5], n = 0, mm = m; if (J) { int q = 12; while ((mm >> q) & 1) q--; mm |= 1 << q; } for (int r = 12; r >= 0; r--) if ((mm >> r) & 1) k[n++] = r; up(&b, 5, k, n); }
  if (st >= 0) up(&b, 4, &st, 1); if (J) cnt[12]++; int g[5], n = 0; for (int q = 5; q > 0; q--) for (int r = 12; r >= 0; r--) if (cnt[r] == q) g[n++] = r; int top = cnt[g[0]], nx = n > 1 ? cnt[g[1]] : 0;
  if (top < 5) up(&b, top == 4 ? 7 : top == 3 ? (nx == 2 ? 6 : 3) : top == 2 ? (nx == 2 ? 2 : 1) : 0, g, n); return b;
}
static inline R two(int a, int b) { int x = a == JK ? 12 : a % 13, y = b == JK ? 12 : b % 13; if (x < y) { int t = x; x = y; y = t; } R r; int k[2] = {x, y}; r.cat = x == y; r.k[0] = x; r.k[1] = y; r.s = x == y ? pack(1, k, 1) : pack(0, k, 2); return r; }
typedef struct { R H[21], L[21]; int ok[21]; } S;
static void sets(const int *c, S *s) { for (int i = 0; i < 21; i++) { int h[5], n = 0; for (int k = 0; k < 7; k++) if (k != PA[i] && k != PB[i]) h[n++] = c[k]; s->H[i] = five(h); s->L[i] = two(c[PA[i]], c[PB[i]]); s->ok[i] = s->H[i].s >= s->L[i].s; } }
// pick the best legal set that passes a test: low hand first, then high (or the other way round)
#define PICK(cond, hf) ({ int b_ = -1; for (int i = 0; i < 21; i++) { if (!s->ok[i]) continue; const R *H = &s->H[i], *L = &s->L[i]; (void)H; (void)L; if (!(cond)) continue; if (b_ < 0) { b_ = i; continue; } int hd = H->s - s->H[b_].s, ld = L->s - s->L[b_].s; if ((hf) ? (hd > 0 || (hd == 0 && ld > 0)) : (ld > 0 || (ld == 0 && hd > 0))) b_ = i; } b_; })
#define LOWP(r) (L->cat == 1 && L->k[0] == (r))
static int house(const int *c, const S *s) {
  int cnt[13] = {0}; for (int i = 0; i < 7; i++) cnt[c[i] == JK ? 12 : c[i] % 13]++; int P[3], np = 0, T[2], nt = 0, Q[1], nq = 0, r; for (int q = 12; q >= 0; q--) { if (cnt[q] == 2) P[np++] = q; if (cnt[q] == 3) T[nt++] = q; if (cnt[q] == 4) Q[nq++] = q; }
  int bl = PICK(H->cat >= 4 && H->cat != 6 && H->cat != 7, 0);
  if (cnt[12] == 5) { int q = cnt[11] == 2 ? 11 : 12; r = PICK(LOWP(q), 0); return r >= 0 ? r : PICK(1, 1); }
  if (nq) { int q = Q[0], pr = np ? P[0] : nt ? T[0] : -1; if (pr >= 0) r = PICK(LOWP(pr), 0); else if (q <= 4) r = PICK(H->cat == 7, 0); else if (q <= 8) r = cnt[12] ? PICK(H->cat == 7, 0) : PICK(LOWP(q), 0); else r = PICK(LOWP(q), 0); if (r >= 0) return r; }
  if (nt == 2) { r = PICK(LOWP(T[0]), 0); if (r >= 0) return r; } if (nt && np) { r = PICK(LOWP(P[0]) && H->cat == 6, 0); if (r < 0) r = PICK(LOWP(P[0]), 0); if (r >= 0) return r; }
  if (np == 3) { r = PICK(LOWP(P[0]), 0); if (r >= 0) return r; }
  if (np == 2) { int p = P[0], q = P[1], hs = 0; for (int i = 0; i < 7; i++) { int x = c[i] == JK ? 12 : c[i] % 13; if (x != p && x != q && x > hs) hs = x; } int split = p == 12 || (p >= 9 && q >= 4) || (p >= 9 && hs < 12) || (p >= 5 && hs < 12) || (p < 5 && hs < 11); if (bl >= 0 && s->L[bl].cat == 1) return bl; if (split) { r = PICK(LOWP(q), 0); if (r >= 0) return r; } if (bl >= 0) return bl; r = PICK(H->cat == 2, 0); if (r >= 0) return r; }
  if (bl >= 0) return bl; if (nt) { r = T[0] == 12 ? PICK(H->cat == 1 && H->k[0] == 12 && L->k[0] == 12, 0) : PICK(H->cat == 3, 0); if (r >= 0) return r; }
  if (np == 1) { r = PICK(H->cat == 1, 0); if (r >= 0) return r; } return PICK(1, 0);
}
static uint64_t X; static inline uint64_t rn(void) { X ^= X << 13; X ^= X >> 7; X ^= X << 17; return X; }
static int cmp(const S *p, int i, const S *d, int j) { int a = p->H[i].s > d->H[j].s ? 1 : -1, b = p->L[i].s > d->L[j].s ? 1 : -1; return a + b > 0 ? 1 : a + b < 0 ? -1 : 0; }
static int run7(int x, int need) { for (int lo = -1; lo <= 6; lo++) { int n = 0; for (int k = 0; k < 7; k++) { int r = lo + k; if ((x >> (r < 0 ? 12 : r)) & 1) n++; } if (n >= need) return 1; } return 0; }
static signed char ST[8192], SJ[8192], R7[8192], R6[8192]; static unsigned char PC[8192];
static void tables(void) { for (int m = 0; m < 8192; m++) { ST[m] = straight(m); int t = ST[m]; for (int r = 0; r < 13; r++) if (!((m >> r) & 1)) { int q = straight(m | 1 << r); if (q > t) t = q; } SJ[m] = t; R7[m] = run7(m, 7); R6[m] = run7(m, 6); PC[m] = __builtin_popcount(m); } }
enum { SF7, RKQ, SF7J, FIVE, ROYAL, SF, QUADS, FULL, FLUSH, TRIPS, STR, NONE };
static int fortune(const int *sm, int J) { // sm = ranks held in each suit
  if (!J) { for (int a = 0; a < 4; a++) if (R7[sm[a]]) return SF7; } for (int a = 0; a < 4; a++) if (J ? PC[sm[a] & 0x1f00] >= 4 : (sm[a] & 0x1f00) == 0x1f00) for (int b = 0; b < 4; b++) if (b != a && (sm[b] & 0xc00) == 0xc00) return RKQ;
  if (J) { for (int a = 0; a < 4; a++) if (PC[sm[a]] == 6 && R6[sm[a]]) return SF7J; if (sm[0] & sm[1] & sm[2] & sm[3] & 0x1000) return FIVE; }
  int t = -1, fl = 0; for (int a = 0; a < 4; a++) { int q = J ? SJ[sm[a]] : ST[sm[a]]; if (q > t) t = q; if (PC[sm[a]] + J >= 5) fl = 1; } if (t == 12) return ROYAL; if (t >= 0) return SF;
  int m = sm[0] | sm[1] | sm[2] | sm[3], cnt[13], top = 0, n3 = 0, n2 = 0; for (int r = 0; r < 13; r++) { cnt[r] = ((sm[0] >> r) & 1) + ((sm[1] >> r) & 1) + ((sm[2] >> r) & 1) + ((sm[3] >> r) & 1) + (r == 12 && J); if (cnt[r] > top) top = cnt[r]; if (cnt[r] >= 3) n3++; if (cnt[r] >= 2) n2++; }
  if (top >= 4) return QUADS; if (n3 && n2 > 1) return FULL; if (fl) return FLUSH; if ((J ? SJ[m] : ST[m]) >= 0 && !n3) return STR; if (n3) return TRIPS; return NONE;
}
int main(int ac, char **av) {
  int n = 0; for (int a = 0; a < 7; a++) for (int b = a + 1; b < 7; b++) { PA[n] = a; PB[n++] = b; } tables(); const char *md = ac > 1 ? av[1] : "count";
  if (!strcmp(md, "count")) { // note: three of a kind pays more than a straight, so a hand holding both counts as trips
    long long N[12] = {0}, tot = 0; const int pay[12] = {8000, 2000, 1000, 400, 150, 50, 25, 5, 4, 3, 2, -1}; const char *nm[12] = {"sf7", "royalkq", "sf7j", "five", "royal", "sf", "quads", "full", "flush", "trips", "straight", "none"}; int sm[4] = {0}, i[7];
#define ADD(c) sm[(c) / 13] ^= 1 << ((c) % 13)
    for (i[0] = 0; i[0] < 52; i[0]++) { ADD(i[0]); for (i[1] = i[0] + 1; i[1] < 52; i[1]++) { ADD(i[1]); for (i[2] = i[1] + 1; i[2] < 52; i[2]++) { ADD(i[2]); for (i[3] = i[2] + 1; i[3] < 52; i[3]++) { ADD(i[3]); for (i[4] = i[3] + 1; i[4] < 52; i[4]++) { ADD(i[4]); for (i[5] = i[4] + 1; i[5] < 52; i[5]++) { ADD(i[5]); N[fortune(sm, 1)]++; tot++; for (i[6] = i[5] + 1; i[6] < 52; i[6]++) { ADD(i[6]); N[fortune(sm, 0)]++; tot++; ADD(i[6]); } ADD(i[5]); } ADD(i[4]); } ADD(i[3]); } ADD(i[2]); } ADD(i[1]); } ADD(i[0]); }
    double e = 0; for (int k = 0; k < 12; k++) { e += (double)N[k] * pay[k]; printf("%-9s %11lld\n", nm[k], N[k]); } printf("hands %lld  Fortune house edge %.4f%%\n", tot, -e / tot * 100); return 0; }
  if (!strcmp(md, "check")) { int c[14]; for (;;) { for (int k = 0; k < 14; k++) if (scanf("%d", &c[k]) != 1) return 0; S p, d; sets(c, &d); sets(c + 7, &p); int h = house(c, &d), hp = house(c + 7, &p), v = cmp(&p, hp, &d, h); for (int i = 0; i < 21; i++) if (p.ok[i]) { int q = cmp(&p, i, &d, h); if (q > v) v = q; } int sm[4] = {0}, J = 0; for (int k = 7; k < 14; k++) if (c[k] == JK) J = 1; else ADD(c[k]); printf("%d %d %d %d\n", h, hp, v, fortune(sm, J)); } }
  long long T = ac > 2 ? atoll(av[2]) : 20000000, w = 0, l = 0, hw = 0, hl = 0, ah = 0, aj = 0, ab = 0; X = (ac > 3 ? strtoull(av[3], 0, 10) : 1) * 0x9E3779B97F4A7C15ULL + 88172645463325252ULL; int d[53]; for (int i = 0; i < 53; i++) d[i] = i;
  for (long long t = 0; t < T; t++) { for (int i = 0; i < 14; i++) { int j = i + (int)(((rn() >> 32) * (uint64_t)(53 - i)) >> 32), q = d[i]; d[i] = d[j]; d[j] = q; } S D, P; sets(d, &D); int h = house(d, &D), hp; sets(d + 7, &P); hp = house(d + 7, &P);
    if (D.H[h].cat == 0 && D.H[h].k[0] == 12) { ah++; if (P.H[hp].cat == 0 && P.H[hp].k[0] == 12) ab++; else for (int i = 0; i < 7; i++) if (d[i] == JK) { aj++; break; } continue; }
    int v = cmp(&P, hp, &D, h); if (v > 0) hw++; else if (v < 0) hl++; for (int i = 0; v < 1 && i < 21; i++) if (P.ok[i]) { int q = cmp(&P, i, &D, h); if (q > v) v = q; } if (v > 0) w++; else if (v < 0) l++; }
  double N = T; printf("deals %lld  win %.3f%%  push %.3f%%  lose %.3f%%\nhouse edge with the coach %.4f%%  (setting every hand the house way %.4f%%)\n", T, w / N * 100, (N - w - l) / N * 100, l / N * 100, (l - w) / N * 100, (hl - hw) / N * 100);
  printf("dealer ace high %.4f%%, of those with yours too %.4f%%, with the joker %.4f%%; Ace High side bet edge %.4f%%\n", ah / N * 100, ab / N * 100, aj / N * 100, -((ab * 40.0 + aj * 15.0 + (ah - ab - aj) * 5.0) - (N - ah)) / N * 100); return 0;
}

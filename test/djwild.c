/* The Two-Way Bad Beat of Deuces & Joker Wild, counted exactly: every pair of hands (player and dealer, no shared card) with three of a kind or
   better on both sides and no tie. The hands and their scores come from the game's own rules (node test/djwild.js writes them to a file).
   gcc -O3 -march=native -o /tmp/djw test/djwild.c && /tmp/djw hands.bin 9 100 300 400 500 500 500 500   (about half a minute; test/djwild.js runs it) */
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
int main(int c, char **v) {
  FILE *f = fopen(v[1], "rb"); fseek(f, 0, SEEK_END); long n = ftell(f) / 56; rewind(f); double *d = malloc(n * 56); if (fread(d, 56, n, f) != (size_t)n) return 1;
  uint64_t *m = malloc(n * 8); int32_t *s = malloc(n * 4); int *cat = malloc(n * 4), *w = malloc(n * 4); int perm[24][4], np = 0;
  for (int a = 0; a < 4; a++) for (int b = 0; b < 4; b++) for (int e = 0; e < 4; e++) for (int g = 0; g < 4; g++) if (a != b && a != e && a != g && b != e && b != g && e != g) { int q[4] = {a, b, e, g}; for (int i = 0; i < 4; i++) perm[np][i] = q[i]; np++; }
  for (long i = 0; i < n; i++) { m[i] = 0; for (int k = 0; k < 5; k++) m[i] |= 1ULL << (int)d[i * 7 + k]; cat[i] = (int)d[i * 7 + 5]; }
  /* scores to small whole numbers that keep their order: hash-free, the score is under 12 * 14^5 */
  for (long i = 0; i < n; i++) s[i] = (int32_t)d[i * 7 + 6];
  /* one hand stands for all that differ only by a swap of suits: weight = how many there are */
  long reps = 0; long *rep = malloc(n * sizeof(long));
  for (long i = 0; i < n; i++) { uint64_t lo = m[i]; int same = 0; for (int p = 0; p < 24; p++) { uint64_t q = 0; for (int k = 0; k < 5; k++) { int x = (int)d[i * 7 + k]; q |= 1ULL << (x == 52 ? 52 : x % 13 + 13 * perm[p][x / 13]); } if (q < lo) lo = q; if (q == m[i]) same++; } if (lo == m[i]) { w[reps] = 24 / same; rep[reps++] = i; } }
  double cnt[12] = {0}, ties = 0; for (long r = 0; r < reps; r++) { long i = rep[r]; uint64_t a = m[i]; int32_t t = s[i]; long c2[12] = {0}, win = 0, tie = 0;
    /* the player loses: pays by the player's hand; the player wins: counted from the other side by symmetry */
    for (long j = 0; j < n; j++) { int ok = (m[j] & a) == 0; win += ok & (s[j] > t); tie += ok & (s[j] == t); } c2[cat[i]] = win; cnt[cat[i]] += 2.0 * w[r] * c2[cat[i]]; ties += (double)w[r] * tie; }
  /* the pays for three of a kind ... royal flush come from the game */
  double all = 2869685.0 * 1712304.0, pays[12] = {0}, back = 0, hit = 0; const char *nm[12] = {"", "", "", "Three of a kind", "Straight", "Flush", "Full house", "Four of a kind", "Straight flush", "Five of a kind", "Royal flush", "Five wilds"};
  for (int k = 3; k < 11; k++) pays[k] = atof(v[k - 1]);
  for (int k = 3; k < 12; k++) { printf("%-16s 1 in %.1f\n", nm[k], cnt[k] ? all / cnt[k] : 0); back += cnt[k] / all * (pays[k] + 1); hit += cnt[k]; }
  printf("wins 1 in %.2f, ties 1 in %.0f, house edge %.3f%% (%ld hands stand for %ld)\n", all / hit, all / ties, (1 - back) * 100, reps, n); return 0; }

/* Cross-check for unit "math-narrowing": the 18 functions give the same
 * results as another C library's (glibc, whose functions are correctly
 * rounded too) on every combination of special arguments and on 4 000 random
 * and 4 000 hard cases per function. A hard case has an exact result next to
 * a midpoint of the result type, where rounding twice goes wrong.
 *
 * long double is binary128 here and the 80-bit x87 format on x86-64, so the
 * long double arguments are built exactly in both: at most 64 significant
 * bits, and no subnormals (the two formats' subnormal ranges differ).
 * Results are printed as their encodings, since C libraries print subnormals
 * differently with %a, and NaNs as "nan", since C leaves their sign and
 * payload open. SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static void show_f(float r) {
  uint32_t bits;
  memcpy(&bits, &r, sizeof bits);
  if (isnan(r)) printf(" nan");
  else printf(" %08x", (unsigned)bits);
}
static void show_d(double r) {
  uint64_t bits;
  memcpy(&bits, &r, sizeof bits);
  if (isnan(r)) printf(" nan");
  else printf(" %016llx", (unsigned long long)bits);
}

/* All 18 functions on one set of arguments; x, y and z for the double forms
 * are the long double ones rounded to double. */
static void all(long double x, long double y, long double z) {
  double a = (double)x, b = (double)y, c = (double)z;
  show_f(fadd(a, b));
  show_f(fsub(a, b));
  show_f(fmul(a, b));
  show_f(fdiv(a, b));
  show_f(ffma(a, b, c));
  show_f(fsqrt(a));
  show_f(faddl(x, y));
  show_f(fsubl(x, y));
  show_f(fmull(x, y));
  show_f(fdivl(x, y));
  show_f(ffmal(x, y, z));
  show_f(fsqrtl(x));
  show_d(daddl(x, y));
  show_d(dsubl(x, y));
  show_d(dmull(x, y));
  show_d(ddivl(x, y));
  show_d(dfmal(x, y, z));
  show_d(dsqrtl(x));
  printf("\n");
}

static uint64_t state = 0x243F6A8885A308D3u;
static uint64_t next(void) {
  state ^= state << 13;
  state ^= state >> 7;
  state ^= state << 17;
  return state;
}
static int between(int low, int high) { return low + (int)(next() % (uint64_t)(high - low + 1)); }

/* A random value with 64 significant bits (exact in both formats), a random
 * sign and an exponent in [low, high]. */
static long double random_value(int low, int high) {
  long double m = ldexpl((long double)(next() | 1ull << 63), -63);
  m = ldexpl(m, between(low, high));
  return next() & 1 ? -m : m;
}

int main(void) {
  const long double special[] = {0.0L, -0.0L, 1, -1, 2, 0.5L, INFINITY, -INFINITY, NAN,
                                 FLT_TRUE_MIN, FLT_MAX, 0x1.ffffffp+127L, DBL_TRUE_MIN, DBL_MAX,
                                 0x1.fffffffffffff8p+1023L, 0x1p-16000L, 0x1p+16000L};
  const int n = sizeof special / sizeof special[0];
  for (int i = 0; i < n; i++)
    for (int j = 0; j < n; j++) {
      printf("special %d %d:", i, j);
      all(special[i], special[j], special[(i + j) % n]);
    }
  for (int k = 0; k < 4000; k++) {
    printf("random %d:", k);
    long double x = random_value(-1100, 1100), y = random_value(-1100, 1100);
    if (k % 2) y = random_value(-60, 60);
    all(x, y, random_value(-1100, 1100));
  }
  /* Hard cases: m is a midpoint of the result type (25 or 54 significant
   * bits), d a power of two far below the last place of the arguments'
   * types, and each line's exact results lie just beside m: m + d, m - d,
   * m * (1 + 2^-k) + d * m, the square root of m * m... with every sign. */
  for (int k = 0; k < 4000; k++) {
    long double mf = ldexpl((long double)((next() >> 40) | 1u << 24 | 1), between(-140, 120) - 24);
    long double md = ldexpl((long double)((next() >> 11) | 1ull << 53 | 1), between(-1060, 1000) - 53);
    long double m = (k % 2 ? mf : md) * (k % 8 < 4 ? 1 : -1);
    long double d = ldexpl(1, ilogbl(m) - between(65, 100)) * (k % 4 < 2 ? 1 : -1);
    long double near_one = 1 + ldexpl(k % 4 < 2 ? 1 : -1, -between(30, 63));
    if (k % 16 >= 8) near_one = -near_one;
    printf("hard %d:", k);
    switch (k % 3) {
    case 0: all(m, d, d); break;
    case 1: all(d, m, m); break;
    /* mf * mf has 50 bits: exact in both formats. */
    default: all(k % 2 ? m * m : m, near_one, d * m); break;
    }
  }
  return 0;
}

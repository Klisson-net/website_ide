/* Cross-check for unit "math-iseqsig": iseqsig gives the same results as
 * another C library's for every pair of special values and for random pairs,
 * in all nine pairs of real floating types. A third of the random pairs are
 * a value and the same value converted to the other type, and a third that
 * converted value and its conversion back, so that both results occur often.
 *
 * long double is binary128 here and the x87 80-bit format on most native
 * targets, so its values are the ones both formats hold exactly: at most 64
 * significant bits, and exponents that both formats share. errno is not
 * printed: a NaN argument is a domain error, which sets errno only where
 * math_errhandling has MATH_ERRNO, and the two C libraries differ there.
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#define COUNT 19
static float values_f[COUNT] = {
    0, -0.0f, 0x1p-149f, 0x1.fffffcp-127f, 0x1p-126f, 0.1f, 0.5f, 1, 0x1.000002p0f, -1,
    FLT_MAX, -FLT_MAX, 0x1p-60f, 0x1p60f, INFINITY, -INFINITY, NAN, -NAN,
    0, /* replaced by a signaling NaN in main */
};
static double values_d[COUNT] = {
    0, -0.0, 0x1p-1074, 0x0.fffffffffffffp-1022, 0x1p-1022, 0.1, 0.5, 1, 0x1.0000000000001p0, -1,
    DBL_MAX, -DBL_MAX, FLT_MAX, 0x1p-149, INFINITY, -INFINITY, NAN, -NAN,
    0, /* replaced by a signaling NaN in main */
};
/* Values that the x87 format and binary128 both hold: x87's 0.1L, its
 * smallest subnormal and its largest value among them. */
static long double values_l[COUNT] = {
    0, -0.0L, 0x1p-16445L, 0x1p-16383L, 0x1p-16382L, 0x1.999999999999999ap-4L, 0.5L, 1,
    0x1.0000000000000002p0L, -1, 0x1.fffffffffffffffep16383L, -0x1.fffffffffffffffep16383L,
    DBL_MAX, 0x1p-1074L, INFINITY, -INFINITY, NAN, -NAN,
    0, /* replaced by a signaling NaN in main */
};

static uint64_t state = 0x13198A2E03707344u;
static uint64_t next(void) {
  state ^= state << 13;
  state ^= state >> 7;
  state ^= state << 17;
  return state;
}
/* Any encoding, NaNs included. */
static float random_f(void) {
  uint32_t b = (uint32_t)next();
  float x;
  memcpy(&x, &b, sizeof x);
  return x;
}
static double random_d(void) {
  uint64_t b = next();
  double x;
  memcpy(&x, &b, sizeof x);
  return x;
}
/* 64, 53 or 24 significant bits, so that some values are also doubles or
 * floats, and exponents around float's range, double's range or most of
 * long double's (not its subnormals, where the x87 format has fewer bits);
 * now and then an infinity or a NaN. */
static long double random_l(void) {
  static const uint64_t keep[] = {~(uint64_t)0, ~(uint64_t)0 << 11, ~(uint64_t)0 << 40};
  static const int width[] = {300, 2300, 32000};
  uint64_t r = next(), m = next() | (uint64_t)1 << 63;
  if (r % 64 == 0) return r & 64 ? INFINITY : -INFINITY;
  if (r % 64 == 1) return NAN;
  int w = width[r / 64 % 3], exponent = (int)(r >> 32 & 0xffff) % w - w / 2;
  long double x = ldexpl((long double)(m & keep[r / 192 % 3]), exponent - 63);
  return r & (uint64_t)1 << 30 ? -x : x;
}

/* Types A and B: every value of A against every value of B, one line for
 * each value of A, then 6 144 random pairs, 64 results to a line: in turn
 * two random values, a random value of A and the same converted to B, and
 * that converted value with its conversion back to A. */
#define PAIR(A, B, TA, TB)                                                                         \
  static void pair_##A##B(void) {                                                                  \
    printf(#TA " and " #TB "\n");                                                                  \
    for (int i = 0; i < COUNT; i++) {                                                              \
      for (int j = 0; j < COUNT; j++) {                                                            \
        TA x = values_##A[i];                                                                      \
        TB y = values_##B[j];                                                                      \
        putchar('0' + iseqsig(x, y));                                                              \
      }                                                                                            \
      putchar('\n');                                                                               \
    }                                                                                              \
    for (int i = 0; i < 6144; i++) {                                                               \
      TA x = random_##A();                                                                         \
      TB y = i % 3 ? (TB)x : random_##B();                                                         \
      if (i % 3 == 2) x = (TA)y;                                                                   \
      putchar('0' + iseqsig(x, y));                                                                \
      if (i % 64 == 63) putchar('\n');                                                             \
    }                                                                                              \
  }
PAIR(f, f, float, float)
PAIR(f, d, float, double)
PAIR(f, l, float, long double)
PAIR(d, f, double, float)
PAIR(d, d, double, double)
PAIR(d, l, double, long double)
PAIR(l, f, long double, float)
PAIR(l, d, long double, double)
PAIR(l, l, long double, long double)

int main(void) {
  values_f[COUNT - 1] = __builtin_nansf("");
  values_d[COUNT - 1] = __builtin_nans("");
  values_l[COUNT - 1] = __builtin_nansl("");
  pair_ff();
  pair_fd();
  pair_fl();
  pair_df();
  pair_dd();
  pair_dl();
  pair_lf();
  pair_ld();
  pair_ll();
  return 0;
}

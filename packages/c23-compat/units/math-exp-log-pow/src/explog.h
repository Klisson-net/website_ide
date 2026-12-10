/* exp2m1, exp10m1, exp10, log2p1, log10p1 and logp1 for an argument of type T
 * (unit "math-exp-log-pow"). Each returns the result as a pair v and an
 * exponent s, the result being v 2^s, for the file that includes this to round
 * once to its result type: double and long double through P(scale), float
 * from the double pair through rounding to odd. kernel.h gives the method and
 * its error, at most 2^-80 relative for double and 2^-139 for long double,
 * so a result can be wrong only when the exact result is closer than that
 * to halfway between two values of the result type.
 *
 * Halfway cases. The exact result is never halfway between two values of
 * the result type, except at some integers, where it is computed exactly:
 *
 * - 2^x - 1 at x = p + 1 and x = -(p + 1), p the precision of the type
 *   (2^54 - 1 is halfway between two doubles): for an integer x, the
 *   kernel's reduced argument is 0, 2^x comes out exactly, and so does the
 *   pair 2^x + (-1).
 * - 10^x at x = 23 for double and x = 49 for long double (5^23 and 5^49 have
 *   one bit more than the type): 10^n = 5^n 2^n, with 5^n an exact integer
 *   for n up to 55, converted with one rounding.
 * - 10^x - 1 at x = 16 for double (10^16 - 1 is halfway), and next to the
 *   halfway 10^23 and 10^49, at a distance that the kernels' error could
 *   not resolve for 10^49: 5^n - 2^-n, from the exact pair for 5^n, for n
 *   up to 27 (double) or 55 (long double).
 *
 * The other results are irrational, or integers (log2p1 and log10p1 when 1 + x
 * is a power of 2 or 10), which no error below half a unit can round away.
 *
 * Tiny arguments. Below TINY, where the result is x times a constant to far
 * more than the precision of T, the product is computed 2^SCALE times larger,
 * where none of its partial products underflow, and scaled back with s.
 *
 * Domain and range. Results that overflow are infinite and those of log2p1,
 * log10p1 and logp1 for x < -1 are NaN, without errno or exception flags:
 * WebAssembly has no floating-point exceptions, and this C library's
 * math_errhandling is MATH_ERREXCEPT.
 * SPDX-License-Identifier: MIT-0 */
#include "kernel.h"

#if T_IS_LONG_DOUBLE
#define TINY 0x1p-16154L
#define SCALE 342
#define MANT_DIG LDBL_MANT_DIG
#define MAX_EXP LDBL_MAX_EXP
#define MIN_EXP LDBL_MIN_EXP
#define EXACT_FIVES 55
#else
#define TINY 0x1p-914
#define SCALE 162
#define MANT_DIG DBL_MANT_DIG
#define MAX_EXP DBL_MAX_EXP
#define MIN_EXP DBL_MIN_EXP
#define EXACT_FIVES 27
#endif

/* x c for |x| < TINY and a constant pair c, as v 2^s. */
static inline PAIR P(tiny)(T x, PAIR c, int *s) {
  *s = -SCALE;
  return P(mul)((PAIR){KERNEL_LDEXP(x, SCALE), 0}, c);
}

/* 10^n = 5^n 2^n for an integer 0 <= n <= 55, as a pair v times 2^*s: v.hi
 * is 5^n, an exact 128-bit integer, rounded once to T. v.lo is the rest,
 * exact for n <= EXACT_FIVES, and otherwise below 2^75 and converted to T
 * with its sign, which is all that rounding v to T or to odd needs. */
static inline PAIR P(power_of_10)(int n, int *s) {
  unsigned __int128 five = 1;
  for (int k = n; k > 0; k--) five *= 5;
  T hi = (T)five;
  *s = n;
  return (PAIR){hi, (T)(__int128)(five - (unsigned __int128)hi)};
}

/* 2^t - 1 for a pair t: -1 when 2^t is below 2^-(p+3), where 2^t - 1 rounds
 * to -1 in T and in float, infinite when 2^t is above 2^(MAX_EXP+1). This
 * also keeps t within the range of the kernel, and covers t = +-infinity. */
static inline PAIR P(exp2m1_of)(PAIR t) {
  if (t.hi > MAX_EXP + 1) return (PAIR){(T)INFINITY, 0};
  if (t.hi < -(MANT_DIG + 3)) return (PAIR){-1, 0};
  return P(exp2m1)(t);
}

static inline PAIR P(exp2m1_pair)(T x, int *s) {
  *s = 0;
  if (isnan(x) || x == 0) return (PAIR){x + x, 0};
  if (KERNEL_FABS(x) < TINY) return P(tiny)(x, P(ln2), s);
  return P(exp2m1_of)((PAIR){x, 0});
}

static inline PAIR P(exp10m1_pair)(T x, int *s) {
  *s = 0;
  if (isnan(x) || x == 0) return (PAIR){x + x, 0};
  if (KERNEL_FABS(x) < TINY) return P(tiny)(x, P(ln10), s);
  if (x == KERNEL_RINT(x) && x >= 1 && x <= EXACT_FIVES) {
    /* 5^n - 2^-n, from exact parts: the sum is rounded once */
    PAIR v = P(power_of_10)((int)x, s);
    return P(add)(v, (PAIR){-KERNEL_LDEXP(1, -*s), 0});
  }
  /* far beyond the thresholds of P(exp2m1_of), and keeps x log2(10) finite */
  if (KERNEL_FABS(x) > 6000) return (PAIR){x > 0 ? (T)INFINITY : -1, 0};
  return P(exp2m1_of)(P(mul)((PAIR){x, 0}, P(log2_10)));
}

static inline PAIR P(exp10_pair)(T x, int *s) {
  *s = 0;
  if (isnan(x)) return (PAIR){x + x, 0};
  if (x == KERNEL_RINT(x) && x >= 0 && x <= 55) return P(power_of_10)((int)x, s);
  /* 10^x overflows above 10^(MAX_EXP log10 2), below 10^4933, and rounds to
   * 0 below 2^(MIN_EXP - p - 2), above 10^-4967 */
  if (x > (T)(MAX_EXP + 2) * (T)0.30103) return (PAIR){(T)INFINITY, 0};
  if (x < (T)(MIN_EXP - MANT_DIG - 3) * (T)0.30103) return (PAIR){0, 0};
  return P(exp2)(P(mul)((PAIR){x, 0}, P(log2_10)), s);
}

/* The logarithms of 1 + x: NaN for x < -1, -infinity at -1. */
static inline PAIR P(log2p1_pair)(T x, PAIR to_base, PAIR tiny_factor, int *s) {
  *s = 0;
  if (isnan(x) || x == 0) return (PAIR){x + x, 0};
  if (x <= -1) return (PAIR){x == -1 ? -(T)INFINITY : (T)NAN, 0};
  if (isinf(x)) return (PAIR){x, 0};
  if (KERNEL_FABS(x) < TINY) return P(tiny)(x, tiny_factor, s);
  PAIR result = P(log2)(P(sum)(1, x));
  return to_base.hi == 1 ? result : P(mul)(result, to_base);
}

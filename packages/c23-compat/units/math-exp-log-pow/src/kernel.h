/* The kernels of unit "math-exp-log-pow": 2^t and log2(a) for a pair t or a,
 * to about twice the precision of T. The file that includes this defines T,
 * T_BITS, SPLIT, PAIR and P(name) (see pair.h), and:
 *
 *   EXP_TAIL   1/3!, 1/4!, ..., the Taylor coefficients of e^z - 1 from z^3
 *   LOG_TAIL   1/3, -1/4, 1/5, ..., those of ln(1 + x) from x^3
 *
 * as arrays of T, as many as T's precision needs (see below).
 *
 * 2^t, for |t| <= 2^15. t = n/4096 + r, with n the integer nearest to 4096 t
 * and |r| <= 2^-13: t.hi - n/4096 is exact, as both are multiples of the unit
 * in the last place of t.hi or of 2^-12, and t.lo is added as a pair. With n
 * = 4096 e + 64 i + j, 2^t = 2^e 2^(i/64) 2^(j/4096) 2^r: the two middle
 * factors come from tables of 64 pairs each (tables.h), and 2^r = e^z, z = r
 * ln 2, |z| < 2^-13.5, from the Taylor series of e^z - 1 = z + z^2/2 + z^3
 * (1/3! + z/4! + ...), whose first two terms are pairs and the rest is
 * Horner's rule in T. For double, the terms up to z^6/6! leave 2^-106 out and
 * the rounding of the T terms is about 2^-95; for long double, up to z^9/9!,
 * 2^-157 and 2^-155. So 2^t comes out with a relative error of about 2^-95
 * for double and 2^-150 for long double.
 *
 * log2(a), for a pair a > 0. a = 2^k m, with m (a pair) in [sqrt(1/2),
 * sqrt(2)). The C library's double log2 gives n/4096, the multiple of 2^-12
 * nearest to log2(m), and the same tables give 2^(-n/4096) as a pair, so that
 * m 2^(-n/4096) = 1 + x with |x| < 2^-13.5. Then log2(m) = n/4096 + ln(1 +
 * x) log2(e), from the Taylor series of ln(1 + x) = x - x^2/2 + x^3 (1/3 -
 * x/4 + ...), the first two terms as pairs: up to x^7/7 for double, leaving
 * out 2^-97 and rounding to about 2^-81, and up to x^11/11 for long double,
 * 2^-152 and 2^-141, relative to x. When n is 0, x is m - 1 (exact,
 * Sterbenz) and log2(m) has that relative error; otherwise |log2(m)| >=
 * 2^-13, and the error relative to it is about as small. Then log2(a) = k +
 * n/4096 + ..., where k + n/4096 is exact; when k is not 0, |log2(a)| >= 1/2
 * and the sum has no cancellation.
 *
 * The callers handle special arguments, ranges and exact cases; neither
 * kernel sees a zero, a NaN, an infinity or a subnormal pair part that
 * matters.
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>

#include "pair.h"
#include "tables.h"

#define KERNEL_FUNCTION(name) _Generic((T)0, double: name, long double: name##l)
#define KERNEL_RINT(x) KERNEL_FUNCTION(rint)(x)
#define KERNEL_FABS(x) KERNEL_FUNCTION(fabs)(x)
#define KERNEL_FREXP(x, e) KERNEL_FUNCTION(frexp)(x, e)
#define KERNEL_LDEXP(x, e) KERNEL_FUNCTION(ldexp)(x, e)
#define KERNEL_COUNT(array) ((int)(sizeof(array) / sizeof((array)[0])))

/* A pair of T from a long double pair of tables.h: hi rounded to T, and the
 * rest, (hi - (T)hi) exactly plus lo, rounded to T. For long double these are
 * hi and lo themselves. The compiler computes them. */
#define KERNEL_ENTRY(hi, lo) {(T)(hi), (T)(((hi) - (T)(hi)) + (lo))},
#define KERNEL_CONSTANT(hi, lo) {(T)(hi), (T)(((hi) - (T)(hi)) + (lo))}

static const PAIR P(exp2_64)[64] = {__KLISSON_EXP2_64(KERNEL_ENTRY)};
static const PAIR P(exp2_4096)[64] = {__KLISSON_EXP2_4096(KERNEL_ENTRY)};
static const PAIR P(ln2) = __KLISSON_LN2(KERNEL_CONSTANT);
static const PAIR P(log2e) = __KLISSON_LOG2E(KERNEL_CONSTANT);
static const PAIR P(ln10) = __KLISSON_LN10(KERNEL_CONSTANT);
static const PAIR P(log10e) = __KLISSON_LOG10E(KERNEL_CONSTANT);
static const PAIR P(log2_10) = __KLISSON_LOG2_10(KERNEL_CONSTANT);
static const PAIR P(log10_2) = __KLISSON_LOG10_2(KERNEL_CONSTANT);

/* e^z - 1 for |z| < 2^-13.5. */
static inline PAIR P(expm1)(PAIR z) {
  PAIR square = P(product)(z.hi, z.hi);
  T tail = EXP_TAIL[KERNEL_COUNT(EXP_TAIL) - 1];
  for (int k = KERNEL_COUNT(EXP_TAIL) - 2; k >= 0; k--) tail = tail * z.hi + EXP_TAIL[k];
  tail *= square.hi * z.hi;
  /* z^2/2 = z.hi^2/2 + z.hi z.lo, z.lo^2 being far too small to count */
  PAIR half_square = P(fast_sum)(square.hi / 2, (square.lo / 2 + z.hi * z.lo) + tail);
  return P(add)(z, half_square);
}

/* 2^(n/4096) = u 2^e for an integer n, |n| <= 2^27: returns u = 2^(i/64)
 * 2^(j/4096), with n = 4096 e + 64 i + j, and stores e. u is exactly 1 when i
 * and j are 0. */
static inline PAIR P(exp2_table)(long n, int *e) {
  int index = (int)(n & 4095); /* n mod 4096, two's complement */
  *e = (int)((n - index) / 4096);
  PAIR u = P(exp2_64)[index >> 6];
  return (index & 63) == 0 ? u : P(mul)(u, P(exp2_4096)[index & 63]);
}

/* 2^t = (u + u p) 2^e for |t.hi| <= 2^15: returns u = 2^(n/4096) 2^-e and
 * stores p = 2^r - 1 and e. */
static inline PAIR P(exp2_parts)(PAIR t, PAIR *p, int *e) {
  T n = KERNEL_RINT(t.hi * 4096);
  *p = P(expm1)(P(mul)(P(sum)(t.hi - n / 4096, t.lo), P(ln2)));
  return P(exp2_table)((long)n, e);
}

/* 2^t = E 2^e for |t.hi| <= 2^15: returns E, in [0.9999, 2). */
static inline PAIR P(exp2)(PAIR t, int *e) {
  PAIR p, u = P(exp2_parts)(t, &p, e);
  return P(add)(u, P(mul)(u, p));
}

/* 2^t - 1 for |t.hi| <= 2^15, as a pair, with the relative error of the
 * kernel even when 2^t is close to 1: for |t| <= 2^-13, e and u are 0 and 1,
 * and the result is p itself. Elsewhere |2^t - 1| > 2^-13.6, and subtracting
 * 1 at most multiplies the error by 2^13.6. Infinite if 2^t overflows. */
static inline PAIR P(exp2m1)(PAIR t) {
  int e;
  PAIR p, u = P(exp2_parts)(t, &p, &e);
  if (e == 0 && u.hi == 1) return p;
  PAIR v = P(add)(u, P(mul)(u, p));
  T hi = KERNEL_LDEXP(v.hi, e);
  if (isinf(hi)) return (PAIR){hi, 0};
  return P(add)((PAIR){hi, KERNEL_LDEXP(v.lo, e)}, (PAIR){-1, 0});
}

/* ln(1 + x) for |x| < 2^-13.5, from the Taylor series. When the file that
 * includes this defines LOG_THIRD, 1/3 as a pair, x^3/3 is a pair too and
 * LOG_TAIL starts at -1/4, the coefficient of x^4: see power.h. */
static inline PAIR P(log1p_series)(PAIR x) {
  PAIR square = P(product)(x.hi, x.hi);
  T tail = LOG_TAIL[KERNEL_COUNT(LOG_TAIL) - 1];
  for (int k = KERNEL_COUNT(LOG_TAIL) - 2; k >= 0; k--) tail = tail * x.hi + LOG_TAIL[k];
#ifdef LOG_THIRD
  tail *= square.hi * square.hi;
  /* x^2, x.lo included, then x^3/3 */
  PAIR x2 = P(fast_sum)(square.hi, square.lo + 2 * x.hi * x.lo);
  PAIR third = P(mul)(P(mul)(x2, x), LOG_THIRD);
  PAIR half_square = P(fast_sum)(-x2.hi / 2, -x2.lo / 2 + tail);
  return P(add)(x, P(add)(half_square, third));
#else
  tail *= square.hi * x.hi;
  PAIR half_square = P(fast_sum)(-square.hi / 2, (-square.lo / 2 - x.hi * x.lo) + tail);
  return P(add)(x, half_square);
#endif
}

/* log2(a) = y0 + s for a pair a with a.hi > 0 finite: returns s, a pair with
 * |s| < 2^-12.9, and stores y0 = k + n/4096, which is exact. */
static inline PAIR P(log2_parts)(PAIR a, T *y0) {
  int k;
  T m = KERNEL_FREXP(a.hi, &k);
  if (m < (T)0x1.6a09e667f3bcdp-1) m *= 2, k--;
  T m_lo = KERNEL_LDEXP(a.lo, -k);
  /* y0 = n/4096, the multiple of 2^-12 nearest to log2(m) */
  T n = KERNEL_RINT((T)log2((double)m) * 4096);
  PAIR x; /* m 2^-y0 - 1 */
  if (n == 0) {
    /* m - 1 is exact, and |m_lo| <= ulp(m)/2 <= |m - 1| unless m is 1 */
    x = P(fast_sum)(m - 1, m_lo);
  } else {
    int e;
    PAIR v = P(mul)((PAIR){m, m_lo}, P(exp2_table)(-(long)n, &e));
    x = P(add)((PAIR){KERNEL_LDEXP(v.hi, e), KERNEL_LDEXP(v.lo, e)}, (PAIR){-1, 0});
  }
  *y0 = (T)k + n / 4096;
  return P(mul)(P(log1p_series)(x), P(log2e));
}

/* log2(a) for a pair a with a.hi > 0 finite. */
static inline PAIR P(log2)(PAIR a) {
  T y;
  PAIR result = P(log2_parts)(a, &y);
  return y == 0 ? result : P(add)((PAIR){y, 0}, result);
}

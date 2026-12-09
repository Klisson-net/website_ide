/* sinpi, cospi and tanpi for one floating type (unit "math-pi"). The file
 * that includes this defines the parameters of pair.h and:
 *
 *   T_SUFFIX    nothing or l: the suffix of T's <math.h> functions
 *   PI_HI       π rounded to T, and PI_LO, π - PI_HI rounded to T
 *   BIG         2^(p + 1), where p is T's precision: every T at least this
 *               large is a multiple of 4
 *   TINY, SCALE 2^(m + 2p + 1), where m is T's _MIN_EXP: below it the pair
 *               products could underflow, but sin(πx) and tan(πx) are πx to
 *               far more than p bits; and 3p + 3 (see pi_times_tiny)
 *   SIN_TAIL    1/7!, -1/9!, 1/11!..., and COS_TAIL 1/6!, -1/8!, 1/10!...:
 *               the Taylor coefficients after the third term, enough of them
 *               that the first one left out is below 2^-(p + 15)
 *
 * It defines sinpi, cospi and tanpi for T (named by NAME), and INTERNAL(sinpi),
 * INTERNAL(cospi) and INTERNAL(tanpi), which return the result of a finite x
 * that is 0 or at least TINY in magnitude as a pair, for the float functions.
 *
 * Method. sinpi is odd, cospi even, and both have period 2: with n the integer
 * nearest to 2|x|, |x| = n/2 + r with |r| <= 1/4, both exact. sin(π|x|) is
 * then sin(πr), cos(πr), -sin(πr) or -cos(πr) for n mod 4 = 0, 1, 2, 3, and
 * similarly for cos and tan. When r = 0, x is a multiple of 1/2 and the result
 * is exact: 0, 1, -1 or an infinity, with the signs of C23 F.10.1.12 to
 * F.10.1.14. Otherwise t = πr is computed as a pair, from π held in two
 * parts, and sin(t) and cos(t), |t| <= π/4, from their Taylor series: the
 * first three terms in pairs, dividing by the exact factorials, and the rest,
 * less than 2^-11 of the result, in T. tan is sin / cos or -cos / sin. The
 * pair carries the result to about p + 14 bits, so rounding it to T gives the
 * correctly rounded result except when the exact result lies within about
 * 2^-14 of an ulp from a midpoint (an error of at most 0.5001 ulp).
 *
 * WebAssembly rounds to nearest and has no floating-point exception flags, so
 * none is raised.
 * SPDX-License-Identifier: MIT-0 */
#include <math.h>

#define NAME2(a, b) a##b
#define NAME1(a, b) NAME2(a, b)
#define LIBM(name) NAME1(name, T_SUFFIX)
#define NAME(name) NAME1(name, T_SUFFIX)
#define INTERNAL(name) NAME1(NAME1(__klisson_pi_, name), T_SUFFIX)
#define PAIR NAME1(__klisson_pi_pair, T_SUFFIX)
#define P(name) NAME1(NAME1(__klisson_pi_pair_, name), T_SUFFIX)
#include "pair.h"

/* |x| = n/2 + r, for 0 <= |x| < BIG: returns r and stores n mod 4. 2|x| and
 * n/2 are exact, and so is r, a multiple of ulp(x) at most 1/4. */
static inline T INTERNAL(reduce)(T ax, int *quadrant) {
  T n = LIBM(rint)(2 * ax);
  *quadrant = (int)(n - 4 * LIBM(floor)(n / 4));
  return ax - n / 2;
}

/* π r, as a pair. */
static inline PAIR INTERNAL(times_pi)(T r) {
  PAIR p = P(product)(PI_HI, r);
  return P(fast_sum)(p.hi, p.lo + PI_LO * r);
}

static inline T INTERNAL(horner)(const T *c, int n, T u) {
  T s = c[n - 1];
  for (int i = n - 2; i >= 0; i--) s = s * u + c[i];
  return s;
}

/* sin(t) for |t| <= π/4: t - t^3/3! + t^5/5! - t^7 (1/7! - t^2/9! + ...). */
static PAIR INTERNAL(sin)(PAIR t) {
  PAIR u = P(mul)(t, t);
  PAIR t3 = P(mul)(t, u);
  PAIR t5 = P(mul)(t3, u);
  T rest = t5.hi * u.hi *
           INTERNAL(horner)(SIN_TAIL, (int)(sizeof SIN_TAIL / sizeof SIN_TAIL[0]), u.hi);
  PAIR s = P(add)(P(div)(t5, (PAIR){120, 0}), (PAIR){-rest, 0});
  s = P(add)(P(neg)(P(div)(t3, (PAIR){6, 0})), s);
  return P(add)(t, s);
}

/* cos(t) for |t| <= π/4: 1 - t^2/2! + t^4/4! - t^6 (1/6! - t^2/8! + ...). */
static PAIR INTERNAL(cos)(PAIR t) {
  PAIR u = P(mul)(t, t);
  PAIR t4 = P(mul)(u, u);
  T rest = t4.hi * u.hi *
           INTERNAL(horner)(COS_TAIL, (int)(sizeof COS_TAIL / sizeof COS_TAIL[0]), u.hi);
  PAIR c = P(add)(P(div)(t4, (PAIR){24, 0}), (PAIR){-rest, 0});
  c = P(add)((PAIR){-u.hi / 2, -u.lo / 2}, c);
  return P(add)((PAIR){1, 0}, c);
}

/* The three functions for a finite x that is 0 or at least TINY in
 * magnitude, as pairs. */
static PAIR INTERNAL(sinpi)(T x) {
  T ax = LIBM(fabs)(x);
  int q = 0;
  T r = ax < BIG ? INTERNAL(reduce)(ax, &q) : 0;
  /* sinpi(±n) is ±0 for every integer n (F.10.1.13). */
  if (r == 0 && q % 2 == 0) return (PAIR){LIBM(copysign)(0, x), 0};
  PAIR s = {1, 0};
  if (r != 0) {
    PAIR t = INTERNAL(times_pi)(r);
    s = q % 2 == 0 ? INTERNAL(sin)(t) : INTERNAL(cos)(t);
  }
  if (q >= 2) s = P(neg)(s);
  return signbit(x) ? P(neg)(s) : s;
}

static PAIR INTERNAL(cospi)(T x) {
  T ax = LIBM(fabs)(x);
  int q = 0;
  T r = ax < BIG ? INTERNAL(reduce)(ax, &q) : 0;
  /* cospi(n + 1/2) is +0 for every integer n (F.10.1.12). */
  if (r == 0) return (PAIR){q == 0 ? 1 : q == 2 ? -1 : 0, 0};
  PAIR t = INTERNAL(times_pi)(r);
  PAIR c = q % 2 == 0 ? INTERNAL(cos)(t) : INTERNAL(sin)(t);
  return q == 1 || q == 2 ? P(neg)(c) : c;
}

static PAIR INTERNAL(tanpi)(T x) {
  T ax = LIBM(fabs)(x);
  int q = 0;
  T r = ax < BIG ? INTERNAL(reduce)(ax, &q) : 0;
  PAIR v = {0, 0};
  if (r == 0) {
    /* |x| is an even integer, n + 1/2 with n even, an odd integer, or n +
     * 1/2 with n odd: +0, +∞, -0 or -∞ (F.10.1.14). */
    static const T exact[] = {0, INFINITY, -(T)0, -INFINITY};
    v.hi = exact[q];
  } else {
    PAIR t = INTERNAL(times_pi)(r);
    PAIR s = INTERNAL(sin)(t), c = INTERNAL(cos)(t);
    v = q % 2 == 0 ? P(div)(s, c) : P(neg)(P(div)(c, s));
  }
  return signbit(x) ? P(neg)(v) : v;
}

/* πx rounded once, for 0 < |x| < TINY, where sinpi(x) and tanpi(x) are πx to
 * far more than p bits: computed 2^SCALE times larger, in the range where the
 * pair is exact, then scaled back. */
static T INTERNAL(pi_times_tiny)(T x) {
  return P(scale)(INTERNAL(times_pi)(LIBM(ldexp)(x, SCALE)), -SCALE);
}

/* x - x is a NaN for an infinite x (F.10.1.12 to F.10.1.14) and keeps a NaN. */
T NAME(sinpi)(T x) {
  if (!isfinite(x)) return x - x;
  if (x != 0 && LIBM(fabs)(x) < TINY) return INTERNAL(pi_times_tiny)(x);
  return INTERNAL(sinpi)(x).hi;
}

T NAME(cospi)(T x) {
  if (!isfinite(x)) return x - x;
  return INTERNAL(cospi)(x).hi;
}

T NAME(tanpi)(T x) {
  if (!isfinite(x)) return x - x;
  if (x != 0 && LIBM(fabs)(x) < TINY) return INTERNAL(pi_times_tiny)(x);
  return INTERNAL(tanpi)(x).hi;
}

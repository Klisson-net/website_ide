/* Unit "math-exp-log-pow": compoundn, pown, powr, rootn and rsqrt for double
 * and float, with the double kernels (power.h).
 *
 * A result is returned when both bounds of its error round to the same value
 * of the result type. Otherwise, for about |t| 2^-22.5 of the double results
 * 2^t (one in 6,000 near the ends of double's range) and far fewer float
 * results, the long double functions of powerl.c compute it again and round
 * it to odd, which then rounds once to double or float.
 * SPDX-License-Identifier: MIT-0 */
#include <stdint.h>
#define T double
#define T_BITS uint64_t
#define T_IS_LONG_DOUBLE 0
#define SPLIT (0x1p27 + 1)
#define PAIR pair
#define P(name) pair_##name
static const double EXP_TAIL[] = {1.0 / 6, 1.0 / 24, 1.0 / 120, 1.0 / 720};
static const double LOG_TAIL[] = {1.0 / 3, -1.0 / 4, 1.0 / 5, -1.0 / 6, 1.0 / 7};
#include "power.h"

long double __klisson_c23_compoundn_odd(long double, long long);
long double __klisson_c23_pown_odd(long double, long long);
long double __klisson_c23_powr_odd(long double, long double);
long double __klisson_c23_rootn_odd(long double, long long);

static inline double to_double(pair v, int s) { return pair_scale(v, s); }

static inline float to_float(pair v, int s) {
  double hi = ldexp(v.hi, s);
  if (!isfinite(hi)) return (float)hi;
  return (float)pair_odd((pair){hi, ldexp(v.lo, s)});
}

/* Rounds r with ROUND (to_double or to_float) into *out, and says whether
 * the bounds of r round the same way. */
#define ROUNDS(ROUND, r, out)                                                                      \
  ((r).error == 0                                                                                  \
       ? (*(out) = ROUND((r).v, (r).s), 1)                                                         \
       : (*(out) = ROUND(pair_fast_sum((r).v.hi, (r).v.lo - (r).error * fabs((r).v.hi)), (r).s),   \
          *(out) == ROUND(pair_fast_sum((r).v.hi, (r).v.lo + (r).error * fabs((r).v.hi)), (r).s)))

#define DEFINE(name, A, B)                                                                         \
  double name(double x, B n) {                                                                     \
    double out;                                                                                    \
    pair_result r = pair_##name(x, n);                                                             \
    return ROUNDS(to_double, r, &out) ? out : (double)__klisson_c23_##name##_odd(x, n);            \
  }                                                                                                \
  float name##f(float x, A n) {                                                                    \
    float out;                                                                                     \
    pair_result r = pair_##name(x, n);                                                             \
    return ROUNDS(to_float, r, &out) ? out : (float)__klisson_c23_##name##_odd(x, n);              \
  }

DEFINE(compoundn, long long, long long)
DEFINE(pown, long long, long long)
DEFINE(powr, float, double)
DEFINE(rootn, long long, long long)

double rsqrt(double x) {
  pair_result r = pair_rsqrt(x);
  return to_double(r.v, r.s);
}

float rsqrtf(float x) {
  pair_result r = pair_rsqrt(x);
  return to_float(r.v, r.s);
}

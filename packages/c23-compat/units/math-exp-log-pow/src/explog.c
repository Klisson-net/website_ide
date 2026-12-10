/* Unit "math-exp-log-pow": exp2m1, exp10m1, exp10, log2p1, log10p1 and logp1
 * for double and float. Both compute with the double kernels; the float
 * functions round the pair once, through rounding to odd (pair.h).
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
#include "explog.h"

/* v 2^s, rounded once to double or to float */
static inline double to_double(pair v, int s) { return pair_scale(v, s); }

static inline float to_float(pair v, int s) {
  double hi = ldexp(v.hi, s);
  if (!isfinite(hi)) return (float)hi;
  return (float)pair_odd((pair){hi, ldexp(v.lo, s)});
}

#define DEFINE(name, compute)                                                                      \
  double name(double x) {                                                                          \
    int s;                                                                                         \
    pair v = compute;                                                                              \
    return to_double(v, s);                                                                        \
  }                                                                                                \
  float name##f(float x) {                                                                         \
    int s;                                                                                         \
    pair v = compute;                                                                              \
    return to_float(v, s);                                                                         \
  }

DEFINE(exp2m1, pair_exp2m1_pair(x, &s))
DEFINE(exp10m1, pair_exp10m1_pair(x, &s))
DEFINE(log2p1, pair_log2p1_pair(x, (pair){1, 0}, pair_log2e, &s))
DEFINE(log10p1, pair_log2p1_pair(x, pair_log10_2, pair_log10e, &s))

/* exp10 and exp10f replace the C library's (unit.json "replaces"), which can
 * be 3.6 ulps off. */
DEFINE(__klisson_c23_exp10, pair_exp10_pair(x, &s))

/* logp1 is log1p (C23 7.12.6.14): the C library's. */
double logp1(double x) { return log1p(x); }
float logp1f(float x) { return log1pf(x); }

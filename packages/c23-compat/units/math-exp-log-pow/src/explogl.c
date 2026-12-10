/* Unit "math-exp-log-pow": exp2m1l, exp10m1l, exp10l, log2p1l, log10p1l and
 * logp1l, with the long double (binary128) kernels.
 *
 * logp1l does not call log1pl: on this target the C library's long double
 * exponentials and logarithms other than exp2l (expl, expm1l, logl, log1pl,
 * log2l, log10l, powl) only compute in double, about 2^60 ulps off. It is
 * still the same function as log1pl, ln(1 + x), as C23 7.12.6.14 requires.
 * SPDX-License-Identifier: MIT-0 */
#define T long double
#define T_BITS unsigned __int128
#define T_IS_LONG_DOUBLE 1
#define SPLIT (0x1p57L + 1)
#define PAIR pair
#define P(name) pair_##name
static const long double EXP_TAIL[] = {
    1.0L / 6, 1.0L / 24, 1.0L / 120, 1.0L / 720, 1.0L / 5040, 1.0L / 40320, 1.0L / 362880,
};
static const long double LOG_TAIL[] = {
    1.0L / 3, -1.0L / 4, 1.0L / 5, -1.0L / 6, 1.0L / 7, -1.0L / 8, 1.0L / 9, -1.0L / 10, 1.0L / 11,
};
#include "explog.h"

#define DEFINE(name, compute)                                                                      \
  long double name(long double x) {                                                                \
    int s;                                                                                         \
    pair v = compute;                                                                              \
    return pair_scale(v, s);                                                                       \
  }

DEFINE(exp2m1l, pair_exp2m1_pair(x, &s))
DEFINE(exp10m1l, pair_exp10m1_pair(x, &s))
DEFINE(log2p1l, pair_log2p1_pair(x, (pair){1, 0}, pair_log2e, &s))
DEFINE(log10p1l, pair_log2p1_pair(x, pair_log10_2, pair_log10e, &s))
DEFINE(logp1l, pair_log2p1_pair(x, pair_ln2, (pair){1, 0}, &s))

/* exp10l replaces the C library's (unit.json "replaces"), which computes in
 * double for |x| >= 16. */
DEFINE(__klisson_c23_exp10l, pair_exp10_pair(x, &s))

/* Unit "math-exp-log-pow": compoundnl, pownl, powrl, rootnl and rsqrtl, with
 * the long double (binary128) kernels (power.h), and the long double
 * computations that power.c falls back on.
 *
 * The logarithm's series adds x^3/3 as a pair (LOG_THIRD), and LOG_TAIL
 * starts at x^4 and goes on to x^12, leaving out 2^-179: the power functions
 * multiply the logarithm by up to 2^27 (16384 / 2^-13), and so need it that
 * much more precise than log2p1l does (see power.h).
 * SPDX-License-Identifier: MIT-0 */
#define T long double
#define T_BITS unsigned __int128
#define T_IS_LONG_DOUBLE 1
#define SPLIT (0x1p57L + 1)
#define PAIR pair
#define P(name) pair_##name
#define LOG_THIRD                                                                                  \
  ((pair){0x1.5555555555555555555555555555p-2L, 0x1.5555555555555555555555555555p-116L})
static const long double EXP_TAIL[] = {
    1.0L / 6, 1.0L / 24, 1.0L / 120, 1.0L / 720, 1.0L / 5040, 1.0L / 40320, 1.0L / 362880,
};
static const long double LOG_TAIL[] = {
    -1.0L / 4, 1.0L / 5,  -1.0L / 6,  1.0L / 7,  -1.0L / 8,
    1.0L / 9,  -1.0L / 10, 1.0L / 11, -1.0L / 12,
};
#include "power.h"

long double compoundnl(long double x, long long n) {
  pair_result r = pair_compoundn(x, n);
  return pair_scale(r.v, r.s);
}

long double pownl(long double x, long long n) {
  pair_result r = pair_pown(x, n);
  return pair_scale(r.v, r.s);
}

long double powrl(long double x, long double y) {
  pair_result r = pair_powr(x, y);
  return pair_scale(r.v, r.s);
}

long double rootnl(long double x, long long n) {
  pair_result r = pair_rootn(x, n);
  return pair_scale(r.v, r.s);
}

long double rsqrtl(long double x) {
  pair_result r = pair_rsqrt(x);
  return pair_scale(r.v, r.s);
}

/* For power.c: the result rounded to odd, which a double or float result
 * then rounds once. Its arguments are doubles or floats, so the result is
 * far from the long double subnormals and scaling it is exact. */
static long double odd(pair_result r) { return ldexpl(pair_odd(r.v), r.s); }

long double __klisson_c23_compoundn_odd(long double x, long long n) {
  return odd(pair_compoundn(x, n));
}
long double __klisson_c23_pown_odd(long double x, long long n) { return odd(pair_pown(x, n)); }
long double __klisson_c23_powr_odd(long double x, long double y) { return odd(pair_powr(x, y)); }
long double __klisson_c23_rootn_odd(long double x, long long n) { return odd(pair_rootn(x, n)); }

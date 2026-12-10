/* C23 exponential and logarithmic functions (7.12.6): exp10(x) is 10^x,
 * exp10m1(x) is 10^x - 1 and exp2m1(x) is 2^x - 1; logp1(x) is log(1 + x),
 * the same function as log1p, log2p1(x) is log2(1 + x) and log10p1(x) is
 * log10(1 + x). Unit "math-exp-log-pow" of Klisson's C23 compatibility
 * module.
 *
 * The C library defines exp10, exp10f and exp10l, but declares them only for
 * GNU programs and computes them up to 3.6 ulps off for float and double, and
 * in double for long double beyond 10^16. C23 programs get the unit's
 * functions instead, through an assembler name, as for printf (README.md).
 * SPDX-License-Identifier: MIT-0 */
#ifndef __KLISSON_C23COMPAT_MATH_EXP_LOG_POW_MATH
#define __KLISSON_C23COMPAT_MATH_EXP_LOG_POW_MATH
double exp10(double) __asm__("__klisson_c23_exp10");
float exp10f(float) __asm__("__klisson_c23_exp10f");
long double exp10l(long double) __asm__("__klisson_c23_exp10l");
double exp10m1(double);
float exp10m1f(float);
long double exp10m1l(long double);
double exp2m1(double);
float exp2m1f(float);
long double exp2m1l(long double);
double log10p1(double);
float log10p1f(float);
long double log10p1l(long double);
double log2p1(double);
float log2p1f(float);
long double log2p1l(long double);
double logp1(double);
float logp1f(float);
long double logp1l(long double);
#endif

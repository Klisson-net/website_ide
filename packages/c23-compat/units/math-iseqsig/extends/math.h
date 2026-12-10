/* C23 iseqsig (7.12.17.7, F.10.14.2): whether two real floating values are
 * equal, as ==, except that a NaN argument is a domain error. Unit
 * "math-iseqsig" of Klisson's C23 compatibility module.
 *
 * Each argument is evaluated once, and the two are compared in their common
 * real type, as == compares them: _Generic picks the inline function for
 * that type (default: long double, which holds any other floating value
 * exactly). The comparison sits in the functions rather than in the macro,
 * so that -Wfloat-equal and the conversion warnings, which a program may
 * turn on, do not flag a comparison the program asked for. The operand of
 * sizeof is not evaluated: it only rejects arguments that are not real
 * floating values, which __builtin_isfpclass does not accept (C23 leaves
 * such calls undefined, 7.12.17 footnote 287).
 *
 * A domain error raises the "invalid" floating-point exception when
 * math_errhandling has MATH_ERREXCEPT, and sets errno to EDOM when it has
 * MATH_ERRNO (7.12.1). This C library's math_errhandling is MATH_ERREXCEPT
 * alone, and WebAssembly has no floating-point exceptions, so the domain
 * error has no effect that a program can observe: errno is left as it is.
 * SPDX-License-Identifier: MIT-0 */
#ifndef __KLISSON_C23COMPAT_MATH_ISEQSIG_MATH
#define __KLISSON_C23COMPAT_MATH_ISEQSIG_MATH
static inline int __klisson_iseqsig_f(float __x, float __y) { return __x == __y; }
static inline int __klisson_iseqsig_d(double __x, double __y) { return __x == __y; }
static inline int __klisson_iseqsig_l(long double __x, long double __y) { return __x == __y; }
#define iseqsig(__x, __y)                                                                          \
  ((void)sizeof(__builtin_isfpclass((__x), 0) + __builtin_isfpclass((__y), 0)),                    \
   _Generic((__x) + (__y), float: __klisson_iseqsig_f, double: __klisson_iseqsig_d,                \
            default: __klisson_iseqsig_l)((__x), (__y)))
#endif

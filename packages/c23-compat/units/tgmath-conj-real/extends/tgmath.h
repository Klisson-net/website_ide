/* conj of a real argument (C23 7.27 paragraph 10). Unit "tgmath-conj-real"
 * of Klisson's C23 compatibility module.
 *
 * The type-generic macro conj invokes a complex function for any real or
 * complex argument (7.27 paragraph 10): conj(2.0) calls conj with 2 + 0i and
 * gives 2 - 0i, the imaginary part negated (7.3.9.4). The C library's
 * <tgmath.h>, Clang's own, returns a real argument converted to complex
 * instead, 2 + 0i, with the wrong sign on the zero imaginary part.
 * llvm-project fixed it after Clang 22, which still has it.
 *
 * Clang's conj macro passes its argument, converted to the type it selects,
 * to an overloaded function, __tg_conj, whose overloads for float, double
 * and long double are the faulty ones. This macro converts a real argument
 * to the complex type with the same real type first, so that the overload
 * for that complex type calls conjf, conj or conjl, as it does for a complex
 * argument, which is passed unchanged. __typeof__ does not evaluate its
 * operand, and a macro does not expand inside its own replacement
 * (6.10.5.4), so the __tg_conj it calls is Clang's function.
 * SPDX-License-Identifier: MIT-0 */
#ifndef __KLISSON_C23COMPAT_TGMATH_CONJ_REAL_TGMATH
#define __KLISSON_C23COMPAT_TGMATH_CONJ_REAL_TGMATH

#define __tg_conj(__x) __tg_conj((__typeof__((__x) + (_Complex float)0))(__x))

#endif

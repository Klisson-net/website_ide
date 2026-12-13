/* Bit-precise integer arguments for the type-generic macros that <tgmath.h>
 * had before C23. Unit "tgmath-bit-precise" of Klisson's C23 compatibility
 * module.
 *
 * C23 counts _BitInt(N) and unsigned _BitInt(N) among the integer types
 * (6.2.5), and a type-generic macro treats an argument of integer type as a
 * double (7.27 paragraph 7): sin(b) calls sin for a _BitInt(40) b. The C
 * library's <tgmath.h>, Clang's own, chooses the type for its macros (sin,
 * pow, fabs, carg and the others) with an overloaded function, __tg_promote,
 * that has an overload for each standard integer type and none for the
 * bit-precise ones, which take no integer promotion. So sin(b) fails there
 * with "call to '__tg_promote' is ambiguous".
 *
 * This macro passes __tg_promote an int in place of an argument of
 * bit-precise type, whatever its width, and every other argument unchanged,
 * so that every other type keeps Clang's own selection, rejections
 * included. __builtin_classify_type tells the bit-precise types apart, and
 * __builtin_choose_expr gives the chosen operand its own type; neither
 * evaluates its operands, and Clang's macros use __tg_promote only inside
 * __typeof__. A macro does not expand inside its own replacement (6.10.5.4),
 * so the __tg_promote it calls is Clang's function.
 * SPDX-License-Identifier: MIT-0 */
#ifndef __KLISSON_C23COMPAT_TGMATH_BIT_PRECISE_TGMATH
#define __KLISSON_C23COMPAT_TGMATH_BIT_PRECISE_TGMATH

#define __tg_promote(__x)                                                                          \
  __tg_promote(__builtin_choose_expr(__builtin_classify_type(__x) ==                               \
                                         __builtin_classify_type((unsigned _BitInt(1))0),          \
                                     0, (__x)))

#endif

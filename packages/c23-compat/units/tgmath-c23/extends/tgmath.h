/* C23 type-generic macros (7.27) for the functions C23 adds to <math.h>.
 * Unit "tgmath-c23" of Klisson's C23 compatibility module. The C library's
 * <tgmath.h>, Clang's own, has the macros of C17 only.
 *
 * Each macro calls the float, double or long double function for the type
 * that 7.27 paragraph 7 determines from its generic arguments: an integer
 * argument counts as double, and with two or three generic parameters the
 * usual arithmetic conversions decide, so fmaximum(1, 2.0f) is a double.
 * Other parameters, such as the exponent of pown, are not generic.
 * _Generic picks the function in an expression that is not evaluated, so
 * each argument is evaluated once, and is then converted as in any call.
 *
 * The macros for the functions that round to a narrower type (7.12.14)
 * follow 7.27 paragraph 11 instead: fadd and its relatives call the l
 * function when an argument has type long double and the double one
 * otherwise; dadd and its relatives always call the l function.
 *
 * C23 leaves a complex argument undefined for all of these (7.27
 * paragraphs 9 and 11). Here it does not compile: its type maps to a
 * pointer, which no association of the _Generic selection and no
 * arithmetic accept, and the error names
 * struct __klisson_tgmath_needs_real_arguments.
 *
 * To call a function instead of its macro, write (sinpi)(x).
 * SPDX-License-Identifier: MIT-0 */
#ifndef __KLISSON_C23COMPAT_TGMATH_C23_TGMATH
#define __KLISSON_C23COMPAT_TGMATH_C23_TGMATH

struct __klisson_tgmath_needs_real_arguments;

/* A value, never evaluated, of the type one generic argument counts as. */
#define __klisson_tg(__x)                                                                          \
  _Generic((__x),                                                                                  \
      float: (float)0,                                                                             \
      long double: (long double)0,                                                                 \
      _Complex float: (struct __klisson_tgmath_needs_real_arguments *)0,                           \
      _Complex double: (struct __klisson_tgmath_needs_real_arguments *)0,                          \
      _Complex long double: (struct __klisson_tgmath_needs_real_arguments *)0,                     \
      default: (double)0)
/* The argument converted to that type explicitly, as Clang's own macros do,
 * so that an integer argument becomes a double without the warning that
 * -Wconversion gives an implicit conversion that may lose precision. The
 * type here ignores complex arguments, so that they get one error only,
 * from __klisson_tg. */
#define __klisson_tg_real(__x)                                                                     \
  _Generic((__x), float: (float)0, long double: (long double)0, default: (double)0)
#define __klisson_tg_arg(__x) ((typeof(__klisson_tg_real(__x)))(__x))

/* The function of type __t in the family __f (7.27 paragraph 7). */
#define __klisson_tg_function(__f, __t)                                                            \
  _Generic((__t), float: __f##f, double: __f, long double: __f##l)
/* A call with one generic argument, then the others, unchanged. */
#define __klisson_tg_1(__f, __x, ...)                                                              \
  __klisson_tg_function(__f, __klisson_tg(__x))(__klisson_tg_arg(__x) __VA_OPT__(, ) __VA_ARGS__)
/* A call with two generic arguments: the usual arithmetic conversions decide. */
#define __klisson_tg_2(__f, __x, __y)                                                              \
  __klisson_tg_function(__f, __klisson_tg(__x) + __klisson_tg(__y))(__klisson_tg_arg(__x),         \
                                                                    __klisson_tg_arg(__y))

#define acospi(__x) __klisson_tg_1(acospi, __x)
#define asinpi(__x) __klisson_tg_1(asinpi, __x)
#define atanpi(__x) __klisson_tg_1(atanpi, __x)
#define atan2pi(__y, __x) __klisson_tg_2(atan2pi, __y, __x)
#define cospi(__x) __klisson_tg_1(cospi, __x)
#define sinpi(__x) __klisson_tg_1(sinpi, __x)
#define tanpi(__x) __klisson_tg_1(tanpi, __x)

#define exp10(__x) __klisson_tg_1(exp10, __x)
#define exp10m1(__x) __klisson_tg_1(exp10m1, __x)
#define exp2m1(__x) __klisson_tg_1(exp2m1, __x)
#define log10p1(__x) __klisson_tg_1(log10p1, __x)
#define log2p1(__x) __klisson_tg_1(log2p1, __x)
#define logp1(__x) __klisson_tg_1(logp1, __x)

#define compoundn(__x, __n) __klisson_tg_1(compoundn, __x, (__n))
#define pown(__x, __n) __klisson_tg_1(pown, __x, (__n))
#define powr(__x, __y) __klisson_tg_2(powr, __x, __y)
#define rootn(__x, __n) __klisson_tg_1(rootn, __x, (__n))
#define rsqrt(__x) __klisson_tg_1(rsqrt, __x)

#define roundeven(__x) __klisson_tg_1(roundeven, __x)
#define fromfp(__x, __r, __w) __klisson_tg_1(fromfp, __x, (__r), (__w))
#define ufromfp(__x, __r, __w) __klisson_tg_1(ufromfp, __x, (__r), (__w))
#define fromfpx(__x, __r, __w) __klisson_tg_1(fromfpx, __x, (__r), (__w))
#define ufromfpx(__x, __r, __w) __klisson_tg_1(ufromfpx, __x, (__r), (__w))

#define fmaximum(__x, __y) __klisson_tg_2(fmaximum, __x, __y)
#define fminimum(__x, __y) __klisson_tg_2(fminimum, __x, __y)
#define fmaximum_mag(__x, __y) __klisson_tg_2(fmaximum_mag, __x, __y)
#define fminimum_mag(__x, __y) __klisson_tg_2(fminimum_mag, __x, __y)
#define fmaximum_num(__x, __y) __klisson_tg_2(fmaximum_num, __x, __y)
#define fminimum_num(__x, __y) __klisson_tg_2(fminimum_num, __x, __y)
#define fmaximum_mag_num(__x, __y) __klisson_tg_2(fmaximum_mag_num, __x, __y)
#define fminimum_mag_num(__x, __y) __klisson_tg_2(fminimum_mag_num, __x, __y)

#define nextup(__x) __klisson_tg_1(nextup, __x)
#define nextdown(__x) __klisson_tg_1(nextdown, __x)
#define llogb(__x) __klisson_tg_1(llogb, __x)

/* Narrowing (7.27 paragraph 11): __klisson_tg_f selects __f##l when an
 * argument is long double and __f otherwise; __klisson_tg_d always selects
 * __f##l. Neither has a default association, so that a complex argument
 * fails here too. __klisson_tg_n1 to __klisson_tg_n3 make the call with
 * one, two or three arguments, using selection __s. */
#define __klisson_tg_f(__f, __t) _Generic((__t), float: __f, double: __f, long double: __f##l)
#define __klisson_tg_d(__f, __t) _Generic((__t), float: __f##l, double: __f##l, long double: __f##l)
#define __klisson_tg_n1(__s, __f, __x) __s(__f, __klisson_tg(__x))(__klisson_tg_arg(__x))
#define __klisson_tg_n2(__s, __f, __x, __y)                                                        \
  __s(__f, __klisson_tg(__x) + __klisson_tg(__y))(__klisson_tg_arg(__x), __klisson_tg_arg(__y))
#define __klisson_tg_n3(__s, __f, __x, __y, __z)                                                   \
  __s(__f, __klisson_tg(__x) + __klisson_tg(__y) + __klisson_tg(__z))(                             \
      __klisson_tg_arg(__x), __klisson_tg_arg(__y), __klisson_tg_arg(__z))

#define fadd(__x, __y) __klisson_tg_n2(__klisson_tg_f, fadd, __x, __y)
#define fsub(__x, __y) __klisson_tg_n2(__klisson_tg_f, fsub, __x, __y)
#define fmul(__x, __y) __klisson_tg_n2(__klisson_tg_f, fmul, __x, __y)
#define fdiv(__x, __y) __klisson_tg_n2(__klisson_tg_f, fdiv, __x, __y)
#define ffma(__x, __y, __z) __klisson_tg_n3(__klisson_tg_f, ffma, __x, __y, __z)
#define fsqrt(__x) __klisson_tg_n1(__klisson_tg_f, fsqrt, __x)
#define dadd(__x, __y) __klisson_tg_n2(__klisson_tg_d, dadd, __x, __y)
#define dsub(__x, __y) __klisson_tg_n2(__klisson_tg_d, dsub, __x, __y)
#define dmul(__x, __y) __klisson_tg_n2(__klisson_tg_d, dmul, __x, __y)
#define ddiv(__x, __y) __klisson_tg_n2(__klisson_tg_d, ddiv, __x, __y)
#define dfma(__x, __y, __z) __klisson_tg_n3(__klisson_tg_d, dfma, __x, __y, __z)
#define dsqrt(__x) __klisson_tg_n1(__klisson_tg_d, dsqrt, __x)

#endif

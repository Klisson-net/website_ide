/* <tgmath.h> in C23: type-generic macros for the new functions (C23 7.27)
 *
 * <tgmath.h> defines, for most functions of <math.h> and <complex.h>, a macro
 * of the same name that calls the version for the type of its arguments:
 * sqrt(2.0f) calls sqrtf, sqrt(2.0L) calls sqrtl, and sqrt(2.0) and sqrt(2)
 * call sqrt, since an integer argument counts as a double. C23 adds such
 * macros for its new functions, such as sinpi, exp10, roundeven, fmaximum or
 * fromfp, and macros for the narrowing functions: fadd, fsqrt and the others
 * return a float, dadd, dsqrt and the others a double, from double or long
 * double arguments.
 *
 * Bit-precise integers, _BitInt(N), count as double too, like the other
 * integers. conj, given a real argument, returns its complex conjugate: a
 * complex value whose imaginary part is a negative zero.
 *
 * When to use it: in code that works with float, double and long double
 * alike, such as a macro or a function written once for several types, so
 * that each call works in the precision of its arguments.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <tgmath.h>

#define TYPE_NAME(x)                                                                               \
  _Generic((x),                                                                                    \
      float: "float",                                                                              \
      double: "double",                                                                            \
      long double: "long double",                                                                  \
      double _Complex: "double _Complex",                                                          \
      default: "another type")

int main(void) {
  printf("sinpi(0.5f) = %g, a %s\n", sinpi(0.5f), TYPE_NAME(sinpi(0.5f)));
  printf("exp10(2) = %g, a %s\n", exp10(2), TYPE_NAME(exp10(2)));
  printf("roundeven(2.5L) = %g, a %s\n", (double)roundeven(2.5L), TYPE_NAME(roundeven(2.5L)));
  printf("fmaximum(1.0f, 2.0) = %g, a %s\n", fmaximum(1.0f, 2.0), TYPE_NAME(fmaximum(1.0f, 2.0)));

  /* The narrowing macros choose the function by their arguments, and the
   * type of the result by their name. */
  printf("fadd(1.0L, 2.0L) = %g, a %s; dsqrt(4.0L) = %g, a %s\n", fadd(1.0L, 2.0L),
         TYPE_NAME(fadd(1.0L, 2.0L)), dsqrt(4.0L), TYPE_NAME(dsqrt(4.0L)));

  unsigned _BitInt(40) big = (unsigned _BitInt(40))1 << 38;
  printf("sqrt(2^38 as an unsigned _BitInt(40)) = %g, a %s\n", sqrt(big), TYPE_NAME(sqrt(big)));

  double _Complex conjugate = conj(2.0);
  printf("conj(2.0) = %g %c 0i, a %s\n", creal(conjugate), signbit(cimag(conjugate)) ? '-' : '+',
         TYPE_NAME(conj(2.0)));
  return 0;
}

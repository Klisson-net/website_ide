/* Programs that use only what C17 had print the same with and without unit
 * tgmath-bit-precise: for every argument type that is not bit-precise, each
 * of the 60 type-generic macros of <tgmath.h> still calls the function Clang's
 * own <tgmath.h> selects, with the same result. That includes __fp16, a
 * Clang extension, which Clang selects as float. conj is called with complex
 * arguments only: for a real one, unit tgmath-conj-real changes its result,
 * as C23 asks.
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <tgmath.h>

#define NAME(e)                                                                                    \
  _Generic((e),                                                                                    \
      float: "float",                                                                              \
      double: "double",                                                                            \
      long double: "long double",                                                                  \
      _Complex float: "complex float",                                                             \
      _Complex double: "complex double",                                                           \
      _Complex long double: "complex long double",                                                 \
      int: "int",                                                                                  \
      long: "long",                                                                                \
      long long: "long long",                                                                      \
      default: "other")
/* The result's type and exact value; (creall) and (cimagl) are the
 * functions, not the macros under test. */
#define SHOW(call)                                                                                 \
  do {                                                                                             \
    _Complex long double z_ = (call);                                                              \
    printf("%-26s %-20s %La %+La\n", #call, NAME(call), (creall)(z_), (cimagl)(z_));               \
  } while (0);

#define REAL_ONE(X)                                                                                \
  X(acos) X(asin) X(atan) X(acosh) X(asinh) X(atanh) X(cos) X(sin) X(tan) X(cosh) X(sinh) X(tanh)  \
  X(exp) X(log) X(sqrt) X(fabs) X(cbrt) X(ceil) X(erf) X(erfc) X(exp2) X(expm1) X(floor)           \
  X(lgamma) X(log10) X(log1p) X(log2) X(logb) X(nearbyint) X(rint) X(round) X(tgamma) X(trunc)     \
  X(ilogb) X(llrint) X(llround) X(lrint) X(lround)
#define COMPLEX_TOO(X)                                                                             \
  X(acos) X(asin) X(atan) X(acosh) X(asinh) X(atanh) X(cos) X(sin) X(tan) X(cosh) X(sinh) X(tanh)  \
  X(exp) X(log) X(sqrt) X(fabs)
#define COMPLEX_ONLY(X) X(carg) X(cimag) X(cproj) X(creal)
#define TWO(X)                                                                                     \
  X(pow) X(atan2) X(copysign) X(fdim) X(fmax) X(fmin) X(fmod) X(hypot) X(nextafter) X(remainder)

enum fixed : long long { FIXED = 3 };
static float xf = 0.75f;
static double xd = 0.75;
static long double xl = 0.75L;
static int xi = 2;
static short xs = -3;
static char xc = 5;
static bool xb = true;
static unsigned long long xu = 7;
static enum fixed xe = FIXED;
static __fp16 xh = 0.75;
static _Complex float zf;
static _Complex double zd;
static _Complex long double zl;

#define REAL_ARGS(f)                                                                               \
  SHOW(f(xf)) SHOW(f(xd)) SHOW(f(xl)) SHOW(f(xi)) SHOW(f(xs)) SHOW(f(xc)) SHOW(f(xb)) SHOW(f(xu))   \
  SHOW(f(xe)) SHOW(f(xh))
#define COMPLEX_ARGS(f) SHOW(f(zf)) SHOW(f(zd)) SHOW(f(zl))
#define BOTH_ARGS(f) REAL_ARGS(f) COMPLEX_ARGS(f)
#define PAIRS(f)                                                                                   \
  SHOW(f(xf, xd)) SHOW(f(xi, xf)) SHOW(f(xl, xi)) SHOW(f(xf, xf)) SHOW(f(xc, xb)) SHOW(f(xh, xf))  \
  SHOW(f(xs, xu)) SHOW(f(xe, xl))

int main(void) {
  zf = 0.75f + 0.5f * I;
  zd = 0.75 + 0.5 * I;
  zl = 0.75L + 0.5L * I;
  REAL_ONE(REAL_ARGS)
  COMPLEX_TOO(COMPLEX_ARGS)
  COMPLEX_ONLY(BOTH_ARGS)
  COMPLEX_ARGS(conj)
  TWO(PAIRS)
  SHOW(pow(zf, xf)) SHOW(pow(xd, zf)) SHOW(pow(zl, xi)) SHOW(pow(zd, zf)) SHOW(pow(xh, zf))
  SHOW(fma(xf, xi, xd)) SHOW(fma(xf, xf, xf)) SHOW(fma(xl, xf, xi)) SHOW(fma(xh, xh, xh))
  int e = 0, q = 0;
  SHOW(frexp(xf, &e)) SHOW(frexp(xl, &e)) SHOW(frexp(xi, &e)) SHOW(frexp(xh, &e))
  SHOW(ldexp(xf, 3)) SHOW(ldexp(xl, 3)) SHOW(ldexp(xu, 3))
  SHOW(scalbn(xf, -2)) SHOW(scalbn(xc, -2)) SHOW(scalbln(xd, -2L)) SHOW(scalbln(xl, -2L))
  SHOW(nexttoward(xf, 1.0L)) SHOW(nexttoward(xd, 1.0L)) SHOW(nexttoward(xi, 1.0L))
  SHOW(nexttoward(xl, 1.0L))
  SHOW(remquo(xf, xf, &q)) SHOW(remquo(xd, xi, &q)) SHOW(remquo(xl, xf, &q)) SHOW(remquo(xi, xb, &q))
  printf("frexp exponent %d, remquo quotient bits %d\n", e, q);
  return 0;
}

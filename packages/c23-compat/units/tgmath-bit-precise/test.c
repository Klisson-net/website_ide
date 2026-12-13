/* Tests for unit tgmath-bit-precise: the 60 type-generic macros that
 * <tgmath.h> had before C23 take arguments of bit-precise integer type,
 * which count as double (C23 6.2.5, 7.27 paragraph 7).
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <string.h>
#include <tgmath.h>

/* The 60 macros, by the parameters they take. */
#define REAL_ONE(X)                                                                                \
  X(acos) X(asin) X(atan) X(acosh) X(asinh) X(atanh) X(cos) X(sin) X(tan) X(cosh) X(sinh) X(tanh)  \
  X(exp) X(log) X(sqrt) X(fabs) X(cbrt) X(ceil) X(erf) X(erfc) X(exp2) X(expm1) X(floor)           \
  X(lgamma) X(log10) X(log1p) X(log2) X(logb) X(nearbyint) X(rint) X(round) X(tgamma) X(trunc)
#define INTEGER_ONE(X) X(ilogb) X(llrint) X(llround) X(lrint) X(lround)
/* carg, cimag and creal return a real value, conj and cproj a complex one. */
#define COMPLEX_REAL(X) X(carg) X(cimag) X(creal)
#define COMPLEX_COMPLEX(X) X(conj) X(cproj)
#define TWO(X)                                                                                     \
  X(pow) X(atan2) X(copysign) X(fdim) X(fmax) X(fmin) X(fmod) X(hypot) X(nextafter) X(remainder)
/* And fma, with three generic parameters; frexp, ldexp, scalbn, scalbln and
 * nexttoward, with one generic parameter and another; and remquo, with two
 * and a pointer: 33 + 5 + 3 + 2 + 10 + 1 + 5 + 1 = 60. */

#define TYPE(e)                                                                                    \
  _Generic((e),                                                                                    \
      float: 1,                                                                                    \
      double: 2,                                                                                   \
      long double: 3,                                                                              \
      _Complex float: 4,                                                                           \
      _Complex double: 5,                                                                          \
      _Complex long double: 6,                                                                     \
      int: 7,                                                                                      \
      long: 8,                                                                                     \
      long long: 9,                                                                                \
      default: 0)

/* A: each macro has the result type of its double function, which is what
 * the parenthesized name calls, for bit-precise arguments from the
 * narrowest to the widest this target has (BITINT_MAXWIDTH is 128). */
#define A_ONE(f)                                                                                   \
  static_assert(TYPE(f((_BitInt(2))0)) == TYPE((f)(1.0)));                                         \
  static_assert(TYPE(f((unsigned _BitInt(1))0)) == TYPE((f)(1.0)));                                \
  static_assert(TYPE(f((_BitInt(40))0)) == TYPE((f)(1.0)));                                        \
  static_assert(TYPE(f((unsigned _BitInt(128))0)) == TYPE((f)(1.0)));
REAL_ONE(A_ONE)
INTEGER_ONE(A_ONE)
COMPLEX_REAL(A_ONE)
COMPLEX_COMPLEX(A_ONE)
/* Two generic parameters: the usual arithmetic conversions decide. */
#define A_TWO(f)                                                                                   \
  static_assert(TYPE(f((_BitInt(40))0, (unsigned _BitInt(128))0)) == TYPE((f)(1.0, 1.0)));         \
  static_assert(TYPE(f((_BitInt(40))0, 1.0f)) == TYPE((f)(1.0, 1.0)));                             \
  static_assert(TYPE(f(1.0f, (unsigned _BitInt(1))0)) == TYPE((f)(1.0, 1.0)));                     \
  static_assert(TYPE(f((_BitInt(2))0, 1.0L)) == TYPE((f##l)(1.0L, 1.0L)));
TWO(A_TWO)
static_assert(TYPE(fma((_BitInt(40))0, (unsigned _BitInt(70))0, (_BitInt(128))0)) == 2);
static_assert(TYPE(fma(1.0f, (_BitInt(40))0, 1.0f)) == 2);
static_assert(TYPE(fma(1.0f, 1.0f, (_BitInt(40))0)) == 2);
static_assert(TYPE(fma(1.0L, (_BitInt(40))0, 1.0f)) == 3);
static_assert(TYPE(frexp((_BitInt(40))0, (int *)0)) == 2);
static_assert(TYPE(ldexp((_BitInt(40))0, 1)) == 2);
static_assert(TYPE(scalbn((unsigned _BitInt(70))0, 1)) == 2);
static_assert(TYPE(scalbln((_BitInt(128))0, 1L)) == 2);
static_assert(TYPE(nexttoward((_BitInt(40))0, 1.0L)) == 2);
static_assert(TYPE(remquo((_BitInt(40))0, (unsigned _BitInt(1))0, (int *)0)) == 2);
static_assert(TYPE(remquo((_BitInt(40))0, 1.0L, (int *)0)) == 3);
/* With a complex argument, pow calls cpow, in the type the conversions give. */
static_assert(TYPE(pow((_BitInt(40))0, (_Complex float)0)) == 5);
static_assert(TYPE(pow((_Complex long double)0, (unsigned _BitInt(70))0)) == 6);
/* A parenthesized name is still the function. */
static_assert(TYPE((sin)(1.0f)) == 2);

/* B: arguments of six bit-precise types, signed and unsigned. */
static _BitInt(2) s2 = -2;
static unsigned _BitInt(1) u1 = 1;
static _BitInt(40) s40 = -7;
static unsigned _BitInt(70) u70 = 1000000;
static _BitInt(128) s128 = -((_BitInt(128))1 << 126);
static unsigned _BitInt(128) u128 = ~(unsigned _BitInt(128))0;
#define ARGUMENTS(X, f) X(f, s2) X(f, u1) X(f, s40) X(f, u70) X(f, s128) X(f, u128)

static int failures;
static int calls;

static void check(bool ok, const char *call) {
  calls++;
  if (!ok) {
    failures++;
    printf("FAIL %s\n", call);
  }
}

/* The same bits: a NaN equals a NaN, and -0 differs from +0. */
static bool same(double x, double y) { return memcmp(&x, &y, sizeof x) == 0; }
static bool same_l(long double x, long double y) { return memcmp(&x, &y, sizeof x) == 0; }
static bool same_c(_Complex double x, _Complex double y) {
  return same(creal(x), creal(y)) && same(cimag(x), cimag(y));
}
static bool same_cl(_Complex long double x, _Complex long double y) {
  return same_l(creal(x), creal(y)) && same_l(cimag(x), cimag(y));
}

/* Each macro gives for a bit-precise argument exactly what it gives for the
 * same value converted to double: the argument is "regarded as having type
 * double" (7.27 paragraph 7). */
#define B_REAL(f, x) check(same(f(x), f((double)x)), #f "(" #x ")");
#define B_INTEGER(f, x) check((long long)f(x) == (long long)f((double)x), #f "(" #x ")");
#define B_COMPLEX(f, x) check(same_c(f(x), f((double)x)), #f "(" #x ")");
#define B_REAL_ALL(f) ARGUMENTS(B_REAL, f)
#define B_INTEGER_ALL(f) ARGUMENTS(B_INTEGER, f)
#define B_COMPLEX_ALL(f) ARGUMENTS(B_COMPLEX, f)
/* Two generic parameters, with each other, float or long double. */
#define B_TWO(f)                                                                                   \
  check(same(f(s40, u128), f((double)s40, (double)u128)), #f "(s40, u128)");                       \
  check(same(f(s2, 1.5f), f((double)s2, 1.5f)), #f "(s2, 1.5f)");                                  \
  check(same(f(0.75f, u70), f(0.75f, (double)u70)), #f "(0.75f, u70)");                            \
  check(same_l(f(u1, 1.5L), f((double)u1, 1.5L)), #f "(u1, 1.5L)");

static void values(void) {
  REAL_ONE(B_REAL_ALL)
  INTEGER_ONE(B_INTEGER_ALL)
  COMPLEX_REAL(B_REAL_ALL)
  COMPLEX_COMPLEX(B_COMPLEX_ALL)
  TWO(B_TWO)
  check(same(fma(s40, u70, s128), fma((double)s40, (double)u70, (double)s128)),
        "fma(s40, u70, s128)");
  check(same(fma(0.75f, s40, 0.5f), fma(0.75f, (double)s40, 0.5f)), "fma(0.75f, s40, 0.5f)");
  check(same_l(fma(1.5L, s40, 0.5f), fma(1.5L, (double)s40, 0.5f)), "fma(1.5L, s40, 0.5f)");
  int e1 = 0, e2 = 1;
  check(same(frexp(s128, &e1), frexp((double)s128, &e2)) && e1 == e2, "frexp(s128, &e)");
  check(same(ldexp(s40, 3), ldexp((double)s40, 3)), "ldexp(s40, 3)");
  check(same(scalbn(u70, -3), scalbn((double)u70, -3)), "scalbn(u70, -3)");
  check(same(scalbln(s128, -100L), scalbln((double)s128, -100L)), "scalbln(s128, -100L)");
  check(same(nexttoward(s40, 0.0L), nexttoward((double)s40, 0.0L)), "nexttoward(s40, 0.0L)");
  int q1 = 0, q2 = 1;
  _BitInt(8) three = 3;
  check(same(remquo(s40, three, &q1), remquo((double)s40, (double)three, &q2)) && q1 == q2,
        "remquo(s40, three, &q)");
  check(same_l(remquo(s40, 2.5L, &q1), remquo((double)s40, 2.5L, &q2)) && q1 == q2,
        "remquo(s40, 2.5L, &q)");
  check(same_c(pow(s40, 0.5f + 1.0f * I), pow((double)s40, 0.5f + 1.0f * I)),
        "pow(s40, 0.5f + 1.0f * I)");
  check(same_cl(pow(0.5L + 1.0L * I, u70), pow(0.5L + 1.0L * I, (double)u70)),
        "pow(0.5L + 1.0L * I, u70)");
}

/* Each argument is evaluated once. */
static int evaluations;
static _BitInt(40) next(void) {
  evaluations++;
  return s40;
}

/* Calls in mixed types build with these warnings as errors: the macros
 * convert each argument explicitly. */
#pragma clang diagnostic push
#pragma clang diagnostic error "-Wconversion"
#pragma clang diagnostic error "-Wdouble-promotion"
#pragma clang diagnostic error "-Wfloat-conversion"
static void quiet(void) {
  double a = sin(u128) + atan2(s128, 1.0f) + fma(u70, s2, u1) + carg(s40);
  long b = lrint(s40);
  long double c = pow(s40, 2.0L);
  _Complex double z = pow(s40, 1.0f + 1.0f * I);
  printf("sin(u128) + atan2(s128, 1.0f) + fma(u70, s2, u1) + carg(s40) = %a\n", a);
  printf("lrint(s40) = %ld, pow(s40, 2.0L) = %La, pow(s40, 1.0f + 1.0f * I) = %a%+ai\n", b,
         c, creal(z), cimag(z));
}
#pragma clang diagnostic pop

int main(void) {
  values();
  printf("tgmath-bit-precise: %d calls give what the same value converted to double gives\n",
         calls);
  printf("sin(s40) = %a, pow(u128, 0.5f) = %a, cbrt(s128) = %a\n", sin(s40), pow(u128, 0.5f),
         cbrt(s128));
  quiet();
  int q = 0;
  int e = 0;
  double r = sin(next()) + pow(next(), next()) + fma(next(), next(), next()) + carg(next()) +
             ldexp(next(), 2) + remquo(next(), next(), &q) + (double)lrint(next()) +
             creal(conj(next())) + frexp(next(), &e);
  printf("evaluations: %d for 13 arguments (%a)\n", evaluations, r);
  printf("%d failures\n", failures);
  return failures != 0;
}

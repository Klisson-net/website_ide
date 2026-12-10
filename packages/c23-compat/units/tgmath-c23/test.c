/* Test for unit "tgmath-c23" (C23 7.27): the type-generic macros for the
 * functions C23 adds to <math.h>.
 *
 * 1. Each macro calls the function that 7.27 selects (A): for every real
 *    argument type, the type of its result is that of the selected
 *    function. float, double and long double select their own function;
 *    integers of any type count as double; two or three generic arguments
 *    combine by the usual arithmetic conversions, so fmaximum(1, 2.0f) is
 *    a double. Where the result type cannot tell, the value does: fadd and
 *    the other f macros call the l function for a long double argument,
 *    and the d macros always do, so their results on long double values
 *    that double cannot hold are rounded once; llogb of a long double
 *    beyond double's range sees the long double.
 * 2. Each macro passes its arguments in order and gives the selected
 *    function's value, for each argument type, with arguments for which
 *    the functions of a family differ (a NaN for the _num forms).
 * 3. Each argument is evaluated once.
 * 4. (sinpi)(x), in parentheses, is the double function, not the macro.
 * 5. Calls in mixed types compile without the conversion warnings a program
 *    may turn on.
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <limits.h>
#include <stdio.h>
#include <tgmath.h>

#define TYPE(e) _Generic((e), float: 'f', double: 'd', long double: 'l', long: 'L', default: '?')

/* One generic parameter and a result of its type; the extra arguments, if
 * any, follow the generic one. Integers count as double. */
#define ONE(m, ...)                                                                                \
  static_assert(TYPE(m(1.0f __VA_ARGS__)) == 'f' && TYPE(m(1.0 __VA_ARGS__)) == 'd' &&             \
                    TYPE(m(1.0L __VA_ARGS__)) == 'l' && TYPE(m(1 __VA_ARGS__)) == 'd' &&           \
                    TYPE(m(true __VA_ARGS__)) == 'd' && TYPE(m((char)1 __VA_ARGS__)) == 'd' &&     \
                    TYPE(m(1ULL __VA_ARGS__)) == 'd' &&                                            \
                    TYPE(m((_BitInt(40))1 __VA_ARGS__)) == 'd',                                    \
                #m)
ONE(acospi);
ONE(asinpi);
ONE(atanpi);
ONE(cospi);
ONE(sinpi);
ONE(tanpi);
ONE(exp10);
ONE(exp10m1);
ONE(exp2m1);
ONE(log10p1);
ONE(log2p1);
ONE(logp1);
ONE(compoundn, , 2);
ONE(pown, , 2);
ONE(rootn, , 2);
ONE(rsqrt);
ONE(roundeven);
ONE(fromfp, , FP_INT_UPWARD, 8);
ONE(ufromfp, , FP_INT_UPWARD, 8);
ONE(fromfpx, , FP_INT_UPWARD, 8);
ONE(ufromfpx, , FP_INT_UPWARD, 8);
ONE(nextup);
ONE(nextdown);
static_assert(TYPE(llogb(1.0f)) == 'L' && TYPE(llogb(1.0L)) == 'L' && TYPE(llogb(1)) == 'L');

/* Two generic parameters: the usual arithmetic conversions, an integer
 * counting as double. */
#define TWO(m)                                                                                     \
  static_assert(TYPE(m(1.0f, 1.0f)) == 'f' && TYPE(m(1.0f, 1.0)) == 'd' &&                         \
                    TYPE(m(1.0f, 1.0L)) == 'l' && TYPE(m(1.0f, 1)) == 'd' &&                       \
                    TYPE(m(1.0, 1.0f)) == 'd' && TYPE(m(1.0, 1.0)) == 'd' &&                       \
                    TYPE(m(1.0, 1.0L)) == 'l' && TYPE(m(1.0, 1)) == 'd' &&                         \
                    TYPE(m(1.0L, 1.0f)) == 'l' && TYPE(m(1.0L, 1)) == 'l' &&                       \
                    TYPE(m(1, 1.0f)) == 'd' && TYPE(m(1, 1.0L)) == 'l' && TYPE(m(1, 1)) == 'd' &&  \
                    TYPE(m(1.0f, (short)1)) == 'd',                                                \
                #m)
TWO(atan2pi);
TWO(powr);
TWO(fmaximum);
TWO(fminimum);
TWO(fmaximum_mag);
TWO(fminimum_mag);
TWO(fmaximum_num);
TWO(fminimum_num);
TWO(fmaximum_mag_num);
TWO(fminimum_mag_num);

/* The macros of the functions that round to a narrower type return the
 * type of their prefix, whatever the arguments. */
#define NARROW(m, t, ...)                                                                          \
  static_assert(TYPE(m(1.0f __VA_ARGS__)) == t && TYPE(m(1.0 __VA_ARGS__)) == t &&                 \
                    TYPE(m(1.0L __VA_ARGS__)) == t && TYPE(m(1 __VA_ARGS__)) == t,                 \
                #m)
NARROW(fadd, 'f', , 1.0f);
NARROW(fsub, 'f', , 1.0);
NARROW(fmul, 'f', , 1.0L);
NARROW(fdiv, 'f', , 1);
NARROW(ffma, 'f', , 1.0, 1.0f);
NARROW(fsqrt, 'f');
NARROW(dadd, 'd', , 1.0f);
NARROW(dsub, 'd', , 1.0);
NARROW(dmul, 'd', , 1.0L);
NARROW(ddiv, 'd', , 1);
NARROW(dfma, 'd', , 1.0, 1.0f);
NARROW(dsqrt, 'd');

/* In parentheses, the name is the double function. */
static_assert(TYPE((sinpi)(1.0f)) == 'd' && TYPE((fmaximum)(1.0f, 1.0f)) == 'd');

static int failures;
#define EXPECT(condition, ...)                                                                     \
  do {                                                                                             \
    if (!(condition)) {                                                                            \
      printf("FAIL line %d: ", __LINE__);                                                          \
      printf(__VA_ARGS__);                                                                         \
      printf("\n");                                                                                \
      failures++;                                                                                  \
    }                                                                                              \
  } while (0)

/* Equal, counting two NaNs as equal. */
static int same(long double a, long double b) { return a == b || (a != a && b != b); }

static long checked;
/* The macro on x in each type against the function of that type, called
 * directly; the extra arguments follow x. */
#define VALUES(m, x, ...)                                                                          \
  do {                                                                                             \
    EXPECT(same(m((float)(x)__VA_ARGS__), (m##f)((float)(x)__VA_ARGS__)), #m " float");            \
    EXPECT(same(m((double)(x)__VA_ARGS__), (m)((double)(x)__VA_ARGS__)), #m " double");            \
    EXPECT(same(m((long double)(x)__VA_ARGS__), (m##l)((long double)(x)__VA_ARGS__)),              \
           #m " long double");                                                                     \
    EXPECT(same(m((int)(x)__VA_ARGS__), (m)((double)(int)(x)__VA_ARGS__)), #m " int");             \
    checked += 4;                                                                                  \
  } while (0)
/* Two generic arguments, in each type, against the function of that type.
 * VALUES2_NAN leaves out integers, for a NaN argument. */
#define VALUES2(m, x, y)                                                                           \
  do {                                                                                             \
    EXPECT(same(m((float)(x), (float)(y)), (m##f)((float)(x), (float)(y))), #m " float");          \
    EXPECT(same(m((double)(x), (float)(y)), (m)((double)(x), (double)(y))), #m " double");         \
    EXPECT(same(m((float)(x), (long double)(y)), (m##l)((long double)(x), (long double)(y))),      \
           #m " long double");                                                                     \
    EXPECT(same(m((int)(x), (int)(y)), (m)((double)(int)(x), (double)(int)(y))), #m " int");       \
    checked += 4;                                                                                  \
  } while (0)
#define VALUES2_NAN(m, y)                                                                          \
  do {                                                                                             \
    EXPECT(same(m(NAN, (float)(y)), (m##f)(NAN, (float)(y))), #m " float");                        \
    EXPECT(same(m((double)NAN, (y)), (m)(NAN, (double)(y))), #m " double");                        \
    EXPECT(same(m((long double)NAN, (y)), (m##l)(NAN, (long double)(y))), #m " long double");      \
    checked += 3;                                                                                  \
  } while (0)

static int evaluations;
static double counted(double v) {
  evaluations++;
  return v;
}

/* Compiled with these warnings as errors: the macros convert their
 * arguments as a call does, without a warning of their own. */
#pragma clang diagnostic push
#pragma clang diagnostic error "-Wconversion"
#pragma clang diagnostic error "-Wdouble-promotion"
#pragma clang diagnostic error "-Wfloat-conversion"
static long double quiet(float f, double d, long double l, int i, long long n) {
  double r1 = fmaximum(f, d), r2 = powr(i, f), r3 = ddiv(i, d), r4 = sinpi(n);
  long double r5 = atan2pi(l, i);
  float r6 = compoundn(f, n), r7 = fadd(l, f), r8 = ffma(f, d, l);
  long r9 = llogb(i);
  return (long double)(r1 + r2 + r3 + r4) + r5 + (long double)(r6 + r7 + r8) + (long double)r9;
}
#pragma clang diagnostic pop

int main(void) {
  VALUES(acospi, 0.5);
  VALUES(asinpi, 0.5);
  VALUES(atanpi, 2);
  VALUES(cospi, 0.25);
  VALUES(sinpi, 1.0 / 6);
  VALUES(tanpi, 0.125);
  VALUES(exp10, 3);
  VALUES(exp10m1, 2);
  VALUES(exp2m1, 5);
  VALUES(log10p1, 99);
  VALUES(log2p1, 7);
  VALUES(logp1, 3);
  VALUES(compoundn, 1.5, , 3);
  VALUES(pown, 3, , -2);
  VALUES(rootn, 27, , 3);
  VALUES(rsqrt, 4);
  VALUES(roundeven, 2.5);
  VALUES(fromfp, 2.5, , FP_INT_UPWARD, 8);
  VALUES(ufromfp, 2.5, , FP_INT_DOWNWARD, 8);
  VALUES(fromfpx, -2.5, , FP_INT_TONEAREST, 8);
  VALUES(ufromfpx, 3.5, , FP_INT_TONEARESTFROMZERO, 8);
  VALUES(nextup, 1);
  VALUES(nextdown, 1);
  VALUES(llogb, 1000);
  VALUES2(atan2pi, 1, 2);
  VALUES2(powr, 2, 3);
  VALUES2(fmaximum, 3, -5);
  VALUES2(fminimum, 3, -5);
  VALUES2(fmaximum_mag, 3, -5);
  VALUES2(fminimum_mag, 3, -5);
  VALUES2(fmaximum_num, 3, -5);
  VALUES2(fminimum_num, 3, -5);
  VALUES2(fmaximum_mag_num, 3, -5);
  VALUES2(fminimum_mag_num, 3, -5);
  /* a NaN tells the _num forms from the others */
  VALUES2_NAN(fmaximum, 2);
  VALUES2_NAN(fminimum, 2);
  VALUES2_NAN(fmaximum_mag, 2);
  VALUES2_NAN(fminimum_mag, 2);
  VALUES2_NAN(fmaximum_num, 2);
  VALUES2_NAN(fminimum_num, 2);
  VALUES2_NAN(fmaximum_mag_num, 2);
  VALUES2_NAN(fminimum_mag_num, 2);
  printf("tgmath: %ld calls compared with the function they select\n", checked);

  /* The selections that the result type cannot show. 2^-24 + 2^-80 rounds
   * to 2^-24 as a double, and 1 + 2^-24 is halfway between two floats: so
   * the f macros give 1 + 2^-23 only if they call the l function with the
   * long double value. Likewise for the d macros with 2^-53 + 2^-110 and
   * 1 + 2^-53, halfway between two doubles. */
  const long double a = 0x1p-24L + 0x1p-80L, b = 0x1p-53L + 0x1p-110L;
  const long double s = 0x1.000002000001p0L + 0x1p-80L; /* (1 + 2^-24)^2 + 2^-80 */
  const long double t = 0x1.0000000000001p0L + 0x1p-106L + 0x1p-80L; /* (1 + 2^-53)^2 + 2^-80 */
  EXPECT(fadd(1.0L, a) == 0x1.000002p0f && fadd(1.0, (double)a) == 1.0f, "fadd");
  EXPECT(fsub(1.0L, -a) == 0x1.000002p0f && fsub(1.0, -(double)a) == 1.0f, "fsub");
  EXPECT(fmul(1.0L + a, 1.0f) == 0x1.000002p0f && fmul((double)(1.0L + a), 1.0f) == 1.0f, "fmul");
  EXPECT(fdiv(1.0L + a, 1) == 0x1.000002p0f && fdiv((double)(1.0L + a), 1) == 1.0f, "fdiv");
  EXPECT(ffma(1.0L, a, 1.0f) == 0x1.000002p0f && ffma(1.0, (double)a, 1.0f) == 1.0f, "ffma");
  EXPECT(fsqrt(s) == 0x1.000002p0f && fsqrt((double)s) == 1.0f, "fsqrt");
  EXPECT(dadd(1.0L, b) == 0x1.0000000000001p0 && dadd(1.0, (double)b) == 1.0, "dadd");
  EXPECT(dsub(1.0L, -b) == 0x1.0000000000001p0 && dsub(1.0, -(double)b) == 1.0, "dsub");
  EXPECT(dmul(1.0L + b, 1) == 0x1.0000000000001p0 && dmul(1.0 + (double)b, 1.0f) == 1.0, "dmul");
  EXPECT(ddiv(1.0L + b, 1) == 0x1.0000000000001p0 && ddiv(1.0 + (double)b, 1.0f) == 1.0, "ddiv");
  EXPECT(dfma(b, 1.0f, 1) == 0x1.0000000000001p0 && dfma((double)b, 1.0f, 1) == 1.0, "dfma");
  EXPECT(dsqrt(t) == 0x1.0000000000001p0 && dsqrt((double)t) == 1.0, "dsqrt");
  EXPECT(llogb(0x1p16000L) == 16000 && llogb(0x1p100f) == 100 && llogb(3) == 1, "llogb");
  printf("fadd(1.0L, 0x1p-24L + 0x1p-80L) = %a, fadd(1.0, 0x1p-24) = %a\n",
         (double)fadd(1.0L, a), (double)fadd(1.0, (double)a));
  printf("dadd(1.0L, 0x1p-53L + 0x1p-110L) = %a, dadd(1.0, 0x1p-53) = %a\n", dadd(1.0L, b),
         dadd(1.0, (double)b));
  printf("llogb(0x1p16000L) = %ld, fmaximum(1, 2.0f) = %a (double), powr(2, 0.5f) = %a\n",
         llogb(0x1p16000L), fmaximum(1, 2.0f), powr(2, 0.5f));

  /* each argument once */
  evaluations = 0;
  double r = sinpi(counted(0.5)) + fmaximum(counted(1), counted(2)) +
             ffma(counted(1), counted(2), counted(3)) + compoundn(counted(1), 2) +
             fromfp(counted(2.5), FP_INT_UPWARD, 8) + dsqrt(counted(4));
  EXPECT(evaluations == 9, "%d evaluations for 9 arguments", evaluations);
  EXPECT(r == 1 + 2 + 5 + 4 + 3 + 2, "sum %a", r);

  long double q = quiet(0.5f, 0.5, 0.5L, 1, 2);
  printf("mixed types: %La\n", q);

  printf("%d failures\n", failures);
  return failures != 0;
}

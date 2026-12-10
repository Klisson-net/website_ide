/* Test for unit "math-iseqsig" (C23 7.12.17.7 and F.10.14.2).
 *
 * 1. iseqsig is a macro, and its result has type int for each of the nine
 *    pairs of real floating types.
 * 2. Every class of value against every other, in all nine pairs of types:
 *    zeros of both signs, the smallest and largest subnormals, the smallest
 *    normal value, 0.1, 0.5, 1 and its successor, -1, the largest values of
 *    both signs, FLT_MAX and FLT_TRUE_MIN, infinities of both signs, quiet
 *    NaNs of both signs and a signaling NaN, each in its own type. The
 *    reference reads the classes and encodings: two values are equal when
 *    neither is a NaN and both are zeros or have the same encoding once
 *    converted, exactly, to long double. So +0 equals -0, a NaN equals
 *    nothing, itself included, and 0.1f differs from 0.1.
 * 3. 99 999 random pairs for each pair of types against the same reference:
 *    two random values, a value and the same value converted to the other
 *    type, and a value converted there and back with its conversion.
 * 4. Each argument is evaluated exactly once, also when it is a NaN; and a
 *    NaN leaves errno alone, since this C library's math_errhandling has no
 *    MATH_ERRNO (7.12.1).
 * 5. iseqsig compiles without the warnings a program may turn on about ==
 *    on floating values and about implicit conversions: the program asked
 *    for that comparison.
 * SPDX-License-Identifier: MIT-0 */
#include <errno.h>
#include <float.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#ifndef iseqsig
#error "iseqsig must be a macro (7.12.17.7)"
#endif

#define IS_INT(e) _Generic((e), int: 1, default: 0)
static_assert(IS_INT(iseqsig(1.0f, 1.0f)) && IS_INT(iseqsig(1.0f, 1.0)) && IS_INT(iseqsig(1.0f, 1.0L)));
static_assert(IS_INT(iseqsig(1.0, 1.0f)) && IS_INT(iseqsig(1.0, 1.0)) && IS_INT(iseqsig(1.0, 1.0L)));
static_assert(IS_INT(iseqsig(1.0L, 1.0f)) && IS_INT(iseqsig(1.0L, 1.0)) && IS_INT(iseqsig(1.0L, 1.0L)));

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

/* Equal as C23 defines it, from the classes and encodings rather than with
 * ==. long double is binary128 here: its 16 bytes have no padding. */
static int reference(long double a, long double b) {
  if (isnan(a) || isnan(b)) return 0;
  if (fpclassify(a) == FP_ZERO && fpclassify(b) == FP_ZERO) return 1;
  return memcmp(&a, &b, sizeof a) == 0;
}

/* The values of each type: every class, and values that other types hold
 * too (0.1 rounds differently in each type). */
#define VALUES(S, T, PREFIX)                                                                       \
  static T values_##S[] = {                                                                        \
      0,                                                                                           \
      -(T)0,                                                                                       \
      PREFIX##_TRUE_MIN,                                                                           \
      PREFIX##_MIN - PREFIX##_TRUE_MIN,                                                            \
      PREFIX##_MIN,                                                                                \
      (T)0.1,                                                                                      \
      0.5,                                                                                         \
      1,                                                                                           \
      1 + PREFIX##_EPSILON,                                                                        \
      -1,                                                                                          \
      PREFIX##_MAX,                                                                                \
      -PREFIX##_MAX,                                                                               \
      FLT_MAX,                                                                                     \
      FLT_TRUE_MIN,                                                                                \
      (T)INFINITY,                                                                                 \
      -(T)INFINITY,                                                                                \
      (T)NAN,                                                                                      \
      -(T)NAN,                                                                                     \
      0, /* replaced by a signaling NaN in main */                                                 \
  };                                                                                               \
  enum { count_##S = sizeof values_##S / sizeof values_##S[0] };
VALUES(f, float, FLT)
VALUES(d, double, DBL)
VALUES(l, long double, LDBL)

static uint64_t state = 0x2545F4914F6CDD1Du;
static uint64_t next(void) {
  state ^= state << 13;
  state ^= state >> 7;
  state ^= state << 17;
  return state;
}
/* Any encoding, NaNs included. */
static float random_f(void) {
  uint32_t b = (uint32_t)next();
  float x;
  memcpy(&x, &b, sizeof x);
  return x;
}
static double random_d(void) {
  uint64_t b = next();
  double x;
  memcpy(&x, &b, sizeof x);
  return x;
}
static long double random_l(void) {
  unsigned __int128 b = (unsigned __int128)next() << 64 | next();
  long double x;
  memcpy(&x, &b, sizeof x);
  return x;
}

static long compared;

/* Types A and B: every value of A against every value of B, then random
 * pairs in turn: two random values, which are rarely equal; a random value
 * of A and the same converted to B, equal when B holds it exactly; and that
 * converted value with its conversion back to A, equal unless a NaN. */
#define PAIR(A, B, TA, TB)                                                                         \
  static void pair_##A##B(void) {                                                                  \
    for (int i = 0; i < count_##A; i++)                                                            \
      for (int j = 0; j < count_##B; j++) {                                                        \
        TA x = values_##A[i];                                                                      \
        TB y = values_##B[j];                                                                      \
        EXPECT(iseqsig(x, y) == reference(x, y), "iseqsig(%La, %La) as " #TA " and " #TB,          \
               (long double)x, (long double)y);                                                    \
        compared++;                                                                                \
      }                                                                                            \
    for (int i = 0; i < 99999; i++) {                                                              \
      TA x = random_##A();                                                                         \
      TB y = i % 3 ? (TB)x : random_##B();                                                         \
      if (i % 3 == 2) x = (TA)y;                                                                   \
      EXPECT(iseqsig(x, y) == reference(x, y), "iseqsig(%La, %La) as " #TA " and " #TB,            \
             (long double)x, (long double)y);                                                      \
      compared++;                                                                                  \
    }                                                                                              \
  }
PAIR(f, f, float, float)
PAIR(f, d, float, double)
PAIR(f, l, float, long double)
PAIR(d, f, double, float)
PAIR(d, d, double, double)
PAIR(d, l, double, long double)
PAIR(l, f, long double, float)
PAIR(l, d, long double, double)
PAIR(l, l, long double, long double)

/* Built with these warnings as errors, so the test fails to build if
 * iseqsig sets any of them off. */
#pragma clang diagnostic push
#pragma clang diagnostic error "-Wfloat-equal"
#pragma clang diagnostic error "-Wdouble-promotion"
#pragma clang diagnostic error "-Wconversion"
static int quiet(float f, double d, long double l) {
  return iseqsig(f, d) + iseqsig(d, l) + iseqsig(l, f) + iseqsig(f, f) + iseqsig(d, 0.5);
}
#pragma clang diagnostic pop

static int calls_x, calls_y;
static double counted_x(double v) {
  calls_x++;
  return v;
}
static long double counted_y(long double v) {
  calls_y++;
  return v;
}

int main(void) {
  values_f[count_f - 1] = __builtin_nansf("");
  values_d[count_d - 1] = __builtin_nans("");
  values_l[count_l - 1] = __builtin_nansl("");
  pair_ff();
  pair_fd();
  pair_fl();
  pair_df();
  pair_dd();
  pair_dl();
  pair_lf();
  pair_ld();
  pair_ll();
  printf("iseqsig: %ld pairs of values compared with the reference\n", compared);

  /* the cases that show what equality means here */
  volatile float tenth_f = 0.1f, half_f = 0.5f, zero_f = 0;
  volatile double tenth = 0.1, minus_zero = -0.0, nan_d = NAN;
  volatile long double half_l = 0.5L;
  printf("iseqsig(0.1f, 0.1) = %d, iseqsig(0.5f, 0.5L) = %d, iseqsig(-0.0, 0.0f) = %d, "
         "iseqsig(NAN, NAN) = %d\n",
         iseqsig(tenth_f, tenth), iseqsig(half_f, half_l), iseqsig(minus_zero, zero_f),
         iseqsig(nan_d, nan_d));

  /* each argument once, NaN or not */
  int equal = iseqsig(counted_x(1), counted_y(1));
  EXPECT(equal == 1 && calls_x == 1 && calls_y == 1, "iseqsig(1, 1) = %d, %d and %d evaluations",
         equal, calls_x, calls_y);
  int unordered = iseqsig(counted_x(NAN), counted_y(NAN));
  EXPECT(unordered == 0 && calls_x == 2 && calls_y == 2,
         "iseqsig(NAN, NAN) = %d, %d and %d evaluations", unordered, calls_x, calls_y);

  int quiet_result = quiet(0.5f, 0.5, 0.5L);
  EXPECT(quiet_result == 5, "%d of 5 comparisons of 0.5 in mixed types equal", quiet_result);

  /* the domain error of a NaN argument sets errno only with MATH_ERRNO */
  errno = 0;
  int r = iseqsig(nan_d, 1.0);
  EXPECT(r == 0 && errno == ((math_errhandling & MATH_ERRNO) ? EDOM : 0),
         "iseqsig(NAN, 1) = %d, errno %d, math_errhandling %d", r, errno, math_errhandling);
  printf("math_errhandling = %d, errno after iseqsig(NAN, 1.0): %d\n", math_errhandling, errno);

  printf("%d failures\n", failures);
  return failures != 0;
}

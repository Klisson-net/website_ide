/* Accuracy cases for unit "math-narrowing", checked by `pnpm accuracy`
 * against MPFR: every result must be correctly rounded.
 *
 * For each of the 18 functions: every combination of special arguments
 * (signed zeros, infinities, NaN, the extremes of both types, values at the
 * result type's overflow threshold), 3 000 random arguments spread over the
 * result type's whole range, subnormals included, and 3 000 hard cases. A
 * hard case has an exact result within about one unit of the argument type's
 * last place of a midpoint between two neighbours of the result type, the
 * place where computing in the argument type and then converting rounds
 * twice and goes wrong: for example x = m / y, so that x * y is near the
 * midpoint m. SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

enum { RANDOM = 3000, HARD = 3000 };

/* xorshift64*: the same sequence on every run. */
static uint64_t state = 0x9E3779B97F4A7C15u;
static uint64_t next(void) {
  state ^= state >> 12;
  state ^= state << 25;
  state ^= state >> 27;
  return state * 0x2545F4914F6CDD1Du;
}
static int between(int low, int high) { return low + (int)(next() % (uint64_t)(high - low + 1)); }

/* A random value with a random sign, `bits` random significant bits and an
 * exponent in [low, high]. */
static long double random_value(int bits, int low, int high) {
  long double m = 1;
  for (int got = 0; got < bits; got += 52) {
    int n = bits - got < 52 ? bits - got : 52;
    m += ldexpl((long double)(next() >> (64 - n)), -got - n);
  }
  m = ldexpl(m, between(low, high));
  return next() & 1 ? -m : m;
}

/* A midpoint between two neighbours of the result type near r. */
static long double midpoint_f(long double r) {
  float f = (float)r;
  if (!isfinite(f) || f == 0) f = FLT_MIN;
  return ((long double)f + (long double)nextafterf(f, INFINITY)) / 2;
}
static long double midpoint_d(long double r) {
  double d = (double)r;
  if (!isfinite(d) || d == 0) d = DBL_MIN;
  return ((long double)d + (long double)nextafter(d, INFINITY)) / 2;
}

/* Printing: double and long double arguments, float or double results. */
#define SHOW_double(x) printf(" %a", (double)(x))
#define SHOW_ld(x) printf(" %La", (long double)(x))
#define NEXT_double(x, to) nextafter(x, to)
#define NEXT_ld(x, to) nextafterl(x, to)

/* One pair of types. PREFIX and SUFFIX make the names (f...l), ARG is the
 * argument type (double or ld), CAST its <float.h> prefix and BITS its
 * precision, LOW and HIGH are exponents that cover the result type's range,
 * MIDPOINT moves a value to a midpoint of the result type, and TINY is a value
 * whose square is far below the range of ARG. */
#define CASES(PREFIX, SUFFIX, ARG, CAST, BITS, LOW, HIGH, MIDPOINT, TINY)                         \
  static void two_##PREFIX##SUFFIX(const char *name, ARG x, ARG y) {                              \
    ARG r = !strcmp(name + 1, "add" #SUFFIX)   ? (ARG)PREFIX##add##SUFFIX(x, y)                   \
            : !strcmp(name + 1, "sub" #SUFFIX) ? (ARG)PREFIX##sub##SUFFIX(x, y)                   \
            : !strcmp(name + 1, "mul" #SUFFIX) ? (ARG)PREFIX##mul##SUFFIX(x, y)                   \
                                               : (ARG)PREFIX##div##SUFFIX(x, y);                  \
    printf("%s", name);                                                                           \
    SHOW_##ARG(x);                                                                                \
    SHOW_##ARG(y);                                                                                \
    printf(" =");                                                                                 \
    SHOW_double(r);                                                                               \
    printf("\n");                                                                                 \
  }                                                                                               \
  static void all_##PREFIX##SUFFIX(void) {                                                        \
    static const char *const binary[] = {#PREFIX "add" #SUFFIX, #PREFIX "sub" #SUFFIX,            \
                                         #PREFIX "mul" #SUFFIX, #PREFIX "div" #SUFFIX};           \
    const ARG special[] = {0.0,                                                                   \
                           -0.0,                                                                  \
                           1,                                                                     \
                           -1,                                                                    \
                           (ARG)INFINITY,                                                         \
                           -(ARG)INFINITY,                                                        \
                           (ARG)NAN,                                                              \
                           (ARG)FLT_TRUE_MIN,                                                     \
                           (ARG)DBL_TRUE_MIN,                                                     \
                           (ARG)FLT_MAX,                                                          \
                           (ARG)DBL_MAX,                                                          \
                           CAST##_MAX,                                                            \
                           -CAST##_MAX,                                                           \
                           CAST##_TRUE_MIN,                                                       \
                           /* the overflow thresholds of float and double */                      \
                           (ARG)0x1.ffffffp+127L,                                                 \
                           (ARG)0x1.fffffffffffff8p+1023L};                                       \
    const int n = sizeof special / sizeof special[0];                                             \
    for (int op = 0; op < 4; op++) {                                                              \
      for (int i = 0; i < n; i++)                                                                 \
        for (int j = 0; j < n; j++) two_##PREFIX##SUFFIX(binary[op], special[i], special[j]);     \
      for (int k = 0; k < RANDOM; k++) {                                                          \
        ARG x = (ARG)random_value(BITS, LOW, HIGH);                                               \
        ARG y = (ARG)random_value(BITS, op < 2 ? LOW : LOW / 2, op < 2 ? HIGH : HIGH / 2);        \
        if (op < 2 && k % 2) y = (ARG)ldexpl(x, -between(0, BITS + 4)) * (k % 4 == 1 ? -1 : 1);   \
        two_##PREFIX##SUFFIX(binary[op], x, y);                                                   \
      }                                                                                           \
      for (int k = 0; k < HARD; k++) {                                                            \
        long double m = MIDPOINT(random_value(64, LOW + 10, HIGH - 3));                           \
        ARG y = (ARG)random_value(BITS, op < 2 ? LOW : -20, op < 2 ? HIGH : 20), x;               \
        switch (op) {                                                                             \
        case 0: x = (ARG)m - y; break;                                                            \
        case 1: x = (ARG)m + y; break;                                                            \
        case 2: x = (ARG)m / y; break;                                                            \
        default: x = (ARG)m * y; break;                                                           \
        }                                                                                         \
        if (op < 2 && k % 2) {                                                                    \
          /* x = m exactly and a tiny y: the sum rounds to m in ARG. */                           \
          x = (ARG)m;                                                                             \
          y = (ARG)ldexpl(random_value(BITS, 0, 0), ilogbl(m) - BITS - between(1, 40));           \
        }                                                                                         \
        two_##PREFIX##SUFFIX(binary[op], x, y);                                                   \
      }                                                                                           \
    }                                                                                             \
    /* sqrt: specials, random, and x = m * m so that sqrt(x) is near m. */                        \
    for (int i = 0; i < n; i++) {                                                                 \
      printf(#PREFIX "sqrt" #SUFFIX);                                                             \
      SHOW_##ARG(special[i]);                                                                     \
      printf(" =");                                                                               \
      SHOW_double(PREFIX##sqrt##SUFFIX(special[i]));                                              \
      printf("\n");                                                                               \
    }                                                                                             \
    for (int k = 0; k < RANDOM + HARD; k++) {                                                     \
      ARG x;                                                                                      \
      if (k < RANDOM) x = (ARG)fabsl(random_value(BITS, 2 * LOW, 2 * HIGH));                      \
      else {                                                                                      \
        long double m = fabsl(MIDPOINT(random_value(64, LOW + 10, HIGH - 3)));                    \
        x = (ARG)m * (ARG)m;                                                                      \
        /* or one of its neighbours, whose square root is just beside m */                        \
        if (k % 3) x = NEXT_##ARG(x, k % 3 == 1 ? INFINITY : 0);                                  \
      }                                                                                           \
      printf(#PREFIX "sqrt" #SUFFIX);                                                             \
      SHOW_##ARG(x);                                                                              \
      printf(" =");                                                                               \
      SHOW_double(PREFIX##sqrt##SUFFIX(x));                                                       \
      printf("\n");                                                                               \
    }                                                                                             \
    /* fma: special triples, random, and z = m - x * y so that the result is near m. */           \
    for (int i = 0; i < n; i += 2)                                                                \
      for (int j = 1; j < n; j += 2)                                                              \
        for (int l = 0; l < n; l++) {                                                             \
          printf(#PREFIX "fma" #SUFFIX);                                                          \
          SHOW_##ARG(special[i]);                                                                 \
          SHOW_##ARG(special[j]);                                                                 \
          SHOW_##ARG(special[l]);                                                                 \
          printf(" =");                                                                           \
          SHOW_double(PREFIX##fma##SUFFIX(special[i], special[j], special[l]));                   \
          printf("\n");                                                                           \
        }                                                                                         \
    /* products far below the arguments' range, whose zero results keep the */                    \
    /* exact result's sign */                                                                     \
    for (int i = 0; i < 8; i++) {                                                                 \
      ARG x = i & 1 ? -TINY : TINY, y = i & 2 ? -TINY : TINY, z = i & 4 ? -(ARG)0 : 0;            \
      printf(#PREFIX "fma" #SUFFIX);                                                              \
      SHOW_##ARG(x);                                                                              \
      SHOW_##ARG(y);                                                                              \
      SHOW_##ARG(z);                                                                              \
      printf(" =");                                                                               \
      SHOW_double(PREFIX##fma##SUFFIX(x, y, z));                                                  \
      printf("\n");                                                                               \
    }                                                                                             \
    for (int k = 0; k < RANDOM + HARD; k++) {                                                     \
      ARG x = (ARG)random_value(BITS, LOW / 2, HIGH / 2);                                         \
      ARG y = (ARG)random_value(BITS, LOW / 2, HIGH / 2);                                         \
      ARG z = (ARG)random_value(BITS, LOW, HIGH);                                                 \
      if (k >= RANDOM) z = (ARG)MIDPOINT(random_value(64, LOW + 10, HIGH - 3)) - x * y;           \
      if (k % 7 == 0) z = (ARG)ldexpl(random_value(BITS, 0, 0), ilogbl(x * y) + between(-5, 60)); \
      if (k % 11 == 0) y = (ARG)ldexpl(random_value(BITS, 0, 0), LOW - BITS - ilogbl(x));         \
      printf(#PREFIX "fma" #SUFFIX);                                                              \
      SHOW_##ARG(x);                                                                              \
      SHOW_##ARG(y);                                                                              \
      SHOW_##ARG(z);                                                                              \
      printf(" =");                                                                               \
      SHOW_double(PREFIX##fma##SUFFIX(x, y, z));                                                  \
      printf("\n");                                                                               \
    }                                                                                             \
  }

typedef long double ld;
CASES(f, , double, DBL, 53, -160, 130, midpoint_f, 0x1p-600)
CASES(f, l, ld, LDBL, 113, -160, 130, midpoint_f, 0x1p-9000L)
CASES(d, l, ld, LDBL, 113, -1090, 1025, midpoint_d, 0x1p-9000L)

int main(void) {
  all_f();
  all_fl();
  all_dl();
  return 0;
}

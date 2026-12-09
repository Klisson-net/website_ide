/* Accuracy cases for unit "math-pi": scripts/accuracy.ts compares each line
 * with MPFR. For each of the 21 functions: special arguments, random
 * arguments over the whole range of the type (subnormals included), and
 * arguments where the result changes fastest or is hardest to get right:
 * next to the multiples of 1/2 for sinpi, cospi and tanpi, next to ±1 for
 * asinpi and acospi, and |y| close to |x| or far from it for atan2pi.
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>

enum { RANDOM = 1500, TINY = 300, NEAR = 600 };

static uint64_t state = 0x853C49E6748FEA9Bu;
static uint64_t next(void) {
  state ^= state << 13;
  state ^= state >> 7;
  state ^= state << 17;
  return state;
}
static int between(int low, int high) { return low + (int)(next() % (uint64_t)(high - low + 1)); }

/* A random value with `bits` significant bits, a random sign and an exponent
 * in [low, high]: exact in a type of that precision when the exponent is in
 * its normal range. */
static long double random_value(int bits, int low, int high) {
  unsigned __int128 m = (unsigned __int128)next() << 64 | next() | (unsigned __int128)1 << 127;
  long double x = ldexpl((long double)(m >> (128 - bits)), between(low, high) - (bits - 1));
  return next() & 1 ? -x : x;
}

#define SHOW_f(x) printf(" %a", (double)(x))
#define SHOW_d(x) printf(" %a", (double)(x))
#define SHOW_l(x) printf(" %La", (long double)(x))

/* One type: ID names the helpers (f, d, l), FSUF is the suffix of the
 * function names (f, nothing, l) and NAME_SUF the same as a string, T the
 * type, BITS its precision, LOW the exponent of its smallest subnormal, HIGH
 * its largest exponent, and TINY_EXP the exponent below which sinpi and tanpi
 * take their scaled path. */
#define CASES(ID, FSUF, NAME_SUF, T, BITS, LOW, HIGH, TINY_EXP)                                    \
  static void one_##ID(const char *name, T (*f)(T), T x) {                                         \
    printf("%s", name);                                                                            \
    SHOW_##ID(x);                                                                                  \
    printf(" =");                                                                                  \
    SHOW_##ID(f(x));                                                                               \
    printf("\n");                                                                                  \
  }                                                                                                \
  static void two_##ID(T y, T x) {                                                                 \
    printf("atan2pi" NAME_SUF);                                                                    \
    SHOW_##ID(y);                                                                                  \
    SHOW_##ID(x);                                                                                  \
    printf(" =");                                                                                  \
    SHOW_##ID(atan2pi##FSUF(y, x));                                                                \
    printf("\n");                                                                                  \
  }                                                                                                \
  static T random_##ID(int low, int high) { return (T)random_value(BITS, low, high); }             \
  static void all_##ID(void) {                                                                     \
    const T special[] = {0,                                                                        \
                         -(T)0,                                                                    \
                         (T)INFINITY,                                                              \
                         -(T)INFINITY,                                                             \
                         (T)NAN,                                                                   \
                         0.25,                                                                     \
                         -0.25,                                                                    \
                         0.5,                                                                      \
                         -0.5,                                                                     \
                         0.75,                                                                     \
                         1,                                                                        \
                         -1,                                                                       \
                         1.5,                                                                      \
                         -1.5,                                                                     \
                         2,                                                                        \
                         2.5,                                                                      \
                         -3,                                                                       \
                         1000000.5,                                                                \
                         1 / (T)3,                                                                 \
                         (T)ldexpl(1, BITS - 1) - (T)0.5,                                          \
                         (T)ldexpl(1, BITS - 1),                                                   \
                         (T)ldexpl(1, BITS) - 1,                                                   \
                         (T)ldexpl(1, BITS),                                                       \
                         (T)ldexpl(1, BITS + 1),                                                   \
                         (T)ldexpl(1, HIGH),                                                       \
                         (T)ldexpl(1, LOW),                                                        \
                         -(T)ldexpl(1, LOW),                                                       \
                         (T)ldexpl(1, LOW + BITS - 1),                                             \
                         (T)ldexpl(1, TINY_EXP),                                                   \
                         (T)ldexpl(1, TINY_EXP - 1),                                               \
                         -(T)ldexpl(1, TINY_EXP) * (T)1.5,                                         \
                         1 + (T)ldexpl(1, 1 - BITS),                                               \
                         1 - (T)ldexpl(1, -BITS),                                                  \
                         -1 + (T)ldexpl(1, -BITS),                                                 \
                         0.5 + (T)ldexpl(1, -BITS),                                                \
                         0.5 - (T)ldexpl(1, -BITS - 1)};                                           \
    const int n = (int)(sizeof special / sizeof special[0]);                                       \
    static const char *const names[] = {"sinpi" NAME_SUF, "cospi" NAME_SUF, "tanpi" NAME_SUF,      \
                                        "asinpi" NAME_SUF, "acospi" NAME_SUF, "atanpi" NAME_SUF};  \
    T (*const functions[])(T) = {sinpi##FSUF, cospi##FSUF, tanpi##FSUF,                            \
                                 asinpi##FSUF, acospi##FSUF, atanpi##FSUF};                        \
    for (int k = 0; k < 6; k++) {                                                                  \
      for (int i = 0; i < n; i++) one_##ID(names[k], functions[k], special[i]);                    \
      /* random arguments: over the main range, then far below it */                               \
      bool arc = k >= 3, unit = k == 3 || k == 4;                                                  \
      for (int i = 0; i < RANDOM; i++) {                                                           \
        T x = random_##ID(-60, unit ? -1 : arc ? 80 : i % 3 ? 1 : BITS + 1);                       \
        one_##ID(names[k], functions[k], x);                                                       \
      }                                                                                            \
      /* tiny arguments, a quarter of them subnormal, and a quarter next to the                    \
       * smallest normal value, where the results become subnormal */                              \
      for (int i = 0; i < TINY; i++) {                                                             \
        T x = i % 4 == 1 ? random_##ID(LOW + BITS - 4, LOW + BITS + 1)                             \
                         : random_##ID(LOW + BITS - 1, -60) *                                      \
                               (i % 4 ? 1 : (T)ldexpl(1, between(1 - BITS, 0)));                   \
        one_##ID(names[k], functions[k], x);                                                       \
      }                                                                                            \
      for (int i = 0; i < NEAR; i++) {                                                             \
        T x;                                                                                       \
        if (!arc) {                                                                                \
          /* next to a multiple of 1/2 */                                                          \
          long double half = (long double)between(0, 1 << 20) / 2;                                 \
          int e = half >= 1 ? ilogbl(half) : 0;                                                    \
          x = (T)(half + random_value(BITS, e - BITS + 1, -2));                                    \
        } else if (unit) {                                                                         \
          /* next to ±1 */                                                                         \
          x = (T)copysignl(1 - fabsl(random_value(BITS, -BITS, -1)), random_value(1, 0, 0));       \
        } else {                                                                                   \
          /* next to ±1, and very large */                                                         \
          x = i % 2 ? (T)(1 + random_value(BITS, -BITS - 10, -2)) : random_##ID(60, HIGH);         \
        }                                                                                          \
        one_##ID(names[k], functions[k], x);                                                       \
      }                                                                                            \
    }                                                                                              \
    for (int i = 0; i < n; i += 2)                                                                 \
      for (int j = 0; j < n; j += 3) two_##ID(special[i], special[j]);                             \
    for (int i = 0; i < RANDOM; i++) two_##ID(random_##ID(-60, 60), random_##ID(-60, 60));         \
    for (int i = 0; i < NEAR; i++) {                                                               \
      T x = random_##ID(-60, 60), y;                                                               \
      switch (i % 3) {                                                                             \
      /* |y| close to |x|: the result is close to ±1/4 or ±3/4 */                                  \
      case 0: y = x * (T)(1 + random_value(BITS, -BITS - 4, -4)); break;                           \
      /* |y| far below |x|: for x > 0, the scaled path, with results next to                       \
       * the smallest normal value half of the time */                                             \
      case 1:                                                                                      \
        y = (T)(ldexpl(x, i % 2 ? between(LOW - 60, -BITS - 4)                                     \
                                : between(LOW + BITS - 3, LOW + BITS)) *                           \
                random_value(BITS, 0, 0));                                                         \
        break;                                                                                     \
      /* |y| far above |x| */                                                                      \
      default: y = (T)(ldexpl(x, between(BITS + 4, HIGH - 61)) * random_value(BITS, 0, 0)); break; \
      }                                                                                            \
      two_##ID(y, x);                                                                              \
    }                                                                                              \
  }

CASES(f, f, "f", float, FLT_MANT_DIG, -149, 127, -914)
CASES(d, , "", double, DBL_MANT_DIG, -1074, 1023, -914)
CASES(l, l, "l", long double, LDBL_MANT_DIG, -16494, 16383, -16154)

int main(void) {
  all_f();
  all_d();
  all_l();
  return 0;
}

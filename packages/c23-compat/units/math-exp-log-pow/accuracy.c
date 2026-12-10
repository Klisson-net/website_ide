/* Accuracy cases for unit "math-exp-log-pow": scripts/accuracy.ts compares
 * each line with MPFR. For each function and type: special arguments,
 * integers (exact results, some of them halfway between two values of the
 * type), random arguments over the whole range, tiny and subnormal arguments,
 * the edges of overflow and underflow, and for the logarithms arguments next
 * to -1 and 1 + x a power of 2 or of 10. Then the arguments for which the
 * kernels' reduced arguments are largest, where the series that follow the
 * tables matter most: 2^x, 10^x or 1 + x next to 2^(s/8192) for an odd s,
 * halfway between two steps of the tables. exp2m1 also runs through every
 * entry of the kernel's tables: x = i/64 and x = j/4096 make 2^x the table
 * entry itself.
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>

enum { RANDOM = 1500, TINY = 300, NEAR = 400, BAND = 400, TABLE_MIX = 256 };

static uint64_t state = 0x2545F4914F6CDD1Du;
static uint64_t next(void) {
  state ^= state << 13;
  state ^= state >> 7;
  state ^= state << 17;
  return state;
}
static int between(int low, int high) { return low + (int)(next() % (uint64_t)(high - low + 1)); }

/* A positive random value with `bits` significant bits and an exponent in
 * [low, high]. */
static long double random_value(int bits, int low, int high) {
  unsigned __int128 m = (unsigned __int128)next() << 64 | next() | (unsigned __int128)1 << 127;
  return ldexpl((long double)(m >> (128 - bits)), between(low, high) - (bits - 1));
}

#define SHOW_f(x) printf(" %a", (double)(x))
#define SHOW_d(x) printf(" %a", (double)(x))
#define SHOW_l(x) printf(" %La", (long double)(x))

/* One type: ID names the helpers (f, d, l), FSUF is the suffix of the function
 * names and NAME_SUF the same as a string, T the type, BITS its precision, LOW
 * the exponent of its smallest subnormal and HIGH its largest exponent. */
#define CASES(ID, FSUF, NAME_SUF, T, BITS, LOW, HIGH)                                              \
  static void one_##ID(const char *name, T (*f)(T), T x) {                                         \
    printf("%s" NAME_SUF, name);                                                                   \
    SHOW_##ID(x);                                                                                  \
    printf(" =");                                                                                  \
    SHOW_##ID(f(x));                                                                               \
    printf("\n");                                                                                  \
  }                                                                                                \
  static T random_##ID(int low, int high) { return (T)random_value(BITS, low, high); }             \
  static void all_##ID(void) {                                                                     \
    const char *const names[] = {"exp2m1", "exp10m1", "exp10", "log2p1", "log10p1", "logp1"};      \
    T (*const functions[])(T) = {exp2m1##FSUF, exp10m1##FSUF, exp10##FSUF,                         \
                                 log2p1##FSUF, log10p1##FSUF, logp1##FSUF};                        \
    /* the largest finite results: 2^HIGH and 10^(HIGH log10 2) */                                 \
    const T top2 = (T)(HIGH + 1), top10 = (T)((HIGH + 1) * 0.30102999566398119521L);               \
    /* where 10^x reaches the smallest subnormal */                                                \
    const T bottom10 = (T)((LOW - 1) * 0.30102999566398119521L);                                   \
    const T special[] = {0,                                                                        \
                         -(T)0,                                                                    \
                         (T)INFINITY,                                                              \
                         -(T)INFINITY,                                                             \
                         (T)NAN,                                                                   \
                         1,                                                                        \
                         -1,                                                                       \
                         0.5,                                                                      \
                         -0.5,                                                                     \
                         2,                                                                        \
                         3,                                                                        \
                         7,                                                                        \
                         -0.75,                                                                    \
                         (T)BITS,                                                                  \
                         (T)(BITS + 1),                                                            \
                         (T)(BITS + 2),                                                            \
                         -(T)BITS,                                                                 \
                         -(T)(BITS + 1),                                                           \
                         16,                                                                       \
                         23,                                                                       \
                         49,                                                                       \
                         top2,                                                                     \
                         top2 - (T)ldexpl(1, -BITS / 2),                                           \
                         top10,                                                                    \
                         bottom10,                                                                 \
                         -(T)(-(LOW) - 1),                                                         \
                         (T)ldexpl(1, LOW),                                                        \
                         -(T)ldexpl(1, LOW),                                                       \
                         (T)ldexpl(1, LOW + BITS - 1),                                             \
                         (T)ldexpl(1, -120),                                                       \
                         (T)ldexpl(1, -16000),                                                     \
                         -1 + (T)ldexpl(1, -BITS),                                                 \
                         -1 + (T)ldexpl(1, 1 - BITS),                                              \
                         (T)ldexpl(1, HIGH) * 1.5L,                                                \
                         -(T)ldexpl(1, HIGH)};                                                     \
    const int n = (int)(sizeof special / sizeof special[0]);                                       \
    for (int k = 0; k < 6; k++) {                                                                  \
      bool exp = k < 3;                                                                            \
      T range = k == 0 ? top2 : top10;                                                             \
      for (int i = 0; i < n; i++) one_##ID(names[k], functions[k], special[i]);                    \
      /* integers, and for the logarithms 2^n - 1 and 10^n - 1 */                                  \
      for (int i = -150; i <= 150; i += i > -40 && i < 60 ? 1 : 7) {                               \
        T x = (T)i;                                                                                \
        if (k == 3) x = (T)(ldexpl(1, i) - 1);                                                     \
        if (k == 4 || k == 5) x = (T)(powl(10, i % 50) - 1);                                       \
        one_##ID(names[k], functions[k], x);                                                       \
      }                                                                                            \
      /* random arguments over the whole range */                                                  \
      for (int i = 0; i < RANDOM; i++) {                                                           \
        T x;                                                                                       \
        if (exp) {                                                                                 \
          x = random_##ID(-30, ilogbl(range));                                                     \
          if (fabsl(x) > range) x = (T)fmodl(x, range);                                            \
          if (i % 2) x = -x;                                                                       \
        } else {                                                                                   \
          x = i % 3 ? random_##ID(-60, HIGH) : -random_##ID(-60, -1);                              \
        }                                                                                          \
        one_##ID(names[k], functions[k], x);                                                       \
      }                                                                                            \
      /* tiny arguments, a quarter subnormal, a quarter next to 2^-120 and 2^-16000 */             \
      for (int i = 0; i < TINY; i++) {                                                             \
        T x = i % 4 == 0   ? random_##ID(LOW, LOW + BITS - 1)                                      \
              : i % 4 == 1 ? random_##ID(i % 8 == 1 ? -122 : -16002, i % 8 == 1 ? -119 : -15999)   \
                           : random_##ID(LOW + BITS - 1, -40);                                     \
        one_##ID(names[k], functions[k], i % 3 ? x : -x);                                          \
      }                                                                                            \
      /* exponentials: next to integers, to the overflow threshold and, for exp10, to the          \
       * underflow threshold; logarithms: next to -1 */                                            \
      for (int i = 0; i < NEAR; i++) {                                                             \
        T x;                                                                                       \
        if (exp) {                                                                                 \
          T base = i % 4 == 0                ? range                                               \
                   : i % 4 == 1 && k == 2 ? bottom10                                               \
                                             : (T)between(-200, 200);                              \
          x = base + (T)(random_value(BITS, -BITS, -2) * (i % 2 ? 1 : -1));                        \
        } else {                                                                                   \
          x = -1 + (T)random_value(BITS, i % 2 ? -BITS : -60, -1);                                 \
        }                                                                                          \
        one_##ID(names[k], functions[k], x);                                                       \
      }                                                                                            \
      /* where the kernels' reduced arguments are largest: 2^x, 10^x or 1 + x next to              \
       * 2^(s/8192), s odd (C's expm1l only picks the arguments, to double precision) */           \
      for (int i = 0; i < BAND; i++) {                                                             \
        long double c = (2 * between(-8, 7) + 1) / 8192.0L;                                        \
        long double d = random_value(BITS, -BITS, -9) * (i % 2 ? 1 : -1);                          \
        long double x = k == 0 ? c : exp ? c * 0.30102999566398119521L                            \
                                         : expm1l(c * 0.69314718055994530942L);                    \
        one_##ID(names[k], functions[k], (T)(x * (1 + d)));                                        \
      }                                                                                            \
    }                                                                                              \
    /* every table entry: 2^(i/64) and 2^(j/4096), below and above 1, alone and mixed */           \
    for (int i = 0; i < 64; i++) {                                                                 \
      one_##ID("exp2m1", exp2m1##FSUF, (T)i / 64);                                                 \
      one_##ID("exp2m1", exp2m1##FSUF, (T)i / 64 - 1);                                             \
      one_##ID("exp2m1", exp2m1##FSUF, (T)i / 4096);                                               \
      one_##ID("exp2m1", exp2m1##FSUF, (T)i / 4096 + 3);                                           \
    }                                                                                              \
    for (int i = 0; i < TABLE_MIX; i++) {                                                          \
      T x = (T)between(-64, 64) / 64 + (T)between(0, 63) / 4096;                                   \
      one_##ID("exp2m1", exp2m1##FSUF, x + (T)(random_value(BITS, -26, -14) * (i % 2 ? 1 : -1)));  \
    }                                                                                              \
  }

CASES(f, f, "f", float, FLT_MANT_DIG, -149, 127)
CASES(d, , "", double, DBL_MANT_DIG, -1074, 1023)
CASES(l, l, "l", long double, LDBL_MANT_DIG, -16494, 16383)

int main(void) {
  all_f();
  all_d();
  all_l();
  return 0;
}

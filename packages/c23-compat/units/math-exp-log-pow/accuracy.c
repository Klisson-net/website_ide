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
 *
 * The power functions: every pair of special arguments; random arguments
 * whose results spread over the whole range; bases next to 1 with exponents
 * so large that the result is far from 1, where the error of the logarithm
 * is multiplied most (up to 2^62); results that are exact or halfway between
 * two values of the type, also subnormal ones; perfect powers for rootn and
 * powr; bases next to a power of 2; powr results next to 1 for bases next to
 * 2^(j/4096), where the reduction of t is most delicate; and rsqrt over the
 * whole range.
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <limits.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>

enum { RANDOM = 1500, TINY = 300, NEAR = 400, BAND = 400, TABLE_MIX = 256, POWERS = 600 };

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

/* The power functions, for one type (the parameters of CASES). */
/* log2(x), x > 0, to about double precision over the whole long double range:
 * this C library's log2l is log2, which overflows to infinity beyond
 * double's exponent range, and rounds x near 1 to double first. */
static long double log2_of(long double x) {
  if (x > 0.5L && x < 2) return log1p((double)(x - 1)) / 0x1.62e42fefa39efp-1;
  int e;
  long double m = frexpl(x, &e);
  return e + log2((double)m);
}

/* m^n in long double, exact while it has at most 113 bits (this C library's
 * powl is only as precise as pow). */
static long double integer_power(long long m, int n) {
  long double p = 1;
  for (int i = 0; i < n; i++) p *= m;
  return p;
}

#define POWER_CASES(ID, FSUF, NAME_SUF, T, BITS, LOW, HIGH)                                        \
  static void n_##ID(const char *name, T (*f)(T, long long), T x, long long n) {                   \
    printf("%s" NAME_SUF, name);                                                                   \
    SHOW_##ID(x);                                                                                  \
    printf(" %lld =", n);                                                                          \
    SHOW_##ID(f(x, n));                                                                            \
    printf("\n");                                                                                  \
  }                                                                                                \
  static void r_##ID(T x, T y) {                                                                   \
    printf("powr" NAME_SUF);                                                                       \
    SHOW_##ID(x);                                                                                  \
    SHOW_##ID(y);                                                                                  \
    printf(" =");                                                                                  \
    SHOW_##ID(powr##FSUF(x, y));                                                                   \
    printf("\n");                                                                                  \
  }                                                                                                \
  /* An integer exponent that takes |x| to about 2^t, if there is one. */                          \
  static long long exponent_##ID(long double x, long double t) {                                   \
    long double n = rintl(t / log2_of(fabsl(x)));                                                  \
    return fabsl(n) < 0x1p62L ? (long long)n : 3;                                                  \
  }                                                                                                \
  /* An odd integer with `bits` bits, at random. */                                                \
  static long long odd_##ID(int bits) {                                                            \
    return (long long)((next() >> (64 - bits)) | 1 | 1ULL << (bits - 1));                          \
  }                                                                                                \
  static void powers_##ID(void) {                                                                  \
    const char *const names[] = {"compoundn", "pown", "rootn"};                                    \
    T (*const functions[])(T, long long) = {compoundn##FSUF, pown##FSUF, rootn##FSUF};             \
    const T special[] = {0,                                                                        \
                         -(T)0,                                                                    \
                         (T)INFINITY,                                                              \
                         -(T)INFINITY,                                                             \
                         (T)NAN,                                                                   \
                         1,                                                                        \
                         -1,                                                                       \
                         2,                                                                        \
                         -2,                                                                       \
                         0.5,                                                                      \
                         -0.5,                                                                     \
                         3,                                                                        \
                         -1.5,                                                                     \
                         (T)0.1,                                                                   \
                         (T)ldexpl(1, LOW),                                                        \
                         -(T)ldexpl(1, LOW),                                                       \
                         (T)ldexpl(1, HIGH) * 1.5L,                                                \
                         1 + (T)ldexpl(1, 1 - BITS),                                               \
                         1 - (T)ldexpl(1, -BITS),                                                  \
                         -1 - (T)ldexpl(1, 1 - BITS)};                                             \
    const long long exponents[] = {0,           1,         -1,       2,         -2,                \
                                   3,           -3,        4,        -4,        5,                 \
                                   -5,          10,        -10,      BITS,      -BITS,             \
                                   HIGH,        -HIGH,     1LL << 40, -(1LL << 40) - 1,            \
                                   LLONG_MAX,   LLONG_MIN, LLONG_MAX - 1};                         \
    const int ns = (int)(sizeof special / sizeof special[0]);                                      \
    const int ne = (int)(sizeof exponents / sizeof exponents[0]);                                  \
    for (int k = 0; k < 3; k++)                                                                    \
      for (int i = 0; i < ns; i++)                                                                 \
        for (int j = 0; j < ne; j++) n_##ID(names[k], functions[k], special[i], exponents[j]);     \
    for (int i = 0; i < ns; i++)                                                                   \
      for (int j = 0; j < ns; j++) r_##ID(special[i], special[j]);                                 \
    for (int i = 0; i < ns; i++) one_##ID("rsqrt", rsqrt##FSUF, special[i]);                       \
    for (int i = 0; i < POWERS; i++) {                                                             \
      /* a result 2^t anywhere in the range, from a random base */                                 \
      long double t = between(LOW - 2, HIGH + 2) + random_value(BITS, -BITS, -1);                  \
      T x = random_##ID(-40, 40) * (i % 2 ? 1 : -1);                                               \
      n_##ID("pown", pown##FSUF, x, exponent_##ID(x, t));                                          \
      n_##ID("rootn", rootn##FSUF, x, i % 3 ? between(-1000, 1000) | 1 : between(2, 60));          \
      T y = (T)random_value(BITS, -BITS, 1) - 1;                                                   \
      n_##ID("compoundn", compoundn##FSUF, y, exponent_##ID(1 + y, t));                            \
      T base = random_##ID(LOW, HIGH);                                                             \
      r_##ID(base, (T)(t / log2_of(base)));                                                        \
      one_##ID("rsqrt", rsqrt##FSUF, random_##ID(LOW, HIGH));                                      \
      /* bases next to 1 and large exponents: |t| up to the end of the range */                    \
      long double big = (i % 4 ? 1 : -1) * (HIGH - random_value(BITS, -8, 10));                    \
      T near = 1 + (T)random_value(BITS, -between(1, 50), -1) * (i % 2 ? 1 : -1);                  \
      n_##ID("pown", pown##FSUF, near, exponent_##ID(near, big));                                  \
      n_##ID("compoundn", compoundn##FSUF, near - 1, exponent_##ID(near, big));                    \
      r_##ID(near, (T)(big / log2_of(near)));                                                      \
      /* exact or halfway results: m^n with m odd and about BITS + 1 bits, scaled */               \
      int n = between(2, 9), bits = (BITS + 1) / n + between(0, 1);                                \
      long long m = odd_##ID(bits < 62 ? bits : 62);                                               \
      int e = i % 8 ? between(-30, 30) : (LOW - 1) / n - between(0, 2);                            \
      n_##ID("pown", pown##FSUF, (T)ldexpl((long double)m, e), n);                                 \
      n_##ID("compoundn", compoundn##FSUF, (T)((long double)m - 1), n);                            \
      /* the same through powr: (m^2)^(n/2), or (m^4)^(n/4) when m^4 fits in T */                  \
      int k = n > 4 && i % 2 ? 2 : 1;                                                              \
      r_##ID((T)ldexpl(integer_power(m, 1 << k), e * (1 << k)), (T)ldexpl(n, -k));                 \
      /* rootn of perfect powers, and of their neighbours */                                       \
      long long r = odd_##ID(between(2, (BITS < 60 ? BITS : 60) / n));                             \
      T perfect = (T)ldexpl(integer_power(r, n), n * between(-8, 8));                              \
      n_##ID("rootn", rootn##FSUF, perfect, n);                                                    \
      n_##ID("rootn", rootn##FSUF, -nextafter##FSUF(perfect, 0), n | 1);                           \
      /* bases a few ulps from a power of 2, whose powers fall within about                        \
       * 2^-2p of halfway: (1 + d)^n = 1 + n d + n(n - 1)/2 d^2 + ... */                           \
      int j = between(1, 8), shift = between(-3, 3), c = between(1, 15) | 1, q = between(0, 3);    \
      long double step = j * ldexpl(1, i % 2 ? 1 - BITS : -BITS);                                  \
      T next = (T)(i % 2 ? 1 + step : 1 - step);                                                   \
      n_##ID("pown", pown##FSUF, (T)ldexpl(next, shift), between(-12, 12));                        \
      n_##ID("compoundn", compoundn##FSUF, next - 1, between(-12, 12));                            \
      n_##ID("compoundn", compoundn##FSUF, (T)(1 - j * ldexpl(1, -BITS)), between(-12, 12));       \
      n_##ID("rootn", rootn##FSUF, (T)ldexpl(next, n * shift), n);                                 \
      r_##ID((T)ldexpl(next, shift * (1 << q)), (T)ldexpl(c * (i % 4 < 2 ? 1 : -1), -q));          \
      /* |t| from 2^-15 to 2^-7 and log2(x) next to a small multiple of 2^-12, where t - n/4096    \
       * starts with a difference that can need more bits than T has (power.h, P(general)) */      \
      long double l = (between(1, 4) + random_value(BITS, -BITS, -2) * (i % 3 ? 1 : -1)) / 4096;   \
      T small = (T)exp2l(i % 4 < 2 ? l : -l);                                                      \
      r_##ID(small, (T)(random_value(BITS, -15, -7) * (i % 5 < 2 ? 1 : -1) / log2_of(small)));     \
    }                                                                                              \
  }

POWER_CASES(f, f, "f", float, FLT_MANT_DIG, -149, 127)
POWER_CASES(d, , "", double, DBL_MANT_DIG, -1074, 1023)
POWER_CASES(l, l, "l", long double, LDBL_MANT_DIG, -16494, 16383)

int main(void) {
  all_f();
  all_d();
  all_l();
  powers_f();
  powers_d();
  powers_l();
  return 0;
}

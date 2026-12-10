/* Test for unit "math-exp-log-pow": exp10, exp10m1, exp2m1, log10p1, logp1
 * and log2p1 (C23 7.12.6.2, 7.12.6.3, 7.12.6.5, 7.12.6.13, 7.12.6.14,
 * 7.12.6.16 and F.10.3), for float, double and long double.
 *
 * 1. Exact prototypes of the 18 functions; the checks call them through
 *    pointers, as every library function must also be a function (7.1.4).
 * 2. Every special value of F.10.3.2, F.10.3.3, F.10.3.5, F.10.3.13,
 *    F.10.3.14 and F.10.3.16: signed zeros, infinities, -1 and below for the
 *    logarithms, and NaN.
 * 3. Exact results, against integers converted to the type with one
 *    rounding: 2^n - 1 for every n from -(p + 3) to 127, p the precision of
 *    the type, 10^n for n from 0 to 55 and 10^n - 1 for n from 1 to 38. Some
 *    of them are halfway between two values of the type (2^54 - 1, 10^16 - 1
 *    and 10^23 for double, 2^25 - 1 for float, 2^114 - 1 and 10^49 for long
 *    double), where only an exact computation rounds right; exp10(23) also
 *    shows that C23 programs get the unit's exp10, as the C library's rounds
 *    it up. And the exact logarithms: log2p1(2^n - 1) = n and log2p1(2^-n -
 *    1) = -n for n up to p, log10p1(10^n - 1) = n wherever 10^n - 1 is exact.
 * 4. Overflow and underflow: exp10 and exp2m1 at their largest finite
 *    results and just above, exp10 at its smallest subnormal result and just
 *    below, exp2m1 and exp10m1 where they round to -1.
 * 5. Monotonicity, on random arguments and their next values, and across the
 *    steps of the kernels' tables (multiples of 2^-12), for all six functions,
 *    which increase.
 * 6. logp1 and log1p are the same function (F.10.3.14): bit for bit for float
 *    and double, on random arguments.
 * The accuracy of every function is measured against MPFR by `pnpm accuracy`.
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>

#define PROTOTYPES(name)                                                                           \
  static_assert(_Generic(&name, double (*)(double): 1, default: 0));                               \
  static_assert(_Generic(&name##f, float (*)(float): 1, default: 0));                              \
  static_assert(_Generic(&name##l, long double (*)(long double): 1, default: 0))
PROTOTYPES(exp10);
PROTOTYPES(exp10m1);
PROTOTYPES(exp2m1);
PROTOTYPES(log10p1);
PROTOTYPES(log2p1);
PROTOTYPES(logp1);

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

static const long double LOG10_2 = 0x1.34413509f79fef311f12b35816f9p-2L;

static uint64_t state = 0x9E3779B97F4A7C15u;
static uint64_t next(void) {
  state ^= state << 13;
  state ^= state >> 7;
  state ^= state << 17;
  return state;
}

/* A random value with `bits` significant bits and an exponent in [low, high],
 * positive: exact in a type of at least that precision. */
static long double random_value(int bits, int low, int high) {
  unsigned __int128 m = (unsigned __int128)next() << 64 | next() | (unsigned __int128)1 << 127;
  int e = low + (int)(next() % (uint64_t)(high - low + 1));
  return ldexpl((long double)(m >> (128 - bits)), e - (bits - 1));
}

/* One type: ID names the helpers, S the suffix of the function names, T the
 * type, BITS its precision, MAX_E its largest exponent plus 1 (MAX_EXP), LOW
 * the exponent of its smallest subnormal and NEXT its nextafter function. */
#define CHECKS(ID, S, T, BITS, MAX_E, LOW, NEXT)                                              \
  static T (*const exp10_##ID)(T) = exp10##S;                                                      \
  static T (*const exp10m1_##ID)(T) = exp10m1##S;                                                  \
  static T (*const exp2m1_##ID)(T) = exp2m1##S;                                                    \
  static T (*const log10p1_##ID)(T) = log10p1##S;                                                  \
  static T (*const log2p1_##ID)(T) = log2p1##S;                                                    \
  static T (*const logp1_##ID)(T) = logp1##S;                                                      \
                                                                                                   \
  /* Same value, and same sign for zeros; any NaN matches a NaN. */                                \
  static bool same_##ID(T a, T b) {                                                                \
    return (isnan(a) && isnan(b)) || (a == b && signbit(a) == signbit(b));                         \
  }                                                                                                \
  static void expect_##ID(const char *name, T (*f)(T), T x, T want) {                              \
    T got = f(x);                                                                                  \
    EXPECT(same_##ID(got, want), "%s%s(%La) = %La, expected %La", name, #S, (long double)x,        \
           (long double)got, (long double)want);                                                   \
  }                                                                                                \
                                                                                                   \
  static void specials_##ID(void) {                                                                \
    const T inf = (T)INFINITY, nan = (T)NAN;                                                       \
    expect_##ID("exp10", exp10_##ID, 0, 1);                                                        \
    expect_##ID("exp10", exp10_##ID, -(T)0, 1);                                                    \
    expect_##ID("exp10", exp10_##ID, -inf, 0);                                                     \
    expect_##ID("exp10", exp10_##ID, inf, inf);                                                    \
    expect_##ID("exp10", exp10_##ID, nan, nan);                                                    \
    T (*const minus_one[])(T) = {exp10m1_##ID, exp2m1_##ID};                                       \
    for (int i = 0; i < 2; i++) {                                                                  \
      const char *name = i ? "exp2m1" : "exp10m1";                                                 \
      expect_##ID(name, minus_one[i], 0, 0);                                                       \
      expect_##ID(name, minus_one[i], -(T)0, -(T)0);                                             \
      expect_##ID(name, minus_one[i], -inf, -1);                                                   \
      expect_##ID(name, minus_one[i], inf, inf);                                                   \
      expect_##ID(name, minus_one[i], nan, nan);                                                   \
    }                                                                                              \
    T (*const logs[])(T) = {log10p1_##ID, log2p1_##ID, logp1_##ID};                                \
    static const char *const log_names[] = {"log10p1", "log2p1", "logp1"};                         \
    for (int i = 0; i < 3; i++) {                                                                  \
      expect_##ID(log_names[i], logs[i], 0, 0);                                                    \
      expect_##ID(log_names[i], logs[i], -(T)0, -(T)0);                                          \
      expect_##ID(log_names[i], logs[i], -1, -inf);                                                \
      expect_##ID(log_names[i], logs[i], NEXT(-1, -2), nan);                                       \
      expect_##ID(log_names[i], logs[i], -2, nan);                                                 \
      expect_##ID(log_names[i], logs[i], -inf, nan);                                               \
      expect_##ID(log_names[i], logs[i], inf, inf);                                                \
      expect_##ID(log_names[i], logs[i], nan, nan);                                                \
    }                                                                                              \
  }                                                                                                \
                                                                                                   \
  static void exact_##ID(void) {                                                                   \
    /* 2^n - 1: (2^n - 1) or -(2^k - 1) 2^-k converted from an exact integer */                  \
    for (int n = -(BITS + 3); n <= 127; n++) {                                                     \
      T want;                                                                                      \
      if (n >= 0) {                                                                                \
        want = (T)(((unsigned __int128)1 << n) - 1);                                               \
      } else {                                                                                     \
        /* (T) of the k-bit integer is the one rounding; the scaling is exact */                   \
        int k = -n;                                                                                \
        want = -ldexp##S((T)(((unsigned __int128)1 << k) - 1), -k);                                \
      }                                                                                            \
      expect_##ID("exp2m1", exp2m1_##ID, (T)n, n < MAX_E ? want : (T)INFINITY);                    \
    }                                                                                              \
    /* 10^n = 5^n 2^n and 10^n - 1 */                                                              \
    unsigned __int128 five = 1, ten = 1;                                                           \
    for (int n = 0; n <= 55; n++) {                                                                \
      expect_##ID("exp10", exp10_##ID, (T)n, ldexp##S((T)five, n));                                \
      if (n >= 1 && n <= 38) expect_##ID("exp10m1", exp10m1_##ID, (T)n, (T)(ten - 1));             \
      five *= 5;                                                                                   \
      ten *= 10;                                                                                   \
    }                                                                                              \
    /* exact logarithms */                                                                         \
    for (int n = 1; n <= BITS; n++) {                                                              \
      expect_##ID("log2p1", log2p1_##ID, ldexp##S(1, n) - 1, (T)n);                                \
      expect_##ID("log2p1", log2p1_##ID, ldexp##S(1, -n) - 1, -(T)n);                              \
    }                                                                                              \
    ten = 10;                                                                                      \
    for (int n = 1; ten - 1 < (unsigned __int128)1 << BITS; n++, ten *= 10)                        \
      expect_##ID("log10p1", log10p1_##ID, (T)(ten - 1), (T)n);                                    \
  }                                                                                                \
                                                                                                   \
  static void ranges_##ID(void) {                                                                  \
    const T inf = (T)INFINITY, max = (T)MAX_E;                                                     \
    /* exp2m1: 2^(MAX_EXP - 2^-k) - 1 is finite, 2^MAX_EXP - 1 overflows */                       \
    EXPECT(isfinite(exp2m1_##ID(NEXT(max, 0))), "exp2m1" #S " below the overflow threshold");      \
    expect_##ID("exp2m1", exp2m1_##ID, max, inf);                                                  \
    expect_##ID("exp2m1", exp2m1_##ID, NEXT(max, inf), inf);                                       \
    /* exp10: the largest finite result and overflow, from log10 of the largest value */           \
    T top = (T)(MAX_E * LOG10_2);                                                                  \
    EXPECT(isfinite(exp10_##ID(NEXT(top, 0))) && exp10_##ID(NEXT(top, inf)) == inf,                \
           "exp10" #S " at the overflow threshold %La", (long double)top);                         \
    /* exp10: the smallest subnormal result, and 0 below half of it */                             \
    T bottom = (T)(LOW * LOG10_2), tiny = ldexp##S(1, LOW);                                        \
    EXPECT(exp10_##ID(bottom) > 0 && exp10_##ID(bottom) <= 2 * tiny, "exp10" #S "(%La) = %La",     \
           (long double)bottom, (long double)exp10_##ID(bottom));                                  \
    expect_##ID("exp10", exp10_##ID, (T)((LOW - 1) * LOG10_2 - 0.01L), 0);                         \
    /* rounding to -1 */                                                                           \
    expect_##ID("exp2m1", exp2m1_##ID, -(T)(BITS + 2), -1);                                        \
    EXPECT(exp2m1_##ID(-(T)BITS) > -1, "exp2m1" #S "(-%d)", BITS);                                 \
    expect_##ID("exp10m1", exp10m1_##ID, -(T)BITS, -1);                                            \
  }                                                                                                \
                                                                                                   \
  static void monotonic_##ID(void) {                                                               \
    T (*const all[])(T) = {exp10_##ID,  exp10m1_##ID, exp2m1_##ID,                                 \
                           log10p1_##ID, log2p1_##ID, logp1_##ID};                                 \
    for (int k = 0; k < 6; k++) {                                                                  \
      for (int i = 0; i < 400; i++) {                                                              \
        T x;                                                                                       \
        if (i < 100) {                                                                             \
          /* steps of the exponential tables, and of the logarithm's reduction */                  \
          x = (T)((long double)((int)(next() % 8192) - 4096) / 4096);                              \
          if (k >= 3) x = (T)(exp2l(x) - 1);                                                       \
        } else {                                                                                   \
          x = (T)random_value(BITS, -60, k < 3 ? 6 : 60);                                          \
          if (i % 2) x = k < 3 ? -x : -(T)random_value(BITS, -60, -1);                             \
        }                                                                                          \
        T before = NEXT(x, -(T)INFINITY), after = NEXT(x, (T)INFINITY);                            \
        T a = all[k](before), b = all[k](x), c = all[k](after);                                    \
        EXPECT(a <= b && b <= c, "function %d" #S " is not monotonic at %La", k, (long double)x);  \
      }                                                                                            \
    }                                                                                              \
  }

CHECKS(f, f, float, FLT_MANT_DIG, FLT_MAX_EXP, -149, nextafterf)
CHECKS(d, , double, DBL_MANT_DIG, DBL_MAX_EXP, -1074, nextafter)
CHECKS(l, l, long double, LDBL_MANT_DIG, LDBL_MAX_EXP, -16494, nextafterl)

int main(void) {
  specials_f();
  specials_d();
  specials_l();
  exact_f();
  exact_d();
  exact_l();
  ranges_f();
  ranges_d();
  ranges_l();
  monotonic_f();
  monotonic_d();
  monotonic_l();
  /* logp1 is log1p for float and double */
  for (int i = 0; i < 4000; i++) {
    double x = i % 2 ? (double)random_value(DBL_MANT_DIG, -60, 60)
                     : -(double)random_value(DBL_MANT_DIG, -60, -1);
    float y = (float)x;
    EXPECT(logp1(x) == log1p(x), "logp1(%a)", x);
    EXPECT(logp1f(y) == log1pf(y), "logp1f(%a)", (double)y);
  }
  printf("exp2m1f(25) = %a, exp2m1(54) = %a, exp2m1l(114) = %La\n", (double)exp2m1f(25),
         exp2m1(54), exp2m1l(114));
  printf("exp10m1(16) = %a, exp10(23) = %a, exp10l(49) = %La\n", exp10m1(16), exp10(23),
         exp10l(49));
  printf("log2p1f(3) = %a, log10p1(99) = %a, logp1l(1) = %La\n", (double)log2p1f(3),
         log10p1(99), logp1l(1));
  printf("%d failures\n", failures);
  return failures != 0;
}

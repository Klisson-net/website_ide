/* Test for unit "math-exp-log-pow": exp10, exp10m1, exp2m1, log10p1, logp1
 * and log2p1 (C23 7.12.6.2, 7.12.6.3, 7.12.6.5, 7.12.6.13, 7.12.6.14,
 * 7.12.6.16 and F.10.3), and compoundn, pown, powr, rootn and rsqrt (7.12.7.2,
 * 7.12.7.6 to 7.12.7.9 and F.10.4), for float, double and long double.
 *
 * 1. Exact prototypes of the 33 functions, with the long long int exponents
 *    of compoundn, pown and rootn; the checks call them through pointers, as
 *    every library function must also be a function (7.1.4).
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
 * 7. Every special value of F.10.4.2 and F.10.4.6 to F.10.4.9, with the
 *    exponents 0, +-1, +-2, +-3, LLONG_MAX, LLONG_MIN and LLONG_MAX - 1: the
 *    exponent 0 (pown 1 even for a NaN, compoundn 1 down to -1, rootn a NaN,
 *    powr 1 for finite x > 0 only), signed zeros and infinities, -1, NaN
 *    arguments (powr(1, NaN) and powr(NaN, 0) are NaNs, unlike pow), powr of
 *    a negative x, and that powr takes the base first.
 * 8. Exact results: m^n for every odd m from 3 to 63 and every n while m^n <
 *    2^127, against the integer converted to the type with one rounding,
 *    through pown, compoundn (of m - 1), powr (of m, m^2 and m^4) and rootn
 *    (of m^n when it is exact). Those with p + 1 bits are halfway between two
 *    values of the type (the output counts them); a subnormal halfway result
 *    for pown and powr; rsqrt of every power of 4.
 * 9. Overflow and underflow of 2^n, and half the smallest subnormal, which
 *    rounds to 0.
 * 10. Bases a few ulps from a power of 2, whose powers are within about
 *    2^-2p of halfway, such as pownl(1 - 2^-113, -5).
 * 11. Monotonicity of the five functions on random arguments and their next
 *    values, in x and, for powr, in y.
 * 12. The functions agree with one another where their results are the same
 *    number: pown and powr, rootn(x, 2^k) and powr(x, 2^-k), compoundn(x -
 *    1, n) and pown(x, n).
 * 13. rsqrt and rsqrtf against 1/sqrtl rounded to the type; and results that
 *    searches found hard: double results that only the long double
 *    computation power.c falls back on rounds right, and powr results with
 *    2^-13 < |t| < 2^-12 (the result is 2^t) that once came out wrong.
 * The accuracy of every function is measured against MPFR by `pnpm accuracy`.
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <limits.h>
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
#define POWER_PROTOTYPES(T, S)                                                                     \
  static_assert(_Generic(&compoundn##S, T (*)(T, long long int): 1, default: 0));                  \
  static_assert(_Generic(&pown##S, T (*)(T, long long int): 1, default: 0));                       \
  static_assert(_Generic(&powr##S, T (*)(T, T): 1, default: 0));                                   \
  static_assert(_Generic(&rootn##S, T (*)(T, long long int): 1, default: 0));                      \
  static_assert(_Generic(&rsqrt##S, T (*)(T): 1, default: 0))
POWER_PROTOTYPES(double, );
POWER_PROTOTYPES(float, f);
POWER_PROTOTYPES(long double, l);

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

/* The power functions, for one type: the same parameters as CHECKS, whose
 * helpers they use. */
#define POWER_CHECKS(ID, S, T, BITS, MAX_E, LOW, NEXT)                                             \
  static T (*const compoundn_##ID)(T, long long) = compoundn##S;                                   \
  static T (*const pown_##ID)(T, long long) = pown##S;                                             \
  static T (*const powr_##ID)(T, T) = powr##S;                                                     \
  static T (*const rootn_##ID)(T, long long) = rootn##S;                                           \
  static T (*const rsqrt_##ID)(T) = rsqrt##S;                                                      \
  static int halfway_##ID;                                                                         \
                                                                                                   \
  static void expect_n_##ID(const char *name, T (*f)(T, long long), T x, long long n, T want) {    \
    T got = f(x, n);                                                                               \
    EXPECT(same_##ID(got, want), "%s%s(%La, %lld) = %La, expected %La", name, #S, (long double)x,  \
           n, (long double)got, (long double)want);                                                \
  }                                                                                                \
  static void expect_r_##ID(T x, T y, T want) {                                                    \
    T got = powr_##ID(x, y);                                                                       \
    EXPECT(same_##ID(got, want), "powr%s(%La, %La) = %La, expected %La", #S, (long double)x,       \
           (long double)y, (long double)got, (long double)want);                                   \
  }                                                                                                \
                                                                                                   \
  static void power_specials_##ID(void) {                                                          \
    const T inf = (T)INFINITY, nan = (T)NAN, below = NEXT(-1, -2), tiny = ldexp##S(1, LOW);        \
    const T max = ldexp##S(2 - ldexp##S(1, 1 - BITS), MAX_E - 1);                                  \
    const T any[] = {0, -(T)0, 1, -1, (T)0.5, -(T)0.5, 3, -3, below, tiny, max, inf, -inf, nan};   \
    const long long counts[] = {1, -1, 2, -2, 3, -3, LLONG_MAX, LLONG_MIN, LLONG_MAX - 1};         \
    for (int i = 0; i < 14; i++) {                                                                 \
      T x = any[i];                                                                                \
      /* exponent 0: pown 1 for every x (F.10.4.6), compoundn 1 for x >= -1 or a NaN and a NaN     \
       * below -1 (F.10.4.2), rootn a NaN (F.10.4.8), powr 1 for finite x > 0 only (F.10.4.7) */   \
      expect_n_##ID("pown", pown_##ID, x, 0, 1);                                                   \
      expect_n_##ID("compoundn", compoundn_##ID, x, 0, x < -1 ? nan : 1);                          \
      expect_n_##ID("rootn", rootn_##ID, x, 0, nan);                                               \
      expect_r_##ID(x, 0, x > 0 && x < inf ? 1 : nan);                                             \
      expect_r_##ID(x, -(T)0, x > 0 && x < inf ? 1 : nan);                                         \
      /* a NaN argument gives a NaN (F.10, paragraph 14) */                                        \
      expect_r_##ID(x, nan, nan);                                                                  \
      expect_r_##ID(nan, x, nan);                                                                  \
      /* powr is a NaN for x < 0, whatever y (F.10.4.7) */                                         \
      if (x < 0) {                                                                                 \
        for (int j = 0; j < 14; j++) expect_r_##ID(x, any[j], nan);                                \
      }                                                                                            \
    }                                                                                              \
    for (int j = 0; j < 9; j++) {                                                                  \
      long long n = counts[j];                                                                     \
      bool odd = (n & 1) != 0;                                                                     \
      /* -0 and -infinity: an odd n keeps the sign; pown(-infinity, n) is pown(-0, -n) */          \
      T minus_zero = odd ? (n < 0 ? -inf : -(T)0) : (n < 0 ? inf : 0);                             \
      T minus_inf = odd ? (n > 0 ? -inf : -(T)0) : (n > 0 ? inf : 0);                              \
      /* F.10.4.2 */                                                                               \
      expect_n_##ID("compoundn", compoundn_##ID, -1, n, n < 0 ? inf : 0);                          \
      expect_n_##ID("compoundn", compoundn_##ID, inf, n, n < 0 ? 0 : inf);                         \
      expect_n_##ID("compoundn", compoundn_##ID, 0, n, 1);                                         \
      expect_n_##ID("compoundn", compoundn_##ID, -(T)0, n, 1);                                     \
      expect_n_##ID("compoundn", compoundn_##ID, below, n, nan);                                   \
      expect_n_##ID("compoundn", compoundn_##ID, -inf, n, nan);                                    \
      expect_n_##ID("compoundn", compoundn_##ID, nan, n, nan);                                     \
      /* F.10.4.6 */                                                                               \
      expect_n_##ID("pown", pown_##ID, 0, n, n < 0 ? inf : 0);                                     \
      expect_n_##ID("pown", pown_##ID, -(T)0, n, minus_zero);                                      \
      expect_n_##ID("pown", pown_##ID, inf, n, n > 0 ? inf : 0);                                   \
      expect_n_##ID("pown", pown_##ID, -inf, n, minus_inf);                                        \
      expect_n_##ID("pown", pown_##ID, 1, n, 1);                                                   \
      expect_n_##ID("pown", pown_##ID, -1, n, odd ? -1 : 1);                                       \
      expect_n_##ID("pown", pown_##ID, nan, n, nan);                                               \
      /* F.10.4.8 */                                                                               \
      expect_n_##ID("rootn", rootn_##ID, 0, n, n < 0 ? inf : 0);                                   \
      expect_n_##ID("rootn", rootn_##ID, -(T)0, n, minus_zero);                                    \
      expect_n_##ID("rootn", rootn_##ID, inf, n, n > 0 ? inf : 0);                                 \
      expect_n_##ID("rootn", rootn_##ID, -inf, n, odd ? (n > 0 ? -inf : -(T)0) : nan);             \
      expect_n_##ID("rootn", rootn_##ID, 1, n, 1);                                                 \
      expect_n_##ID("rootn", rootn_##ID, -1, n, odd ? -1 : nan);                                   \
      expect_n_##ID("rootn", rootn_##ID, -3, n, odd ? rootn_##ID(3, n) * -1 : nan);                \
      expect_n_##ID("rootn", rootn_##ID, nan, n, nan);                                             \
    }                                                                                              \
    /* F.10.4.7, for y finite and not 0 */                                                         \
    const T ys[] = {-3, -1, -(T)0.5, (T)0.5, 1, 3, tiny, -tiny, max, -max};                        \
    for (int j = 0; j < 10; j++) {                                                                 \
      T y = ys[j];                                                                                 \
      expect_r_##ID(0, y, y < 0 ? inf : 0);                                                        \
      expect_r_##ID(-(T)0, y, y < 0 ? inf : 0);                                                    \
      expect_r_##ID(1, y, 1);                                                                      \
      expect_r_##ID(inf, y, y > 0 ? inf : 0);                                                      \
    }                                                                                              \
    expect_r_##ID(0, -inf, inf);                                                                   \
    expect_r_##ID(-(T)0, -inf, inf);                                                               \
    expect_r_##ID(0, inf, 0);                                                                      \
    expect_r_##ID(-(T)0, inf, 0);                                                                  \
    expect_r_##ID(1, inf, nan);                                                                    \
    expect_r_##ID(1, -inf, nan);                                                                   \
    expect_r_##ID(inf, inf, inf);                                                                  \
    expect_r_##ID(inf, -inf, 0);                                                                   \
    expect_r_##ID((T)0.5, inf, 0);                                                                 \
    expect_r_##ID((T)0.5, -inf, inf);                                                              \
    expect_r_##ID(3, inf, inf);                                                                    \
    expect_r_##ID(3, -inf, 0);                                                                     \
    /* the first argument is the base: powr(2, 3) = 8, powr(3, 2) = 9 */                           \
    expect_r_##ID(2, 3, 8);                                                                        \
    expect_r_##ID(3, 2, 9);                                                                        \
    /* F.10.4.9 */                                                                                 \
    expect_##ID("rsqrt", rsqrt_##ID, 0, inf);                                                      \
    expect_##ID("rsqrt", rsqrt_##ID, -(T)0, -inf);                                                 \
    expect_##ID("rsqrt", rsqrt_##ID, inf, 0);                                                      \
    expect_##ID("rsqrt", rsqrt_##ID, -inf, nan);                                                   \
    expect_##ID("rsqrt", rsqrt_##ID, -1, nan);                                                     \
    expect_##ID("rsqrt", rsqrt_##ID, -tiny, nan);                                                  \
    expect_##ID("rsqrt", rsqrt_##ID, nan, nan);                                                    \
  }                                                                                                \
                                                                                                   \
  /* m^n for odd m from 3 to 63, against the exact integer converted with one                      \
   * rounding, through all five functions; halfway_##ID counts the results                         \
   * halfway between two values of T, where only an exact computation rounds right. */             \
  static void power_exact_##ID(void) {                                                             \
    const unsigned __int128 limit = (unsigned __int128)1 << 127;                                   \
    for (long long m = 3; m < 64; m += 2) {                                                        \
      unsigned __int128 power = (unsigned __int128)m;                                              \
      for (int n = 2; power <= limit / (unsigned __int128)m; n++) {                                \
        power *= (unsigned __int128)m;                                                             \
        T want = (T)power;                                                                         \
        unsigned __int128 top = power >> BITS;                                                     \
        if (top == 1) halfway_##ID++; /* BITS + 1 bits, the last one set: halfway */               \
        expect_n_##ID("pown", pown_##ID, (T)m, n, want);                                           \
        expect_n_##ID("pown", pown_##ID, -(T)m, n, n % 2 ? -want : want);                          \
        expect_n_##ID("pown", pown_##ID, (T)m / 2, n, ldexp##S(want, -n));                         \
        expect_n_##ID("compoundn", compoundn_##ID, (T)(m - 1), n, want);                           \
        expect_r_##ID((T)m, (T)n, want);                                                           \
        expect_r_##ID((T)(m * m), (T)n / 2, want);                                                 \
        expect_r_##ID((T)(m * m * m * m), (T)n / 4, want);                                         \
        if (top == 0) {                                                                            \
          expect_n_##ID("rootn", rootn_##ID, want, n, (T)m);                                       \
          if (n % 2) expect_n_##ID("rootn", rootn_##ID, -want, n, -(T)m);                          \
        }                                                                                          \
      }                                                                                            \
    }                                                                                              \
    /* subnormal and halfway: 3^5 2^(LOW - 1) = 121.5 2^LOW rounds to 122 2^LOW */                 \
    const T subnormal = ldexp##S(122, LOW);                                                        \
    expect_n_##ID("pown", pown_##ID, ldexp##S(3, (LOW - 1) / 5), 5, subnormal);                    \
    expect_r_##ID(ldexp##S(9, 2 * (LOW - 1) / 5), (T)2.5, subnormal);                              \
    /* rsqrt of powers of 4, subnormal ones included */                                            \
    for (int k = LOW + (LOW & 1); k < MAX_E; k += 2)                                               \
      expect_##ID("rsqrt", rsqrt_##ID, ldexp##S(1, k), ldexp##S(1, -k / 2));                       \
  }                                                                                                \
                                                                                                   \
  static void power_ranges_##ID(void) {                                                            \
    const T inf = (T)INFINITY, tiny = ldexp##S(1, LOW), largest = ldexp##S(1, MAX_E - 1);          \
    /* 2^n: overflow at MAX_EXP; half the smallest subnormal rounds to 0 (even) */                 \
    expect_n_##ID("pown", pown_##ID, 2, MAX_E - 1, largest);                                       \
    expect_n_##ID("pown", pown_##ID, 2, MAX_E, inf);                                               \
    expect_n_##ID("pown", pown_##ID, -2, MAX_E + 1, -inf);                                         \
    expect_n_##ID("pown", pown_##ID, (T)0.5, 1 - MAX_E, largest);                                  \
    expect_n_##ID("pown", pown_##ID, 2, LOW, tiny);                                                \
    expect_n_##ID("pown", pown_##ID, 2, LOW - 1, 0);                                               \
    expect_n_##ID("pown", pown_##ID, -2, LOW - 1, (LOW - 1) % 2 ? -(T)0 : 0);                      \
    expect_n_##ID("compoundn", compoundn_##ID, 1, MAX_E - 1, largest);                             \
    expect_n_##ID("compoundn", compoundn_##ID, 1, MAX_E, inf);                                     \
    expect_n_##ID("compoundn", compoundn_##ID, 1, LOW, tiny);                                      \
    expect_n_##ID("compoundn", compoundn_##ID, 1, LOW - 1, 0);                                     \
    expect_r_##ID(2, MAX_E - 1, largest);                                                          \
    expect_r_##ID(2, MAX_E, inf);                                                                  \
    EXPECT(isfinite(powr_##ID(2, NEXT((T)MAX_E, 0))), "powr" #S " below the overflow threshold");  \
    expect_r_##ID(2, LOW, tiny);                                                                   \
    expect_r_##ID(2, LOW - 1, 0);                                                                  \
    expect_r_##ID(2, NEXT((T)(LOW - 1), 0), tiny);                                                 \
    /* y so large that x^y overflows or underflows for every x but 1 */                            \
    const T max = ldexp##S(2 - ldexp##S(1, 1 - BITS), MAX_E - 1), above = NEXT(1, 2);              \
    expect_r_##ID(2, max, inf);                                                                    \
    expect_r_##ID(2, -max, 0);                                                                     \
    expect_r_##ID(above, max, inf);                                                                \
    expect_r_##ID(above, -max, 0);                                                                 \
    expect_r_##ID(NEXT(1, 0), max, 0);                                                             \
    expect_r_##ID(NEXT(1, 0), -max, inf);                                                          \
    expect_n_##ID("rootn", rootn_##ID, tiny, -1, inf);                                             \
    EXPECT(rsqrt_##ID(ldexp##S(2 - ldexp##S(1, 1 - BITS), MAX_E - 1)) > 0, "rsqrt" #S "(max)");    \
  }                                                                                                \
                                                                                                   \
  /* Bases a few ulps from a power of 2: each exact result is within about                         \
   * 2^-2p of halfway, which rounding the nearest pair can get wrong. u is the                     \
   * ulp of 1, e the ulp below 1. */                                                               \
  static void power_hard_##ID(void) {                                                              \
    const T u = ldexp##S(1, 1 - BITS), e = ldexp##S(1, -BITS);                                     \
    /* (1 - e)^-1 = 1 + e + e^2 + ...: just above 1 + u/2 */                                       \
    expect_n_##ID("compoundn", compoundn_##ID, -e, -1, 1 + u);                                     \
    expect_r_##ID(1 - e, -1, 1 + u);                                                               \
    /* (2 - e)^-2 = (1 + e + 3e^2/4 + ...)/4 */                                                    \
    expect_n_##ID("compoundn", compoundn_##ID, 1 - e, -2, ldexp##S(1 + u, -2));                    \
    /* (1 - e)^-5 = 1 + 2.5u + 15e^2 + ... */                                                      \
    expect_n_##ID("pown", pown_##ID, 1 - e, -5, 1 + 3 * u);                                        \
    expect_n_##ID("pown", pown_##ID, ldexp##S(1 - e, 3), -5, ldexp##S(1 + 3 * u, -15));            \
    /* (1 + 6u)^(1/4) = 1 + 1.5u - 3.375u^2 + ... */                                               \
    expect_n_##ID("rootn", rootn_##ID, 1 + 6 * u, 4, 1 + u);                                       \
    expect_n_##ID("rootn", rootn_##ID, ldexp##S(1 + 6 * u, 8), 4, ldexp##S(1 + u, 2));             \
    /* (1 + 3u)^1.5 = 1 + 4.5u + 3.375u^2 + ... */                                                 \
    expect_r_##ID(1 + 3 * u, (T)1.5, 1 + 5 * u);                                                   \
    expect_r_##ID(ldexp##S(1 + 3 * u, 2), (T)1.5, ldexp##S(1 + 5 * u, 3));                         \
    /* the same near the top of the range, where t = 41k + 20.5u/ln 2 is large and its             \
     * integer part must stay exact: (2^-k (1 - e))^-41 = 2^41k (1 + 20.5u + 861e^2 + ...) */      \
    int k = (MAX_E - 1) / 41 - 1;                                                                  \
    expect_n_##ID("pown", pown_##ID, ldexp##S(1 - e, -k), -41, ldexp##S(1 + 21 * u, 41 * k));      \
    expect_r_##ID(ldexp##S(1 - e, -k), -41, ldexp##S(1 + 21 * u, 41 * k));                        \
    /* and rootn, where log2(x)/6 has the integer part k, which 1/6 as a pair would not            \
     * give exactly: (2^6k (1 + 9u))^(1/6) = 2^k (1 + 1.5u - 5.625u^2 + ...), with 15u             \
     * 2^k (1 + 2.5u - 15.625u^2 + ...), and (2^-6k (1 - 6e))^-1/6 = 2^k (1 + e + 3.5e^2) */       \
    k = (MAX_E - 1) / 6 - 1;                                                                       \
    expect_n_##ID("rootn", rootn_##ID, ldexp##S(1 + 9 * u, 6 * k), 6, ldexp##S(1 + u, k));         \
    expect_n_##ID("rootn", rootn_##ID, ldexp##S(1 + 15 * u, 6 * k), 6, ldexp##S(1 + 2 * u, k));    \
    expect_n_##ID("rootn", rootn_##ID, ldexp##S(1 - 6 * e, -6 * k), -6, ldexp##S(1 + u, k));       \
  }                                                                                                \
                                                                                                   \
  static void power_monotonic_##ID(void) {                                                         \
    const T inf = (T)INFINITY;                                                                     \
    for (int i = 0; i < 300; i++) {                                                                \
      T x = (T)random_value(BITS, -30, 30), y = (T)random_value(BITS, -4, 4);                      \
      long long n = 1 + (long long)(next() % 30);                                                  \
      T before = NEXT(x, 0), after = NEXT(x, inf);                                                 \
      T a = pown_##ID(before, n), b = pown_##ID(x, n), c = pown_##ID(after, n);                    \
      EXPECT(a <= b && b <= c, "pown" #S " is not monotonic at %La, %lld", (long double)x, n);     \
      a = pown_##ID(before, -n), b = pown_##ID(x, -n), c = pown_##ID(after, -n);                   \
      EXPECT(a >= b && b >= c, "pown" #S " is not monotonic at %La, %lld", (long double)x, -n);    \
      a = rootn_##ID(before, n), b = rootn_##ID(x, n), c = rootn_##ID(after, n);                   \
      EXPECT(a <= b && b <= c, "rootn" #S " is not monotonic at %La, %lld", (long double)x, n);    \
      a = powr_##ID(before, y), b = powr_##ID(x, y), c = powr_##ID(after, y);                      \
      EXPECT(a <= b && b <= c, "powr" #S " is not monotonic at %La, %La", (long double)x,          \
             (long double)y);                                                                      \
      T z = 1 + (T)random_value(BITS, -20, 4);                                                     \
      a = powr_##ID(z, NEXT(y, 0)), b = powr_##ID(z, y), c = powr_##ID(z, NEXT(y, inf));           \
      EXPECT(a <= b && b <= c, "powr" #S " is not monotonic in y at %La, %La", (long double)z,     \
             (long double)y);                                                                      \
      T w = (T)random_value(BITS, -30, -1) * (i % 2 ? 1 : -1);                                     \
      a = compoundn_##ID(NEXT(w, -inf), n), b = compoundn_##ID(w, n);                              \
      c = compoundn_##ID(NEXT(w, inf), n);                                                         \
      EXPECT(a <= b && b <= c, "compoundn" #S " is not monotonic at %La, %lld", (long double)w,    \
             n);                                                                                   \
      a = rsqrt_##ID(before), b = rsqrt_##ID(x), c = rsqrt_##ID(after);                            \
      EXPECT(a >= b && b >= c, "rsqrt" #S " is not monotonic at %La", (long double)x);             \
    }                                                                                              \
  }                                                                                                \
                                                                                                   \
  /* rsqrt against 1/sqrt in long double, rounded once more (safe for float and double:            \
   * the long double value is within 2^-110 of the exact one, and rsqrt is never halfway). */      \
  static void power_rsqrt_##ID(void) {                                                             \
    for (int i = 0; BITS < 64 && i < 300; i++) {                                                   \
      T x = (T)random_value(BITS, LOW + BITS, MAX_E - 1);                                          \
      expect_##ID("rsqrt", rsqrt_##ID, x, (T)(1 / sqrtl((long double)x)));                        \
    }                                                                                              \
  }                                                                                                \
                                                                                                   \
  /* The functions agree where their results are the same number: pown(x, n)                       \
   * and powr(x, n), rootn(x, 2^k) and powr(x, 2^-k), compoundn(x - 1, n) and                      \
   * pown(x, n), all correctly rounded. */                                                         \
  static void power_agree_##ID(void) {                                                             \
    for (int i = 0; i < 300; i++) {                                                                \
      T x = (T)random_value(BITS, -1, 20);                                                         \
      long long n = (long long)(next() % 41) - 20;                                                 \
      int k = 2 + i % 3;                                                                           \
      T a = pown_##ID(x, n), b = powr_##ID(x, (T)n);                                               \
      EXPECT(same_##ID(a, b), "pown" #S "(%La, %lld) = %La, powr: %La", (long double)x, n,         \
             (long double)a, (long double)b);                                                      \
      b = compoundn_##ID(x - 1, n);                                                                \
      EXPECT(same_##ID(a, b), "pown" #S "(%La, %lld) = %La, compoundn: %La", (long double)x, n,    \
             (long double)a, (long double)b);                                                      \
      a = rootn_##ID(x, 1LL << k), b = powr_##ID(x, ldexp##S(1, -k));                              \
      EXPECT(same_##ID(a, b), "rootn" #S "(%La, %d) = %La, powr: %La", (long double)x, 1 << k,     \
             (long double)a, (long double)b);                                                      \
    }                                                                                              \
  }

POWER_CHECKS(f, f, float, FLT_MANT_DIG, FLT_MAX_EXP, -149, nextafterf)
POWER_CHECKS(d, , double, DBL_MANT_DIG, DBL_MAX_EXP, -1074, nextafter)
POWER_CHECKS(l, l, long double, LDBL_MANT_DIG, LDBL_MAX_EXP, -16494, nextafterl)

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
  power_specials_f();
  power_specials_d();
  power_specials_l();
  power_exact_f();
  power_exact_d();
  power_exact_l();
  power_ranges_f();
  power_ranges_d();
  power_ranges_l();
  power_hard_f();
  power_hard_d();
  power_hard_l();
  power_monotonic_f();
  power_monotonic_d();
  power_monotonic_l();
  power_agree_f();
  power_agree_d();
  power_agree_l();
  power_rsqrt_f();
  power_rsqrt_d();
  power_rsqrt_l(); /* nothing: no wider type to compare with */
  /* double results that the double computation rounds the wrong way, so that only the long
   * double computation that power.c falls back on gets them right (found by a native search) */
  EXPECT(compoundn(0x1.e5b5ead2cp-13, -1796417) == 0x1.c4fed60b81cb5p-601, "compoundn fallback");
  EXPECT(pown(0x1.000f2daf5696p+0, -1796417) == 0x1.c4fed60b81cb5p-601, "pown fallback");
  EXPECT(powr(0x1.000f2daf5696p+0, -1796417) == 0x1.c4fed60b81cb5p-601, "powr fallback");
  EXPECT(compoundn(-0x1.6a39d51bdcp-15, 11337169) == 0x1.a5173ed17aef6p-707, "compoundn fallback");
  EXPECT(pown(0x1.fffa5718ab909p-1, 11337169) == 0x1.a5173ed17aef6p-707, "pown fallback");
  /* 2^-13 < |t| < 2^-12, where A.hi - n/4096 is not exact in T (power.h, P(general)): results
   * that came out wrong, without a fallback, while that difference was rounded (found by a
   * search, double natively and long double in WebAssembly, checked with MPFR) */
  EXPECT(powr(0x1.ffccd649303abp-1, 0x1.ece855302219dp-3) == 0x1.fff3af351b3fbp-1, "powr small t");
  EXPECT(powr(0x1.ffe0cff66cebep-1, 0x1.7bc6187ca2647p-2) == 0x1.fff46eb72d6a1p-1, "powr small t");
  EXPECT(powrl(0x1.ffe8fbcf68348ffc21d48f9cc66bp-1L, 0x1.f94fbd77dcc8580df50c724ae36fp-2L) ==
             0x1.fff4a44318d2b4fac104a20d3a5ap-1L,
         "powrl small t");
  EXPECT(powrl(0x1.ffe5cf3b5bc70ff92704242b0f65p-1L, 0x1.ed6b1544bc9833bc017add5b18e7p-2L) ==
             0x1.fff3611d5e667f032a021610c818p-1L,
         "powrl small t");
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
  printf("halfway powers checked: %d float, %d double, %d long double\n", halfway_f, halfway_d,
         halfway_l);
  printf("pownf(11, 7) = %a, pown(3, 34) = %a, pownl(5, 49) = %La\n", (double)pownf(11, 7),
         pown(3, 34), pownl(5, 49));
  printf("powr(2, 0.5) = %a, rootnl(-27, 3) = %La, rsqrtf(2) = %a\n", powr(2, 0.5),
         rootnl(-27, 3), (double)rsqrtf(2));
  printf("pownl(1 - 2^-113, -5) = %La, compoundn(1 - 2^-53, -2) = %a\n",
         pownl(1 - 0x1p-113L, -5), compoundn(1 - 0x1p-53, -2));
  printf("%d failures\n", failures);
  return failures != 0;
}

/* Test for unit "math-pi" (C23 7.12.4.8 to 7.12.4.14 and F.10.1.8 to
 * F.10.1.14), for float, double and long double.
 *
 * 1. Exact prototypes of the 21 functions; the checks call them through
 *    pointers, as every library function must also be a function (7.1.4).
 * 2. Every special value of Annex F: signed zeros, the exact results at
 *    integers and half-integers for sinpi, cospi and tanpi, also for
 *    arguments so large that every value of the type is one, NaNs for
 *    infinities and outside [-1, 1], and the eleven rules of atan2pi. Also
 *    the other exact results: asinpi(±1), acospi(-1), acospi(0), atanpi(±1)
 *    and atan2pi(±y, ±y).
 * 3. Values known in closed form, which the correctly rounded result must
 *    equal: sinpi and cospi of 1/4 and 3/4, also after a large multiple of 2,
 *    are ±sqrt(1/2); tanpi(±1/4) = ±1; asinpi(±1/2) = ±1/6, acospi(1/2) = 1/3
 *    and acospi(-1/2) = 2/3 (the long double ones within 2 ulps: they keep
 *    the error of the C library's asinl and acosl).
 * 4. Symmetries, on random arguments, bit for bit: sinpi, tanpi, asinpi and
 *    atanpi are odd and cospi even; sinpi, cospi and tanpi have period 2;
 *    sinpi(1/2 - x) = cospi(x); atan2pi(y, 1) = atanpi(y); atan2pi(-y, x) =
 *    -atan2pi(y, x). The results stay within the ranges of 7.12.4.8 to
 *    7.12.4.11 and [-1, 1].
 * 5. Monotonicity next to 1/4 and 3/4, where sinpi, cospi and tanpi switch
 *    from the sine series to the cosine series.
 * 6. Tiny arguments, down to the smallest subnormal and next to the smallest
 *    normal value, where the results become subnormal: sinpi(x) = tanpi(x) =
 *    πx and asinpi(x) = atanpi(x) = atan2pi(x, 1) = x/π, each rounded once.
 *    For float and double, against πx and x/π computed in long double (113
 *    bits); for long double, against each other, and within 2 ulps of those.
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
PROTOTYPES(sinpi);
PROTOTYPES(cospi);
PROTOTYPES(tanpi);
PROTOTYPES(asinpi);
PROTOTYPES(acospi);
PROTOTYPES(atanpi);
static_assert(_Generic(&atan2pi, double (*)(double, double): 1, default: 0));
static_assert(_Generic(&atan2pif, float (*)(float, float): 1, default: 0));
static_assert(_Generic(&atan2pil, long double (*)(long double, long double): 1, default: 0));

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

/* A random integer of n <= 113 bits, exact in long double. */
static long double random_bits(int n) {
  unsigned __int128 m = (unsigned __int128)next() << 64 | next();
  return (long double)(m >> (128 - n));
}

enum { RANDOM = 4000 };

/* The checks for one type: ID names its helpers, S is the suffix of its
 * function names, T the type, BITS its precision, MAX its largest value and
 * LOW the exponent of its smallest subnormal. */
#define CHECKS(ID, S, T, BITS, MAX, LOW)                                                           \
  static T (*volatile const sinpi_##ID)(T) = sinpi##S;                                             \
  static T (*volatile const cospi_##ID)(T) = cospi##S;                                             \
  static T (*volatile const tanpi_##ID)(T) = tanpi##S;                                             \
  static T (*volatile const asinpi_##ID)(T) = asinpi##S;                                           \
  static T (*volatile const acospi_##ID)(T) = acospi##S;                                           \
  static T (*volatile const atanpi_##ID)(T) = atanpi##S;                                           \
  static T (*volatile const atan2pi_##ID)(T, T) = atan2pi##S;                                      \
                                                                                                   \
  /* Same value, and same sign for zeros; any NaN matches a NaN. */                                \
  static bool same_##ID(T a, T b) {                                                                \
    return isnan(a) ? isnan(b) : a == b && signbit(a) == signbit(b);                               \
  }                                                                                                \
                                                                                                   \
  static void is_##ID(const char *name, T x, T got, T want) {                                      \
    EXPECT(same_##ID(got, want), "%s, " #T " %La: %La, expected %La", name, (long double)x,        \
           (long double)got, (long double)want);                                                   \
  }                                                                                                \
                                                                                                   \
  /* within n units in the last place of want */                                                   \
  static void near_##ID(const char *name, T x, T got, T want, int n) {                             \
    T ulp = nextafter##S(fabs##S(want), (T)INFINITY) - fabs##S(want);                              \
    EXPECT(fabs##S(got - want) <= n * ulp, "%s, " #T " %La: %La, expected %La within %d ulps",     \
           name, (long double)x, (long double)got, (long double)want, n);                          \
  }                                                                                                \
                                                                                                   \
  static void special_values_##ID(void) {                                                          \
    const T inf = INFINITY, nan = NAN, max = MAX;                                                  \
    /* From 2^(BITS - 2), every value is a multiple of 1/2, from 2^(BITS - 1) an integer. */       \
    const T half_big = (T)ldexpl(1, BITS - 2), big = (T)ldexpl(1, BITS - 1);                       \
    static const struct {                                                                          \
      T x, sinpi, cospi, tanpi;                                                                    \
    } cases[] = {                                                                                  \
        /* x          sinpi  cospi  tanpi */                                                       \
        {0, 0, 1, 0},                                                                              \
        {-(T)0, -(T)0, 1, -(T)0},                                                                  \
        {0.5, 1, 0, INFINITY},                                                                     \
        {-0.5, -1, 0, -INFINITY},                                                                  \
        {1, 0, -1, -(T)0},                                                                         \
        {-1, -(T)0, -1, 0},                                                                        \
        {1.5, -1, 0, -INFINITY},                                                                   \
        {-1.5, 1, 0, INFINITY},                                                                    \
        {2, 0, 1, 0},                                                                              \
        {-2, -(T)0, 1, -(T)0},                                                                     \
        {2.5, 1, 0, INFINITY},                                                                     \
        {3, 0, -1, -(T)0},                                                                         \
        {-3, -(T)0, -1, 0},                                                                        \
        {1000001.5, -1, 0, -INFINITY},                                                             \
    };                                                                                             \
    for (unsigned i = 0; i < sizeof cases / sizeof cases[0]; i++) {                                \
      is_##ID("sinpi", cases[i].x, sinpi_##ID(cases[i].x), cases[i].sinpi);                        \
      is_##ID("cospi", cases[i].x, cospi_##ID(cases[i].x), cases[i].cospi);                        \
      is_##ID("tanpi", cases[i].x, tanpi_##ID(cases[i].x), cases[i].tanpi);                        \
    }                                                                                              \
    /* Large arguments: n + 1/2 with n even, then odd; even and odd integers. */                   \
    const T large[][4] = {                                                                         \
        {half_big + (T)0.5, 1, 0, inf},       {half_big + (T)1.5, -1, 0, -inf},                    \
        {-(half_big + (T)0.5), -1, 0, -inf},  {big, 0, 1, 0},                                      \
        {big + 1, 0, -1, -(T)0},              {-(big + 1), -(T)0, -1, 0},                          \
        {big + 2, 0, 1, 0},                   {max, 0, 1, 0},                                      \
        {-max, -(T)0, 1, -(T)0},                                                                   \
    };                                                                                             \
    for (unsigned i = 0; i < sizeof large / sizeof large[0]; i++) {                                \
      is_##ID("sinpi", large[i][0], sinpi_##ID(large[i][0]), large[i][1]);                         \
      is_##ID("cospi", large[i][0], cospi_##ID(large[i][0]), large[i][2]);                         \
      is_##ID("tanpi", large[i][0], tanpi_##ID(large[i][0]), large[i][3]);                         \
    }                                                                                              \
    const T not_finite[] = {inf, -inf, nan};                                                       \
    for (unsigned i = 0; i < 3; i++) {                                                             \
      is_##ID("sinpi", not_finite[i], sinpi_##ID(not_finite[i]), nan);                             \
      is_##ID("cospi", not_finite[i], cospi_##ID(not_finite[i]), nan);                             \
      is_##ID("tanpi", not_finite[i], tanpi_##ID(not_finite[i]), nan);                             \
    }                                                                                              \
    /* asinpi and acospi: exact results, and NaNs outside [-1, 1]. */                              \
    is_##ID("asinpi", 0, asinpi_##ID(0), 0);                                                       \
    is_##ID("asinpi", -(T)0, asinpi_##ID(-(T)0), -(T)0);                                           \
    is_##ID("asinpi", 1, asinpi_##ID(1), 0.5);                                                     \
    is_##ID("asinpi", -1, asinpi_##ID(-1), -0.5);                                                  \
    is_##ID("acospi", 1, acospi_##ID(1), 0);                                                       \
    is_##ID("acospi", -1, acospi_##ID(-1), 1);                                                     \
    is_##ID("acospi", 0, acospi_##ID(0), 0.5);                                                     \
    is_##ID("acospi", -(T)0, acospi_##ID(-(T)0), 0.5);                                             \
    const T outside[] = {nextafter##S(1, 2), -nextafter##S(1, 2), 1.5, -2, max, inf, -inf, nan};   \
    for (unsigned i = 0; i < sizeof outside / sizeof outside[0]; i++) {                            \
      is_##ID("asinpi", outside[i], asinpi_##ID(outside[i]), nan);                                 \
      is_##ID("acospi", outside[i], acospi_##ID(outside[i]), nan);                                 \
    }                                                                                              \
    /* atanpi */                                                                                   \
    is_##ID("atanpi", 0, atanpi_##ID(0), 0);                                                       \
    is_##ID("atanpi", -(T)0, atanpi_##ID(-(T)0), -(T)0);                                           \
    is_##ID("atanpi", inf, atanpi_##ID(inf), 0.5);                                                 \
    is_##ID("atanpi", -inf, atanpi_##ID(-inf), -0.5);                                              \
    is_##ID("atanpi", 1, atanpi_##ID(1), 0.25);                                                    \
    is_##ID("atanpi", -1, atanpi_##ID(-1), -0.25);                                                 \
    is_##ID("atanpi", nan, atanpi_##ID(nan), nan);                                                 \
    /* atan2pi: the rules of F.10.1.11, then the exact diagonals. */                               \
    const T two[][3] = {                                                                           \
        /* y     x     atan2pi(y, x) */                                                            \
        {0, -(T)0, 1},       {-(T)0, -(T)0, -1},   {0, 0, 0},           {-(T)0, 0, -(T)0},         \
        {0, -2, 1},          {-(T)0, -2, -1},      {0, 2, 0},           {-(T)0, 2, -(T)0},         \
        {0, -inf, 1},        {-(T)0, inf, -(T)0},  {-2, 0, -0.5},       {-2, -(T)0, -0.5},         \
        {2, 0, 0.5},         {2, -(T)0, 0.5},      {2, -inf, 1},        {-2, -inf, -1},            \
        {2, inf, 0},         {-2, inf, -(T)0},     {inf, 2, 0.5},       {-inf, -2, -0.5},          \
        {inf, 0, 0.5},       {-inf, -(T)0, -0.5},  {inf, -inf, 0.75},   {-inf, -inf, -0.75},       \
        {inf, inf, 0.25},    {-inf, inf, -0.25},   {nan, 1, nan},       {1, nan, nan},             \
        {nan, inf, nan},     {0, nan, nan},        {3, 3, 0.25},        {-3, 3, -0.25},            \
        {3, -3, 0.75},       {-3, -3, -0.75},      {max, max, 0.25},    {-max, -max, -0.75},       \
    };                                                                                             \
    for (unsigned i = 0; i < sizeof two / sizeof two[0]; i++) {                                    \
      T got = atan2pi_##ID(two[i][0], two[i][1]);                                                  \
      EXPECT(same_##ID(got, two[i][2]), "atan2pi%s(%La, %La) = %La, expected %La", #S,             \
             (long double)two[i][0], (long double)two[i][1], (long double)got,                     \
             (long double)two[i][2]);                                                              \
    }                                                                                              \
    const T tiny = nextafter##S(0, 1);                                                             \
    EXPECT(same_##ID(atan2pi_##ID(tiny, tiny), 0.25), "atan2pi%s(tiny, tiny)", #S);                \
  }                                                                                                \
                                                                                                   \
  static void closed_forms_##ID(void) {                                                            \
    const T root = sqrt##S((T)0.5), third = 1 / (T)3, sixth = 1 / (T)6;                            \
    const T far = (T)ldexpl(1, BITS - 3); /* a multiple of 2 that leaves room for 1/4 */           \
    const T x[] = {0.25, -0.25, 0.75, far + (T)0.25, far + (T)0.75, far + (T)1.25, -far - (T)1.75}; \
    const T sine[] = {root, -root, root, root, root, -root, root};                                 \
    const T cosine[] = {root, root, -root, root, -root, -root, root};                              \
    for (unsigned i = 0; i < sizeof x / sizeof x[0]; i++) {                                        \
      is_##ID("sinpi", x[i], sinpi_##ID(x[i]), sine[i]);                                           \
      is_##ID("cospi", x[i], cospi_##ID(x[i]), cosine[i]);                                         \
      is_##ID("tanpi", x[i], tanpi_##ID(x[i]), sine[i] / cosine[i]);                               \
    }                                                                                              \
    /* asin(1/2) = π/6 and acos(1/2) = π/3, exactly. */                                            \
    const int ulps = sizeof(T) > sizeof(double) ? 2 : 0;                                           \
    near_##ID("asinpi", 0.5, asinpi_##ID(0.5), sixth, ulps);                                       \
    near_##ID("asinpi", -0.5, asinpi_##ID(-0.5), -sixth, ulps);                                    \
    near_##ID("acospi", 0.5, acospi_##ID(0.5), third, ulps);                                       \
    near_##ID("acospi", -0.5, acospi_##ID(-0.5), 2 * third, ulps);                                 \
  }                                                                                                \
                                                                                                   \
  static void symmetries_##ID(void) {                                                              \
    for (int i = 0; i < RANDOM; i++) {                                                             \
      /* any magnitude for sinpi, cospi, tanpi, atanpi; [0, 1] for asinpi */                       \
      T x = (T)random_value(BITS, i % 4 ? -12 : -140, i % 3 ? 4 : BITS + 1);                       \
      T u = (T)random_value(BITS, -40, -1);                                                        \
      is_##ID("sinpi", -x, sinpi_##ID(-x), -sinpi_##ID(x));                                        \
      is_##ID("cospi", -x, cospi_##ID(-x), cospi_##ID(x));                                         \
      is_##ID("tanpi", -x, tanpi_##ID(-x), -tanpi_##ID(x));                                        \
      is_##ID("asinpi", -u, asinpi_##ID(-u), -asinpi_##ID(u));                                     \
      is_##ID("atanpi", -x, atanpi_##ID(-x), -atanpi_##ID(x));                                     \
      is_##ID("atan2pi(x, 1) vs atanpi", x, atan2pi_##ID(x, 1), atanpi_##ID(x));                   \
      T y = (T)random_value(BITS, -30, 30), z = i % 2 ? x : -x;                                    \
      EXPECT(same_##ID(atan2pi_##ID(-y, z), -atan2pi_##ID(y, z)), "atan2pi%s(-%La, %La)", #S,      \
             (long double)y, (long double)z);                                                      \
      /* period 2: a multiple of 2^-(BITS - 12) below 2^10, so that x + 2 is exact */              \
      T p = (T)ldexpl(random_bits(BITS - 2), 12 - BITS);                                           \
      is_##ID("sinpi", p + 2, sinpi_##ID(p + 2), sinpi_##ID(p));                                   \
      is_##ID("cospi", p + 2, cospi_##ID(p + 2), cospi_##ID(p));                                   \
      is_##ID("tanpi", p + 2, tanpi_##ID(p + 2), tanpi_##ID(p));                                   \
      /* sinpi(1/2 - h) = cospi(h), with h a multiple of 2^-BITS in [0, 1/2) */                    \
      T h = (T)ldexpl(random_bits(BITS - 1), -BITS);                                               \
      is_##ID("sinpi(1/2 - h) vs cospi(h)", h, sinpi_##ID((T)0.5 - h), cospi_##ID(h));             \
      /* ranges */                                                                                 \
      T v[] = {sinpi_##ID(x), cospi_##ID(x), asinpi_##ID(u), acospi_##ID(u), acospi_##ID(-u),      \
               atanpi_##ID(x), atan2pi_##ID(y, z), atan2pi_##ID(-y, z)};                           \
      const T low[] = {-1, -1, -0.5, 0, 0, -0.5, -1, -1}, high[] = {1, 1, 0.5, 1, 1, 0.5, 1, 1};   \
      for (int k = 0; k < 8; k++)                                                                  \
        EXPECT(v[k] >= low[k] && v[k] <= high[k], "range %d, " #T " %La: %La", k, (long double)x,  \
               (long double)v[k]);                                                                 \
    }                                                                                              \
  }                                                                                                \
                                                                                                   \
  /* 64 values on each side of 1/4 and 3/4. */                                                     \
  static void monotonicity_##ID(void) {                                                            \
    const T centres[] = {0.25, 0.75};                                                              \
    for (int c = 0; c < 2; c++) {                                                                  \
      T x = centres[c];                                                                            \
      for (int i = 0; i < 64; i++) x = nextafter##S(x, 0);                                         \
      T s = sinpi_##ID(x), co = cospi_##ID(x), t = tanpi_##ID(x);                                  \
      for (int i = 0; i < 128; i++) {                                                              \
        x = nextafter##S(x, 1);                                                                    \
        T s2 = sinpi_##ID(x), co2 = cospi_##ID(x), t2 = tanpi_##ID(x);                             \
        EXPECT(c == 0 ? s2 >= s : s2 <= s, "sinpi%s not monotonic at %La", #S, (long double)x);    \
        EXPECT(co2 <= co, "cospi%s not monotonic at %La", #S, (long double)x);                     \
        EXPECT(t2 >= t, "tanpi%s not monotonic at %La", #S, (long double)x);                       \
        s = s2, co = co2, t = t2;                                                                  \
      }                                                                                            \
    }                                                                                              \
  }                                                                                                \
                                                                                                   \
  /* Below 2^-80, sin(πx) and tan(πx) are πx, and asin(x)/π, atan(x)/π are x/π, to                 \
   * more than 150 bits. */                                                                        \
  static void tiny_##ID(void) {                                                                    \
    const long double pi = 0x1.921fb54442d18469898cc51701b8p+1L;                                   \
    const bool wide = sizeof(T) > sizeof(double);                                                  \
    for (int i = 0; i < RANDOM; i++) {                                                             \
      T x = (T)random_value(BITS, i % 2 ? LOW : LOW + BITS - 4, i % 2 ? -80 : LOW + BITS + 1);     \
      if (i % 3 == 0) x = -x;                                                                      \
      T times = (T)(pi * x), over = (T)(x / pi);                                                   \
      if (wide) {                                                                                  \
        near_##ID("sinpi", x, sinpi_##ID(x), times, 2);                                            \
        near_##ID("asinpi", x, asinpi_##ID(x), over, 2);                                           \
        times = sinpi_##ID(x), over = asinpi_##ID(x);                                              \
      }                                                                                            \
      is_##ID("sinpi", x, sinpi_##ID(x), times);                                                   \
      is_##ID("tanpi", x, tanpi_##ID(x), times);                                                   \
      is_##ID("asinpi", x, asinpi_##ID(x), over);                                                  \
      is_##ID("atanpi", x, atanpi_##ID(x), over);                                                  \
      is_##ID("atan2pi(x, 1)", x, atan2pi_##ID(x, 1), over);                                       \
    }                                                                                              \
  }

CHECKS(f, f, float, FLT_MANT_DIG, FLT_MAX, -149)
CHECKS(d, , double, DBL_MANT_DIG, DBL_MAX, -1074)
CHECKS(l, l, long double, LDBL_MANT_DIG, LDBL_MAX, -16494)

int main(void) {
  special_values_f();
  special_values_d();
  special_values_l();
  closed_forms_f();
  closed_forms_d();
  closed_forms_l();
  symmetries_f();
  symmetries_d();
  symmetries_l();
  monotonicity_f();
  monotonicity_d();
  monotonicity_l();
  tiny_f();
  tiny_d();
  tiny_l();
  printf("sinpif(1/4) = %a, asinpif(1/2) = %a, acospif(-1/2) = %a\n", (double)sinpif(0.25f),
         (double)asinpif(0.5f), (double)acospif(-0.5f));
  printf("sinpi(1/4) = %a, asinpi(1/2) = %a, acospi(-1/2) = %a\n", sinpi(0.25), asinpi(0.5),
         acospi(-0.5));
  printf("sinpil(1/4) = %La, asinpil(1/2) = %La, acospil(-1/2) = %La\n", sinpil(0.25L),
         asinpil(0.5L), acospil(-0.5L));
  printf("tanpi(1/2) = %a, tanpi(-1/2) = %a, cospi(1/2) = %a, atan2pi(-0, -1) = %a\n",
         tanpi(0.5), tanpi(-0.5), cospi(0.5), atan2pi(-0.0, -1));
  printf("symmetries, ranges and tiny arguments: %d random arguments each per type\n", RANDOM);
  printf("%d failures\n", failures);
  return failures != 0;
}

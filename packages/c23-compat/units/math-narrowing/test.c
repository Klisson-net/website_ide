/* Test for unit "math-narrowing" (C23 7.12.14 and F.10.11).
 *
 * 1. Exact prototypes of the 18 functions, each also called through a pointer.
 * 2. Zero and infinite arguments behave as the operation +, -, *, /, fma or
 *    sqrt would (F.10.11), with signed zeros, NaNs and overflow.
 * 3. Cases where computing in the argument type and converting rounds twice
 *    and goes wrong, with their correct results, worked out by hand below.
 * 4. 200 000 random cases per function with double arguments, against an
 *    oracle that shares nothing with the unit: in long double (binary128 on
 *    this target), a double sum (exponents less than 60 apart), product,
 *    product plus a nearby double, the product of a float and a double, and
 *    the square of a float midpoint are exact. So the test can check that the
 *    result is the float nearest to the exact value, ties to even, by
 *    comparing exactly with the midpoints around the result. The long double
 *    forms are checked against MPFR by `pnpm accuracy`.
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static_assert(_Generic(&fadd, float (*)(double, double): 1, default: 0));
static_assert(_Generic(&faddl, float (*)(long double, long double): 1, default: 0));
static_assert(_Generic(&daddl, double (*)(long double, long double): 1, default: 0));
static_assert(_Generic(&fsub, float (*)(double, double): 1, default: 0));
static_assert(_Generic(&fsubl, float (*)(long double, long double): 1, default: 0));
static_assert(_Generic(&dsubl, double (*)(long double, long double): 1, default: 0));
static_assert(_Generic(&fmul, float (*)(double, double): 1, default: 0));
static_assert(_Generic(&fmull, float (*)(long double, long double): 1, default: 0));
static_assert(_Generic(&dmull, double (*)(long double, long double): 1, default: 0));
static_assert(_Generic(&fdiv, float (*)(double, double): 1, default: 0));
static_assert(_Generic(&fdivl, float (*)(long double, long double): 1, default: 0));
static_assert(_Generic(&ddivl, double (*)(long double, long double): 1, default: 0));
static_assert(_Generic(&ffma, float (*)(double, double, double): 1, default: 0));
static_assert(_Generic(&ffmal, float (*)(long double, long double, long double): 1, default: 0));
static_assert(_Generic(&dfmal, double (*)(long double, long double, long double): 1, default: 0));
static_assert(_Generic(&fsqrt, float (*)(double): 1, default: 0));
static_assert(_Generic(&fsqrtl, float (*)(long double): 1, default: 0));
static_assert(_Generic(&dsqrtl, double (*)(long double): 1, default: 0));

static int failures;
#define EXPECT(condition, ...)            \
  do {                                    \
    if (!(condition)) {                   \
      printf("FAIL line %d: ", __LINE__); \
      printf(__VA_ARGS__);                \
      printf("\n");                       \
      failures++;                         \
    }                                     \
  } while (0)

/* Through pointers, as every library function must also be a function (7.1.4). */
static float (*volatile const add_d)(double, double) = fadd;
static float (*volatile const add_lf)(long double, long double) = faddl;
static double (*volatile const add_ld)(long double, long double) = daddl;
static float (*volatile const sub_d)(double, double) = fsub;
static float (*volatile const sub_lf)(long double, long double) = fsubl;
static double (*volatile const sub_ld)(long double, long double) = dsubl;
static float (*volatile const mul_d)(double, double) = fmul;
static float (*volatile const mul_lf)(long double, long double) = fmull;
static double (*volatile const mul_ld)(long double, long double) = dmull;
static float (*volatile const div_d)(double, double) = fdiv;
static float (*volatile const div_lf)(long double, long double) = fdivl;
static double (*volatile const div_ld)(long double, long double) = ddivl;
static float (*volatile const fma_d)(double, double, double) = ffma;
static float (*volatile const fma_lf)(long double, long double, long double) = ffmal;
static double (*volatile const fma_ld)(long double, long double, long double) = dfmal;
static float (*volatile const sqrt_d)(double) = fsqrt;
static float (*volatile const sqrt_lf)(long double) = fsqrtl;
static double (*volatile const sqrt_ld)(long double) = dsqrtl;

/* Same value, and same sign for zeros; any NaN matches a NaN. */
static bool same(double a, double b) {
  return isnan(a) ? isnan(b) : a == b && signbit(a) == signbit(b);
}

static void special_values(void) {
  const double inf = INFINITY;
  /* Signs of zeros: as IEEE addition, multiplication, division and sqrt. */
  EXPECT(same(fadd(-0.0, -0.0), -0.0) && same(fadd(0.0, -0.0), 0.0), "fadd zeros");
  EXPECT(same(fsub(-0.0, 0.0), -0.0) && same(fsub(1, 1), 0.0), "fsub zeros");
  EXPECT(same(daddl(-0.0L, -0.0L), -0.0) && same(dsubl(5, 5), 0.0), "daddl, dsubl zeros");
  EXPECT(same(fmul(-0.0, 5), -0.0) && same(fmull(-0.0L, -5), 0.0) && same(dmull(3, -0.0L), -0.0),
         "fmul zeros");
  EXPECT(same(fdiv(-0.0, 5), -0.0) && same(fdivl(0.0L, -5), -0.0) && same(ddivl(-0.0L, -5), 0.0),
         "fdiv zeros");
  EXPECT(same(fsqrt(-0.0), -0.0) && same(fsqrtl(0.0L), 0.0) && same(dsqrtl(-0.0L), -0.0),
         "fsqrt zeros");
  /* fma: an exact zero product added to a zero, and x * y + z == 0 exactly. */
  EXPECT(same(ffma(0.0, 5, -0.0), 0.0) && same(ffma(-0.0, 5, -0.0), -0.0), "ffma zeros");
  EXPECT(same(dfmal(2, 3, -6), 0.0) && same(ffmal(-2, 3, 6), 0.0), "fma exact zero");
  /* A product too small for the argument type still gives the zero its sign
   * (the C library's own fma returns +0 for the first one). */
  EXPECT(same(ffma(-0x1p-600, 0x1p-600, 0.0), -0.0) && same(ffma(0x1p-600, 0x1p-600, -0.0), 0.0) &&
             same(ffma(-0x1p-600, 0x1p-600, 0x1p-1074), 0.0) &&
             same(dfmal(-0x1p-9000L, 0x1p-9000L, 0.0L), -0.0) &&
             same(ffmal(0x1p-9000L, -0x1p-9000L, -0x1p-16494L), -0.0),
         "fma tiny products");
  /* Infinities and NaNs: as the operation. */
  EXPECT(isnan(fadd(inf, -inf)) && same(fadd(inf, 1), inf) && same(fsubl(-inf, inf), -inf),
         "fadd infinities");
  EXPECT(isnan(fmul(inf, 0)) && same(fmul(-inf, 2), -inf) && isnan(dmull(0, inf)), "fmul inf");
  EXPECT(isnan(fdiv(0, 0)) && isnan(ddivl(inf, inf)) && same(fdiv(1, -0.0), -inf) &&
             same(fdivl(-1, 0), -inf) && same(ddivl(1, inf), 0.0),
         "fdiv infinities");
  EXPECT(isnan(fsqrt(-1)) && isnan(dsqrtl(-inf)) && same(fsqrtl(inf), inf), "fsqrt domain");
  EXPECT(isnan(ffma(inf, 0, 1)) && isnan(ffma(inf, 1, -inf)) && same(dfmal(inf, 2, 1), inf),
         "ffma infinities");
  /* A finite product that overflows the argument type still loses to an
   * infinite z, whatever its sign. */
  EXPECT(same(ffma(DBL_MAX, 2, -inf), -inf) && same(dfmal(LDBL_MAX, 4, inf), inf),
         "ffma finite product and infinite z");
  EXPECT(isnan(fadd(NAN, 1)) && isnan(dmull(1, NAN)) && isnan(fsqrtl(NAN)) &&
             isnan(dfmal(1, 1, NAN)),
         "NaN arguments");
  /* Overflow: the result type's largest value plus half its last place is
   * the threshold; it rounds to infinity (a tie to the even "2^128"). */
  EXPECT(same(fadd(FLT_MAX, 0x1p103), inf) && same(fadd(FLT_MAX, 0x1p103 * (1 - 0x1p-40)), FLT_MAX),
         "fadd overflow threshold");
  EXPECT(same(fmul(0x1p127, 0x1.fffffep0), FLT_MAX) && same(fmul(0x1p127, 2), inf) &&
             same(dmull(LDBL_MAX, -1), -inf) && same(fdivl(LDBL_MAX, 2), inf),
         "overflow");
  /* Underflow: 2^-150 is half the smallest float subnormal, a tie that
   * rounds to even (zero); anything above it rounds up. */
  EXPECT(same(fmul(0x1p-75, 0x1p-75), 0.0) && same(fmul(0x1p-75, -0x1p-75), -0.0) &&
             same(fmul(0x1p-75, 0x1.0000000000001p-75), 0x1p-149),
         "fmul smallest subnormal");
  EXPECT(same(ddivl(0x1p-1074L, 3), 0.0) && same(ddivl(0x1p-1074L, 1.5L), 0x1p-1074) &&
             same(dmull(0x1p-16000L, 0x1p-16000L), 0.0),
         "ddivl, dmull underflow");
}

static void double_rounding(void) {
  /* 1 + 2^-24 is the midpoint between the floats 1 and 1 + 2^-23. Each exact
   * result below is just above or below it, but so close that the argument
   * type rounds it to the midpoint itself, and a conversion would then round
   * the tie to the even float, 1, wrongly in the "above" cases. */
  const float up = 1 + 0x1p-23f;
  /* 1 + 2^-24 + 2^-60 (above): the double sum is 1 + 2^-24. */
  EXPECT(fadd(1, 0x1p-24 + 0x1p-60) == up && (float)(1 + (0x1p-24 + 0x1p-60)) == 1, "fadd tie");
  EXPECT(fsub(1, -0x1p-24 - 0x1p-60) == up, "fsub tie");
  EXPECT(fadd(1, 0x1p-24 - 0x1p-60) == 1, "fadd below the tie");
  /* (1 + 2^-24 - 2^-52)(1 + 2^-52) = 1 + 2^-24 + 2^-76 - 2^-104 (above). */
  EXPECT(fmul(1 + 0x1p-24 - 0x1p-52, 1 + 0x1p-52) == up, "fmul tie");
  /* (1 + 2^-24 + 2^-52)(1 - 2^-53) = 1 + 2^-24 + 2^-53 - 2^-77 - 2^-105 (above). */
  EXPECT(fmul(1 + 0x1p-24 + 0x1p-52, 1 - 0x1p-53) == up, "fmul tie, second case");
  /* (1 + 2^-24 + 2^-52)(1 - 2^-52) = 1 + 2^-24 - 2^-76 - 2^-104 (below). */
  EXPECT(fmul(1 + 0x1p-24 + 0x1p-52, 1 - 0x1p-52) == 1, "fmul below the tie");
  /* The products with every sign. */
  EXPECT(fmul(-(1 + 0x1p-24 - 0x1p-52), 1 + 0x1p-52) == -up &&
             fmul(1 + 0x1p-24 - 0x1p-52, -(1 + 0x1p-52)) == -up &&
             fmul(-(1 + 0x1p-24 - 0x1p-52), -(1 + 0x1p-52)) == up,
         "fmul tie with signs");
  /* x = (1 + 2^-24) * y rounded, so x / y is just above the midpoint (found
   * by a search, confirmed with glibc's fdiv). */
  const double nx = 0x1.b8ee8642820fdp+0, ny = 0x1.b8ee8489938b4p+0;
  EXPECT(fdiv(nx, ny) == up && fdiv(-nx, ny) == -up && fdiv(nx, -ny) == -up && fdiv(-nx, -ny) == up,
         "fdiv tie");
  /* (3 + 3 * 2^-24 + 2^-50) / 3 = 1 + 2^-24 + 2^-50 / 3 (above). */
  EXPECT(fdiv(3 + 0x3p-24 + 0x1p-50, 3) == up && fdiv(3 + 0x3p-24 + 0x1p-50, -3) == -up,
         "fdiv above the midpoint");
  /* (1 + 2^-24)^2 = 1 + 2^-23 + 2^-48, so the square root of that plus 2^-52
   * is 1 + 2^-24 + 2^-53 - 2^-77 + ... (above), which double rounds down. */
  EXPECT(fsqrt(1 + 0x1p-23 + 0x1p-48 + 0x1p-52) == up, "fsqrt tie");
  EXPECT(fsqrt(1 + 0x1p-23 + 0x1p-48 - 0x1p-52) == 1, "fsqrt below the tie");
  /* 2^-60 * 1 + (1 + 2^-24) (above), with a tiny product. */
  EXPECT(ffma(0x1p-60, 1, 1 + 0x1p-24) == up && ffma(-0x1p-60, 1, 1 + 0x1p-24) == 1, "ffma tie");
  /* A product far below double's range still decides the tie. */
  EXPECT(ffma(0x1p-600, 0x1p-600, 1 + 0x1p-24) == up && ffma(0x1p-600, -0x1p-600, 1 + 0x1p-24) == 1,
         "ffma tie with a tiny product");
  /* The same for double results from long double: 1 + 2^-53 is the midpoint
   * between 1 and 1 + 2^-52, and 2^-120 is below long double's last place. */
  const double dup = 1 + 0x1p-52;
  EXPECT(daddl(1, 0x1p-53L + 0x1p-120L) == dup && daddl(1, 0x1p-53L - 0x1p-120L) == 1, "daddl tie");
  EXPECT(dsubl(1 + 0x1p-53L, -0x1p-120L) == dup, "dsubl tie");
  EXPECT(dmull(1 + 0x1p-53L - 0x1p-112L, 1 + 0x1p-112L) == dup, "dmull tie");
  EXPECT(ddivl(3 + 0x3p-53L + 0x1p-110L, 3) == dup && ddivl(-3 - 0x3p-53L - 0x1p-110L, 3) == -dup &&
             ddivl(3 + 0x3p-53L + 0x1p-110L, -3) == -dup,
         "ddivl tie");
  EXPECT(dfmal(0x1p-120L, 1, 1 + 0x1p-53L) == dup && dfmal(-0x1p-8000L, 0x1p-8000L, 1 + 0x1p-53L) == 1,
         "dfmal tie");
  EXPECT(faddl(1, 0x1p-24L + 0x1p-120L) == up && fmull(1 + 0x1p-24L - 0x1p-112L, 1 + 0x1p-112L) == up,
         "faddl, fmull tie");
}

/* xorshift64*: the same sequence on every run. */
static uint64_t state = 0x2545F4914F6CDD1Du;
static uint64_t next(void) {
  state ^= state >> 12;
  state ^= state << 25;
  state ^= state >> 27;
  return state * 0x2545F4914F6CDD1Du;
}
/* A random double with a random sign and an exponent in [low, high]. */
static double random_double(int low, int high) {
  double m = 1 + (double)(next() >> 12) * 0x1p-52;
  double x = ldexp(m, low + (int)(next() % (uint64_t)(high - low + 1)));
  return next() & 1 ? -x : x;
}

/* r must be the float nearest to the exact value v, ties to even, where v is
 * given exactly as a long double. Comparisons with the midpoints around r are
 * exact. */
static bool nearest(float r, long double v) {
  if (isinf(r)) return fabsl(v) >= 0x1.ffffffp+127L && signbit(r) == signbit(v);
  long double below = ((long double)r + nextafterf(r, -INFINITY)) / 2;
  long double above = ((long double)r + nextafterf(r, INFINITY)) / 2;
  /* Beyond FLT_MAX, the midpoint with the next binade's first value. */
  if (r == FLT_MAX) above = 0x1.ffffffp+127L;
  if (r == -FLT_MAX) below = -0x1.ffffffp+127L;
  uint32_t bits;
  memcpy(&bits, &r, sizeof bits);
  bool even = (bits & 1) == 0;
  return (v > below || (v == below && even)) && (v < above || (v == above && even));
}

static void random_cases(void) {
  enum { N = 200000 };
  int wrong[5] = {0};
  for (int i = 0; i < N; i++) {
    /* Exponents keep the exact results in long double and cover the float
     * range, subnormals and overflow included. */
    double x = random_double(-140, 130);
    double y = ldexp(random_double(0, 0), ilogb(x) + (int)(next() % 119) - 59);
    if (!nearest(add_d(x, y), (long double)x + y)) wrong[0]++;
    double a = random_double(-80, 70), b = random_double(-80, 70);
    if (!nearest(mul_d(a, b), (long double)a * b)) wrong[1]++;
    /* Division: r is nearest to a / b exactly when a lies between the
     * midpoints times b; each such product is exact in long double. */
    float q = div_d(a, b);
    long double qb = (long double)nextafterf(q, -INFINITY), qa = (long double)nextafterf(q, INFINITY);
    long double lo = ((long double)q + qb) / 2 * b, hi = ((long double)q + qa) / 2 * b;
    if (b < 0) {
      long double t = lo;
      lo = hi;
      hi = t;
    }
    if (isfinite(q) && fabsf(q) != FLT_MAX && q != 0 && !(a >= lo && a <= hi)) wrong[2]++;
    /* fma with a z near the product: exact in long double when z is within
     * 2^50 of the product's last place. */
    double z = ldexp(random_double(0, 0), ilogb(a) + ilogb(b) - (int)(next() % 50));
    if (!nearest(fma_d(a, b, z), (long double)a * b + z)) wrong[3]++;
    /* Square root: r is nearest to sqrt(s) when s lies between the squares
     * of the midpoints, which are exact. */
    double s = fabs(random_double(-280, 250));
    float r = sqrt_d(s);
    long double mb = ((long double)r + nextafterf(r, 0)) / 2, ma = ((long double)r + nextafterf(r, INFINITY)) / 2;
    if (isfinite(r) && r > 0 && !(s > mb * mb && s < ma * ma)) wrong[4]++;
  }
  const char *names[] = {"fadd", "fmul", "fdiv", "ffma", "fsqrt"};
  for (int k = 0; k < 5; k++) {
    EXPECT(wrong[k] == 0, "%s: %d of %d random results are not the nearest float", names[k], wrong[k], N);
    printf("%s: %d random cases nearest\n", names[k], N - wrong[k]);
  }
}

static void through_pointers(void) {
  EXPECT(add_d(1, 2) == 3 && add_lf(1, 2) == 3 && add_ld(1, 2) == 3, "add");
  EXPECT(sub_d(1, 2) == -1 && sub_lf(1, 2) == -1 && sub_ld(1, 2) == -1, "sub");
  EXPECT(mul_d(3, 2) == 6 && mul_lf(3, 2) == 6 && mul_ld(3, 2) == 6, "mul");
  EXPECT(div_d(1, 4) == 0.25f && div_lf(1, 4) == 0.25f && div_ld(1, 4) == 0.25, "div");
  EXPECT(fma_d(2, 3, 1) == 7 && fma_lf(2, 3, 1) == 7 && fma_ld(2, 3, 1) == 7, "fma");
  EXPECT(sqrt_d(9) == 3 && sqrt_lf(9) == 3 && sqrt_ld(9) == 3, "sqrt");
  /* The l forms see all of long double's precision: 1 + 2^-100 is not 1. */
  EXPECT(add_ld(1 + 0x1p-100L, -1) == 0x1p-100 && sub_lf(1 + 0x1p-100L, 1) == 0x1p-100f,
         "long double arguments are not converted first");
}

int main(void) {
  special_values();
  double_rounding();
  through_pointers();
  random_cases();
  printf("fdiv(1, 3) = %a, fdivl(1, 3) = %a, ddivl(1, 3) = %a\n", (double)fdiv(1, 3),
         (double)fdivl(1, 3), ddivl(1, 3));
  printf("fsqrt(2) = %a, dsqrtl(2) = %a\n", (double)fsqrt(2), dsqrtl(2));
  printf("%d failures\n", failures);
  return failures != 0;
}

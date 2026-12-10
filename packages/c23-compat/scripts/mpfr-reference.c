/* The independent reference of `pnpm accuracy`: GNU MPFR, which computes every
 * function below correctly rounded, in any precision.
 *
 * Reads lines that a unit's accuracy.c printed under WebAssembly,
 *
 *   <function> <argument>... = <result>
 *
 * with floating values in C's hexadecimal notation ("%a"), or inf, -inf, nan,
 * -nan, and integer arguments in decimal. The function's name gives its
 * argument and result formats, as on the WebAssembly target: float is
 * binary32, double binary64, long double binary128. For each line it prints
 *
 *   <error> <correct>
 *
 * where <error> is the distance from the result to the exact value, in units
 * in the last place (ulps) of the result format at the exact value, rounded up
 * to four significant digits, and <correct> is 1 when the result is the exact
 * value correctly rounded to nearest (ties to even) in that format, with its
 * exponent range and subnormals, else 0. NaNs match NaNs, and zeros and
 * infinities must have the right sign. A NaN, infinity or zero that should not
 * be there has an error of "inf". A line that cannot be read stops the program
 * with status 2.
 *
 * Built and run by scripts/accuracy.ts. Needs MPFR 4.2 or later (the version
 * that added sinpi, exp2m1, compound and the other C23 functions).
 * SPDX-License-Identifier: AGPL-3.0-or-later */
#include <errno.h>
#include <math.h>
#include <mpfr.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#if MPFR_VERSION < MPFR_VERSION_NUM(4, 2, 0)
#error "MPFR 4.2 or later is needed (mpfr_sinpi, mpfr_exp2m1, mpfr_powr...)"
#endif

/* A binary format, in MPFR's terms: a value is m * 2^e with 0.5 <= |m| < 1,
 * finite values have emin <= e <= emax, and emin is the exponent of the
 * smallest subnormal. */
typedef struct {
  mpfr_prec_t precision;
  mpfr_exp_t emin, emax;
} format;
static const format BINARY32 = {24, -148, 128};
static const format BINARY64 = {53, -1073, 1024};
static const format BINARY128 = {113, -16493, 16384};

/* Argument lists: R is a floating argument, N a long long. */
typedef enum { R, RR, RRR, RN } arguments;

typedef struct {
  const char *name;
  arguments arguments;
  /* f is called with the arguments in order; n is the integer argument. */
  int (*f)(mpfr_ptr, mpfr_srcptr, mpfr_srcptr, mpfr_srcptr, long, mpfr_rnd_t);
} function;

#define UNARY(NAME, CALL)                                                                \
  static int ref_##NAME(mpfr_ptr r, mpfr_srcptr x, mpfr_srcptr y, mpfr_srcptr z, long n, \
                        mpfr_rnd_t rnd) {                                                \
    (void)y, (void)z, (void)n;                                                           \
    return CALL(r, x, rnd);                                                              \
  }
#define BINARY(NAME, CALL)                                                               \
  static int ref_##NAME(mpfr_ptr r, mpfr_srcptr x, mpfr_srcptr y, mpfr_srcptr z, long n, \
                        mpfr_rnd_t rnd) {                                                \
    (void)z, (void)n;                                                                    \
    return CALL(r, x, y, rnd);                                                           \
  }
#define INTEGER(NAME, CALL)                                                              \
  static int ref_##NAME(mpfr_ptr r, mpfr_srcptr x, mpfr_srcptr y, mpfr_srcptr z, long n, \
                        mpfr_rnd_t rnd) {                                                \
    (void)y, (void)z;                                                                    \
    return CALL(r, x, n, rnd);                                                           \
  }

UNARY(sinpi, mpfr_sinpi)
UNARY(cospi, mpfr_cospi)
UNARY(tanpi, mpfr_tanpi)
UNARY(asinpi, mpfr_asinpi)
UNARY(acospi, mpfr_acospi)
UNARY(atanpi, mpfr_atanpi)
BINARY(atan2pi, mpfr_atan2pi)
UNARY(exp10, mpfr_exp10)
UNARY(exp10m1, mpfr_exp10m1)
UNARY(exp2m1, mpfr_exp2m1)
UNARY(logp1, mpfr_log1p)
UNARY(log2p1, mpfr_log2p1)
UNARY(log10p1, mpfr_log10p1)
INTEGER(rootn, mpfr_rootn_si)
BINARY(add, mpfr_add)
BINARY(sub, mpfr_sub)
BINARY(mul, mpfr_mul)
BINARY(div, mpfr_div)
UNARY(sqrt, mpfr_sqrt)
/* C23 F.10.4.9 makes rsqrt(-0) -infinity; MPFR's mpfr_rec_sqrt gives +infinity. */
static int ref_rsqrt(mpfr_ptr r, mpfr_srcptr x, mpfr_srcptr y, mpfr_srcptr z, long n,
                     mpfr_rnd_t rnd) {
  (void)y, (void)z, (void)n;
  if (mpfr_zero_p(x) && mpfr_signbit(x)) {
    mpfr_set_inf(r, -1);
    return 0;
  }
  return mpfr_rec_sqrt(r, x, rnd);
}
static int ref_pown(mpfr_ptr r, mpfr_srcptr x, mpfr_srcptr y, mpfr_srcptr z, long n,
                    mpfr_rnd_t rnd) {
  (void)y, (void)z;
  return mpfr_pow_si(r, x, n, rnd); /* mpfr_pown, for a long n */
}
/* C23 F.10 paragraph 14: a NaN argument gives a NaN, so powr(1, NaN) is a NaN
 * (F.10.4.7 makes powr(+1, y) 1 for finite y only). MPFR 4.2.1's mpfr_powr
 * returns 1 there, as pow does. */
static int ref_powr(mpfr_ptr r, mpfr_srcptr x, mpfr_srcptr y, mpfr_srcptr z, long n,
                    mpfr_rnd_t rnd) {
  (void)z, (void)n;
  if (mpfr_nan_p(y)) {
    mpfr_set_nan(r);
    return 0;
  }
  return mpfr_powr(r, x, y, rnd);
}
/* compoundn(x, n) = (1 + x)^n, NaN for x < -1 (F.10.4.2), from 1 + x computed
 * exactly and mpfr_pow_si, rather than mpfr_compound_si: MPFR 4.2.1 rounds
 * compound_si(1 - 2^-24, -2) to 24 bits and compound_si(1 - 2^-53, -2) to 53
 * bits the wrong way (0.25 instead of 0.25 + 2^-25 and 0.25 + 2^-54). */
static int ref_compoundn(mpfr_ptr r, mpfr_srcptr x, mpfr_srcptr y, mpfr_srcptr z, long n,
                         mpfr_rnd_t rnd) {
  (void)y, (void)z;
  if (mpfr_cmp_si(x, -1) < 0) { /* false for a NaN */
    mpfr_set_nan(r);
    return 0;
  }
  mpfr_t a;
  /* 1 + x is exact with bits from 2^max(EXP(x), 1) down to x's last bit */
  mpfr_exp_t top = mpfr_regular_p(x) && mpfr_get_exp(x) > 1 ? mpfr_get_exp(x) : 1;
  mpfr_exp_t last = mpfr_regular_p(x) ? mpfr_get_exp(x) - mpfr_get_prec(x) : 0;
  mpfr_init2(a, top - (last < 0 ? last : 0) + 1);
  if (mpfr_add_ui(a, x, 1, MPFR_RNDN) != 0) abort();
  int ternary = mpfr_pow_si(r, a, n, rnd);
  mpfr_clear(a);
  return ternary;
}
static int ref_fma(mpfr_ptr r, mpfr_srcptr x, mpfr_srcptr y, mpfr_srcptr z, long n,
                   mpfr_rnd_t rnd) {
  (void)n;
  return mpfr_fma(r, x, y, z, rnd);
}

/* Functions with f, (none) and l forms: float, double and long double. */
static const function FAMILIES[] = {
    {"sinpi", R, ref_sinpi},       {"cospi", R, ref_cospi},     {"tanpi", R, ref_tanpi},
    {"asinpi", R, ref_asinpi},     {"acospi", R, ref_acospi},   {"atanpi", R, ref_atanpi},
    {"atan2pi", RR, ref_atan2pi},  {"exp10", R, ref_exp10},     {"exp10m1", R, ref_exp10m1},
    {"exp2m1", R, ref_exp2m1},     {"logp1", R, ref_logp1},     {"log1p", R, ref_logp1},
    {"log2p1", R, ref_log2p1},     {"log10p1", R, ref_log10p1}, {"compoundn", RN, ref_compoundn},
    {"pown", RN, ref_pown},        {"powr", RR, ref_powr},      {"rootn", RN, ref_rootn},
    {"rsqrt", R, ref_rsqrt},
};

/* The narrowing operations of 7.12.14, by operation: f<op> (double to
 * float), f<op>l (long double to float), d<op>l (long double to double). */
static const function NARROWING[] = {
    {"add", RR, ref_add}, {"sub", RR, ref_sub},  {"mul", RR, ref_mul},
    {"div", RR, ref_div}, {"fma", RRR, ref_fma}, {"sqrt", R, ref_sqrt},
};

typedef struct {
  const function *function;
  const format *result;
} signature;

/* Finds the function and its result format from the C name. */
static int lookup(const char *name, signature *found) {
  size_t length = strlen(name);
  for (size_t i = 0; i < sizeof NARROWING / sizeof NARROWING[0]; i++) {
    const char *op = NARROWING[i].name;
    size_t n = strlen(op);
    if (length == n + 1 && name[0] == 'f' && !strcmp(name + 1, op)) {
      *found = (signature){&NARROWING[i], &BINARY32};
      return 1;
    }
    if (length == n + 2 && (name[0] == 'f' || name[0] == 'd') && !strncmp(name + 1, op, n) &&
        name[length - 1] == 'l') {
      *found = (signature){&NARROWING[i], name[0] == 'f' ? &BINARY32 : &BINARY64};
      return 1;
    }
  }
  for (size_t i = 0; i < sizeof FAMILIES / sizeof FAMILIES[0]; i++) {
    const char *base = FAMILIES[i].name;
    size_t n = strlen(base);
    if (strncmp(name, base, n) != 0) continue;
    if (length == n) *found = (signature){&FAMILIES[i], &BINARY64};
    else if (length == n + 1 && name[n] == 'f') *found = (signature){&FAMILIES[i], &BINARY32};
    else if (length == n + 1 && name[n] == 'l') *found = (signature){&FAMILIES[i], &BINARY128};
    else continue;
    return 1;
  }
  return 0;
}

static int parse_real(mpfr_ptr x, const char *text) {
  if (!strcmp(text, "inf") || !strcmp(text, "-inf")) {
    mpfr_set_inf(x, text[0] == '-' ? -1 : 1);
    return 1;
  }
  if (!strcmp(text, "nan") || !strcmp(text, "-nan")) {
    mpfr_set_nan(x);
    return 1;
  }
  char *end;
  /* Exact: the variable has more bits than any of the formats. */
  int inexact = mpfr_strtofr(x, text, &end, 16, MPFR_RNDN);
  return *end == '\0' && end != text && inexact == 0;
}

static void fail(unsigned long line, const char *why) {
  fprintf(stderr, "mpfr-reference: line %lu: %s\n", line, why);
  exit(2);
}

/* The exact result rounded once to the format, as IEEE arithmetic would:
 * computed with the unbounded exponent range, then brought into the format's
 * range (overflow to infinity, subnormals) using the ternary value, so that
 * the second step does not round twice. */
static void correctly_rounded(mpfr_ptr r, const signature *s, mpfr_srcptr x, mpfr_srcptr y,
                              mpfr_srcptr z, long n) {
  mpfr_set_prec(r, s->result->precision);
  int ternary = s->function->f(r, x, y, z, n, MPFR_RNDN);
  mpfr_exp_t emin = mpfr_get_emin(), emax = mpfr_get_emax();
  mpfr_set_emin(s->result->emin);
  mpfr_set_emax(s->result->emax);
  ternary = mpfr_check_range(r, ternary, MPFR_RNDN);
  mpfr_subnormalize(r, ternary, MPFR_RNDN);
  mpfr_set_emin(emin);
  mpfr_set_emax(emax);
}

/* |result - exact| in ulps of the format at the exact value: below the normal
 * range, the ulp of the subnormals. */
static double ulps(mpfr_srcptr result, mpfr_srcptr exact, const format *f) {
  mpfr_t d;
  mpfr_init2(d, 1024);
  mpfr_sub(d, result, exact, MPFR_RNDN);
  mpfr_abs(d, d, MPFR_RNDN);
  mpfr_exp_t smallest_normal = f->emin + f->precision - 1;
  mpfr_exp_t e = mpfr_zero_p(exact) ? smallest_normal : mpfr_get_exp(exact);
  if (e < smallest_normal) e = smallest_normal;
  mpfr_mul_2si(d, d, f->precision - e, MPFR_RNDN);
  double error = mpfr_get_d(d, MPFR_RNDU);
  mpfr_clear(d);
  return error;
}

int main(void) {
  /* Precision of the exact values: far beyond binary128's 113 bits. */
  enum { EXACT_PRECISION = 400 };
  mpfr_t argument[3], result, exact, rounded;
  for (int i = 0; i < 3; i++) mpfr_init2(argument[i], 128);
  mpfr_inits2(128, result, rounded, (mpfr_ptr)0);
  mpfr_init2(exact, EXACT_PRECISION);
  char text[1024];
  unsigned long line = 0;
  while (fgets(text, sizeof text, stdin) != NULL) {
    line++;
    char *word[8];
    int words = 0;
    for (char *w = strtok(text, " \n"); w != NULL; w = strtok(NULL, " \n")) {
      if (words == 8) fail(line, "too many words");
      word[words++] = w;
    }
    if (words == 0) continue;
    signature s;
    if (!lookup(word[0], &s)) fail(line, "unknown function");
    int count = s.function->arguments == R ? 1 : s.function->arguments == RRR ? 3 : 2;
    if (words != count + 3 || strcmp(word[count + 1], "=") != 0)
      fail(line, "expected: function arguments = result");
    long n = 0;
    for (int i = 0; i < count; i++) {
      if (s.function->arguments == RN && i == 1) {
        char *end;
        errno = 0;
        n = strtol(word[2], &end, 10);
        if (*end != '\0' || errno != 0) fail(line, "bad integer argument");
      } else if (!parse_real(argument[i], word[1 + i])) {
        fail(line, "bad floating argument");
      }
    }
    if (!parse_real(result, word[count + 2])) fail(line, "bad result");

    correctly_rounded(rounded, &s, argument[0], argument[1], argument[2], n);
    s.function->f(exact, argument[0], argument[1], argument[2], n, MPFR_RNDN);
    int correct = mpfr_nan_p(rounded) ? mpfr_nan_p(result)
                                      : !mpfr_nan_p(result) && mpfr_equal_p(result, rounded) &&
                                            mpfr_signbit(result) == mpfr_signbit(rounded);
    double error;
    if (correct) {
      /* Within half an ulp by definition (an overflow to infinity too). */
      error = mpfr_number_p(exact) ? fmin(ulps(result, exact, s.result), 0.5) : 0;
    } else if (mpfr_nan_p(result) || mpfr_nan_p(rounded) || mpfr_inf_p(result) ||
               mpfr_inf_p(exact) || mpfr_zero_p(exact)) {
      /* A NaN, infinity or exact zero (with its sign) that is wrong. */
      error = INFINITY;
    } else {
      error = ulps(result, exact, s.result);
    }
    printf("%.4g %d\n", error, correct);
  }
  return 0;
}

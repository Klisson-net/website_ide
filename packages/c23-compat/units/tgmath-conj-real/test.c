/* Tests for unit tgmath-conj-real: the type-generic macro conj, given a real
 * argument, calls the complex function conj, conjf or conjl, which negates
 * the sign of the imaginary part (C23 7.27 paragraph 10, 7.3.9.4).
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <stdio.h>
#include <string.h>
#include <tgmath.h>

#define TYPE(e)                                                                                    \
  _Generic((e), _Complex float: 4, _Complex double: 5, _Complex long double: 6, default: 0)

/* A: the result type is the complex type of the argument's real type, an
 * integer counting as double. */
static_assert(TYPE(conj(1.0f)) == 4);
static_assert(TYPE(conj(1.0)) == 5);
static_assert(TYPE(conj(1.0L)) == 6);
static_assert(TYPE(conj(1)) == 5);
static_assert(TYPE(conj((char)1)) == 5);
static_assert(TYPE(conj(1ULL)) == 5);
static_assert(TYPE(conj((_Complex float)1)) == 4);
static_assert(TYPE(conj((_Complex double)1)) == 5);
static_assert(TYPE(conj((_Complex long double)1)) == 6);

static int failures;
static int calls;

static void check(bool ok, const char *what, long double value) {
  calls++;
  if (!ok) {
    failures++;
    printf("FAIL %s(%La)\n", what, value);
  }
}

/* The same bits, so that -0 differs from +0 and a NaN equals itself. */
#define SAME(x, y) (memcmp(&(x), &(y), sizeof(x)) == 0)

/* B: for real arguments, conj gives what the function gives: the argument as
 * the real part, bit for bit, and -0 as the imaginary part. The values are in
 * the range of float, so that each converts to every type. */
static const long double VALUES[] = {
    0.0L,     -0.0L,    1.5L,     -1.5L,    0x1p-149L,           -0x1p-1074L,        0x1p-16445L,
    FLT_MAX,  -FLT_MAX, (long double)INFINITY, -(long double)INFINITY, (long double)NAN,
    -(long double)NAN,
};
#define COUNT (sizeof VALUES / sizeof VALUES[0])

static void real_arguments(void) {
  for (unsigned i = 0; i < COUNT; i++) {
    float f = (float)VALUES[i];
    double d = (double)VALUES[i];
    long double l = VALUES[i];
    _Complex float zf = conj(f), wf = (conjf)(f);
    _Complex double zd = conj(d), wd = (conj)(d);
    _Complex long double zl = conj(l), wl = (conjl)(l);
    float rf = crealf(zf), nf = -0.0f, mf = cimagf(zf);
    double rd = creal(zd), nd = -0.0, md = cimag(zd);
    long double rl = creall(zl), nl = -0.0L, ml = cimagl(zl);
    check(SAME(zf, wf) && SAME(rf, f) && SAME(mf, nf), "conj(float)", l);
    check(SAME(zd, wd) && SAME(rd, d) && SAME(md, nd), "conj(double)", l);
    check(SAME(zl, wl) && SAME(rl, l) && SAME(ml, nl), "conj(long double)", l);
  }
  /* Integers count as double. */
  const long long integers[] = {0, 1, -7, 1LL << 62};
  for (unsigned i = 0; i < sizeof integers / sizeof integers[0]; i++) {
    _Complex double z = conj(integers[i]), w = (conj)((double)integers[i]);
    check(SAME(z, w), "conj(long long)", (long double)integers[i]);
  }
  _Complex double z = conj(true), w = (conj)(1.0);
  check(SAME(z, w), "conj(bool)", 1);
}

/* Complex arguments are passed unchanged, as before. */
static void complex_arguments(void) {
  for (unsigned i = 0; i < COUNT; i++) {
    for (unsigned j = 0; j < COUNT; j += 3) {
      /* A complex value is an array of its two parts (6.2.5). */
      float pf[2] = {(float)VALUES[i], (float)VALUES[j]};
      double pd[2] = {(double)VALUES[i], (double)VALUES[j]};
      long double pl[2] = {VALUES[i], VALUES[j]};
      _Complex float af;
      _Complex double ad;
      _Complex long double al;
      memcpy(&af, pf, sizeof af);
      memcpy(&ad, pd, sizeof ad);
      memcpy(&al, pl, sizeof al);
      _Complex float zf = conj(af), wf = (conjf)(af);
      _Complex double zd = conj(ad), wd = (conj)(ad);
      _Complex long double zl = conj(al), wl = (conjl)(al);
      check(SAME(zf, wf), "conj(_Complex float)", VALUES[i]);
      check(SAME(zd, wd), "conj(_Complex double)", VALUES[i]);
      check(SAME(zl, wl), "conj(_Complex long double)", VALUES[i]);
    }
  }
}

/* Each argument is evaluated once. */
static int evaluations;
static double next(void) {
  evaluations++;
  return 2.0;
}

/* Calls build with these warnings as errors: the conversion is explicit. */
#pragma clang diagnostic push
#pragma clang diagnostic error "-Wconversion"
#pragma clang diagnostic error "-Wdouble-promotion"
#pragma clang diagnostic error "-Wfloat-conversion"
static void quiet(void) {
  _Complex float a = conj(2.0f);
  _Complex double b = conj(-0.0);
  _Complex long double c = conj(1.5L);
  _Complex double e = conj(3);
  printf("conj(2.0f) = %a%+ai, conj(-0.0) = %a%+ai\n", (double)crealf(a), (double)cimagf(a),
         creal(b), cimag(b));
  printf("conj(1.5L) = %La%+Lai, conj(3) = %a%+ai\n", creall(c), cimagl(c), creal(e), cimag(e));
}
#pragma clang diagnostic pop

int main(void) {
  real_arguments();
  complex_arguments();
  printf("tgmath-conj-real: %d calls give what conjf, conj or conjl gives\n", calls);
  quiet();
  _Complex double z = conj(next()) + conj(next() * I);
  printf("evaluations: %d for 2 arguments (%a%+ai)\n", evaluations, creal(z), cimag(z));
  printf("%d failures\n", failures);
  return failures != 0;
}

/* Tests for unit tgmath-version: __STDC_VERSION_TGMATH_H__ expands to the
 * token 202311L (C23 7.27 paragraph 2), and <tgmath.h> has everything of 7.27
 * that C23 requires, as the macro announces: it includes <math.h> and
 * <complex.h>, and defines all 106 type-generic macros. What each macro does
 * is tested by the units that add or change it, and the decimal ones are
 * left out, since C23 makes decimal floating types optional.
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <string.h>
#include <tgmath.h>

#define STRING(x) #x
#define EXPANDED(x) STRING(x)

/* A: usable in #if, with the value C23 gives. */
#if !defined(__STDC_VERSION_TGMATH_H__) || __STDC_VERSION_TGMATH_H__ != 202311L
#error "__STDC_VERSION_TGMATH_H__ must be 202311L"
#endif

/* 7.27 paragraph 1: <math.h> and <complex.h> are included. */
#if !defined(math_errhandling) || !defined(I)
#error "<tgmath.h> must include <math.h> and <complex.h>"
#endif

/* Paragraph 8: 17 macros with a real and a complex function. */
#if !defined(acos) || !defined(asin) || !defined(atan) || !defined(acosh) || !defined(asinh) ||    \
    !defined(atanh) || !defined(cos) || !defined(sin) || !defined(tan) || !defined(cosh) ||        \
    !defined(sinh) || !defined(tanh) || !defined(exp) || !defined(log) || !defined(pow) ||         \
    !defined(sqrt) || !defined(fabs)
#error "a type-generic macro of 7.27 paragraph 8 is missing"
#endif

/* Paragraph 9: 72 macros with real functions only. */
#if !defined(acospi) || !defined(asinpi) || !defined(atan2pi) || !defined(atan2) ||                 \
    !defined(atanpi) || !defined(cbrt) || !defined(ceil) || !defined(compoundn) ||                 \
    !defined(copysign) || !defined(cospi) || !defined(erfc) || !defined(erf) ||                    \
    !defined(exp10m1) || !defined(exp10) || !defined(exp2m1) || !defined(exp2) ||                  \
    !defined(expm1) || !defined(fdim) || !defined(floor) || !defined(fmax) ||                      \
    !defined(fmaximum) || !defined(fmaximum_mag) || !defined(fmaximum_num) ||                      \
    !defined(fmaximum_mag_num) || !defined(fma) || !defined(fmin) || !defined(fminimum) ||         \
    !defined(fminimum_mag) || !defined(fminimum_num) || !defined(fminimum_mag_num)
#error "a type-generic macro of 7.27 paragraph 9 (acospi to fminimum_mag_num) is missing"
#endif
#if !defined(fmod) || !defined(frexp) || !defined(fromfpx) || !defined(fromfp) ||                   \
    !defined(hypot) || !defined(ilogb) || !defined(ldexp) || !defined(lgamma) ||                   \
    !defined(llogb) || !defined(llrint) || !defined(llround) || !defined(log10p1) ||               \
    !defined(log10) || !defined(log1p) || !defined(log2p1) || !defined(log2) || !defined(logb) ||  \
    !defined(logp1) || !defined(lrint) || !defined(lround) || !defined(nearbyint) ||               \
    !defined(nextafter) || !defined(nextdown) || !defined(nexttoward) || !defined(nextup) ||       \
    !defined(pown) || !defined(powr) || !defined(remainder) || !defined(remquo) || !defined(rint)
#error "a type-generic macro of 7.27 paragraph 9 (fmod to rint) is missing"
#endif
#if !defined(rootn) || !defined(roundeven) || !defined(round) || !defined(rsqrt) ||                 \
    !defined(scalbln) || !defined(scalbn) || !defined(sinpi) || !defined(tanpi) ||                 \
    !defined(tgamma) || !defined(trunc) || !defined(ufromfpx) || !defined(ufromfp)
#error "a type-generic macro of 7.27 paragraph 9 (rootn to ufromfp) is missing"
#endif

/* Paragraph 10: 5 macros with complex functions only. */
#if !defined(carg) || !defined(cimag) || !defined(conj) || !defined(cproj) || !defined(creal)
#error "a type-generic macro of 7.27 paragraph 10 is missing"
#endif

/* Paragraph 11: 12 macros for the functions that round result to narrower
 * type. */
#if !defined(fadd) || !defined(fsub) || !defined(fmul) || !defined(fdiv) || !defined(ffma) ||      \
    !defined(fsqrt) || !defined(dadd) || !defined(dsub) || !defined(dmul) || !defined(ddiv) ||     \
    !defined(dfma) || !defined(dsqrt)
#error "a type-generic macro of 7.27 paragraph 11 is missing"
#endif

int main(void) {
  int failures = 0;
  /* B: the macro expands to exactly that token. */
  const char *token = EXPANDED(__STDC_VERSION_TGMATH_H__);
  if (strcmp(token, "202311L") != 0) {
    failures++;
    printf("FAIL __STDC_VERSION_TGMATH_H__ expands to %s\n", token);
  }
  printf("tgmath-version: __STDC_VERSION_TGMATH_H__ expands to %s\n", token);
  printf("17 + 72 + 5 + 12 = 106 type-generic macros, with <math.h> and <complex.h>\n");
  printf("%d failures\n", failures);
  return failures != 0;
}

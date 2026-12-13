/* Tests for unit math-version: __STDC_VERSION_MATH_H__ expands to the token
 * 202311L (C23 7.12 paragraph 2), and <math.h> has everything of 7.12 that
 * C23 requires, as the macro announces: 294 functions, 39 macros, float_t,
 * double_t and the FP_CONTRACT pragma.
 *
 * Left out because C23 makes them optional: the decimal floating-point
 * functions and macros (only with __STDC_IEC_60559_DFP__), the _FloatN and
 * _FloatNx functions (Annex H, only with __STDC_IEC_60559_TYPES__),
 * totalorder, totalordermag, getpayload, setpayload and setpayloadsig (Annex
 * F, only with __STDC_IEC_60559_BFP__), and the FP_FAST_* macros, which say
 * that a function is fast.
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

#define STRING(x) #x
#define EXPANDED(x) STRING(x)

/* A: usable in #if, with the value C23 gives. */
#if !defined(__STDC_VERSION_MATH_H__) || __STDC_VERSION_MATH_H__ != 202311L
#error "__STDC_VERSION_MATH_H__ must be 202311L"
#endif

/* The macros of 7.12 (7.12.3, 7.12.17 and paragraphs 4 to 20). */
#if !defined(fpclassify) || !defined(iscanonical) || !defined(isfinite) || !defined(isinf) ||      \
    !defined(isnan) || !defined(isnormal) || !defined(signbit) || !defined(issignaling) ||         \
    !defined(issubnormal) || !defined(iszero)
#error "a classification macro (7.12.3) is missing"
#endif
#if !defined(isgreater) || !defined(isgreaterequal) || !defined(isless) ||                          \
    !defined(islessequal) || !defined(islessgreater) || !defined(isunordered) || !defined(iseqsig)
#error "a comparison macro (7.12.17) is missing"
#endif
#if !defined(HUGE_VAL) || !defined(HUGE_VALF) || !defined(HUGE_VALL) || !defined(INFINITY) ||      \
    !defined(NAN) || !defined(FP_INFINITE) || !defined(FP_NAN) || !defined(FP_NORMAL) ||           \
    !defined(FP_SUBNORMAL) || !defined(FP_ZERO) || !defined(FP_INT_UPWARD) ||                      \
    !defined(FP_INT_DOWNWARD) || !defined(FP_INT_TOWARDZERO) ||                                    \
    !defined(FP_INT_TONEARESTFROMZERO) || !defined(FP_INT_TONEAREST) || !defined(FP_ILOGB0) ||     \
    !defined(FP_ILOGBNAN) || !defined(FP_LLOGB0) || !defined(FP_LLOGBNAN)
#error "a constant of <math.h> (7.12 paragraphs 4 to 19) is missing"
#endif
#if !defined(MATH_ERRNO) || !defined(MATH_ERREXCEPT) || !defined(math_errhandling)
#error "an error-handling macro (7.12 paragraph 20) is missing"
#endif

/* float_t and double_t are float and double when FLT_EVAL_METHOD is 0 (7.12
 * paragraph 3). */
static_assert(FLT_EVAL_METHOD == 0);
static_assert(_Generic((float_t)0, float: 1, default: 0));
static_assert(_Generic((double_t)0, double: 1, default: 0));

/* The pragma of 7.12.2 is accepted. */
#pragma STDC FP_CONTRACT OFF

/* B: every function of 7.12 is declared and links. A pointer to each is kept,
 * converted to the generic function pointer type, and never called. */
typedef void (*function)(void);
#define F(name) (function)&name,
#define FDL(name) F(name) F(name##f) F(name##l)
static const function FUNCTIONS[] = {
    /* 7.12.4 Trigonometric functions */
    FDL(acos) FDL(asin) FDL(atan) FDL(atan2) FDL(cos) FDL(sin) FDL(tan)
    FDL(acospi) FDL(asinpi) FDL(atanpi) FDL(atan2pi) FDL(cospi) FDL(sinpi) FDL(tanpi)
    /* 7.12.5 Hyperbolic functions */
    FDL(acosh) FDL(asinh) FDL(atanh) FDL(cosh) FDL(sinh) FDL(tanh)
    /* 7.12.6 Exponential and logarithmic functions */
    FDL(exp) FDL(exp10) FDL(exp10m1) FDL(exp2) FDL(exp2m1) FDL(expm1) FDL(frexp) FDL(ilogb)
    FDL(ldexp) FDL(llogb) FDL(log) FDL(log10) FDL(log10p1) FDL(log1p) FDL(logp1) FDL(log2)
    FDL(log2p1) FDL(logb) FDL(modf) FDL(scalbn) FDL(scalbln)
    /* 7.12.7 Power and absolute-value functions */
    FDL(cbrt) FDL(compoundn) FDL(fabs) FDL(hypot) FDL(pow) FDL(pown) FDL(powr) FDL(rootn)
    FDL(rsqrt) FDL(sqrt)
    /* 7.12.8 Error and gamma functions */
    FDL(erf) FDL(erfc) FDL(lgamma) FDL(tgamma)
    /* 7.12.9 Nearest integer functions */
    FDL(ceil) FDL(floor) FDL(nearbyint) FDL(rint) FDL(lrint) FDL(llrint) FDL(round) FDL(lround)
    FDL(llround) FDL(roundeven) FDL(trunc) FDL(fromfp) FDL(ufromfp) FDL(fromfpx) FDL(ufromfpx)
    /* 7.12.10 Remainder functions */
    FDL(fmod) FDL(remainder) FDL(remquo)
    /* 7.12.11 Manipulation functions */
    FDL(copysign) FDL(nan) FDL(nextafter) FDL(nexttoward) FDL(nextup) FDL(nextdown)
    FDL(canonicalize)
    /* 7.12.12 Maximum, minimum and positive difference functions */
    FDL(fdim) FDL(fmax) FDL(fmin) FDL(fmaximum) FDL(fminimum) FDL(fmaximum_mag) FDL(fminimum_mag)
    FDL(fmaximum_num) FDL(fminimum_num) FDL(fmaximum_mag_num) FDL(fminimum_mag_num)
    /* 7.12.13 Floating multiply-add */
    FDL(fma)
    /* 7.12.14 Functions that round result to narrower type */
    F(fadd) F(faddl) F(daddl) F(fsub) F(fsubl) F(dsubl) F(fmul) F(fmull) F(dmull)
    F(fdiv) F(fdivl) F(ddivl) F(ffma) F(ffmal) F(dfmal) F(fsqrt) F(fsqrtl) F(dsqrtl)
};
#define COUNT (sizeof FUNCTIONS / sizeof FUNCTIONS[0])

int main(void) {
  int failures = 0;
  /* C: the macro expands to exactly that token. */
  const char *token = EXPANDED(__STDC_VERSION_MATH_H__);
  if (strcmp(token, "202311L") != 0) {
    failures++;
    printf("FAIL __STDC_VERSION_MATH_H__ expands to %s\n", token);
  }
  unsigned linked = 0;
  for (unsigned i = 0; i < COUNT; i++) linked += FUNCTIONS[i] != nullptr;
  printf("math-version: __STDC_VERSION_MATH_H__ expands to %s\n", token);
  printf("%u of %zu functions linked, 39 macros, float_t, double_t and FP_CONTRACT\n", linked,
         COUNT);
  printf("math_errhandling = %d (MATH_ERREXCEPT %d)\n", math_errhandling, MATH_ERREXCEPT);
  printf("%d failures\n", failures);
  return failures != 0;
}

/* C23 operations that round their result to a narrower type (7.12.14):
 * fadd, fsub, fmul, fdiv, ffma and fsqrt take double and return float; their
 * l forms take long double and return float; daddl, dsubl, dmull, ddivl,
 * dfmal and dsqrtl take long double and return double. Each computes the
 * exact result and rounds it once. Unit "math-narrowing" of Klisson's C23
 * compatibility module.
 *
 * The optional FP_FAST_FADD… macros are not defined: these functions run in
 * software and are slower than the operation they replace.
 * SPDX-License-Identifier: MIT-0 */
#ifndef __KLISSON_C23COMPAT_MATH_NARROWING_MATH
#define __KLISSON_C23COMPAT_MATH_NARROWING_MATH
float fadd(double, double);
float faddl(long double, long double);
double daddl(long double, long double);
float fsub(double, double);
float fsubl(long double, long double);
double dsubl(long double, long double);
float fmul(double, double);
float fmull(long double, long double);
double dmull(long double, long double);
float fdiv(double, double);
float fdivl(long double, long double);
double ddivl(long double, long double);
float ffma(double, double, double);
float ffmal(long double, long double, long double);
double dfmal(long double, long double, long double);
float fsqrt(double);
float fsqrtl(long double);
double dsqrtl(long double);
#endif

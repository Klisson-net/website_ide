/* C23 trigonometric functions that measure angles in half-revolutions
 * (7.12.4.8 to 7.12.4.14): sinpi(x) is sin(πx), cospi(x) is cos(πx) and
 * tanpi(x) is tan(πx); asinpi(x), acospi(x), atanpi(x) and atan2pi(y, x) are
 * the arc functions divided by π. Unit "math-pi" of Klisson's C23
 * compatibility module.
 * SPDX-License-Identifier: MIT-0 */
#ifndef __KLISSON_C23COMPAT_MATH_PI_MATH
#define __KLISSON_C23COMPAT_MATH_PI_MATH
double acospi(double);
float acospif(float);
long double acospil(long double);
double asinpi(double);
float asinpif(float);
long double asinpil(long double);
double atanpi(double);
float atanpif(float);
long double atanpil(long double);
double atan2pi(double, double);
float atan2pif(float, float);
long double atan2pil(long double, long double);
double cospi(double);
float cospif(float);
long double cospil(long double);
double sinpi(double);
float sinpif(float);
long double sinpil(long double);
double tanpi(double);
float tanpif(float);
long double tanpil(long double);
#endif

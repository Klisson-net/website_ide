/* llogb: the binary exponent of a floating value, as a long int (C23 7.12.6.10)
 *
 * Every finite value x other than 0 can be written m × 2^e, with 1 <= |m| < 2.
 * llogb(x) returns e: llogb(1024) is 10, and llogb(0.1) is -4. It is ilogb
 * with a long int result, wide enough for the exponents of any floating type.
 *
 * Instead of an exponent, it returns FP_LLOGB0 for 0, FP_LLOGBNAN for a NaN
 * and LONG_MAX for an infinity, three values that the C library chooses
 * outside the exponents of finite values.
 *
 * When to use it: to get the magnitude of a value in powers of 2, as to scale
 * it into [1, 2) with scalbln, to choose a step size or a table for a range of
 * values, or to compare the magnitudes of two values without dividing them.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <limits.h>
#include <math.h>
#include <stdio.h>

int main(void) {
  const double values[] = {1, 1024, 1000, 0.1, -3, DBL_MIN, DBL_TRUE_MIN};
  for (size_t i = 0; i < sizeof values / sizeof values[0]; i++)
    printf("llogb(%g) = %ld\n", values[i], llogb(values[i]));

  /* 1000 = 1.953125 × 2^9 */
  double x = 1000;
  long exponent = llogb(x);
  printf("%g = %.10g x 2^%ld\n", x, scalbln(x, -exponent), exponent);

  printf("llogb(0) is FP_LLOGB0: %s\n", llogb(0) == FP_LLOGB0 ? "yes" : "no");
  printf("llogb(NAN) is FP_LLOGBNAN: %s\n", llogb(NAN) == FP_LLOGBNAN ? "yes" : "no");
  printf("llogb(INFINITY) is LONG_MAX: %s\n", llogb(INFINITY) == LONG_MAX ? "yes" : "no");
  return 0;
}

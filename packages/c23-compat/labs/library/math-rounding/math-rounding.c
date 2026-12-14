/* roundeven and fromfp: round to an integer, in a direction and a width (C23 7.12.9.8 to 7.12.9.11)
 *
 * roundeven(x) rounds to the nearest integer, and a value halfway between two
 * integers to the even one: 0.5 to 0, 1.5 and 2.5 to 2. round(x) takes such
 * values away from zero, so the rounded values of many halves add up to too
 * much; with roundeven, the errors cancel out.
 *
 * fromfp(x, direction, width) rounds x in a direction given by a macro, and
 * returns the result, as a floating value, only if it fits in a signed integer
 * of width bits; otherwise, it returns a NaN. The directions are those of
 * ceil, floor, trunc, round and roundeven: FP_INT_UPWARD, FP_INT_DOWNWARD,
 * FP_INT_TOWARDZERO, FP_INT_TONEARESTFROMZERO and FP_INT_TONEAREST. ufromfp
 * does the same for an unsigned integer, so it never wraps a negative value
 * around. fromfpx and ufromfpx also raise the "inexact" floating-point
 * exception when the result differs from x.
 *
 * When to use them: roundeven for rounding without bias, as in statistics and
 * accounting; fromfp and ufromfp before converting a floating value to an
 * integer type, since a conversion of a value that does not fit is undefined
 * behavior: C23 gives (int)fromfp(x, FP_INT_UPWARD, INT_WIDTH) as an example,
 * after checking the result for a NaN.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <math.h>
#include <stdint.h>
#include <stdio.h>

/* Rounds x to the nearest int8_t, halfway values to even, or returns false if
 * the result does not fit. */
static bool to_int8(double x, int8_t *result) {
  double rounded = fromfp(x, FP_INT_TONEAREST, 8);
  if (isnan(rounded)) return false;
  *result = (int8_t)rounded;
  return true;
}

int main(void) {
  const double halves[] = {0.5, 1.5, 2.5, 3.5};
  double sum = 0;
  double with_round = 0;
  double with_roundeven = 0;
  for (size_t i = 0; i < sizeof halves / sizeof halves[0]; i++) {
    sum += halves[i];
    with_round += round(halves[i]);
    with_roundeven += roundeven(halves[i]);
  }
  printf("0.5 + 1.5 + 2.5 + 3.5 = %g, rounded with round: %g, with roundeven: %g\n", sum,
         with_round, with_roundeven);

  double x = -2.5;
  printf("%g rounded up: %g, down: %g, toward zero: %g, to nearest: %g or %g (even)\n", x,
         fromfp(x, FP_INT_UPWARD, 8), fromfp(x, FP_INT_DOWNWARD, 8),
         fromfp(x, FP_INT_TOWARDZERO, 8), fromfp(x, FP_INT_TONEARESTFROMZERO, 8),
         fromfp(x, FP_INT_TONEAREST, 8));

  const double values[] = {100.4, 127.5, -128.4};
  for (size_t i = 0; i < sizeof values / sizeof values[0]; i++) {
    int8_t small;
    if (to_int8(values[i], &small))
      printf("%g as an int8_t: %d\n", values[i], small);
    else
      printf("%g does not fit in an int8_t\n", values[i]);
  }

  /* No wrapping around: -3 does not fit in an unsigned integer. */
  printf("ufromfp(255.4, ..., 8) = %g, ufromfp(-3, ..., 8) %s\n",
         ufromfp(255.4, FP_INT_TONEAREST, 8),
         isnan(ufromfp(-3, FP_INT_UPWARD, 8)) ? "does not fit" : "fits");
  printf("fromfpx(2.5, FP_INT_TONEAREST, 8) = %g, ufromfpx(2.5, FP_INT_UPWARD, 8) = %g\n",
         fromfpx(2.5, FP_INT_TONEAREST, 8), ufromfpx(2.5, FP_INT_UPWARD, 8));
  return 0;
}

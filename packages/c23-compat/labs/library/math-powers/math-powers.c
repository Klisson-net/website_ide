/* compoundn, pown, powr, rootn and rsqrt: powers and roots (C23 7.12.7)
 *
 *   compoundn(x, n)   (1 + x)^n for a whole number n: compound interest
 *   pown(x, n)        x^n for a whole number n, of type long long
 *   rootn(x, n)       the nth root of x, also of a negative x for an odd n
 *   powr(x, y)        x^y computed as e^(y log x): only for x >= 0
 *   rsqrt(x)          1 / sqrt(x)
 *
 * pow(x, y) has special cases, because y can be a whole number or not: it
 * takes a negative x only with a whole y, so pow(-8, 1.0 / 3) is not a number,
 * and pow(0, 0) is 1. pown and rootn take the exponent as an integer, so their
 * meaning is plain, and powr follows its formula, so it has no special case
 * for whole numbers: powr(0, 0) and powr of a negative number are not numbers.
 *
 * When to use them: compoundn for interest and growth over whole periods,
 * pown and rootn for integer powers and roots, powr for a power of a positive
 * quantity where y varies continuously, and rsqrt to normalize vectors.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <math.h>
#include <stdio.h>

static const char *number(double x) { return isnan(x) ? "not a number" : "a number"; }

int main(void) {
  printf("1000 at 5%% a year for 10 years: %.2f\n", 1000 * compoundn(0.05, 10));
  printf("pown(2, 10) = %g, pown(-2, 3) = %g, pown(0.5, -2) = %g\n", pown(2, 10), pown(-2, 3),
         pown(0.5, -2));

  /* The cube root of -8. */
  printf("rootn(-8, 3) = %g, while pow(-8, 1.0 / 3) is %s\n", rootn(-8, 3),
         number(pow(-8, 1.0 / 3)));
  printf("rootn(16, 4) = %g, rootn(2, 2) = %g\n", rootn(16, 4), rootn(2, 2));

  printf("powr(2, 0.5) = %g, powr(0, 0) is %s, pow(0, 0) = %g\n", powr(2, 0.5),
         number(powr(0, 0)), pow(0, 0));

  /* Scale the vector (3, 4) to length 1. */
  double scale = rsqrt(3 * 3 + 4 * 4);
  printf("(3, 4) scaled to length 1: (%g, %g)\n", 3 * scale, 4 * scale);
  return 0;
}

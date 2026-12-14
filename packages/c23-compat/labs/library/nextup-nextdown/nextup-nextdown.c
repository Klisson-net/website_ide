/* nextup and nextdown: the next floating value up or down (C23 7.12.11.5 and 7.12.11.6)
 *
 * nextup(x) returns the smallest value of the type of x that is greater than
 * x, and nextdown(x) the largest one that is smaller: the neighbours of x
 * among the values that a double can hold. nextafter(x, y), which steps
 * towards y, did this with a second argument to choose the direction.
 *
 * Floating values are close together near 0, and further apart as they grow:
 * the step from x to nextup(x), called one unit in the last place (ulp), is
 * DBL_EPSILON at 1 and 2 at 10^16, beyond 2^53, where doubles no longer hold
 * every integer.
 *
 * When to use them: to see how precise a value of a given size can be, to turn
 * an open bound into a closed one (the largest double below 1, for a random
 * number in [0, 1)), to widen a computed bound by one step in interval
 * arithmetic, and to test a function on the values next to a given one.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>
#include <stdio.h>

int main(void) {
  double after_one = nextup(1.0);
  printf("after 1: %.17g, a step of %g, which is DBL_EPSILON: %s\n", after_one, after_one - 1,
         after_one - 1 == DBL_EPSILON ? "yes" : "no");
  printf("before 1: %.17g\n", nextdown(1.0));

  double big = 1e16;
  printf("after 1e16: %.0f, a step of %g, so 1e16 + 1 = %.0f\n", nextup(big), nextup(big) - big,
         big + 1);

  printf("after 0: %g, before 0: %g\n", nextup(0.0), nextdown(0.0));
  printf("after the largest double: %s\n", isinf(nextup(DBL_MAX)) ? "infinity" : "a number");
  return 0;
}

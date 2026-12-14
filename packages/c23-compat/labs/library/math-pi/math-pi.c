/* sinpi, cospi, tanpi and their inverses: angles in half-turns (C23 7.12.4.8 to 7.12.4.14)
 *
 * The pi functions take or return angles in half-turns, where 1 stands for
 * π radians, 180 degrees: sinpi(x) is sin(π × x), cospi(x) is cos(π × x),
 * tanpi(x) is tan(π × x), and asinpi(x), acospi(x), atanpi(x) and
 * atan2pi(y, x) are asin(x), acos(x), atan(x) and atan2(y, x) divided by π.
 *
 * π has no exact floating representation, so sin(x * pi / 180) cannot give
 * exactly 0 at 180 degrees, nor cos exactly 0 at 90: they give tiny values
 * instead. A half-turn needs no π, so sinpi and cospi are exact at every
 * multiple of 90 degrees, and degrees / 180 is the angle in half-turns.
 *
 * When to use them: whenever angles come in degrees, turns or fractions of π,
 * as in geometry, graphics, rotations and signal processing, so that right
 * angles give exact zeros and ones.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <math.h>
#include <stdio.h>

int main(void) {
  const double pi = 3.141592653589793; /* the double nearest to π */

  printf("%7s  %-20s %s\n", "degrees", "cos, sin of radians", "cospi, sinpi of half-turns");
  for (int degrees = 0; degrees < 360; degrees += 90) {
    double radians = degrees * pi / 180;
    double half_turns = degrees / 180.0;
    char with_pi[32];
    snprintf(with_pi, sizeof with_pi, "(%g, %g)", cos(radians), sin(radians));
    printf("%7d  %-20s (%g, %g)\n", degrees, with_pi, cospi(half_turns), sinpi(half_turns));
  }

  printf("tanpi(0.25) = %g, asinpi(1) = %g, acospi(0.5) = %g, atanpi(1) = %g\n", tanpi(0.25),
         asinpi(1), acospi(0.5), atanpi(1));

  /* The direction of the point (-1, 1), as seen from the origin. */
  double direction = atan2pi(1, -1);
  printf("direction of (-1, 1): %g half-turns, %g degrees\n", direction, direction * 180);
  return 0;
}

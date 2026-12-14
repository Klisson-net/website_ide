/* [[deprecated]]: warn about every use of an old interface (C23 6.7.13.5)
 *
 * [[deprecated]], or [[deprecated("reason")]], marks a function, a variable, a
 * type, a member or an enumeration constant as discouraged: each use of it
 * draws a warning that shows the reason (fail-use-deprecated.c), while its
 * definition, and code that does not use it, compile silently.
 *
 * When to use it: when an interface is being replaced, to keep it working for
 * existing code while telling its users what to use instead. Remove it once
 * no code uses it.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

/* The old function, kept for existing callers; maybe_unused, since this
 * file does not call it. */
[[deprecated("use rectangle_area, which refuses negative sizes"), maybe_unused]]
static double area(double width, double height) { return width * height; }

/* Its replacement. */
static double rectangle_area(double width, double height) {
  return width < 0 || height < 0 ? 0 : width * height;
}

/* An old name for a constant, kept as an alias. */
enum shape { square, rectangle, oblong [[deprecated("use rectangle")]] = rectangle };

static const char *shape_name(enum shape shape) { return shape == square ? "square" : "rectangle"; }

int main(void) {
  printf("rectangle_area(3, 4) = %g\n", rectangle_area(3, 4));
  printf("rectangle_area(-1, 4) = %g\n", rectangle_area(-1, 4));
  printf("shape %d is a %s\n", (int)rectangle, shape_name(rectangle));
  return 0;
}

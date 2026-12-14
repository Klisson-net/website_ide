/* constexpr: named constants checked by the compiler (C23 6.7.2 and 6.6)
 *
 * A constexpr object is a constant whose value the compiler knows: it can be
 * used wherever C needs a constant expression, such as an array size, a case
 * label or a static initializer, which a const object cannot. Before C23 such
 * constants were macros, which are text rather than named objects, or
 * enumeration constants, which are ints.
 *
 * The initializer must be a constant expression (fail-not-constant.c), and
 * its value must be exactly representable in the type: 300 in an unsigned
 * char, or 0.1 in a float, is an error, not a silent conversion
 * (fail-not-representable.c). A constexpr object is also const, and may be a
 * structure or an array.
 *
 * C23 also makes the members of a constexpr structure, such as origin.y
 * below, constants that may appear in integer constant expressions. Clang 21
 * accepts them in initializers but not yet in static_assert, array sizes or
 * case labels (LLVM issue 178349, fixed for a later release), so this lab
 * uses them in an initializer only.
 *
 * When to use it: for typed constants used in sizes, case labels and other
 * constants, in place of #define and of enumerations used only for their
 * values.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

constexpr int table_size = 4;
constexpr double pi = 3.141592653589793;

static int squares[table_size];                    /* an array size, not a VLA */
static const double degrees_per_radian = 180 / pi; /* a static initializer */

struct point {
  int x;
  int y;
};
constexpr struct point origin = {.x = 0, .y = 0};
static const int start_row = origin.y + 1; /* a member of a constexpr structure */

static_assert(table_size * table_size == 16);

static const char *describe(int value) {
  switch (value) {
  case table_size: return "the table size"; /* a case label */
  case 0: return "zero";
  default: return "something else";
  }
}

int main(void) {
  for (int i = 0; i < table_size; i++) squares[i] = i * i;
  printf("squares: %d %d %d %d\n", squares[0], squares[1], squares[2], squares[3]);
  printf("4 is %s, 9 is %s\n", describe(4), describe(9));
  printf("degrees per radian: %.4f\n", degrees_per_radian);
  printf("start_row = %d\n", start_row);

  constexpr unsigned char max_level = 255; /* fits exactly: accepted */
  constexpr float one_half = 0.5;          /* 0.5 is exact in float: accepted */
  printf("max_level = %d, one_half = %g\n", max_level, one_half);
  return 0;
}

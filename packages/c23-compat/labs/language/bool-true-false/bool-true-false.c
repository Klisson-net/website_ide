/* true and false: constants of type bool, also in #if (C23 6.4.4.6)
 *
 * Before C23, true and false were macros of <stdbool.h> for the int
 * constants 1 and 0. In C23 they are keywords, predefined constants of type
 * bool, so _Generic and typeof see a bool, and they work in #if as 1 and 0.
 *
 * Converting any scalar value to bool gives false for zero and true for
 * everything else, 0.5 and -3 included. In arithmetic, a bool is promoted to
 * int, so true + true is 2.
 *
 * When to use them: for every yes/no value, with bool variables, parameters
 * and return types, rather than int with 1 and 0.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

#define TYPE_NAME(x) _Generic((x), bool: "bool", int: "int", default: "another type")

/* A configuration switch that the preprocessor can test. */
#define VERBOSE true

static const char *yes_no(bool value) { return value ? "true" : "false"; }

int main(void) {
  printf("true has type %s, false has type %s\n", TYPE_NAME(true), TYPE_NAME(false));
  printf("true + true = %d, and its type is %s\n", true + true, TYPE_NAME(true + true));

  /* Any non-zero value converts to true. */
  printf("(bool)0.5 = %s, (bool)-3 = %s, (bool)0.0 = %s\n", yes_no((bool)0.5), yes_no((bool)-3),
         yes_no((bool)0.0));

#if VERBOSE
  puts("#if true: this line is compiled");
#endif
#if !false
  puts("#if !false: so is this one");
#endif
  return 0;
}

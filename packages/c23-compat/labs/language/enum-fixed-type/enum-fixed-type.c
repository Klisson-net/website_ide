/* enum E : T: enumerations with a fixed underlying type (C23 6.7.3.3)
 *
 * enum color : uint8_t { ... } fixes the integer type that holds the
 * enumeration: sizeof(enum color) is 1 with every compiler, so the type can
 * go into file formats, messages and large arrays. Without it, the compiler
 * picks the type, usually int.
 *
 * Each constant of such an enumeration has the enumerated type, not int, and
 * its value must fit in the underlying type: the compiler rejects a constant
 * that does not (fail-too-large.c). A value of the enumeration converts like
 * a value of the underlying type, here wrapping around past 255.
 *
 * An enumeration with a fixed type is complete as soon as it is declared, so
 * a header can declare it, enum level : int;, and use it in prototypes before
 * (or without) listing its constants.
 *
 * When to use it: when the size or the signedness of an enumeration matters,
 * and to declare an enumeration in one place and define it in another.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdint.h>
#include <stdio.h>

enum color : uint8_t { red, green, blue };

/* Declared, complete, and usable in a prototype before its constants exist. */
enum level : int;
static const char *level_name(enum level level);

enum level : int { debug = -1, info, warning, error };

static const char *level_name(enum level level) {
  switch (level) {
  case debug: return "debug";
  case info: return "info";
  case warning: return "warning";
  case error: return "error";
  }
  return "unknown";
}

int main(void) {
  printf("sizeof(enum color) = %zu\n", sizeof(enum color));
  printf("blue = %d, of type %s\n", (int)blue,
         _Generic(blue, enum color: "enum color", int: "int", default: "another type"));

  enum color past_blue = (enum color)(blue + 254); /* 256 wraps around to 0 */
  printf("(enum color)(blue + 254) = %d\n", (int)past_blue);

  for (enum level l = debug; l <= error; l++) printf("%d: %s\n", (int)l, level_name(l));
  return 0;
}

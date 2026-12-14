/* unreachable: tell the compiler that a point is never reached (C23 7.21.1)
 *
 * unreachable(), a macro of <stddef.h>, marks a place that the program never
 * reaches, such as the end of a function whose switch returns for every value
 * that can occur. The compiler then asks for no return statement there, and may
 * optimize as if the other values could not occur. If the program does reach
 * it, the behavior is undefined: nothing stops or reports it.
 *
 * Compilers differ on when they need it. After a switch on n % 3 with cases 0,
 * 1 and 2, both GCC and Clang warn that the function may end without returning
 * a value (fail-missing-return.c): they do not work out that n % 3 is always
 * one of them. After a switch that has a case for each constant of an
 * enumeration, GCC warns, since an enum variable may hold other values, and
 * Clang does not.
 *
 * When to use it: after a switch that returns for every value that can occur,
 * and in other places that the logic of the program, not its input, makes
 * impossible. Where bad input could get there, check it and report the error
 * instead, or use assert, which a debug build checks.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stddef.h>
#include <stdio.h>

/* The colour of light number n of a string of lights that repeats red, green
 * and blue. */
static const char *light_colour(unsigned n) {
  switch (n % 3) {
    case 0: return "red";
    case 1: return "green";
    case 2: return "blue";
  }
  unreachable();
}

int main(void) {
  for (unsigned n = 0; n < 7; n++) printf("%s%s", n == 0 ? "" : " ", light_colour(n));
  printf("\n");
  return 0;
}

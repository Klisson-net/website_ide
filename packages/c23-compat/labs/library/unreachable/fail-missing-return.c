// expect-error: non-void function does not return a value in all control paths
/* Without unreachable() after the switch, the compiler does not know that
 * n % 3 is always 0, 1 or 2: it warns that the function may end without
 * returning a value, which -Werror turns into an error.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

static const char *light_colour(unsigned n) {
  switch (n % 3) {
    case 0: return "red";
    case 1: return "green";
    case 2: return "blue";
  }
}

int main(void) {
  printf("%s\n", light_colour(4));
  return 0;
}

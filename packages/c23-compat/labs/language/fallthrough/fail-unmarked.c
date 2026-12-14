// expect-error: unannotated fall-through between switch labels
/* The first case runs into the second without [[fallthrough]];.
 * SPDX-License-Identifier: MIT-0 */
#pragma GCC diagnostic error "-Wimplicit-fallthrough"
#include <stdio.h>

static void print_count(int n) {
  switch (n) {
  case 1:
    puts("one");
  case 2:
    puts("two");
    break;
  default:
    break;
  }
}

int main(void) {
  print_count(1);
  return 0;
}

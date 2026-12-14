// expect-error: controlling expression type 'int' not compatible with any generic association type
/* 100 is an int, a signed type. The type-generic functions of <stdbit.h> take
 * an unsigned type: write 100u, or call the version for the type you want,
 * such as stdc_bit_ceil_ui(100).
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdbit.h>
#include <stdio.h>

int main(void) {
  unsigned int capacity = stdc_bit_ceil(100);
  printf("%u\n", capacity);
  return 0;
}

// expect-error: controlling expression type 'int' not compatible with any generic association type
/* a & b is an int, even with uint8_t operands, because the operands are
 * promoted to int before the operation. The type-generic functions of
 * <stdbit.h> take an unsigned type: convert the result, as in
 * stdc_count_ones((uint8_t)(a & b)), or call stdc_count_ones_uc(a & b).
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdbit.h>
#include <stdint.h>
#include <stdio.h>

int main(void) {
  uint8_t a = 0b1100'1100;
  uint8_t b = 0b1010'1010;
  unsigned int both = stdc_count_ones(a & b);
  printf("%u\n", both);
  return 0;
}

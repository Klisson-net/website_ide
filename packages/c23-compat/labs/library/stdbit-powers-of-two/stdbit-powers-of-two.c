/* <stdbit.h>: powers of 2 and bit widths (C23 7.18.13 to 7.18.16)
 *
 *   stdc_has_single_bit(x)   true if x is a power of 2, which has one 1 bit
 *   stdc_bit_width(x)        how many bits it takes to write x: 0 for 0,
 *                            otherwise the position of its highest 1 bit,
 *                            counting from 1
 *   stdc_bit_floor(x)        the largest power of 2 not greater than x, or 0
 *                            for 0
 *   stdc_bit_ceil(x)         the smallest power of 2 not less than x, which is
 *                            1 for 0, or 0 when it does not fit in the type
 *
 * stdc_bit_floor and stdc_bit_ceil return the type of their argument. Like the
 * other functions of <stdbit.h>, each has a type-generic version, for unsigned
 * integer types only, and a version per unsigned type with the suffix _uc,
 * _us, _ui, _ul or _ull. A constant needs the u suffix: 100 is an int, which is
 * signed (fail-signed-constant.c).
 *
 * When to use them: to check that a size or an alignment is a power of 2, to
 * round a capacity up to a power of 2 (hash tables, ring buffers), to find how
 * many bits a field needs, and to find the highest 1 bit of a value, which is
 * bit stdc_bit_width(x) - 1.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdbit.h>
#include <stdint.h>
#include <stdio.h>

int main(void) {
  printf("powers of 2 up to 16:");
  for (unsigned int n = 0; n <= 16; n++)
    if (stdc_has_single_bit(n)) printf(" %u", n);
  printf("\n");

  /* The type-generic stdc_bit_width returns an unsigned type large enough for
   * the result, and an unsigned int holds any width. */
  static const unsigned int values[] = {0, 1, 5, 64, 100};
  for (size_t i = 0; i < sizeof values / sizeof values[0]; i++) {
    unsigned int n = values[i];
    unsigned int width = stdc_bit_width(n);
    printf("%3u: width %u, floor %u, ceil %u\n", n, width, stdc_bit_floor(n), stdc_bit_ceil(n));
  }

  /* With a power-of-2 capacity, i & (capacity - 1) is i % capacity. */
  unsigned int wanted = 100;
  unsigned int capacity = stdc_bit_ceil(wanted);
  printf("room for %u entries: capacity %u, entry 1000 goes to slot %u\n", wanted, capacity,
         1000 & (capacity - 1));

  /* The ceiling of 200 is 256, which a uint8_t cannot hold. */
  uint8_t byte = 200;
  uint8_t ceiling = stdc_bit_ceil(byte);
  printf("ceil of %d in a uint8_t: %d\n", byte, ceiling);
  return 0;
}

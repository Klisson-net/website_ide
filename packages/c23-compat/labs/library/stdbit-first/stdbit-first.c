/* <stdbit.h>: find the first 0 or 1 bit of an unsigned integer (C23 7.18.7 to 7.18.10)
 *
 * Four functions return the position of the first bit that has a given value:
 *
 *   stdc_first_trailing_one, stdc_first_trailing_zero   searching from the
 *                                                       least significant bit
 *   stdc_first_leading_one, stdc_first_leading_zero     searching from the
 *                                                       most significant bit
 *
 * Positions start at 1 at the end where the search starts, so that 0 means
 * that no bit has that value. From the least significant end, position p is
 * bit p - 1, the bit worth 2^(p - 1). From the most significant end of a
 * uint8_t, position 1 is bit 7, and position p is bit 8 - p.
 *
 * Like the other functions of <stdbit.h>, each has a type-generic version, for
 * unsigned integer types only, and a version per unsigned type with the
 * suffix _uc, _us, _ui, _ul or _ull.
 *
 * When to use them: to find a free or a used entry in a bitmap, such as the
 * free slots of a table or the pending events of a set, and to visit the 1 bits
 * of a value in order without testing every bit.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdbit.h>
#include <stdint.h>
#include <stdio.h>

/* Bit i of *used is 1 when slot i is in use. Takes the lowest free slot and
 * returns its number, or -1 when all 8 slots are in use. */
static int take_slot(uint8_t *used) {
  unsigned int position = stdc_first_trailing_zero(*used);
  if (position == 0) return -1;
  *used |= (uint8_t)(1u << (position - 1));
  return (int)position - 1;
}

int main(void) {
  uint8_t used = 0b0000'1011; /* slots 0, 1 and 3 are in use */
  printf("slots taken:");
  int slot;
  while ((slot = take_slot(&used)) >= 0) printf(" %d", slot);
  printf(", then none is free: %08b\n", used);

  /* Visit the 1 bits from the lowest, clearing each one. */
  uint16_t pending = 0b0100'0000'0010'0100; /* events 2, 5 and 14 */
  printf("events handled:");
  unsigned int position;
  while ((position = stdc_first_trailing_one(pending)) != 0) {
    printf(" %u", position - 1);
    pending ^= (uint16_t)(1u << (position - 1));
  }
  printf("\n");

  /* From the most significant end, the positions count from the left. */
  uint8_t flags = 0b0011'0100;
  unsigned int leading_one = stdc_first_leading_one(flags);
  unsigned int leading_zero = stdc_first_leading_zero(flags);
  printf("%08b: first 1 from the left at position %u (bit %u), first 0 at position %u (bit %u)\n",
         flags, leading_one, 8 - leading_one, leading_zero, 8 - leading_zero);

  /* 0 means "not found": no 1 bit in 0, no 0 bit in a value that is all ones. */
  unsigned int no_one = stdc_first_leading_one((uint8_t)0);
  unsigned int no_zero = stdc_first_trailing_zero((uint8_t)UINT8_MAX);
  printf("first 1 of 0: %u, first 0 of %d: %u\n", no_one, UINT8_MAX, no_zero);
  return 0;
}

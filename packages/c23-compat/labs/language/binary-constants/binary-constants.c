/* Binary integer constants: 0b1010 (C23 6.4.4.2)
 *
 * An integer constant may be written in binary: the prefix 0b or 0B, then
 * the digits 0 and 1. Its type follows the rules for octal and hexadecimal
 * constants (the first of int, unsigned int, long and so on that holds the
 * value), and the suffixes u, l, ll, wb and uwb work as for the others. Digit
 * separators make long ones readable: 0b1111'0000.
 *
 * C23 printf and scanf also write and read binary, with %b (see the
 * printf-binary lab). This lab prints bits with its own function, so it needs
 * nothing new from the C library.
 *
 * When to use it: for bit masks, flags and register layouts, where each bit
 * has a meaning. Keep hexadecimal for values made of bytes.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

enum permission { may_read = 0b001, may_write = 0b010, may_run = 0b100 };

/* Prints the low 8 bits of value, the most significant first. */
static void print_bits8(const char *label, unsigned value) {
  printf("%s", label);
  for (int bit = 7; bit >= 0; bit--) putchar(value >> bit & 1 ? '1' : '0');
  putchar('\n');
}

int main(void) {
  printf("0b1010 = %d\n", 0b1010);
  printf("0B1111'0000 = %d = 0x%X\n", 0B1111'0000, 0B1111'0000);

  unsigned permissions = may_read | may_write;
  print_bits8("read and write: ", permissions);
  print_bits8("add run:        ", permissions | may_run);
  print_bits8("remove write:   ", permissions & ~(unsigned)may_write);

  printf("0b101u has type %s\n", _Generic(0b101u, unsigned: "unsigned int", int: "int", default: "another type"));
  return 0;
}

/* Digit separators: 1'000'000 (C23 6.4.4.2 and 6.4.4.3)
 *
 * A single quote between two digits of a number is a digit separator: the
 * compiler ignores it, readers do not. It works in decimal, hexadecimal,
 * octal and binary integer constants, in floating constants, and in #if. It
 * must stand between two digits: not first, not last, not twice in a row, and
 * not just after the prefix 0x or 0b (fail-after-prefix.c).
 *
 * When to use it: to group digits by thousands, by bytes in hexadecimal or by
 * four bits in binary, wherever a long number is hard to read.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

int main(void) {
  long long world_population = 8'100'000'000;
  printf("world_population = %lld\n", world_population);

  unsigned orange = 0xFF'80'00; /* red, green, blue */
  printf("orange = 0x%06X: red %u, green %u, blue %u\n", orange, orange >> 16, orange >> 8 & 0xFF,
         orange & 0xFF);

  printf("0b1111'0000 = %d, 0'777 = %d\n", 0b1111'0000, 0'777);

  double avogadro = 6.022'140'76e23;
  printf("avogadro = %.8e\n", avogadro);

#if 1'000 > 999
  puts("#if 1'000 > 999: true");
#endif
  return 0;
}

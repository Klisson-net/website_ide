/* _BitInt(N): integers of exactly N bits (C23 6.2.5, 6.4.4.2 and 5.2.5.3.2)
 *
 * _BitInt(N) is a signed integer type of exactly N bits, N >= 2, and
 * unsigned _BitInt(N) an unsigned one, N >= 1, for any N up to BITINT_MAXWIDTH
 * from <limits.h>, which is at least 64. The suffixes wb and uwb give a
 * constant the smallest such type that holds it: 255uwb is an
 * unsigned _BitInt(8), and 1wb a _BitInt(2), a sign bit and one value bit.
 *
 * Unlike char and short, a bit-precise integer is not promoted to int: the sum
 * of two unsigned _BitInt(4) values wraps around at 16. With an int operand,
 * the usual conversions apply and the result is an int.
 *
 * Bit-precise types may be wider than intmax_t, which allows exact arithmetic
 * beyond 64 bits. printf has no conversion for them: convert the value to a
 * standard type, or print its digits one by one, as print_u128 does.
 *
 * When to use them: for values with a fixed number of bits that no standard
 * type matches (a 12-bit sensor reading, a 24-bit colour, a 4-bit counter that
 * wraps around), and for exact integer arithmetic wider than 64 bits.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <limits.h>
#include <stdio.h>

#define TYPE_NAME(x)                                                                               \
  _Generic((x),                                                                                    \
      unsigned _BitInt(4): "unsigned _BitInt(4)",                                                  \
      unsigned _BitInt(8): "unsigned _BitInt(8)",                                                  \
      _BitInt(2): "_BitInt(2)",                                                                    \
      int: "int",                                                                                  \
      default: "another type")

/* Prints an unsigned 128-bit value in decimal. */
static void print_u128(unsigned _BitInt(128) value) {
  char digits[40];
  int count = 0;
  do {
    digits[count++] = (char)('0' + (int)(value % 10));
    value /= 10;
  } while (value != 0);
  while (count > 0) putchar(digits[--count]);
  putchar('\n');
}

int main(void) {
  printf("255uwb has type %s, 1wb has type %s\n", TYPE_NAME(255uwb), TYPE_NAME(1wb));

  unsigned _BitInt(4) counter = 15;
  printf("counter + 1uwb = %d, of type %s\n", (int)(counter + 1uwb), TYPE_NAME(counter + 1uwb));
  printf("counter + 1 = %d, of type %s\n", (int)(counter + 1), TYPE_NAME(counter + 1));

  printf("BITINT_MAXWIDTH >= ULLONG_WIDTH: %s\n", BITINT_MAXWIDTH >= ULLONG_WIDTH ? "yes" : "no");

  unsigned _BitInt(128) factorial = 1;
  for (unsigned i = 2; i <= 30; i++) factorial *= i;
  fputs("30! = ", stdout);
  print_u128(factorial);
  fputs("2^100 = ", stdout);
  print_u128((unsigned _BitInt(128))1 << 100);
  return 0;
}

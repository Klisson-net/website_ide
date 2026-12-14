/* Two's complement: the one representation of signed integers (C23 6.2.6.2,
 * 5.2.5.3.2 and 7.22.2)
 *
 * Earlier editions allowed three representations of negative integers: two's
 * complement, ones' complement and sign and magnitude. C23 keeps only two's
 * complement, which every current processor uses. For a signed type of width
 * N, the range is exactly -2^(N-1) to 2^(N-1) - 1, so INT_MIN is -INT_MAX - 1;
 * the unsigned type of the same rank has the same width; and -1 has all its
 * bits set, so masking a negative value gives the same result everywhere.
 *
 * The width macros are new too: INT_WIDTH, LLONG_WIDTH and the others in
 * <limits.h>, INT8_WIDTH, INTMAX_WIDTH and the others in <stdint.h>. A width
 * counts the sign bit and the value bits, where CHAR_BIT * sizeof would also
 * count padding bits.
 *
 * Signed overflow is still undefined, and shifting a negative value right is
 * still implementation-defined: C23 fixes the representation, not the
 * arithmetic.
 *
 * When to use it: rely on it to mask or reinterpret the bits of negative
 * values, and to derive ranges from widths; use the width macros rather than
 * CHAR_BIT * sizeof.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <inttypes.h>
#include <limits.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static const char *yes_no(bool value) { return value ? "yes" : "no"; }

int main(void) {
  printf("INT_MIN == -INT_MAX - 1: %s\n", yes_no(INT_MIN == -INT_MAX - 1));
  printf("INT_WIDTH == UINT_WIDTH: %s\n", yes_no(INT_WIDTH == UINT_WIDTH));
  printf("INT_MAX == UINT_MAX / 2: %s\n", yes_no(INT_MAX == UINT_MAX / 2));

  /* -1 has every bit set; -2 every bit but the lowest. */
  printf("-1 & 0xFF = %d, -2 & 0xFF = %d\n", -1 & 0xFF, -2 & 0xFF);

  /* The bits of a negative value, read through unsigned char. */
  int8_t minus_five = -5;
  unsigned char byte;
  memcpy(&byte, &minus_five, 1);
  printf("the byte of (int8_t)-5 is 0x%02X\n", (unsigned)byte);

  printf("int8_t: %d bits, %d to %d\n", INT8_WIDTH, INT8_MIN, INT8_MAX);
  printf("int16_t: %d bits, %d to %d\n", INT16_WIDTH, INT16_MIN, INT16_MAX);
  printf("int32_t: %d bits, %" PRId32 " to %" PRId32 "\n", INT32_WIDTH, INT32_MIN, INT32_MAX);
  printf("int64_t: %d bits, %" PRId64 " to %" PRId64 "\n", INT64_WIDTH, INT64_MIN, INT64_MAX);
  return 0;
}

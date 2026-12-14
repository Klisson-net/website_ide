/* <stdbit.h>: count the bits of an unsigned integer (C23 7.18.3 to 7.18.6, 7.18.11, 7.18.12)
 *
 * C23 adds the header <stdbit.h>, with portable versions of the bit counts
 * that compilers offered as builtins, such as __builtin_popcount:
 *
 *   stdc_count_ones, stdc_count_zeros         how many bits are 1, or 0
 *   stdc_leading_ones, stdc_leading_zeros     how many 1 or 0 bits in a row
 *                                             start the value, from its most
 *                                             significant bit
 *   stdc_trailing_ones, stdc_trailing_zeros   the same from its least
 *                                             significant bit
 *
 * Each has a version per unsigned type, with the suffix _uc, _us, _ui, _ul or
 * _ull, and a type-generic version without suffix, which picks the right one
 * from the type of its argument. The counts depend on the width of that type,
 * and every value is valid, 0 included, unlike __builtin_clz(0), which is
 * undefined.
 *
 * The type-generic versions take unsigned integer types only: not bool, nor a
 * bit-precise type whose width no standard type has, such as
 * unsigned _BitInt(12). Bit operations on small types give an int, which is
 * signed (fail-promoted.c): call a suffixed version, which converts its
 * argument, as below for a & b.
 *
 * When to use them: for sets of flags, binary formats such as UTF-8, sizes and
 * alignments, and wherever code counted bits in a loop or with a compiler
 * builtin.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdbit.h>
#include <stdint.h>
#include <stdio.h>

int main(void) {
  /* Eight options, one bit each. The type-generic versions return an unsigned
   * type large enough for the result, and an unsigned int holds any count. */
  uint8_t options = 0b0001'0110;
  unsigned int on = stdc_count_ones(options);
  unsigned int off = stdc_count_zeros(options);
  printf("options %08b: %u on, %u off\n", options, on, off);

  /* Leading bits are counted from the most significant end, trailing bits
   * from the least significant end, up to the first bit that differs. */
  uint8_t pattern = 0b1110'0100;
  unsigned int leading_ones = stdc_leading_ones(pattern);
  unsigned int leading_zeros = stdc_leading_zeros(pattern);
  unsigned int trailing_zeros = stdc_trailing_zeros(pattern);
  unsigned int trailing_ones = stdc_trailing_ones(pattern);
  printf("%08b: %u leading ones, %u leading zeros, %u trailing zeros, %u trailing ones\n",
         pattern, leading_ones, leading_zeros, trailing_zeros, trailing_ones);

  /* The first byte of a UTF-8 character starts with as many 1 bits as the
   * character has bytes, or with none for a one-byte ASCII character. */
  static const unsigned char text[] = u8"Aé€\U0001F600";
  for (size_t i = 0; text[i] != 0;) {
    unsigned int length = stdc_leading_ones(text[i]);
    if (length == 0) length = 1;
    for (unsigned int j = 0; j < length; j++) printf("%02X ", text[i + j]);
    printf("(%u byte%s)\n", length, length == 1 ? "" : "s");
    i += length;
  }

  /* 48 = 0b110000 = 16 x 3: its 4 trailing zeros say that 2^4 = 16 is the
   * largest power of 2 that divides it, so blocks of 48 bytes placed one
   * after another keep a 16-byte alignment. */
  unsigned int size = 48;
  unsigned int shift = stdc_trailing_zeros(size);
  printf("%u = %u x %u\n", size, 1u << shift, size >> shift);

  /* The same value has more leading zeros in a wider type, and 0 is all
   * zeros: its leading and trailing zeros are the width of its type. */
  unsigned int in_8_bits = stdc_leading_zeros((uint8_t)1);
  unsigned int in_32_bits = stdc_leading_zeros((uint32_t)1);
  printf("leading zeros of 1: %u in a uint8_t, %u in a uint32_t\n", in_8_bits, in_32_bits);
  unsigned int zero_leading = stdc_leading_zeros((uint16_t)0);
  unsigned int zero_trailing = stdc_trailing_zeros((uint16_t)0);
  printf("leading and trailing zeros of 0 in a uint16_t: %u and %u\n", zero_leading,
         zero_trailing);

  /* a & b is an int: the version for unsigned char converts it back. The
   * suffixed versions return an unsigned int. */
  uint8_t a = 0b1100'1100;
  uint8_t b = 0b1010'1010;
  printf("options in both: %u\n", stdc_count_ones_uc(a & b));
  return 0;
}

/* printf %b: print integers in binary (C23 7.23.6.1, 7.8.1 and 7.31.2.1)
 *
 * The b conversion prints an unsigned int in binary, as x prints it in
 * hexadecimal: a width with the 0 flag, or a precision, pads it with zeros,
 * and the # flag adds the prefix 0b to a value other than 0. Length modifiers
 * select other types, as for x: %hhb for an unsigned char, %lb for an
 * unsigned long, %jb for a uintmax_t. The wide functions, such as wprintf and
 * swprintf, have it too.
 *
 * <inttypes.h> has a PRIb macro for each type of <stdint.h>, such as PRIb16
 * for uint16_t, as PRIx16 is for x.
 *
 * B prints the prefix 0B with #, and is otherwise the same as b. It is
 * optional, because some C libraries gave %B another meaning before C23:
 * <inttypes.h> defines the PRIB macros, such as PRIBMAX, only when printf has
 * it.
 *
 * When to use it: to show bit masks, flags, registers and binary formats, where
 * the binary digits say more than the decimal or hexadecimal ones.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <inttypes.h>
#include <stdint.h>
#include <stdio.h>
#include <wchar.h>

int main(void) {
  unsigned int flags = 11;
  printf("%u in binary: %b, on 8 digits: %08b, with the prefix: %#b\n", flags, flags, flags, flags);
  printf("0 with the prefix: %#b\n", 0u);

  unsigned char byte = 0xA5;
  uint16_t word = 0xBEEF;
  printf("0xA5: %hhb, 0xBEEF: %" PRIb16 "\n", byte, word);

#ifdef PRIBMAX
  printf("with %%#B: %#B\n", flags);
#else
  printf("with %%#B: not in this C library\n");
#endif

  /* The precision gives the minimum number of digits, after the prefix. */
  wchar_t text[16];
  swprintf(text, sizeof text / sizeof text[0], L"%#.8b", flags);
  printf("from swprintf: %ls\n", text);
  return 0;
}

/* scanf %b and %i: read integers written in binary (C23 7.23.6.2, 7.8.1 and 7.31.2.2)
 *
 * The b conversion of scanf reads an unsigned integer in binary, with or
 * without the prefix 0b or 0B, as strtoul does with base 2, and stores it in
 * an unsigned int; length modifiers select other types, as for x: %hhb for an
 * unsigned char, %llb for an unsigned long long. The i conversion, which takes
 * the base from the prefix (0x for hexadecimal, 0 for octal), now also reads
 * binary after the prefix 0b. The wide functions, such as wscanf and swscanf,
 * have both.
 *
 * <inttypes.h> has a SCNb macro for each type of <stdint.h>, such as SCNb8 for
 * uint8_t, as SCNx8 is for x.
 *
 * Before C23, %i read "0b101" as 0 and stopped at the b: a program that relied
 * on this reads another value with a C23 library.
 *
 * When to use them: to read masks, flags and other values that people write in
 * binary, from text, from the command line or from configuration files.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <inttypes.h>
#include <stdint.h>
#include <stdio.h>
#include <wchar.h>

int main(void) {
  unsigned int mask;
  if (sscanf("1011", "%b", &mask) == 1) printf("\"1011\" with %%b: %u\n", mask);
  if (sscanf("0b1011", "%b", &mask) == 1) printf("\"0b1011\" with %%b: %u\n", mask);

  /* %i reads the base from the prefix. */
  const char *const texts[] = {"0b1011", "0xB", "013", "11"};
  printf("with %%i:");
  for (size_t i = 0; i < sizeof texts / sizeof texts[0]; i++) {
    int value;
    if (sscanf(texts[i], "%i", &value) == 1)
      printf("%s %s = %d", i > 0 ? "," : "", texts[i], value);
  }
  printf("\n");

  /* Reading stops at the first character that is not a binary digit, such as
   * the ' that separates the digits of C23 constants, which scanf does not
   * read. */
  uint8_t byte;
  char rest[8];
  if (sscanf("1111'0000", "%" SCNb8 "%7s", &byte, rest) == 2)
    printf("\"1111'0000\": %d, then \"%s\"\n", byte, rest);

  wchar_t text[] = L"0B100000";
  if (swscanf(text, L"%b", &mask) == 1) printf("from swscanf: %u\n", mask);
  return 0;
}

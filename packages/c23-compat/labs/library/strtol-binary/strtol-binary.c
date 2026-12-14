/* strtol and its family: read binary numbers with the prefix 0b (C23 7.24.1.7, 7.8.2.3, 7.31.4.1.4)
 *
 * With base 2, strtol, strtoll, strtoul and strtoull accept the prefix 0b or
 * 0B before the binary digits, as they accept 0x with base 16. With base 0,
 * which takes the base from the prefix as C constants do, 0b now means binary.
 * strtoimax and strtoumax in <inttypes.h>, and wcstol and its family in
 * <wchar.h>, read binary in the same way.
 *
 * Before C23, "0b101" with base 0 read as 0 and stopped at the b: a program
 * that relied on this reads another value with a C23 library. Like the
 * suffixes of constants, the ' digit separators of C23 constants are not
 * read: the number stops there.
 *
 * When to use it: to read numbers that people may write in binary, such as
 * masks in a configuration file or on a command line, with base 0 to accept
 * every prefix, and the end pointer to check that the whole text was read.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <wchar.h>

/* Reads a whole number in any base that C constants use, or fails. */
static bool read_number(const char *text, long *value) {
  char *end;
  *value = strtol(text, &end, 0);
  return end != text && *end == '\0';
}

int main(void) {
  const char *const texts[] = {"0b1011", "0xB", "013", "11", "0b1111'0000", "0b2"};
  for (size_t i = 0; i < sizeof texts / sizeof texts[0]; i++) {
    long value;
    if (read_number(texts[i], &value))
      printf("%-11s = %ld\n", texts[i], value);
    else
      printf("%-11s is not a whole number\n", texts[i]);
  }

  /* With base 2, the prefix is optional. */
  printf("base 2: %ld and %ld\n", strtol("0b1011", nullptr, 2), strtol("1011", nullptr, 2));

  /* The end pointer shows where the number stopped. */
  char *end;
  unsigned long long bits = strtoull("0b1012", &end, 0);
  printf("\"0b1012\": %llu, then \"%s\"\n", bits, end);

  /* The same for the greatest-width types and wide strings. */
  intmax_t low = strtoimax("-0b10000000", nullptr, 0);
  uintmax_t high = strtoumax("0b11111111", nullptr, 2);
  printf("strtoimax: %jd, strtoumax: %ju\n", low, high);
  long wide = wcstol(L"0B1101", nullptr, 0);
  printf("wcstol: %ld\n", wide);
  return 0;
}

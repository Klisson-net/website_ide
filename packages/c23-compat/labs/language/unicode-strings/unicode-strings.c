/* u8, u and U strings: UTF-8, UTF-16 and UTF-32 (C23 6.4.5 and 6.10.10.2)
 *
 * C23 fixes the encodings of the prefixed string literals on every
 * implementation: u8"..." is UTF-8, u"..." UTF-16 and U"..." UTF-32, which
 * __STDC_UTF_16__ and __STDC_UTF_32__, now always 1, confirm. The elements of
 * a u8 string have type unsigned char (char8_t in <uchar.h>) instead of char:
 * a u8 string initializes unsigned char arrays and pointers.
 *
 * String literals with different prefixes no longer concatenate
 * (fail-mixed-prefixes.c). A literal without a prefix still joins one with a
 * prefix and takes it: u8"abc" "def" is a u8 string of 6 characters.
 *
 * When to use them: u8 strings for text written to files and the network as
 * UTF-8, and u and U strings for interfaces that take UTF-16 or UTF-32. The
 * encoding of a plain "..." string is up to the implementation.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <uchar.h>

static void print_utf8(const char *label, const unsigned char *s) {
  printf("%s", label);
  for (; *s != 0; s++) printf(" %02X", (unsigned)*s);
  putchar('\n');
}

static void print_utf16(const char *label, const char16_t *s) {
  printf("%s", label);
  for (; *s != 0; s++) printf(" %04X", (unsigned)*s);
  putchar('\n');
}

static void print_utf32(const char *label, const char32_t *s) {
  printf("%s", label);
  for (; *s != 0; s++) printf(" %08lX", (unsigned long)*s);
  putchar('\n');
}

int main(void) {
  print_utf8("u8\"é€😀\":", u8"é€😀");
  print_utf16("u\"é€😀\": ", u"é€😀");
  print_utf32("U\"é€😀\": ", U"é€😀");
  printf("u8\"x\"[0] has type %s\n",
         _Generic(u8"x"[0], unsigned char: "unsigned char", char: "char", default: "another type"));
  printf("__STDC_UTF_16__ = %d, __STDC_UTF_32__ = %d\n", __STDC_UTF_16__, __STDC_UTF_32__);
  printf("sizeof(u8\"abc\" \"def\") = %zu\n", sizeof(u8"abc" "def"));
  return 0;
}

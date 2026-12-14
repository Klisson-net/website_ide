/* UTF-8 character constants: u8'a' (C23 6.4.4.5)
 *
 * u8'a' is a character constant whose value is the UTF-8 code unit of the
 * character, of type unsigned char (char8_t in <uchar.h>), whatever character
 * set the compiler uses for plain characters. Only the characters that UTF-8
 * encodes in one byte, those of ASCII, fit: u8'é' needs two bytes and is an
 * error (fail-two-bytes.c).
 *
 * A plain 'a' has type int, and its value is in the execution character set:
 * ASCII on almost every system, but not on all. u8'a' is 97 everywhere.
 *
 * When to use it: in code that reads or writes UTF-8 bytes, to compare them
 * with ASCII characters portably, as count_separators does.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

#define TYPE_NAME(x) _Generic((x), unsigned char: "unsigned char", int: "int", default: "another type")

static int count_separators(const unsigned char *path) {
  int count = 0;
  for (; *path != 0; path++)
    if (*path == u8'/') count++;
  return count;
}

/* Counts characters: every byte but the continuation bytes 10xxxxxx. */
static int count_characters(const unsigned char *text) {
  int count = 0;
  for (; *text != 0; text++)
    if ((*text & 0b1100'0000) != 0b1000'0000) count++;
  return count;
}

int main(void) {
  printf("u8'A' = %d, u8'0' = %d, u8'/' = %d\n", u8'A', u8'0', u8'/');
  printf("u8'A' has type %s, 'A' has type %s\n", TYPE_NAME(u8'A'), TYPE_NAME('A'));

  const unsigned char path[] = u8"données/été/photo.jpg";
  printf("separators: %d\n", count_separators(path));
  printf("characters: %d, bytes: %zu\n", count_characters(path), sizeof path - 1);
  return 0;
}

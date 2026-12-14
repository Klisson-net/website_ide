/* static_assert: compile-time checks, now without a message (C23 6.7.12)
 *
 * static_assert checks a condition when the program is compiled: if the
 * integer constant expression is 0, compilation stops with an error that
 * shows the condition. C11 spelled it _Static_assert and required a message
 * as second argument; C23 makes it a keyword, so <assert.h> is not needed,
 * and makes the message optional, since the condition often says it all.
 *
 * A static assertion is a declaration: it may appear at file scope and in a
 * block. It is checked once, when compiling, and costs nothing at run time.
 *
 * When to use it: to write down the assumptions that code makes about types,
 * sizes and constants, such as an 8-bit byte, a structure without padding,
 * or a table with one entry per enumeration constant, so that a platform
 * where they do not hold rejects the program instead of running it wrongly.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <inttypes.h>
#include <limits.h>
#include <stdint.h>
#include <stdio.h>

static_assert(CHAR_BIT == 8); /* this program reads and writes octets */

enum color { red, green, blue, color_count };
static const char *const color_names[] = {"red", "green", "blue"};

/* The C11 form, with a message, still works. */
static_assert(sizeof color_names / sizeof color_names[0] == color_count,
              "one name for each color");

/* A record that is written to a file as it is: it must have no padding. */
struct record {
  uint16_t kind;
  uint16_t length;
  uint32_t offset;
};
static_assert(sizeof(struct record) == 8);

static uint32_t pack(uint16_t kind, uint16_t length) {
  static_assert(sizeof kind + sizeof length == sizeof(uint32_t)); /* in a block */
  return (uint32_t)kind << 16 | length;
}

int main(void) {
  for (enum color c = red; c < color_count; c++) printf("%d: %s\n", (int)c, color_names[c]);
  printf("struct record has %zu bytes\n", sizeof(struct record));
  printf("pack(2, 512) = 0x%08" PRIX32 "\n", pack(2, 512));
  return 0;
}

// expect-error: static assertion failed due to requirement 'sizeof(struct record) == 6'
/* The compiler puts 2 bytes of padding after kind, so that offset is aligned:
 * the assertion catches the hole before the record reaches a file.
 * SPDX-License-Identifier: MIT-0 */
#include <stdint.h>

struct record {
  uint16_t kind;
  uint32_t offset;
};
static_assert(sizeof(struct record) == 6);

int main(void) { return 0; }

// expect-error: token pasting of ',' and __VA_ARGS__ is a GNU extension
/* The extension that __VA_OPT__ replaces.
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

#define LOG(format, ...) printf("[log] " format "\n", ##__VA_ARGS__)

int main(void) {
  LOG("starting");
  return 0;
}

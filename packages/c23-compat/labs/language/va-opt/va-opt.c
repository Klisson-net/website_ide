/* __VA_OPT__: variadic macros called with or without arguments
 * (C23 6.10.5.1)
 *
 * In a variadic macro, __VA_OPT__(tokens) expands to the tokens when the
 * macro gets variable arguments, and to nothing when it does not. Its usual
 * job is a comma that must appear only when arguments follow, as in LOG
 * below, so that LOG("starting") and LOG("%d files", n) both work. C23 also
 * lets a variadic macro be called with no variable arguments at all.
 *
 * Before C23, compilers offered the GNU extension , ## __VA_ARGS__ for the
 * same purpose, which -pedantic-errors refuses (fail-gnu-comma.c).
 *
 * When to use it: in logging, assertion and wrapper macros that forward a
 * format string and optional arguments.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

#define LOG(format, ...) printf("[log] " format "\n" __VA_OPT__(, ) __VA_ARGS__)

/* __VA_OPT__ may hold more than a comma: 1 if arguments were given, else 0. */
#define HAS_ARGUMENTS(...) (0 __VA_OPT__(+1))

int main(void) {
  LOG("starting");
  LOG("%d files, %d folders", 3, 2);
  printf("HAS_ARGUMENTS() = %d, HAS_ARGUMENTS(a, b) = %d\n", HAS_ARGUMENTS(), HAS_ARGUMENTS(a, b));
  return 0;
}

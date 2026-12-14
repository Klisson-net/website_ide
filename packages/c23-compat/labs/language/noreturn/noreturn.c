/* [[noreturn]]: functions that never return (C23 6.7.13.7)
 *
 * [[noreturn]] tells the compiler that a function never returns to its
 * caller: it ends the program, with exit or abort, or jumps away for good.
 * The compiler then knows that a call to it is the end of the path, so a
 * function may end with such a call without a return statement, as
 * parse_level does. Returning from it anyway is undefined behaviour, and the
 * compiler warns about a path that could (fail-returns.c).
 *
 * C11 spelled it _Noreturn, a function specifier, with a noreturn macro in
 * <stdnoreturn.h>; both are obsolescent in C23.
 *
 * When to use it: on functions that report a fatal error and end the program,
 * so that callers need no dead code after the call.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <stdlib.h>

[[noreturn]] static void fail(const char *message) {
  fprintf(stderr, "fatal: %s\n", message);
  exit(EXIT_FAILURE);
}

/* No return is needed after fail(): it does not come back. */
static int parse_level(const char *text) {
  if (text[0] >= '0' && text[0] <= '9' && text[1] == '\0') return text[0] - '0';
  fail("a level is one digit");
}

[[noreturn]] static void finish(int count) {
  printf("parsed %d levels\n", count);
  exit(EXIT_SUCCESS);
}

int main(void) {
  const char *const inputs[] = {"3", "7", "0"};
  for (int i = 0; i < 3; i++) printf("%s -> %d\n", inputs[i], parse_level(inputs[i]));
  finish(3);
}

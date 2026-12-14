/* Parameters without a name in function definitions (C23 6.9.2)
 *
 * A function definition may now leave a parameter unnamed, as a declaration
 * always could. The parameter still exists and callers still pass it, but the
 * function cannot use it, and the compiler does not warn that it is unused,
 * as -Wextra does for a named parameter (fail-unused-name.c). Before C23,
 * such code named the parameter and wrote (void)context; to silence the
 * warning.
 *
 * When to use it: for parameters that a function must accept but does not
 * need, typically in callbacks that must all have the same type, as the
 * handlers below.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

/* Every handler has this type, but not every one needs both parameters. */
typedef int handler(int value, void *context);

static int twice(int value, void *) { return 2 * value; }
static int negate(int value, void *) { return -value; }
static int scale(int value, void *context) { return value * *(const int *)context; }

int main(void) {
  handler *const handlers[] = {twice, negate, scale};
  const char *const names[] = {"twice", "negate", "scale"};
  int factor = 10;
  for (size_t i = 0; i < 3; i++) printf("%s(21) = %d\n", names[i], handlers[i](21, &factor));
  return 0;
}

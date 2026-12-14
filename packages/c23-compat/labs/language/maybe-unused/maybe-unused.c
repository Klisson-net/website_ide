/* [[maybe_unused]]: no warning for what may go unused (C23 6.7.13.4)
 *
 * -Wall warns about a local variable, a static function or a label that is
 * never used (fail-unused-variable.c). Sometimes that depends on how the
 * program is built: a variable read only by assert, which does nothing when
 * NDEBUG is defined; a helper or a label used only when a feature is turned
 * on. [[maybe_unused]] on that one declaration says so, and silences the
 * warning for it alone. C23 allows it on labels too.
 *
 * When to use it: for declarations whose use depends on the configuration,
 * rather than turning the warning off for a whole file, or writing (void)x;.
 *
 * SPDX-License-Identifier: MIT-0 */
#define NDEBUG /* as in a release build: assert does nothing */
#include <assert.h>
#include <stdio.h>

#define RETRY_ONCE 0 /* set to 1 to try twice */

/* Used only when the program is built with LOGGING. */
[[maybe_unused]] static void log_message(const char *message) { printf("log: %s\n", message); }

static int checked_divide(int a, int b) {
  [[maybe_unused]] bool divisor_ok = b != 0; /* read only by assert */
  assert(divisor_ok);
  return a / b;
}

static int read_sensor(int *attempts) {
  *attempts = 0;
[[maybe_unused]] again: /* the target of a goto that RETRY_ONCE enables */
  ++*attempts;
#if RETRY_ONCE
  if (*attempts < 2) goto again;
#endif
  return 42;
}

int main(void) {
#ifdef LOGGING
  log_message("starting");
#endif
  printf("checked_divide(42, 6) = %d\n", checked_divide(42, 6));
  int attempts;
  int value = read_sensor(&attempts);
  printf("read_sensor() = %d after %d attempt(s)\n", value, attempts);
  return 0;
}

/* [[nodiscard]]: a result that must not be ignored (C23 6.7.13.3)
 *
 * [[nodiscard]] on a function makes the compiler warn when a call discards
 * its result (fail-ignored-result.c); [[nodiscard("reason")]] adds the reason
 * to the warning. On a structure, union or enumeration type, it applies to
 * every function that returns that type (fail-ignored-status.c). A cast to
 * void says that a result is ignored on purpose.
 *
 * When to use it: for functions whose result reports an error, or is the only
 * effect of the call: parsing, allocation, functions that compute a new value
 * rather than change their argument.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>

/* The result says whether value was set. */
[[nodiscard("check whether the text was a number")]]
static bool parse_int(const char *text, int *value) {
  char *end;
  errno = 0;
  long result = strtol(text, &end, 10);
  if (end == text || *end != '\0' || errno != 0 || result < -1000 || result > 1000) return false;
  *value = (int)result;
  return true;
}

/* Every function that returns a struct status is nodiscard. */
struct [[nodiscard]] status {
  int code;
};

static struct status save(const char *name) { return (struct status){.code = name[0] == '\0'}; }

/* Ignoring the result would make the call useless. */
[[nodiscard]] static int clamp(int value, int low, int high) {
  return value < low ? low : value > high ? high : value;
}

int main(void) {
  int value;
  if (parse_int("123", &value)) printf("parsed %d\n", value);
  if (!parse_int("12x", &value)) puts("\"12x\" is not a number");

  struct status status = save("settings");
  printf("save(\"settings\"): code %d\n", status.code);

  printf("clamp(15, 0, 10) = %d\n", clamp(15, 0, 10));
  (void)clamp(0, 0, 10); /* ignored on purpose: no warning */
  return 0;
}

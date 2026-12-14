/* Variadic functions without a named parameter, and va_start(args)
 * (C23 6.7.7.4 and 7.16.1.4)
 *
 * A variadic function may now have no named parameter at all: int sum(...);.
 * And va_start takes the va_list alone: before C23 it also needed the last
 * named parameter, which such a function does not have. va_start ignores any
 * further argument, so code that still passes the last parameter, as log_line
 * does, compiles unchanged.
 *
 * The function still has to find out how many arguments it got, and of which
 * types, from the arguments themselves: below, sum reads a count first, and
 * join stops at a nullptr.
 *
 * When to use it: for functions whose arguments are all part of the variable
 * list, such as sum. Write va_start(args) in every new variadic function.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdarg.h>
#include <stdio.h>

/* The first argument is the number of int values that follow. */
static int sum(...) {
  va_list args;
  va_start(args);
  int count = va_arg(args, int);
  int total = 0;
  for (int i = 0; i < count; i++) total += va_arg(args, int);
  va_end(args);
  return total;
}

/* Prints its string arguments, up to a nullptr, separated by separator. */
static void join(const char *separator, ...) {
  va_list args;
  va_start(args); /* no need to name separator */
  const char *word = va_arg(args, const char *);
  for (bool first = true; word != nullptr; word = va_arg(args, const char *), first = false)
    printf("%s%s", first ? "" : separator, word);
  putchar('\n');
  va_end(args);
}

/* The form from before C23, with the last named parameter, still works. */
static void log_line(const char *format, ...) {
  va_list args;
  va_start(args, format);
  fputs("[log] ", stdout);
  vprintf(format, args);
  va_end(args);
}

int main(void) {
  printf("sum(3, 10, 20, 30) = %d\n", sum(3, 10, 20, 30));
  printf("sum(0) = %d\n", sum(0));
  join(", ", "red", "green", "blue", nullptr);
  log_line("%d + %d = %d\n", 2, 2, 4);
  return 0;
}

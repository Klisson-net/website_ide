/* int f(); means int f(void): every function has a prototype (C23 6.7.7.4 and
 * 6.9.2)
 *
 * Before C23, a declaration with empty parentheses, int answer();, said
 * nothing about the parameters: a call with any arguments compiled, and went
 * wrong when the program ran. In C23, empty parentheses mean "no parameters",
 * exactly as (void), so the compiler checks every call
 * (fail-extra-argument.c).
 *
 * C23 also removes the old style of definition, from before the 1989
 * standard, where the parameter names came first and their types after the
 * parentheses (fail-identifier-list.c). Every function now has a prototype.
 *
 * When to use it: write () or (void) for a function without parameters; in
 * C23 they mean the same, but code that must also build as C17 needs (void).
 * Rewrite old-style definitions with the types in the parentheses.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

static int answer() { return 42; }             /* the same as int answer(void) */
static int add(int a, int b) { return a + b; } /* the only style of definition */

/* A pointer to a function without parameters. */
static int (*callback)() = answer;

int main() {
  printf("answer() = %d\n", answer());
  printf("add(2, 3) = %d\n", add(2, 3));
  printf("callback() = %d\n", callback());
  printf("answer has the type int (void): %s\n",
         _Generic(&answer, int (*)(void): "yes", default: "no"));
  return 0;
}

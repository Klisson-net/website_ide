/* typeof and typeof_unqual: the type of an expression (C23 6.7.3.6)
 *
 * typeof(x) names the type of x, an expression or a type name. The
 * expression is not evaluated (unless its type is variably modified), and it
 * is not converted either: an array stays an array, a function stays a
 * function. typeof keeps the qualifiers of its operand, such as const;
 * typeof_unqual removes them, which gives a modifiable copy of a constant
 * (fail-const-copy.c shows the difference).
 *
 * Compilers have long offered __typeof__ as an extension; C23 makes both
 * forms standard.
 *
 * When to use it: in macros that must work for arguments of any type, such as
 * SWAP below; to declare "a variable of the same type as that one", so the two
 * stay in step when the type changes; and to spell array and function pointer
 * types from left to right.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

/* Swaps two variables of any type, evaluating each argument twice. */
#define SWAP(a, b)                                                                                 \
  do {                                                                                             \
    typeof(a) swap_tmp_ = (a);                                                                     \
    (a) = (b);                                                                                     \
    (b) = swap_tmp_;                                                                               \
  } while (false)

struct config {
  int width;
  int height;
  bool fullscreen;
};

static const struct config defaults = {.width = 800, .height = 600};

static int add(int a, int b) { return a + b; }
static int multiply(int a, int b) { return a * b; }

/* An array of pointers to functions, read left to right; without typeof:
 * static int (*const operations[])(int, int) = {add, multiply}; */
static typeof(int(int, int)) *const operations[] = {add, multiply};

int main(void) {
  int x = 1, y = 2;
  SWAP(x, y);
  printf("after SWAP(x, y): x = %d, y = %d\n", x, y);

  double p = 0.5, q = 2.5;
  SWAP(p, q);
  printf("after SWAP(p, q): p = %g, q = %g\n", p, q);

  /* typeof(defaults) would be const struct config: typeof_unqual drops const. */
  typeof_unqual(defaults) current = defaults;
  current.fullscreen = true;
  printf("current: %dx%d, fullscreen: %s\n", current.width, current.height,
         current.fullscreen ? "yes" : "no");

  /* The operand is not converted: typeof(names) is an array of 3 pointers. */
  static const char *const names[] = {"Ada", "Grace", "Barbara"};
  typeof(names) *all = &names;
  printf("names has %zu elements; the second is %s\n", sizeof *all / sizeof (*all)[0], (*all)[1]);

  printf("operations[0](6, 7) = %d, operations[1](6, 7) = %d\n", operations[0](6, 7),
         operations[1](6, 7));
  return 0;
}

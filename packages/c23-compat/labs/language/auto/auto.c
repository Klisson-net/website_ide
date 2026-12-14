/* auto: let the compiler infer the type of a variable (C23 6.7.10)
 *
 * auto x = expression; declares x with the type of the expression, after the
 * usual conversions of a value: an array becomes a pointer to its first
 * element, a function a pointer to it, and qualifiers such as const are
 * dropped, so the variable is a modifiable copy. The type is fixed when the
 * variable is declared, as if it had been written out.
 *
 * In C23 the declarator must be a plain name with an initializer: no pointer
 * or array declarator (fail-pointer.c, Clang accepts auto *p only as an
 * extension), no declaration without initializer (fail-no-initializer.c).
 * auto still means automatic storage too, as in auto int n = 1;.
 *
 * When to use it: for long or generic types that the initializer already
 * spells (results of macros, of _Generic, of function calls), in macros where
 * the type depends on the arguments, and for loop counters of a size type.
 * Name the type when it tells the reader something.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <string.h>

#define TYPE_NAME(x)                                                                               \
  _Generic((x),                                                                                    \
      int: "int",                                                                                  \
      double: "double",                                                                            \
      size_t: "size_t",                                                                            \
      char *: "char *",                                                                            \
      int (*)(const char *, ...): "a pointer to a function like printf",                           \
      default: "another type")

/* Swaps two variables of any type; auto gives the temporary its type. */
#define SWAP(a, b)                                                                                 \
  do {                                                                                             \
    auto swap_tmp_ = (a);                                                                          \
    (a) = (b);                                                                                     \
    (b) = swap_tmp_;                                                                               \
  } while (false)

int main(void) {
  auto ratio = 1.5;            /* double */
  auto length = strlen("abc"); /* size_t */
  auto word = "text";          /* char *: the array becomes a pointer */
  auto print = printf;         /* a pointer to the function */
  const int limit = 10;
  auto counter = limit; /* int, without const: a modifiable copy */
  counter++;

  printf("ratio: %s\n", TYPE_NAME(ratio));
  printf("length: %s\n", TYPE_NAME(length));
  printf("word: %s\n", TYPE_NAME(word));
  printf("print: %s\n", TYPE_NAME(print));
  printf("counter: %s, now %d\n", TYPE_NAME(counter), counter);

  double left = 1.25, right = 2.5;
  SWAP(left, right);
  print("after SWAP: left = %g, right = %g\n", left, right);

  const char *const words[] = {"alpha", "beta", "gamma"};
  for (auto i = sizeof words / sizeof words[0]; i-- > 0;) printf("%zu: %s\n", i, words[i]);
  return 0;
}

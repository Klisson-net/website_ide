/* nullptr: a null pointer constant that is never an integer
 * (C23 6.4.4.6, 6.3.2.4 and 7.21.2)
 *
 * C23 adds the keyword nullptr. It converts to every pointer type, giving a
 * null pointer, but never to an integer: its type, nullptr_t from
 * <stddef.h>, is a type of its own. The macro NULL may still be
 * a plain 0, an int, which converts to an integer silently, picks the int
 * branch of a _Generic selection, and goes into a variable argument list as
 * an int, where a pointer was expected.
 *
 * When to use it: wherever you mean "no pointer": to initialize, assign or
 * compare pointers, to pass "no object" or "no callback" to a function, and to
 * end a variable argument list of pointers, as in count_words below.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdarg.h>
#include <stddef.h>
#include <stdio.h>

/* Names the type of an expression, among a few. */
#define TYPE_NAME(x) _Generic((x), nullptr_t: "nullptr_t", int: "int", void *: "void *", default: "another type")

/* Counts the words before the nullptr that ends the list. va_arg may read a
 * nullptr argument as a char pointer (C23 7.16.1.1). */
static int count_words(const char *first, ...) {
  int count = 0;
  va_list words;
  va_start(words);
  for (const char *word = first; word != nullptr; word = va_arg(words, const char *)) count++;
  va_end(words);
  return count;
}

int main(void) {
  int *number = nullptr;              /* any object pointer */
  void (*on_exit_callback)(void) = nullptr; /* and any function pointer */
  printf("number == nullptr: %s\n", number == nullptr ? "true" : "false");
  printf("on_exit_callback == nullptr: %s\n", on_exit_callback == nullptr ? "true" : "false");

  /* With a pointer, the conditional operator gives that pointer type. */
  const char *name = number != nullptr ? "number" : nullptr;
  printf("name: %s\n", name == nullptr ? "(none)" : name);

  printf("nullptr has type %s, 0 has type %s\n", TYPE_NAME(nullptr), TYPE_NAME(0));
  printf("nullptr_t is as large as a char pointer: %s\n",
         sizeof(nullptr_t) == sizeof(char *) ? "yes" : "no");
  printf("count_words(\"one\", \"two\", \"three\", nullptr) = %d\n",
         count_words("one", "two", "three", nullptr));
  return 0;
}

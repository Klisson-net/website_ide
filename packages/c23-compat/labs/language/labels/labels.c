/* Labels before declarations and at the end of blocks (C23 6.8.2)
 *
 * In C23, a label may be followed by a declaration, and may close a block.
 * Before C23 a label had to be followed by a statement, so code needed an
 * empty statement, label: ;, before a declaration or a closing brace. The
 * same holds for case and default labels: a case may start with a
 * declaration.
 *
 * The rules about scope are unchanged. A variable declared after a case label
 * is in scope in the cases below it, but initialized only when its own case
 * runs, so use it only there. And no jump may enter the scope of a variable
 * length array (fail-skip-vla.c).
 *
 * When to use it: for a cleanup label at the end of a function, and to declare
 * a variable right where a case, or the code after a label, starts using it.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <stdlib.h>

/* The cleanup label closes the function: no ; is needed after it. */
static void print_squares(int count) {
  int *squares = malloc((size_t)count * sizeof *squares);
  if (squares == nullptr) goto done;
  for (int i = 0; i < count; i++) squares[i] = i * i;
  for (int i = 0; i < count; i++) printf(i == 0 ? "%d" : " %d", squares[i]);
  putchar('\n');
  free(squares);
done:
}

static void describe(int n) {
  switch (n) {
  case 0:
    puts("zero");
    break;
  case 1:
  case 2:
    const char *word = n == 1 ? "one" : "two"; /* a declaration right after a label */
    puts(word);
    break;
  default:
    printf("%d is many\n", n);
  }
}

int main(void) {
  print_squares(5);
  for (int n = 0; n <= 3; n++) describe(n);

  int attempts = 0;
retry:
  bool succeeded = ++attempts >= 3; /* as if trying something that may fail */
  if (!succeeded) goto retry;
  printf("succeeded after %d attempts\n", attempts);
  return 0;
}

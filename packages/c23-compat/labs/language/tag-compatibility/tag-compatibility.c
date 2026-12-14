/* Defining a structure again: improved tag compatibility (C23 6.7.3.4 and
 * 6.2.7)
 *
 * In C23, a structure, union or enumeration may be defined again with the
 * same tag and the same members, in the same order, with the same names and
 * types. In the same scope, all such definitions declare one type; before
 * C23, the second one was an error ("redefinition of 'point'"). A definition
 * with other members is still an error (fail-different-members.c).
 *
 * Definitions in different scopes, such as one at file scope and one in a
 * parameter list, declare different types, but compatible ones, so a pointer
 * to one converts to a pointer to the other, as sum shows.
 *
 * This lets a macro define a type each time it is used, which is how generic
 * containers can be written in C: below, PAIR(int) appears in several
 * declarations without a typedef. It also makes a header that defines types
 * harmless to include twice.
 *
 * Clang 21 crashes ("Implicit cast types must be compatible", LLVM issue
 * 174283) when a structure value is copied between two definitions from
 * different scopes, for example when main defines PAIR(int) again and
 * assigns it the result of make_pair. Until that is fixed, define such types
 * at file scope and pass pointers between scopes, as this lab does.
 *
 * When to use it: in macros that define a structure for a type given as an
 * argument, and in headers that define types without include guards.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

#define PAIR(T)                                                                                    \
  struct pair_##T {                                                                                \
    T first;                                                                                       \
    T second;                                                                                      \
  }

/* The same definitions twice in one scope, as from a header included twice. */
typedef struct point {
  int x;
  int y;
} point;
typedef struct point {
  int x;
  int y;
} point;

/* At file scope, each PAIR(int) defines the same type again. */
PAIR(int);
static PAIR(int) make_pair(int first, int second) { return (struct pair_int){first, second}; }

/* PAIR(int) in a parameter list is another, compatible type. */
static int sum(const PAIR(int) *pair) { return pair->first + pair->second; }

int main(void) {
  struct pair_int p = make_pair(3, 4);
  printf("p = {%d, %d}, sum(&p) = %d\n", p.first, p.second, sum(&p));

  point origin = {0, 0};
  printf("origin = (%d, %d)\n", origin.x, origin.y);
  return 0;
}

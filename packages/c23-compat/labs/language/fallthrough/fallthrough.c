/* [[fallthrough]]: a case that runs into the next one on purpose
 * (C23 6.7.13.6)
 *
 * In a switch, a case that does not end with break, return or another jump
 * runs on into the next case. Sometimes that is what the code means; often
 * it is a forgotten break. [[fallthrough]]; just before the next case label
 * says that it is intended: compilers that warn about fall-through stay
 * silent there, and keep warning about the cases that are not marked
 * (fail-unmarked.c).
 *
 * The warning is -Wimplicit-fallthrough, which GCC enables with -Wextra but
 * Clang does not: this file turns it on, as an error, so that it compiles
 * only because every fall-through is marked.
 *
 * When to use it: at the end of every case that is meant to continue into the
 * next one, with -Wimplicit-fallthrough enabled to catch the others.
 *
 * SPDX-License-Identifier: MIT-0 */
#pragma GCC diagnostic error "-Wimplicit-fallthrough"
#include <stdio.h>

enum role { administrator, editor, viewer };

/* Each role has the rights of the roles below it. */
static void print_rights(enum role role) {
  switch (role) {
  case administrator:
    fputs(" configure", stdout);
    [[fallthrough]];
  case editor:
    fputs(" edit", stdout);
    [[fallthrough]];
  case viewer:
    fputs(" view", stdout);
    break;
  }
  putchar('\n');
}

int main(void) {
  const char *const names[] = {"administrator", "editor", "viewer"};
  for (enum role role = administrator; role <= viewer; role++) {
    printf("%s:", names[role]);
    print_rights(role);
  }
  return 0;
}

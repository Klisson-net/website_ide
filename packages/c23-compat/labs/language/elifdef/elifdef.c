/* #elifdef and #elifndef (C23 6.10.2)
 *
 * #elifdef NAME is short for #elif defined(NAME), and #elifndef NAME for
 * #elif !defined(NAME), just as #ifdef and #ifndef are short for #if
 * defined and #if !defined. A chain of tests on macros now reads the same
 * from top to bottom. Like #elif, they may not follow #else
 * (fail-after-else.c).
 *
 * When to use them: in chains that pick one configuration among several, such
 * as a platform, a back end or a level of logging.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

#define USE_SQLITE /* as if given on the command line with -DUSE_SQLITE */

#ifdef USE_POSTGRES
#define BACKEND "PostgreSQL"
#elifdef USE_SQLITE
#define BACKEND "SQLite"
#else
#define BACKEND "plain files"
#endif

#ifdef QUIET
#define LOG_LEVEL 0
#elifndef VERBOSE
#define LOG_LEVEL 1
#else
#define LOG_LEVEL 2
#endif

int main(void) {
  printf("back end: %s\n", BACKEND);
  printf("log level: %d\n", LOG_LEVEL);
  return 0;
}

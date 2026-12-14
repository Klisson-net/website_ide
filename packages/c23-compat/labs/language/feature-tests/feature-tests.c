/* __has_include and __STDC_VERSION__: test what the compiler offers
 * (C23 6.10.2 and 6.10.10.2)
 *
 * In #if, __has_include(<header>) or __has_include("file") is 1 when the
 * header can be included and 0 otherwise, so a program can use an optional
 * header when it exists and fall back on its own code when it does not,
 * instead of failing (fail-missing-header.c).
 *
 * __STDC_VERSION__ is 202311L in C23, so #if __STDC_VERSION__ >= 202311L
 * selects code that needs C23. The headers that changed in C23 also have
 * version macros of their own, such as __STDC_VERSION_STDBIT_H__ (see the
 * header-versions lab).
 *
 * When to use them: in code that must build with several compilers, C
 * libraries or C versions. Test for the header or the version you need,
 * rather than for the name of a compiler.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

/* __has_include works only in #if and #elif. */
#if __has_include(<stdio.h>)
#define HAVE_STDIO "yes"
#else
#define HAVE_STDIO "no"
#endif

/* A file that a project may add to override the defaults; this lab has none. */
#if __has_include("config.h")
#include "config.h"
#else
#define GREETING "Hello"
#endif

#if __STDC_VERSION__ >= 202311L
#define STANDARD "C23 or later"
#else
#define STANDARD "before C23"
#endif

int main(void) {
  printf("<stdio.h> available: %s\n", HAVE_STDIO);
  printf("greeting: %s\n", GREETING);
  printf("__STDC_VERSION__ = %ld: %s\n", __STDC_VERSION__, STANDARD);
  return 0;
}

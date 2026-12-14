/* Trigraphs are gone: ??! is three characters (C23 5.2.1)
 *
 * C89 introduced trigraphs: two question marks and a third character, which
 * stood for a character missing from some keyboards, such as ??! for |, ??(
 * for [ and ??/ for \. The compiler replaced them everywhere, inside string
 * literals too, so "What??!" printed What|. C23 removes them: ??! is three
 * characters, wherever it appears.
 *
 * Compilers still warn about these sequences, because their meaning changed.
 * This lab silences that one warning below, since showing the change is its
 * purpose. Code that must also build as C17 writes \? for the second question
 * mark: "What?\?!".
 *
 * When to use it: new code needs nothing. When moving old code to C23, look
 * for trigraphs that it relied on, such as ??/ for a backslash.
 *
 * SPDX-License-Identifier: MIT-0 */
/* -Wtrigraphs warns that these sequences meant something else before C23;
 * this lab is C23 only, and shows exactly that. */
#pragma GCC diagnostic ignored "-Wtrigraphs"
#include <stdio.h>
#include <string.h>

int main(void) {
  const char *question = "What??!";
  printf("%s has %zu characters\n", question, strlen(question));
  printf("\"??(??)\" is not \"[]\": %s\n", strcmp("??(??)", "[]") != 0 ? "yes" : "no");
  printf("escaped, for C17 too: %s\n", "What?\?!");
  return 0;
}

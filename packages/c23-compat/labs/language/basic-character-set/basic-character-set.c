/* @, $ and ` in the basic character set (C23 5.2.1)
 *
 * C23 adds three characters to the basic character set, which every
 * implementation must accept in source files and represent in one byte: @
 * (commercial at), $ (dollar sign) and ` (grave accent, or backtick). Before
 * C23 they were extended characters, which an implementation did not have to
 * support, even in a string literal such as "ada@example.org".
 *
 * They are for strings, character constants and comments. Whether $ may
 * appear in an identifier is still up to the implementation: Clang and GCC
 * allow it as an extension, which -pedantic-errors refuses
 * (fail-dollar-identifier.c).
 *
 * When to use them: freely in strings and characters, such as e-mail
 * addresses, prices and Markdown code spans.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <string.h>

int main(void) {
  const char *email = "ada@example.org";
  const char *price = "$5";
  const char *code = "`main`";
  printf("%s %s %s\n", email, price, code);
  printf("each is one byte: %s\n", sizeof "@$`" == 4 ? "yes" : "no");
  printf("domain: %s\n", strchr(email, '@') + 1);
  printf("code span: %.*s\n", (int)strlen(code) - 2, strchr(code, '`') + 1);
  return 0;
}

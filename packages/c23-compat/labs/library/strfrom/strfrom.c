/* strfromd, strfromf and strfroml: write a floating value into a string (C23 7.24.1.3 and 7.23.1)
 *
 * strfromd(s, n, format, x), in <stdlib.h>, writes the double x into the
 * buffer s of n characters, as snprintf(s, n, format, x) does, and returns the
 * length of the whole text: it did not fit if that is n or more. strfromf
 * takes a float, which it does not convert to double first, and strfroml a
 * long double.
 *
 * The format is only %, an optional precision such as .3, and one conversion
 * among a, A, e, E, f, F, g and G: no flags, no width, no length modifier
 * (strfroml needs no L), and no * for the precision, so a program that
 * computes the precision builds the format first. Any other format is
 * undefined behavior, which compilers do not check.
 *
 * _PRINTF_NAN_LEN_MAX, from <stdio.h>, is the longest text that printf and
 * these functions write for a NaN, below 64: a buffer of
 * _PRINTF_NAN_LEN_MAX + 1 characters holds any of them.
 *
 * When to use them: to turn a floating value into text, for a file, a message
 * or a user interface, without a variadic function, and to write a double with
 * enough digits that strtod reads back exactly the same value.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>

int main(void) {
  char text[32];
  strfromd(text, sizeof text, "%.3f", 3.14159);
  printf("%%.3f: %s\n", text);

  /* DBL_DECIMAL_DIG digits are enough to read back any double exactly. */
  char format[8];
  snprintf(format, sizeof format, "%%.%dg", DBL_DECIMAL_DIG);
  strfromd(text, sizeof text, format, 0.1);
  printf("0.1 with %s: %s, read back the same: %s\n", format, text,
         strtod(text, nullptr) == 0.1 ? "yes" : "no");

  /* strfromf writes the float itself, and strfroml a long double. */
  snprintf(format, sizeof format, "%%.%dg", FLT_DECIMAL_DIG);
  strfromf(text, sizeof text, format, 0.1f);
  printf("0.1f with %s: %s\n", format, text);
  strfroml(text, sizeof text, "%.6f", 1.0L / 3);
  printf("1.0L / 3 with %%.6f: %s\n", text);

  /* The result tells how long the whole text is, even when it does not fit. */
  char small[8];
  int length = strfromd(small, sizeof small, "%e", 123456.0);
  printf("%%e of 123456 needs %d characters, %zu fit: \"%s\"\n", length, sizeof small - 1, small);

  char nan_text[_PRINTF_NAN_LEN_MAX + 1];
  length = strfromd(nan_text, sizeof nan_text, "%f", NAN);
  printf("a NaN fits in _PRINTF_NAN_LEN_MAX characters: %s\n",
         length <= _PRINTF_NAN_LEN_MAX ? "yes" : "no");
  return 0;
}

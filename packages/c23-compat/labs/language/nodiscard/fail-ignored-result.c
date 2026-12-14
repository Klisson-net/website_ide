// expect-error: ignoring return value of function declared with 'nodiscard' attribute: check whether the text was a number
/* The result of parse_int is dropped: the warning shows the reason.
 * SPDX-License-Identifier: MIT-0 */
[[nodiscard("check whether the text was a number")]]
static bool parse_int(const char *text, int *value) {
  *value = text[0] - '0';
  return text[0] >= '0' && text[0] <= '9';
}

int main(void) {
  int value = 0;
  parse_int("7", &value);
  return value - 7;
}

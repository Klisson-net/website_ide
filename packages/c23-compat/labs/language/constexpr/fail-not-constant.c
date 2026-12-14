// expect-error: constexpr variable 'doubled' must be initialized by a constant expression
/* count is a variable: its value is not known when compiling.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  int count = 3;
  constexpr int doubled = count * 2;
  return doubled;
}

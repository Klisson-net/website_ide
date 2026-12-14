// expect-error: unused variable 'checked'
/* Without [[maybe_unused]], a variable that nothing reads draws a warning.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  int checked = 0;
  return 0;
}

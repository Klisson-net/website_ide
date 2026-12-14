// expect-error: cannot jump from this goto statement to its label
/* The jump would enter the scope of v without allocating it.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  int n = 3;
  goto inside;
  int v[n];
  v[0] = 1;
inside:
  return 0;
}

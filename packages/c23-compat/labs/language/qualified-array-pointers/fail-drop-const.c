// expect-error: discards qualifiers
/* Converting back to a pointer to non-const arrays would allow writing
 * through a read-only view.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  double m[2][3] = {{1, 2, 3}, {4, 5, 6}};
  const double (*view)[3] = m;
  double (*writable)[3] = view;
  return (int)writable[0][0];
}

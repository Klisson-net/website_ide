// expect-error: cannot assign to variable 'copy' with const-qualified type
/* typeof keeps const: the copy cannot change. typeof_unqual(limit) would give
 * a plain int.
 * SPDX-License-Identifier: MIT-0 */
static const int limit = 10;

int main(void) {
  typeof(limit) copy = limit;
  copy = 5;
  return copy;
}

// expect-error: initializing 'int' with an expression of incompatible type 'nullptr_t'
/* nullptr never converts to an integer, unlike NULL, which may be 0.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  int count = nullptr;
  return count;
}

// expect-error: declaration of variable 'x' with deduced type 'auto' requires an initializer
/* Without an initializer there is nothing to infer the type from.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  auto x;
  x = 1;
  return x;
}

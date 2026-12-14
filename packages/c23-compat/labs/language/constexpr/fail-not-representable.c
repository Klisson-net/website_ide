// expect-error: constexpr initializer evaluates to 1.000000e-01 which is not exactly representable in type 'const float'
/* 0.1 has no exact float value: a constexpr float refuses to round it. Write
 * 0.1f if the rounded value is what you want.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  constexpr float tenth = 0.1;
  return (int)tenth;
}

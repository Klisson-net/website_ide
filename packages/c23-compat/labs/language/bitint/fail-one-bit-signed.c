// expect-error: signed _BitInt must have a bit size of at least 2
/* A signed bit-precise integer needs a sign bit and at least one value bit;
 * unsigned _BitInt(1) is fine.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  _BitInt(1) flag = 0;
  return (int)flag;
}

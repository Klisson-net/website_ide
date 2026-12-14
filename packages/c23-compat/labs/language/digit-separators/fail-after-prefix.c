// expect-error: invalid suffix 'x'FF' on integer constant
/* A separator must stand between two digits: 0x'FF puts one after the
 * prefix. Write 0xFF or 0xF'F.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  int mask = 0x'FF;
  return mask;
}

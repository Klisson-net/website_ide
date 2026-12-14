// expect-error: unexpected character <U+1F600>
/* An emoji is not a letter (it lacks XID_Start): it cannot start, or be part
 * of, an identifier.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  int 😀 = 1;
  return 😀 - 1;
}

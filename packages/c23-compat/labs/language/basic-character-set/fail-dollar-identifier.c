// expect-error: '$' in identifier
/* $ is in the character set, but in an identifier it is an extension.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  int price$ = 5;
  return price$ - 5;
}

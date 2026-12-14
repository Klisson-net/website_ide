// expect-error: character too large for enclosing character literal type
/* é is two bytes in UTF-8: it does not fit in one u8 character constant. Use
 * the string u8"é", or the code point U'é'.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  unsigned char e = u8'é';
  return e;
}

// expect-error: is not representable in the underlying type 'unsigned char'
/* A constant must fit in the fixed underlying type.
 * SPDX-License-Identifier: MIT-0 */
enum shade : unsigned char { dark = 0, light = 256 };

int main(void) { return dark; }

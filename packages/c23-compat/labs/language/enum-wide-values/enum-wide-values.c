/* Enumeration constants beyond the range of int (C23 6.7.3.3)
 *
 * Before C23, every enumeration constant had to fit in an int. Now an
 * enumeration without a fixed underlying type may have values outside that
 * range, such as 0x1'0000'0000 (2 to the power 32), and the compiler picks an
 * integer type that holds them all. When every value fits in an int, the
 * constants have type int, as before; when one does not, every constant of
 * the enumeration has the enumerated type.
 *
 * Which type the compiler picks is implementation-defined, so print the
 * constants through a type you choose, as below, and give the enumeration a
 * fixed underlying type when the exact type matters (see enum-fixed-type).
 *
 * When to use it: for bit masks and identifiers wider than 32 bits, such as
 * 64-bit permission flags, which needed #define before C23.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

/* Permission flags: the last ones need more than 32 bits. */
enum permission {
  may_read = 1,
  may_write = 1 << 1,
  may_share = 0x1'0000'0000,
  may_delete = 0x10'0000'0000,
};

/* Every value fits in an int: the constants are ints, as before C23. */
enum small { one = 1, two };

#define TYPE_NAME(x) _Generic((x), int: "int", enum permission: "enum permission", default: "another type")

int main(void) {
  printf("may_share = %llu, may_delete = %llu\n", (unsigned long long)may_share,
         (unsigned long long)may_delete);
  unsigned long long mask = (unsigned long long)may_read | (unsigned long long)may_share;
  printf("may_read | may_share = %llu\n", mask);
  printf("may_read has type %s\n", TYPE_NAME(may_read));
  printf("one has type %s\n", TYPE_NAME(one));
  return 0;
}

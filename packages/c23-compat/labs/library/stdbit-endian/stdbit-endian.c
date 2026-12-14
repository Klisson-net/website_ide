/* <stdbit.h>: the byte order of the machine (C23 7.18.2)
 *
 * An integer wider than a byte is stored in memory as several bytes, in an
 * order that depends on the machine: a little-endian machine stores the least
 * significant byte first, at the lowest address, and a big-endian machine the
 * most significant byte. <stdbit.h> defines three integer constant expressions
 * to tell them apart:
 *
 *   __STDC_ENDIAN_LITTLE__   stands for the little-endian order
 *   __STDC_ENDIAN_BIG__      stands for the big-endian order, a different value
 *   __STDC_ENDIAN_NATIVE__   the order of the machine that runs the program:
 *                            equal to one of the two, or to neither for
 *                            another order
 *
 * #if and static_assert can test them, at compile time.
 *
 * When to use them: when code looks at the bytes of an integer in memory, such
 * as to read or write a file format or a network message in place, to choose
 * the code for the machine, or to refuse to build where that code would be
 * wrong. To read a value from bytes in a known order, shifts (read_le32 below)
 * work on every machine and need no test.
 *
 * This lab prints the byte order of the machine, so its expected output is the
 * one of a little-endian machine, such as WebAssembly, x86 and almost every
 * ARM system.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <inttypes.h>
#include <stdbit.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static_assert(__STDC_ENDIAN_LITTLE__ != __STDC_ENDIAN_BIG__);

/* Code that works only on little-endian machines can refuse the others:
 *   static_assert(__STDC_ENDIAN_NATIVE__ == __STDC_ENDIAN_LITTLE__,
 *                 "this program reads its files in place"); */

/* A 32-bit value stored least significant byte first, assembled with shifts:
 * right on every machine. */
static uint32_t read_le32(const unsigned char bytes[4]) {
  return (uint32_t)bytes[0] | (uint32_t)bytes[1] << 8 | (uint32_t)bytes[2] << 16 |
         (uint32_t)bytes[3] << 24;
}

/* The same value, copied as it is when the machine stores integers in that
 * order. */
static uint32_t load_le32(const unsigned char bytes[4]) {
#if __STDC_ENDIAN_NATIVE__ == __STDC_ENDIAN_LITTLE__
  uint32_t value;
  memcpy(&value, bytes, sizeof value);
  return value;
#else
  return read_le32(bytes);
#endif
}

int main(void) {
#if __STDC_ENDIAN_NATIVE__ == __STDC_ENDIAN_LITTLE__
  puts("this machine is little-endian");
#elif __STDC_ENDIAN_NATIVE__ == __STDC_ENDIAN_BIG__
  puts("this machine is big-endian");
#else
  puts("this machine has another byte order");
#endif

  /* The bytes of an integer in memory, from the lowest address. */
  uint32_t value = 0x1122'3344;
  unsigned char bytes[sizeof value];
  memcpy(bytes, &value, sizeof value);
  printf("0x%08" PRIX32 " in memory:", value);
  for (size_t i = 0; i < sizeof value; i++) printf(" %02X", bytes[i]);
  printf("\n");

  /* A length field of a file format, stored least significant byte first:
   * both functions read the same value on every machine. */
  static const unsigned char field[4] = {0x78, 0x56, 0x34, 0x12};
  printf("field: 0x%08" PRIX32 " with shifts, 0x%08" PRIX32 " in place\n", read_le32(field),
         load_le32(field));
  return 0;
}

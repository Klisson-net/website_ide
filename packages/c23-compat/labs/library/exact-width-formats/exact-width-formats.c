/* printf and scanf %wN and %wfN: formats for the integers of <stdint.h> (C23 7.23.6.1 and 7.23.6.2)
 *
 * The length modifier wN says that the integer has N bits: %w32d prints an
 * int32_t, %w8u a uint8_t, %w64x a uint64_t in hexadecimal. It works for every
 * intN_t, uintN_t, int_leastN_t and uint_leastN_t of <stdint.h>, and with the
 * conversions b, d, i, o, u, x and X (and B where printf has it). wfN does the
 * same for the fastest types, int_fastN_t and uint_fastN_t. scanf reads them
 * with the same modifiers, given a pointer to the type.
 *
 * Before C23, these types needed the macros of <inttypes.h>, as in
 * "%" PRId32 and "%" SCNd32, which still work.
 *
 * When to use them: to print and read the integer types of <stdint.h> with
 * formats that are easy to write and to read, once the compilers you use
 * check them.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdint.h>
#include <stdio.h>

/* Clang 21 does not know the wN and wfN length modifiers yet: -Wformat calls
 * "%w32d" an invalid conversion specifier, although it is valid C23. */
#pragma GCC diagnostic ignored "-Wformat"

int main(void) {
  int8_t smallest = INT8_MIN;
  uint16_t port = 8080;
  int32_t balance = -2'000'000'000;
  uint64_t largest = UINT64_MAX;
  printf("%w8d %w16u %w32d %w64u\n", smallest, port, balance, largest);
  printf("0x%w16X in binary: %w16b\n", port, port);

  int_fast16_t steps = 1000;
  uint_least8_t level = 200;
  printf("%wf16d steps, level %w8u\n", steps, level);

  /* scanf stores each value in the type that its modifier names. */
  int32_t year;
  uint8_t month;
  int_fast32_t day;
  if (sscanf("2024-12-14", "%w32d-%w8u-%wf32d", &year, &month, &day) == 3)
    printf("year %w32d, month %w8u, day %wf32d\n", year, month, day);
  return 0;
}

/* ckd_add, ckd_sub and ckd_mul: integer arithmetic that reports overflow (C23 7.20)
 *
 * ckd_add(&result, a, b), from <stdckdint.h>, computes a + b exactly, as if
 * integers had no limit, stores it in result and returns false if it fits in
 * the type of result. If it does not fit, it returns true and stores the value
 * wrapped around to the width of that type. ckd_sub and ckd_mul do the same
 * for a - b and a * b. The operands and the result may have different integer
 * types: any but plain char, bool, bit-precise integers (_BitInt) and
 * enumerations.
 *
 * When to use them: wherever an overflow would be a bug, such as the size of
 * memory to allocate, or numbers read from input. An overflow in signed
 * arithmetic is undefined behavior, and unsigned arithmetic silently wraps
 * around, so a plain check after the operation comes too late.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <limits.h>
#include <stdckdint.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

static const char *yes_no(bool value) { return value ? "yes" : "no"; }

static const char *got(const void *memory) { return memory == nullptr ? "null pointer" : "memory"; }

/* Memory for count elements of size bytes each, or a null pointer if count *
 * size does not fit in a size_t: plain count * size would wrap around to a
 * smaller size, and the program would write past the end of the memory. */
static void *allocate_array(size_t count, size_t size) {
  size_t bytes;
  if (ckd_mul(&bytes, count, size)) return nullptr;
  return malloc(bytes);
}

int main(void) {
  int sum;
  bool overflow = ckd_add(&sum, INT_MAX, 1);
  printf("INT_MAX + 1 in an int: overflow %s, result is INT_MIN: %s\n", yes_no(overflow),
         yes_no(sum == INT_MIN));

  uint8_t byte;
  overflow = ckd_add(&byte, 200, 100);
  printf("200 + 100 in a uint8_t: overflow %s, result %d\n", yes_no(overflow), byte);

  /* The operands are not converted to the type of the result, or to a common
   * type: 0u - 1 is -1, which fits in an int, where plain 0u - 1 is UINT_MAX. */
  int difference;
  overflow = ckd_sub(&difference, 0u, 1);
  printf("0u - 1 in an int: overflow %s, result %d\n", yes_no(overflow), difference);

  size_t count = SIZE_MAX / 4 + 2;
  printf("plain (SIZE_MAX / 4 + 2) * 4: %zu\n", count * 4);
  void *numbers = allocate_array(count, 4);
  printf("allocate_array(SIZE_MAX / 4 + 2, 4): %s\n", got(numbers));
  free(numbers);
  numbers = allocate_array(1000, 4);
  printf("allocate_array(1000, 4): %s\n", got(numbers));
  free(numbers);
  return 0;
}

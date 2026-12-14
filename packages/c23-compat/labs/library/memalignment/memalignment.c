/* memalignment: the alignment of an address (C23 7.24.9.1)
 *
 * memalignment(p), from <stdlib.h>, returns the alignment of the address p:
 * the largest power of 2 that the address is a multiple of, or 0 for a null
 * pointer. Memory at p is aligned for a type T when memalignment(p) is at
 * least alignof(T).
 *
 * When to use it: to check that memory you receive, such as a pointer into a
 * buffer of bytes or from another library, is aligned for the type you will
 * use it as, and to choose between a fast path for aligned data, such as
 * aligned vector loads, and a slower one.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>

/* A routine that reads data in blocks of 16 bytes can do it faster when the
 * data starts at a multiple of 16. */
static const char *choose_path(const void *data) {
  return memalignment(data) >= 16 ? "aligned" : "unaligned";
}

int main(void) {
  /* buffer starts at a multiple of 16, so buffer + 4 is a multiple of 4, but
   * not of 8. */
  alignas(16) unsigned char buffer[32];
  printf("alignment of buffer + 1 to buffer + 8:");
  for (size_t offset = 1; offset <= 8; offset++) printf(" %zu", memalignment(buffer + offset));
  printf("\n");

  printf("buffer: %s path, buffer + 8: %s path\n", choose_path(buffer), choose_path(buffer + 8));
  printf("a null pointer: %zu\n", memalignment(nullptr));

  /* malloc returns memory aligned for any type that fits in the size asked. */
  void *memory = malloc(64);
  if (memory == nullptr) return 1;
  printf("malloc(64) aligned for max_align_t: %s\n",
         memalignment(memory) >= alignof(max_align_t) ? "yes" : "no");
  free(memory);
  return 0;
}

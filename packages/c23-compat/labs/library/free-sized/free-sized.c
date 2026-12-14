/* free_sized and free_aligned_sized: free memory and give its size (C23 7.24.3.4 and 7.24.3.5)
 *
 * free_sized(p, size) frees memory that malloc, calloc or realloc allocated
 * with that size. free_aligned_sized(p, alignment, size) frees memory that
 * aligned_alloc allocated with that alignment and size. Both do what free
 * does, and a null pointer is allowed, as with free. Given the size, an
 * allocator does not have to look it up, so it can free the memory faster or
 * check that the size is right; it may also ignore it.
 *
 * The size and the alignment must be the ones of the request: any other value
 * is undefined behavior, as is passing memory from aligned_alloc to free_sized,
 * or memory from malloc, calloc or realloc to free_aligned_sized.
 *
 * When to use them: where a program knows the size of each block it frees, as
 * a dynamic array that keeps its capacity does, to let the allocator free it
 * faster. free stays correct for any block.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* A growing list of numbers that knows the size of its memory. */
typedef struct {
  int *items;
  size_t count;
  size_t capacity;
} number_list;

static bool push(number_list *list, int item) {
  if (list->count == list->capacity) {
    size_t capacity = list->capacity == 0 ? 4 : 2 * list->capacity;
    int *items = realloc(list->items, capacity * sizeof *items);
    if (items == nullptr) return false;
    list->items = items;
    list->capacity = capacity;
  }
  list->items[list->count++] = item;
  return true;
}

/* The last realloc asked for capacity items: that is the size to give. A
 * list that never grew has a null pointer and a size of 0, which free_sized
 * accepts, as free accepts a null pointer. */
static void destroy(number_list *list) {
  free_sized(list->items, list->capacity * sizeof *list->items);
  *list = (number_list){};
}

int main(void) {
  number_list squares = {};
  for (int i = 1; i <= 10; i++)
    if (!push(&squares, i * i)) return 1;
  int sum = 0;
  for (size_t i = 0; i < squares.count; i++) sum += squares.items[i];
  printf("%zu squares in room for %zu, sum %d\n", squares.count, squares.capacity, sum);
  destroy(&squares);

  number_list empty = {};
  destroy(&empty);

  /* 256 bytes aligned to 64, freed with the same alignment and size. */
  size_t alignment = 64;
  size_t size = 256;
  unsigned char *block = aligned_alloc(alignment, size);
  if (block == nullptr) return 1;
  memset(block, 0xFF, size);
  printf("block of %zu bytes, last byte %d\n", size, block[size - 1]);
  free_aligned_sized(block, alignment, size);
  return 0;
}

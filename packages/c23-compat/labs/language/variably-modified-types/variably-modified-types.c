/* Variably modified types: pointers to arrays sized at run time (C23 6.7.7.3
 * and 6.10.10.4)
 *
 * A variable length array, an array with automatic storage whose size is
 * computed when the program runs, is optional in C23 as in C11: a compiler
 * may define __STDC_NO_VLA__ and not support them. But variably modified
 * types, such as a pointer to an array of n elements, are now mandatory. With
 * them, a program can allocate a matrix whose dimensions it learns at run
 * time with one malloc, index it as grid[row][column], and declare parameters
 * such as double grid[rows][columns], with the sizes passed before it.
 *
 * sizeof a variably modified type is computed at run time: here sizeof *grid
 * is columns * sizeof(double). Such types are allowed only in blocks and
 * parameter lists, never at file scope (fail-file-scope.c).
 *
 * When to use them: for matrices, images and tables whose dimensions are
 * known only at run time. Allocate them with malloc: a large variable length
 * array on the stack can overflow it.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <stdlib.h>

/* The parameter is a pointer to arrays of columns doubles. */
static void fill(size_t rows, size_t columns, double grid[rows][columns]) {
  for (size_t r = 0; r < rows; r++)
    for (size_t c = 0; c < columns; c++) grid[r][c] = (double)(10 * r + c);
}

static void print(size_t rows, size_t columns, double grid[rows][columns]) {
  for (size_t r = 0; r < rows; r++) {
    for (size_t c = 0; c < columns; c++) printf(c == 0 ? "%4g" : " %4g", grid[r][c]);
    putchar('\n');
  }
}

int main(void) {
  size_t rows = 3, columns = 4; /* as if read from a file */

  double (*grid)[columns] = malloc(sizeof(double[rows][columns]));
  if (grid == nullptr) return EXIT_FAILURE;
  fill(rows, columns, grid);
  printf("a row has %zu doubles\n", sizeof *grid / sizeof(double));
  print(rows, columns, grid);
  free(grid);
  return 0;
}

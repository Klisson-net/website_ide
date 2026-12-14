/* Passing an array of arrays to a function that takes it as const (C23 6.7.4.1
 * and 6.5.17.2)
 *
 * In C23, an array type and its element type have the same qualifiers: an
 * "array of 3 const double" is itself const. So a pointer to an array of
 * double converts to a pointer to an array of const double without a cast,
 * just as a double * converts to a const double *. Before C23 the two array
 * types had differently qualified elements, and passing a matrix to a function
 * that promises not to change it needed a cast, or drew a warning.
 *
 * Removing the const is still refused (fail-drop-const.c), as for any pointer.
 *
 * When to use it: declare a parameter as const double m[][3], or as
 * const double m[rows][columns], whenever the function only reads the matrix,
 * and pass it ordinary arrays.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

/* Reads the matrix, and says so in its type. */
static double sum(size_t rows, const double m[][3]) {
  double total = 0;
  for (size_t r = 0; r < rows; r++)
    for (size_t c = 0; c < 3; c++) total += m[r][c];
  return total;
}

int main(void) {
  double m[2][3] = {{1, 2, 3}, {4, 5, 6}};
  printf("sum(2, m) = %g\n", sum(2, m)); /* double (*)[3] to const double (*)[3] */

  const double (*view)[3] = m;
  printf("view[1][2] = %g\n", view[1][2]);
  return 0;
}

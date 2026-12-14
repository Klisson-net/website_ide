// expect-error: variably modified type declaration not allowed at file scope
/* The size of a variably modified type is computed when its declaration is
 * reached, which a file-scope declaration never is.
 * SPDX-License-Identifier: MIT-0 */
#include <stddef.h>

extern size_t columns;
static double (*grid)[columns];

int main(void) { return 0; }

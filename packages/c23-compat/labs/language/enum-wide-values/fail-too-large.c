// expect-error: is not representable in the largest integer type
/* The next value after ULLONG_MAX fits in no integer type.
 * SPDX-License-Identifier: MIT-0 */
#include <limits.h>

enum counter { last = ULLONG_MAX, past_last };

int main(void) { return 0; }

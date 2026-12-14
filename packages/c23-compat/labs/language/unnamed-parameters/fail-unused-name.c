// expect-error: unused parameter 'context'
/* A named parameter that the function never reads draws a warning with
 * -Wextra, an error with -Werror. Leave its name out instead.
 * SPDX-License-Identifier: MIT-0 */
static int twice(int value, void *context) { return 2 * value; }

int main(void) { return twice(0, nullptr); }

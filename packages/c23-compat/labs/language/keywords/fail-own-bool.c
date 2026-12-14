// expect-error: built-in type 'bool'
/* bool is a keyword in C23: code that defined its own bool, common before
 * C99, no longer compiles. Delete such definitions, or include <stdbool.h>.
 * SPDX-License-Identifier: MIT-0 */
typedef int bool;

int main(void) { return 0; }

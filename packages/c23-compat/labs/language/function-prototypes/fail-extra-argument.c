// expect-error: too many arguments to function call, expected 0, have 1
/* answer() takes no arguments in C23: the call is checked.
 * SPDX-License-Identifier: MIT-0 */
static int answer() { return 42; }

int main(void) { return answer(1) - 42; }

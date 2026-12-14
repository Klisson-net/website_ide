// expect-error: unknown attribute 'nodicard' ignored
/* A misspelled attribute is an unknown one: ignored, with a warning.
 * SPDX-License-Identifier: MIT-0 */
[[nodicard]] static int answer(void) { return 42; }

int main(void) { return answer() - 42; }

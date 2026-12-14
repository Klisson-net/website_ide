// expect-error: unsupported non-standard concatenation of string literals
/* A UTF-16 and a UTF-32 literal cannot form one string.
 * SPDX-License-Identifier: MIT-0 */
int main(void) { return (int)sizeof(u"a" U"b"); }

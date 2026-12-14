// expect-error: unknown type name 'a'
/* An old-style definition: C23 reads a and b as type names.
 * SPDX-License-Identifier: MIT-0 */
int add(a, b) int a, b; { return a + b; }

int main(void) { return add(1, -1); }

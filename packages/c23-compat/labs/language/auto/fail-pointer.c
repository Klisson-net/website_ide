// expect-error: type inference of a declaration other than a plain identifier
/* C23 infers a type only for a plain name: auto *p is a Clang extension,
 * which -pedantic-errors refuses. Write auto p = &x;, or name the type.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  int x = 1;
  auto *p = &x;
  return *p - 1;
}

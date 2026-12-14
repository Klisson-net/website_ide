/* memccpy: copy up to a given character, and know where the copy ends (C23 7.26.2.2)
 *
 * memccpy(dest, src, c, n) copies bytes from src to dest, and stops after
 * copying the first byte equal to c, or after n bytes. It returns a pointer
 * just past the copy of c in dest, or a null pointer when c is not among the
 * first n bytes of src. It reads up to n bytes of src, so src must have them,
 * unless c comes earlier.
 *
 * With c = '\0', it copies a string with its null character and returns the
 * address just past that null character, so the next string can be copied
 * over it: joining strings this way does not scan the result for its end
 * again, as strcat does each time, and a null result says that the buffer is
 * full, which strncpy does not say.
 *
 * When to use it: to join strings into a buffer of fixed size and know whether
 * they fit, and to copy data up to a separator, such as the = of a setting.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <string.h>

/* Joins the strings of parts into buffer, of the given size, at least 1.
 * Returns false if they do not all fit; buffer then holds as much as fits,
 * still ended by a null character. */
static bool join(char *buffer, size_t size, const char *const parts[], size_t count) {
  char *const limit = buffer + size;
  char *end = buffer; /* where the next part goes: the null character so far */
  *end = '\0';
  for (size_t i = 0; i < count; i++) {
    char *after = memccpy(end, parts[i], '\0', (size_t)(limit - end));
    if (after == nullptr) {
      limit[-1] = '\0'; /* the part did not fit: end the string where it was cut */
      return false;
    }
    end = after - 1; /* the next part replaces the null character */
  }
  return true;
}

int main(void) {
  const char *const parts[] = {"home", "/", "ada", "/", "notes.txt"};
  size_t count = sizeof parts / sizeof parts[0];

  char path[24];
  bool fits = join(path, sizeof path, parts, count);
  printf("in 24 bytes: \"%s\", %s\n", path, fits ? "complete" : "cut");

  char small[12];
  fits = join(small, sizeof small, parts, count);
  printf("in 12 bytes: \"%s\", %s\n", small, fits ? "complete" : "cut");

  /* Any byte can end the copy, here the = of a setting. The result tells how
   * many bytes were copied, so where the value starts. */
  static const char setting[] = "name=Ada";
  char key[sizeof setting];
  char *after = memccpy(key, setting, '=', sizeof setting);
  if (after != nullptr) {
    after[-1] = '\0'; /* replace the = */
    printf("key \"%s\", value \"%s\"\n", key, setting + (after - key));
  }
  return 0;
}

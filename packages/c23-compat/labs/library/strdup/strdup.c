/* strdup and strndup: copy a string into new memory (C23 7.26.2.6 and 7.26.2.7)
 *
 * strdup(s) returns a copy of the string s, in memory allocated as malloc
 * does, or a null pointer if no memory is left. strndup(s, n) copies at most
 * the first n characters of s, stops earlier at the end of s, and always ends
 * the copy with a null character. Free each copy with free.
 *
 * Both come from POSIX; C23 adds them to the standard library.
 *
 * When to use them: to keep a string that you do not own, such as one in a
 * buffer that will be reused, and to make a part of a string, such as a word
 * or the field of a record, into a string of its own.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
  /* The copy does not change when the original does. */
  char name[] = "Ada";
  char *copy = strdup(name);
  if (copy == nullptr) return 1;
  name[0] = 'I';
  printf("original \"%s\", copy \"%s\"\n", name, copy);
  free(copy);

  /* Split a setting into two strings: the n characters before the =, and
   * everything after it. */
  const char *setting = "colour=purple";
  const char *equals = strchr(setting, '=');
  if (equals == nullptr) return 1;
  char *key = strndup(setting, (size_t)(equals - setting));
  char *value = strdup(equals + 1);
  if (key == nullptr || value == nullptr) return 1;
  printf("key \"%s\", value \"%s\"\n", key, value);
  free(key);
  free(value);

  /* Labels of at most 8 characters: strndup cuts a longer string, and copies
   * a shorter one whole. */
  const char *const names[] = {"Ada", "Grace Hopper"};
  for (size_t i = 0; i < sizeof names / sizeof names[0]; i++) {
    char *label = strndup(names[i], 8);
    if (label == nullptr) return 1;
    printf("label \"%s\", %zu characters\n", label, strlen(label));
    free(label);
  }
  return 0;
}

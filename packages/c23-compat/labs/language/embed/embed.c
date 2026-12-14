/* #embed: the bytes of a file, included at compile time (C23 6.10.4)
 *
 * #embed "file" expands to the bytes of a file as a list of integer
 * constants separated by commas, so a program can carry data in its
 * executable, such as an image, a font or a text, without a tool that turns
 * the file into C first. The file is searched for as by #include "file".
 *
 * Parameters adjust the list: limit(n) takes at most n bytes, prefix(...) and
 * suffix(...) add tokens before and after it when the file is not empty, and
 * if_empty(...) gives the tokens to use when it is. A file that does not
 * exist is an error (fail-missing-file.c).
 *
 * In #if, __has_embed("file") is __STDC_EMBED_NOT_FOUND__ (0) when the file
 * cannot be found, __STDC_EMBED_EMPTY__ (2) when it is empty, and
 * __STDC_EMBED_FOUND__ (1) otherwise.
 *
 * When to use it: for data that a program needs and that should not be a
 * separate file at run time: test data, icons, small tables, licence texts.
 * GCC supports #embed from version 15.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

/* The whole file, then a 0 so that it can be printed as a string. */
static const unsigned char message[] = {
#embed "message.txt" suffix(, 0)
};

/* At most 5 bytes. */
static const unsigned char greeting[] = {
#embed "message.txt" limit(5)
};

/* An empty file gives no bytes; if_empty supplies the elements instead. */
static const unsigned char nothing[] = {
#embed "empty.bin" if_empty(42)
};

int main(void) {
  printf("message: %s", (const char *)message);
  printf("message.txt has %zu bytes\n", sizeof message - 1);
  printf("limit(5): %.*s\n", (int)sizeof greeting, (const char *)greeting);
  printf("if_empty(42): %d element, %d\n", (int)sizeof nothing, nothing[0]);

#if __has_embed("message.txt") == __STDC_EMBED_FOUND__
  puts("message.txt: found");
#endif
#if __has_embed("empty.bin") == __STDC_EMBED_EMPTY__
  puts("empty.bin: empty");
#endif
#if __has_embed("missing.bin") == __STDC_EMBED_NOT_FOUND__
  puts("missing.bin: not found");
#endif
  return 0;
}

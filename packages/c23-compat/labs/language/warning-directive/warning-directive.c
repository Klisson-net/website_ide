/* #warning: a message that does not stop the build (C23 6.10.7)
 *
 * #warning "text" makes the compiler print the text as a warning and go on,
 * where #error prints it and stops. Compilers have long offered #warning as
 * an extension; C23 makes it standard.
 *
 * With -Werror, as for these labs, every warning stops the build, so this lab
 * keeps its #warning in a branch that is not compiled. fail-small-buffer.c
 * shows the message when it is.
 *
 * When to use it: to point out a configuration that works but deserves
 * attention, such as a slow fallback, a deprecated option or a platform that
 * is not tested. Use #error for one that cannot work.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

#define BUFFER_SIZE 4096

#if BUFFER_SIZE < 1024
#warning "BUFFER_SIZE is small: reading large files will be slow"
#endif

#if BUFFER_SIZE % 512 != 0
#error "BUFFER_SIZE must be a multiple of 512"
#endif

int main(void) {
  printf("buffer size: %d\n", BUFFER_SIZE);
  return 0;
}

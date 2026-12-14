// expect-error: "BUFFER_SIZE is small: reading large files will be slow"
/* The #warning is compiled here, and -Werror makes it an error.
 * SPDX-License-Identifier: MIT-0 */
#define BUFFER_SIZE 512

#if BUFFER_SIZE < 1024
#warning "BUFFER_SIZE is small: reading large files will be slow"
#endif

int main(void) { return 0; }

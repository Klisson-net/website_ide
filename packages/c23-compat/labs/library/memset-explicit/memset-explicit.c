/* memset_explicit: wipe a secret in a way the compiler keeps (C23 7.26.6.2)
 *
 * A memset that clears a buffer no one reads afterwards is a dead store, and
 * an optimizing compiler may remove it, leaving the secret in memory.
 * memset_explicit, in <string.h>, sets the bytes exactly as memset does, but
 * its purpose is "to make sensitive information stored in the object
 * inaccessible", so compilers do not remove the call.
 *
 * When to use it: to erase passwords, keys and other secrets as soon as you
 * no longer need them, before their memory is freed or goes out of scope.
 * It is not a substitute for keeping secrets out of logs and copies.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <string.h>

static bool is_correct(const char *password) { return strcmp(password, "open sesame") == 0; }

static bool all_zero(const unsigned char *bytes, size_t size) {
  for (size_t i = 0; i < size; i++)
    if (bytes[i] != 0) return false;
  return true;
}

int main(void) {
  char password[32] = "open sesame"; /* as if typed by the user */
  bool accepted = is_correct(password);

  /* Returns its first argument, as memset does. */
  void *result = memset_explicit(password, 0, sizeof password);

  printf("accepted: %s\n", accepted ? "yes" : "no");
  printf("returned the buffer: %s\n", result == password ? "yes" : "no");
  printf("all %zu bytes are zero: %s\n", sizeof password,
         all_zero((const unsigned char *)password, sizeof password) ? "yes" : "no");

  /* The value is converted to unsigned char, as for memset. */
  unsigned char key[4] = {0x12, 0x34, 0x56, 0x78};
  memset_explicit(key + 1, 0x1FF, 2);
  printf("key: %02X %02X %02X %02X\n", key[0], key[1], key[2], key[3]);
  return 0;
}

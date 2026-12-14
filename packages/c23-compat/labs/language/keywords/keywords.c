/* alignas, alignof, bool, static_assert and thread_local: keywords that need
 * no header (C23 6.4.1)
 *
 * C11 spelled these _Alignas, _Alignof, _Bool, _Static_assert and
 * _Thread_local, and a program included <stdalign.h>, <stdbool.h>,
 * <assert.h> or <threads.h> to write them in lower case. C23 makes alignas,
 * alignof, bool, static_assert, thread_local, true and false keywords, so
 * they work without any header. The old spellings remain, as other names for
 * the same thing, and the old headers still exist for older code.
 *
 * Because they are keywords, a program can no longer use them as names: code
 * written before C23 that declares its own bool type stops compiling
 * (fail-own-bool.c).
 *
 * When to use them: always, in new code, instead of the underscore
 * spellings. Include <stdbool.h> only in code that must still build as C17.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stddef.h>
#include <stdio.h>

/* A buffer that starts at an address that is a multiple of 8. */
struct sample {
  alignas(8) unsigned char bytes[12];
};

/* Checked when the program is compiled, with no header: in an array of
 * samples, every element is aligned too. */
static_assert(sizeof(struct sample) % alignof(struct sample) == 0);

/* One counter for each thread that runs log_call: no locking needed. */
static thread_local int calls_in_this_thread;

static bool is_even(int n) { return n % 2 == 0; }

static void log_call(void) { calls_in_this_thread++; }

int main(void) {
  log_call();
  log_call();
  printf("is_even(4) = %s, is_even(7) = %s\n", is_even(4) ? "true" : "false",
         is_even(7) ? "true" : "false");
  printf("alignof(struct sample) = %zu\n", alignof(struct sample));
  printf("calls in this thread: %d\n", calls_in_this_thread);

  /* The old spellings name the same types and operators. */
  printf("bool and _Bool are the same type: %s\n",
         _Generic((bool)true, _Bool: "yes", default: "no"));
  printf("alignof and _Alignof agree: %s\n", alignof(double) == _Alignof(double) ? "yes" : "no");
  return 0;
}

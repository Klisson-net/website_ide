/* atomic_char8_t: a UTF-8 code unit that threads can share (C23 7.17.5, 7.17.6)
 *
 * C23 adds char8_t, the type of UTF-8 code units, to <uchar.h>: unsigned char
 * under another name, the type of u8'x' character constants. <stdatomic.h>
 * gets the matching atomic type, atomic_char8_t, which is _Atomic char8_t: a
 * value that threads can read and change without a data race. It also gets
 * ATOMIC_CHAR8_T_LOCK_FREE, like ATOMIC_CHAR_LOCK_FREE for the other character
 * types: 2 if the operations on the type are always lock-free, 1 if sometimes,
 * 0 if never. It is 2 on the usual targets, such as x86-64, AArch64, RISC-V and
 * WebAssembly.
 *
 * When to use it: for a UTF-8 code unit that threads share, such as a
 * one-letter status that one thread sets and others read. It exists mostly so
 * that each character type has an atomic version, as in C++.
 *
 * This lab writes unsigned char where char8_t would do, so that it also builds
 * with C libraries whose <uchar.h> lacks char8_t, such as wasi-libc.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdatomic.h>
#include <stdio.h>

/* The state of a job, which a worker thread would update while others read
 * it: 'w' waiting, 'r' running, 'd' done. */
static atomic_char8_t status = u8'w';

static const char *outcome(bool changed) { return changed ? "changed" : "unchanged"; }

int main(void) {
  printf("status %c\n", atomic_load(&status));
  unsigned char before = atomic_exchange(&status, u8'r');
  printf("status %c, was %c\n", atomic_load(&status), before);

  /* Moves from running to done only if the job is still running. When the
   * status is something else, expected receives it, and nothing changes. */
  unsigned char expected = u8'r';
  bool changed = atomic_compare_exchange_strong(&status, &expected, u8'd');
  printf("running to done: %s, status %c\n", outcome(changed), atomic_load(&status));
  expected = u8'r';
  changed = atomic_compare_exchange_strong(&status, &expected, u8'd');
  printf("running to done again: %s, status was %c\n", outcome(changed), expected);

#if ATOMIC_CHAR8_T_LOCK_FREE == 2
  puts("atomic_char8_t is always lock-free here");
#else
  puts("atomic_char8_t may use a lock here");
#endif
  return 0;
}

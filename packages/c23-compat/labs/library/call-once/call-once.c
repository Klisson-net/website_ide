/* call_once in <stdlib.h>: run an initialization only once (C23 7.24, 7.28.2.1)
 *
 * call_once(&flag, function) calls the function the first time it is called
 * with that flag, and does nothing the next times: the flag, a once_flag set to
 * ONCE_FLAG_INIT, records that the call happened. If several threads call it
 * at the same time, one calls the function and the others wait for it to
 * return, so each of them then sees what the function did. C11 declared
 * call_once only in <threads.h>, which a C library need not have; C23 declares
 * it in <stdlib.h> too, so that every C library has it, with threads or not.
 *
 * When to use it: to set up shared data, such as a table or a cache, the first
 * time a function needs it, instead of setting it up in main or checking an
 * "initialized" variable, which threads cannot share safely without a lock.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <stdlib.h>

static int squares[10];
static int times_computed = 0;

static void compute_squares(void) {
  for (int n = 0; n < 10; n++) squares[n] = n * n;
  times_computed++;
}

/* The square of n, from 0 to 9, from a table computed on the first call. */
static int square(int n) {
  static once_flag squares_ready = ONCE_FLAG_INIT;
  call_once(&squares_ready, compute_squares);
  return squares[n];
}

int main(void) {
  printf("square(3) = %d, square(9) = %d, square(4) = %d\n", square(3), square(9), square(4));
  printf("table computed %d time\n", times_computed);
  return 0;
}

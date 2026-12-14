/* gmtime_r and localtime_r: convert a time into your own struct tm (C23 7.29.3)
 *
 * gmtime and localtime return a pointer to a struct tm of the C library, which
 * the next call may overwrite, even a call from another thread.
 * gmtime_r(&time, &parts) and localtime_r(&time, &parts) write into the
 * structure parts that you give instead, and return its address, or a null
 * pointer if the time cannot be converted. gmtime_r gives the time in UTC, and
 * localtime_r in the time zone of the machine. Both come from POSIX.
 *
 * When to use them: wherever a program converts more than one time, or
 * converts times in more than one thread.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <time.h>

int main(void) {
  time_t start = timegm(&(struct tm){.tm_year = 2024 - 1900, .tm_mon = 11, .tm_mday = 14,
                                     .tm_hour = 9, .tm_min = 30});
  time_t end = timegm(&(struct tm){.tm_year = 2024 - 1900, .tm_mon = 11, .tm_mday = 14,
                                   .tm_hour = 17, .tm_min = 45});

  /* Each result has its own structure, so the first stays valid after the
   * second call. With gmtime, both pointers could show the second time. */
  struct tm from;
  struct tm to;
  if (gmtime_r(&start, &from) == nullptr || gmtime_r(&end, &to) == nullptr) return 1;
  printf("from %02d:%02d to %02d:%02d UTC\n", from.tm_hour, from.tm_min, to.tm_hour, to.tm_min);

  /* The local time depends on the machine, but mktime, the inverse of
   * localtime_r, always gives the same time back. */
  struct tm local;
  if (localtime_r(&start, &local) == nullptr) return 1;
  printf("the local time converts back: %s\n", mktime(&local) == start ? "yes" : "no");
  return 0;
}

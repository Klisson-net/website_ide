/* timespec_getres: the resolution of the clock of timespec_get (C23 7.29.2.7)
 *
 * timespec_get(&now, TIME_UTC) gives the current time in seconds and
 * nanoseconds. timespec_getres(&resolution, TIME_UTC) gives the resolution of
 * that clock, the smallest step between two times it returns, which is often
 * more than a nanosecond. The resolution stays the same while the program
 * runs.
 *
 * Both return their base when it is supported, and 0 when it is not, so
 * timespec_getres(nullptr, base) tells whether timespec_get supports a base.
 * TIME_UTC is the one base that every C library has.
 *
 * When to use it: to know how precise the times and durations measured with
 * timespec_get are, such as before timing a short operation or rounding a
 * measured duration, and to check that a time base is supported.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <time.h>

/* A duration in nanoseconds. */
static long long nanoseconds(struct timespec duration) {
  return (long long)duration.tv_sec * 1'000'000'000 + duration.tv_nsec;
}

int main(void) {
  printf("TIME_UTC supported: %s\n", timespec_getres(nullptr, TIME_UTC) == TIME_UTC ? "yes" : "no");
  printf("base 0 supported: %s\n", timespec_getres(nullptr, 0) != 0 ? "yes" : "no");

  struct timespec resolution;
  struct timespec again;
  if (timespec_getres(&resolution, TIME_UTC) == 0 || timespec_getres(&again, TIME_UTC) == 0)
    return 1;
  printf("resolution above 0: %s, the same each time: %s\n",
         nanoseconds(resolution) > 0 ? "yes" : "no",
         nanoseconds(again) == nanoseconds(resolution) ? "yes" : "no");
  return 0;
}

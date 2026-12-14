/* timegm: convert a date and time in UTC into a time_t (C23 7.29.2.4)
 *
 * mktime converts a broken-down time, a struct tm, given in local time, which
 * depends on the time zone of the machine. timegm does the same for a time
 * given in UTC, so its result is the same everywhere. gmtime_r converts back.
 *
 * Like mktime, timegm accepts fields out of their usual ranges and brings
 * them back into range: day 0 of a month is the last day of the month before,
 * and day 114 of December is in March. It also sets the day of the week and
 * the day of the year, which it ignores on input. It returns (time_t)(-1) if
 * the time cannot be represented.
 *
 * C does not say what a time_t value counts (POSIX makes it seconds since
 * 1970): difftime gives the seconds between two of them.
 *
 * When to use it: to compute with dates and times in UTC, such as days between
 * two dates, a date some days later or the day of the week, and to convert the
 * UTC times of files and network protocols, whatever the time zone of the
 * machine.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <time.h>

/* Midnight UTC at the start of the given day; month 1 is January. */
static time_t utc_date(int year, int month, int day) {
  struct tm date = {.tm_year = year - 1900, .tm_mon = month - 1, .tm_mday = day};
  return timegm(&date);
}

static void print_utc(const char *label, time_t time) {
  struct tm parts;
  char text[40];
  if (gmtime_r(&time, &parts) != nullptr && strftime(text, sizeof text, "%A %Y-%m-%d", &parts) > 0)
    printf("%s: %s\n", label, text);
}

int main(void) {
  /* 2024 is a leap year. */
  double seconds = difftime(utc_date(2024, 3, 1), utc_date(2024, 2, 28));
  printf("from 2024-02-28 to 2024-03-01: %.0f days\n", seconds / (24 * 60 * 60));

  print_utc("day 0 of March 2024", utc_date(2024, 3, 0));
  print_utc("100 days after 2024-12-14", utc_date(2024, 12, 14 + 100));

  /* timegm brings every field into range, and sets the day of the week. */
  struct tm meeting = {.tm_year = 2024 - 1900, .tm_mon = 11, .tm_mday = 31, .tm_hour = 23,
                       .tm_min = 30 + 45};
  if (timegm(&meeting) != (time_t)(-1))
    printf("45 minutes after 2024-12-31 23:30: %d-%02d-%02d %02d:%02d, day %d of the week\n",
           meeting.tm_year + 1900, meeting.tm_mon + 1, meeting.tm_mday, meeting.tm_hour,
           meeting.tm_min, meeting.tm_wday);
  return 0;
}

/* strftime %OB and %Ob: month names that stand alone (C23 7.29.3.5)
 *
 * In some languages, a month name takes another form in a date than on its
 * own: in Polish, "14 grudnia 2024" but "grudzień 2024" as the title of a
 * calendar page. %B and %b give the full and the abbreviated names as they
 * appear in a date; C23 adds %OB and %Ob, for the names as they stand alone.
 * In the "C" locale, which every program starts with, and in languages that
 * have one form, they print the same as %B and %b.
 *
 * When to use them: for a month name on its own, such as a calendar heading or
 * a list of months, in a program that calls setlocale to speak the language of
 * its user. Keep %B and %b in full dates.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>
#include <time.h>

int main(void) {
  struct tm date = {.tm_year = 2024 - 1900, .tm_mon = 11, .tm_mday = 14};
  char heading[32];
  char full_date[32];
  if (strftime(heading, sizeof heading, "%OB %Y", &date) == 0 ||
      strftime(full_date, sizeof full_date, "%d %B %Y", &date) == 0)
    return 1;
  printf("calendar heading: %s\n", heading);
  printf("in a date: %s\n", full_date);

  printf("months:");
  for (int month = 0; month < 12; month++) {
    char name[16];
    date.tm_mon = month;
    if (strftime(name, sizeof name, "%Ob", &date) > 0) printf(" %s", name);
  }
  printf("\n");
  return 0;
}

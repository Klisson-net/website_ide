/* fmaximum, fminimum and their _mag and _num versions (C23 7.12.12.4 to 7.12.12.11)
 *
 * C23 adds the eight maximum and minimum operations of IEC 60559 (IEEE 754):
 *
 *   fmaximum, fminimum               the larger or smaller value
 *   fmaximum_mag, fminimum_mag       the value of larger or smaller magnitude
 *                                    (absolute value), such as -3 against 2
 *   fmaximum_num, fminimum_num,      the same, but a NaN counts as a missing
 *   fmaximum_mag_num,                value: given one number and one NaN, they
 *   fminimum_mag_num                 return the number
 *
 * The functions without _num return a NaN when either argument is a NaN, so an
 * error in the data shows in the result. All of them order -0 below +0. The
 * older fmax and fmin also skip a NaN, but may return either zero for -0
 * and +0.
 *
 * When to use them: fmaximum and fminimum where a NaN means an error that
 * must not go unseen, the _num versions where a NaN means a missing
 * measurement to skip, and the _mag versions for the largest or smallest
 * deviation, whatever its sign.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <math.h>
#include <stdio.h>

typedef double operation(double, double);

/* Writes x as %g does, or "NaN": printf may write a NaN in more than one way. */
static const char *text(double x, char buffer[static 16]) {
  if (isnan(x)) return "NaN";
  snprintf(buffer, 16, "%g", x);
  return buffer;
}

/* Prints one row: the first cell, then the others in columns. */
static void print_row(const char *first, const char *const cells[4]) {
  printf("%-8s%-18s%-18s%-18s%s\n", first, cells[0], cells[1], cells[2], cells[3]);
}

static void print_table(const char *const names[4], operation *const operations[4]) {
  static const double pairs[][2] = {{2, -3}, {-0.0, 0.0}, {NAN, 1}};
  print_row("x, y", names);
  for (size_t i = 0; i < sizeof pairs / sizeof pairs[0]; i++) {
    double x = pairs[i][0];
    double y = pairs[i][1];
    char buffers[6][16];
    char arguments[40];
    snprintf(arguments, sizeof arguments, "%s, %s", text(x, buffers[4]), text(y, buffers[5]));
    const char *results[4];
    for (int j = 0; j < 4; j++) results[j] = text(operations[j](x, y), buffers[j]);
    print_row(arguments, results);
  }
}

int main(void) {
  print_table((const char *const[]){"fmaximum", "fminimum", "fmaximum_mag", "fminimum_mag"},
              (operation *const[]){fmaximum, fminimum, fmaximum_mag, fminimum_mag});
  printf("\n");
  print_table(
      (const char *const[]){"fmaximum_num", "fminimum_num", "fmaximum_mag_num", "fminimum_mag_num"},
      (operation *const[]){fmaximum_num, fminimum_num, fmaximum_mag_num, fminimum_mag_num});
  return 0;
}

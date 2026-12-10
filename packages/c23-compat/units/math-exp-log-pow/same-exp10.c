/* exp10 where the C library's was already exact: this program must print the
 * same with and without the overlay, which `pnpm check` verifies. The C
 * library declares exp10 for GNU programs, hence _GNU_SOURCE, and takes 10^n
 * for an integer n from a table of correctly rounded constants, for |n| < 16
 * (|n| < 8 for float); its other results are up to 3.6 ulps off, which is why
 * the unit replaces it. Also the special values of F.10.3.2.
 * SPDX-License-Identifier: MIT-0 */
#define _GNU_SOURCE
#include <math.h>
#include <stdio.h>

static void show(const char *name, long double x, long double result) {
  if (isnan(result)) printf("%s(%La) = nan\n", name, x);
  else printf("%s(%La) = %La\n", name, x, result);
}

int main(void) {
  for (int n = -15; n <= 15; n++) {
    show("exp10", n, exp10(n));
    show("exp10l", n, exp10l(n));
    if (n > -8 && n < 8) show("exp10f", n, exp10f((float)n));
  }
  const double specials[] = {0.0, -0.0, INFINITY, -INFINITY, NAN};
  for (int i = 0; i < 5; i++) {
    show("exp10", specials[i], exp10(specials[i]));
    show("exp10f", specials[i], exp10f((float)specials[i]));
    show("exp10l", specials[i], exp10l(specials[i]));
  }
  return 0;
}

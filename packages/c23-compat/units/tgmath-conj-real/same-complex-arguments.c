/* Programs that use only what C17 had print the same with and without unit
 * tgmath-conj-real: conj with a complex argument still calls conjf, conj or
 * conjl with that argument, so its result is unchanged, as is every other
 * type-generic macro, which the unit does not touch.
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <stdio.h>
#include <string.h>
#include <tgmath.h>

static const double VALUES[] = {0.0, -0.0, 1.5, -2.25, 0x1p-149, FLT_MAX, INFINITY, -INFINITY, NAN};
#define COUNT (sizeof VALUES / sizeof VALUES[0])

int main(void) {
  for (unsigned i = 0; i < COUNT; i++) {
    for (unsigned j = 0; j < COUNT; j++) {
      /* A complex value is an array of its two parts (6.2.5). */
      float pf[2] = {(float)VALUES[i], (float)VALUES[j]};
      double pd[2] = {VALUES[i], VALUES[j]};
      long double pl[2] = {VALUES[i], VALUES[j]};
      _Complex float zf;
      _Complex double zd;
      _Complex long double zl;
      memcpy(&zf, pf, sizeof zf);
      memcpy(&zd, pd, sizeof zd);
      memcpy(&zl, pl, sizeof zl);
      _Complex float cf = conj(zf);
      _Complex double cd = conj(zd);
      _Complex long double cl = conj(zl);
      printf("%a%+ai: %a%+ai %a%+ai %La%+Lai; sin %a%+ai, fabs %a, creal %a\n", pd[0], pd[1],
             (double)crealf(cf), (double)cimagf(cf), creal(cd), cimag(cd), creall(cl), cimagl(cl),
             creal(sin(zd)), cimag(sin(zd)), fabs(zd), creal(zd));
    }
  }
  return 0;
}

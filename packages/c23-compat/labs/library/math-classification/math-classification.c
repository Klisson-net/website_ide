/* The new classification macros, canonicalize and iseqsig (C23 7.12.3, 7.12.11.7 and 7.12.17.7)
 *
 * C23 adds four classification macros to <math.h>, for any real floating type:
 *
 *   iszero(x)        x is +0 or -0
 *   issubnormal(x)   x is subnormal: nonzero, but smaller in magnitude than the
 *                    smallest normal value (DBL_MIN for a double), so it has
 *                    fewer significant bits
 *   issignaling(x)   x is a signaling NaN, such as DBL_SNAN from <float.h>
 *   iscanonical(x)   x is stored in the canonical encoding of its value, which
 *                    every float and double of IEC 60559 (IEEE 754) is
 *
 * Unlike a comparison, these macros raise no floating-point exception, even
 * for a signaling NaN. canonicalize(&result, &x) stores x in its canonical
 * encoding, a signaling NaN becoming a quiet one, and returns 0 when it does.
 *
 * iseqsig(x, y) returns 1 if x and y are equal and 0 otherwise, as x == y
 * does, but a NaN argument is a domain error, as for a math function: it
 * raises the "invalid" floating-point exception, or sets errno to EDOM,
 * according to math_errhandling.
 *
 * When to use them: iszero and issubnormal to classify values in code that
 * reads better than fpclassify(x) == FP_ZERO; issubnormal to find values that
 * have lost precision, and that some processors handle slowly; issignaling and
 * canonicalize where signaling NaNs mark data that must not be used, such as
 * memory not yet written; iseqsig where comparing a NaN means a bug.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>
#include <stdio.h>

static const char *yes(int condition) { return condition ? "yes" : "no"; }

int main(void) {
  const double values[] = {0.0, -0.0, 1.0, DBL_MIN, DBL_MIN / 4, DBL_TRUE_MIN};
  printf("%-14s %-6s %s\n", "value", "zero", "subnormal");
  for (size_t i = 0; i < sizeof values / sizeof values[0]; i++)
    printf("%-14g %-6s %s\n", values[i], yes(iszero(values[i])), yes(issubnormal(values[i])));

  double quiet = NAN;
  double signaling = DBL_SNAN;
  printf("signaling: NAN %s, DBL_SNAN %s\n", yes(issignaling(quiet)), yes(issignaling(signaling)));

  double canonical;
  if (canonicalize(&canonical, &signaling) == 0)
    printf("canonicalize(DBL_SNAN): a NaN %s, signaling %s\n", yes(isnan(canonical)),
           yes(issignaling(canonical)));
  printf("1.0 is canonical: %s\n", yes(iscanonical(1.0)));

  printf("iseqsig(0.0, -0.0): %d, iseqsig(1.0, NAN): %d\n", iseqsig(0.0, -0.0), iseqsig(1.0, NAN));
  return 0;
}

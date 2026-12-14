/* exp10, exp2m1, exp10m1, logp1, log2p1 and log10p1: powers and logarithms near 1 (C23 7.12.6)
 *
 * exp10(x) is 10 to the power x. The others work on values close to 1, where
 * the usual way loses digits:
 *
 *   exp2m1(x)   2^x - 1        log2p1(x)    log2(1 + x)
 *   exp10m1(x)  10^x - 1       log10p1(x)   log10(1 + x)
 *                              logp1(x)     log(1 + x), the new name of log1p
 *
 * For a tiny x, 1 + x and 2^x are so close to 1 that a double keeps only a
 * few digits of what they add to 1, so log(1 + x) and exp2(x) - 1 are wrong
 * after the first digits. These functions never form 1 + x, and keep every
 * digit, as expm1 and log1p did for base e.
 *
 * When to use them: for growth rates, interest, decibels, probabilities and
 * other quantities close to 1 that are given as their small difference to 1,
 * and wherever a formula has 2^x - 1, 10^x - 1 or a logarithm of 1 + x.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <math.h>
#include <stdio.h>

int main(void) {
  /* A gain of 6 decibels multiplies the amplitude by 10^(6 / 20). */
  printf("exp10(3) = %g, 6 dB = %g times\n", exp10(3), exp10(6 / 20.0));

  const double x = 1e-15;
  printf("for x = %g:\n", x);
  printf("  exp2(x) - 1    = %-12g exp2m1(x)  = %g\n", exp2(x) - 1, exp2m1(x));
  printf("  exp10(x) - 1   = %-12g exp10m1(x) = %g\n", exp10(x) - 1, exp10m1(x));
  printf("  log(1 + x)     = %-12g logp1(x)   = %g\n", log(1 + x), logp1(x));
  printf("  log2(1 + x)    = %-12g log2p1(x)  = %g\n", log2(1 + x), log2p1(x));
  printf("  log10(1 + x)   = %-12g log10p1(x) = %g\n", log10(1 + x), log10p1(x));

  /* Away from 1 they give the usual results. */
  printf("exp2m1(10) = %g, log2p1(1) = %g, log10p1(99) = %g\n", exp2m1(10), log2p1(1), log10p1(99));
  return 0;
}

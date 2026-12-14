/* fadd, fsub, fmul, fdiv, ffma and fsqrt: one rounding to a narrower type (C23 7.12.14)
 *
 * fadd(x, y) adds two doubles and rounds the exact sum to a float, once.
 * (float)(x + y) rounds twice, first to double and then to float, and the two
 * roundings can give a float one step away from the nearest one. fsub, fmul,
 * fdiv, ffma (x × y + z) and fsqrt do the same for their operations. Their
 * versions that end in l take long double arguments: faddl returns a float,
 * daddl a double, and so on for the others.
 *
 * When to use them: where a computation works in a wide type and keeps its
 * result in a narrower one, such as a float in a file, a graphics buffer or a
 * table of weights, so that the result is the nearest float to the exact one.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <math.h>
#include <stdio.h>

/* The mean of some floats: their sum is exact in double, and fdiv rounds the
 * quotient to a float once. */
static float mean(const float values[], size_t count) {
  double sum = 0;
  for (size_t i = 0; i < count; i++) sum += values[i];
  return fdiv(sum, (double)count);
}

int main(void) {
  /* 1 + y lies just above the middle of 1 and the next float. Rounded to
   * double, it falls on the middle exactly, which then rounds to 1, the even
   * one of the two floats. Rounded once, it goes up. */
  double y = 0x1.0000000000001p-24; /* 2^-24 + 2^-76 */
  printf("(float)(1 + y) = %.9g, fadd(1, y) = %.9g\n", (float)(1 + y), fadd(1, y));
  printf("(float)fma(1, 1, y) = %.9g, ffma(1, 1, y) = %.9g\n", (float)fma(1, 1, y), ffma(1, 1, y));

  printf("fsub(0.3, 0.1) = %.9g, fmul(0.1, 3) = %.9g\n", fsub(0.3, 0.1), fmul(0.1, 3));
  printf("fdiv(1, 3) = %.9g, fsqrt(2) = %.9g\n", fdiv(1, 3), fsqrt(2));

  const float values[] = {0.1f, 0.2f, 0.4f};
  printf("mean of 0.1f, 0.2f and 0.4f: %.9g\n", mean(values, 3));
  return 0;
}

/* Unit "math-pi": sinpi, cospi and tanpi for double and float. The float
 * functions round the double functions' pair once, through round-to-odd.
 * SPDX-License-Identifier: MIT-0 */
#include <stdint.h>
#define T double
#define T_BITS uint64_t
#define T_SUFFIX
#define SPLIT (0x1p27 + 1)
#define PI_HI 0x1.921fb54442d18p+1
#define PI_LO 0x1.1a62633145c07p-53
#define BIG 0x1p54
#define TINY 0x1p-914
#define SCALE 162
static const double SIN_TAIL[] = {
    1 / 5040.0,        -1 / 362880.0,          1 / 39916800.0,         -1 / 6227020800.0,
    1 / 1307674368000.0, -1 / 355687428096000.0, 1 / 121645100408832000.0,
};
static const double COS_TAIL[] = {
    1 / 720.0,           -1 / 40320.0,          1 / 3628800.0,           -1 / 479001600.0,
    1 / 87178291200.0, -1 / 20922789888000.0, 1 / 6402373705728000.0,
};
#include "halfturn.h"

/* float arguments are exact in double, and at least 2^-149 in magnitude. */
float sinpif(float x) {
  if (!isfinite(x)) return x - x;
  return (float)P(odd)(INTERNAL(sinpi)(x));
}

float cospif(float x) {
  if (!isfinite(x)) return x - x;
  return (float)P(odd)(INTERNAL(cospi)(x));
}

float tanpif(float x) {
  if (!isfinite(x)) return x - x;
  return (float)P(odd)(INTERNAL(tanpi)(x));
}

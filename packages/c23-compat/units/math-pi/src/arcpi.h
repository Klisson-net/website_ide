/* asinpi, acospi, atanpi and atan2pi for one result type (unit "math-pi").
 * The file that includes this defines R, the type (float, double or long
 * double), R_SUFFIX, the suffix of its function names (f, nothing or l), and
 * FINISH(v, e), which rounds the long double pair v times 2^e to R.
 *
 * Method. The C library's asinl, acosl, atanl and atan2l give the angle in
 * long double, binary128 on this target, to within about one ulp. The angle
 * is divided by π as a pair, from 1/π held in two parts, and the pair is
 * rounded once to R. For float and double that leaves 50 bits or more beyond
 * R's precision, so the result is correctly rounded except in very rare
 * cases. For long double the C library's error remains, about 2 ulps at most.
 *
 * Exact results come first: asinpi(±1) = ±1/2, acospi(-1) = 1, acospi(0) =
 * 1/2, atanpi(±1) = ±1/4, atan2pi(y, x) = ±1/4 or ±3/4 when |y| = |x|, and the
 * zeros and infinities of C23 F.10.1.8 to F.10.1.11. A result far below 1 is
 * computed scaled: when |x| < TINY, asin(x) and atan(x) equal x, and when x
 * > 0 and |y/x| < 2^-121, atan(y/x) equals y/x, to far more than 113 bits.
 * Then x/π or y/(πx) is computed 2^k times larger and scaled back, so that a
 * subnormal long double result is rounded once too.
 *
 * Domain errors (|x| > 1 for asinpi and acospi) return a NaN: WebAssembly has
 * no floating-point exception flags, and this C library does not set errno
 * for math functions (math_errhandling is MATH_ERREXCEPT).
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>

#define T long double
#define T_BITS unsigned __int128
#define SPLIT (0x1p57L + 1)
#define NAME2(a, b) a##b
#define NAME1(a, b) NAME2(a, b)
#define NAME(name) NAME1(name, R_SUFFIX)
#define PAIR __klisson_arcpi_pair
#define P(name) NAME1(__klisson_arcpi_pair_, name)
#include "pair.h"

/* Below TINY, the pair products could underflow; SCALE brings the smallest
 * subnormal above it. */
#define TINY 0x1p-16154L
#define SCALE 342

/* a / π, as a pair: 1/π = 0x1.45f3...p-2 to twice long double's precision. */
static inline PAIR P(over_pi)(PAIR a) {
  return P(mul)(a, (PAIR){0x1.45f306dc9c882a53f84eafa3ea6ap-2L,
                          -0x1.11f924eb53361de37df00d74e2a1p-116L});
}

R NAME(asinpi)(R x) {
  if (isnan(x)) return x + x;
  if (fabsl(x) > 1) return (x - x) / (x - x);
  if (x == 0 || fabsl(x) == 1) return x / 2;
  if (fabsl(x) < TINY) return FINISH(P(over_pi)((PAIR){ldexpl(x, SCALE), 0}), -SCALE);
  return FINISH(P(over_pi)((PAIR){asinl(x), 0}), 0);
}

R NAME(acospi)(R x) {
  if (isnan(x)) return x + x;
  if (fabsl(x) > 1) return (x - x) / (x - x);
  if (x == 1) return 0;
  if (x == -1) return 1;
  if (x == 0) return (R)0.5;
  return FINISH(P(over_pi)((PAIR){acosl(x), 0}), 0);
}

R NAME(atanpi)(R x) {
  if (isnan(x)) return x + x;
  if (x == 0) return x;
  if (isinf(x)) return x > 0 ? (R)0.5 : -(R)0.5;
  if (fabsl(x) == 1) return x / 4;
  if (fabsl(x) < TINY) return FINISH(P(over_pi)((PAIR){ldexpl(x, SCALE), 0}), -SCALE);
  return FINISH(P(over_pi)((PAIR){atanl(x), 0}), 0);
}

R NAME(atan2pi)(R y, R x) {
  if (isnan(x) || isnan(y)) return x + y;
  const R one = signbit(y) ? -1 : 1; /* the result has the sign of y */
  if (y == 0) return signbit(x) ? one : y; /* x < 0 or -0: ±1; else ±0 */
  if (x == 0) return one / 2;
  if (isinf(y)) return one * (isinf(x) ? signbit(x) ? (R)0.75 : (R)0.25 : (R)0.5);
  if (isinf(x)) return signbit(x) ? one : one * 0;
  if (fabsl(y) == fabsl(x)) return one * (signbit(x) ? (R)0.75 : (R)0.25);
  int ey = ilogbl(y), ex = ilogbl(x);
  if (x > 0 && ey - ex < -(LDBL_MANT_DIG + 8)) {
    /* y/x as a pair, from y and x scaled to [1, 2): no underflow. */
    PAIR q = P(div)((PAIR){ldexpl(y, -ey), 0}, (PAIR){ldexpl(x, -ex), 0});
    return FINISH(P(over_pi)(q), ey - ex);
  }
  return FINISH(P(over_pi)((PAIR){atan2l(y, x), 0}), 0);
}

/* The functions of unit "math-narrowing" for one pair of types. The file that
 * includes this defines:
 *
 *   ARG         the argument type, double or long double
 *   ARG_BITS    an unsigned integer type of the same size, for its encoding
 *   ARG_MANT    the argument type's _MANT_DIG (its precision p)
 *   ARG_MIN_EXP the argument type's _MIN_EXP
 *   ARG_SUFFIX  nothing or l: the suffix of the argument type's <math.h> functions
 *   RESULT      the return type, float or double
 *   NAME(op)    the name of each function, such as fadd or daddl
 *
 * How the result is rounded only once. Each function first computes the
 * result rounded to nearest in the argument type, s, together with the sign of
 * the exact error (the exact result minus s), obtained with error-free
 * transformations: the error of a sum, of a product (with fma), of a quotient
 * (its remainder) and of a square root (its remainder). If s is inexact and
 * its last bit is 0, it is replaced by its neighbour on the side of the exact
 * result. That neighbour has a last bit of 1: s is now the exact result
 * "rounded to odd". Converting a value rounded to odd at precision p to a type
 * of precision q <= p - 2 gives the exact result rounded to nearest at
 * precision q, as if rounded once (S. Boldo and G. Melquiond, "Emulation of
 * FMA and correctly rounded sums: proved algorithms using rounding to odd",
 * IEEE Transactions on Computers 57(4), 2008). Here p - q is at least 29: 53
 * to 24 bits, 113 to 53 or 24. The same holds for the subnormal results of
 * the narrow type, which have even fewer bits.
 *
 * The argument type's range is much wider than the result's, so the cases in
 * which an error-free transformation could underflow or overflow give a
 * result that is zero or infinite in the result type; they are handled
 * directly, as noted below.
 *
 * WebAssembly rounds to nearest only, so "the current rounding mode" of
 * 7.12.14 is always to nearest, ties to even. It has no floating-point
 * exception flags either, so none is raised.
 * SPDX-License-Identifier: MIT-0 */
#include <math.h>
#include <string.h>

/* The error-free transformations need every operation rounded separately. */
#pragma STDC FP_CONTRACT OFF

#define NAME2(name, suffix) name##suffix
#define NAME1(name, suffix) NAME2(name, suffix)
#define LIBM(name) NAME1(name, ARG_SUFFIX)
#define INTERNAL(name) NAME1(NAME1(__klisson_narrow_, name), ARG_SUFFIX)

/* Exponent bounds of the argument type, for ilogb: values with ilogb(x) <
 * SMALL are so small that the low part of a product could underflow. */
enum { SMALL = ARG_MIN_EXP - 1 + 2 * ARG_MANT + 4 };

/* The error of s = a + b: a + b - s, exactly (Knuth's TwoSum). */
static inline ARG INTERNAL(sum_error)(ARG a, ARG b, ARG s) {
  ARG bb = s - a;
  return (a - (s - bb)) + (b - bb);
}

/* s, a nonzero finite value rounded to nearest, rounded to odd instead:
 * error is the exact value minus s, or only its sign. */
static ARG INTERNAL(odd)(ARG s, ARG error) {
  if (error == 0) return s;
  ARG_BITS bits;
  memcpy(&bits, &s, sizeof bits);
  if (bits & 1) return s;
  /* The neighbour on the error's side: one more in magnitude when the exact
   * value is further from zero, one less when it is closer. */
  bits = signbit(s) == signbit(error) ? bits + 1 : bits - 1;
  memcpy(&s, &bits, sizeof s);
  return s;
}

RESULT NAME(add)(ARG x, ARG y) {
  ARG s = x + y;
  /* A NaN, an infinity (the exact sum is then beyond the result type's
   * range) and an exact zero, whose sign IEEE addition already gives. */
  if (!isfinite(s) || s == 0) return (RESULT)s;
  return (RESULT)INTERNAL(odd)(s, INTERNAL(sum_error)(x, y, s));
}

RESULT NAME(sub)(ARG x, ARG y) { return NAME(add)(x, -y); }

RESULT NAME(mul)(ARG x, ARG y) {
  ARG p = x * y;
  if (!isfinite(p) || p == 0) return (RESULT)p;
  /* Below 2^SMALL the error term could underflow, but the product is then
   * far below the result type's smallest subnormal: it rounds to zero. */
  if (LIBM(ilogb)(p) < SMALL) return (RESULT)p;
  return (RESULT)INTERNAL(odd)(p, LIBM(fma)(x, y, -p));
}

RESULT NAME(div)(ARG x, ARG y) {
  if (!isfinite(x) || !isfinite(y) || x == 0 || y == 0) return (RESULT)(x / y);
  /* Divide the significands, in [0.5, 1), so that the remainder below is
   * exact, and apply the exponents afterwards. */
  int ex, ey;
  ARG mx = LIBM(frexp)(x, &ex), my = LIBM(frexp)(y, &ey);
  ARG q = mx / my;
  ARG r = LIBM(fma)(-q, my, mx); /* mx - q * my, exactly */
  /* mx / my = q + r / my: the error has the sign of r / my. */
  q = INTERNAL(odd)(q, signbit(my) ? -r : r);
  /* Exact unless the quotient overflows or underflows the argument type,
   * which is far beyond the result type's range: infinity or zero. */
  return (RESULT)LIBM(ldexp)(q, ex - ey);
}

RESULT NAME(sqrt)(ARG x) {
  /* NaN, negative (NaN), zero (keeps its sign) and +infinity. */
  if (!(x > 0) || isinf(x)) return (RESULT)LIBM(sqrt)(x);
  int e;
  ARG m = LIBM(frexp)(x, &e);
  if (e % 2 != 0) {
    m *= 2;
    e -= 1;
  }
  /* x = m * 2^e with m in [0.5, 2) and e even. */
  ARG s = LIBM(sqrt)(m);
  ARG r = LIBM(fma)(-s, s, m); /* m - s * s, exactly */
  return (RESULT)LIBM(ldexp)(INTERNAL(odd)(s, r), e / 2);
}

RESULT NAME(fma)(ARG x, ARG y, ARG z) {
  /* An infinite z wins over any finite product, even one that overflows. */
  if (isinf(z) && isfinite(x) && isfinite(y)) return (RESULT)z;
  if (!isfinite(x) || !isfinite(y) || !isfinite(z) || x == 0 || y == 0)
    return (RESULT)(x * y + z); /* NaNs, infinities, or an exact product */
  int exy = LIBM(ilogb)(x) + LIBM(ilogb)(y); /* x * y is below 2^(exy + 2) */
  if (exy < SMALL) {
    /* The product is tiny. If z is far larger, the product only decides on
     * which side of z the exact result lies (it is less than a quarter of
     * z's last place). */
    if (z != 0 && LIBM(ilogb)(z) > exy + ARG_MANT + 3)
      return (RESULT)INTERNAL(odd)(z, signbit(x) != signbit(y) ? -1 : 1);
    /* Otherwise the exact result is below 2^(exy + ARG_MANT + 5), far below
     * the result type's smallest subnormal: a zero with the exact result's
     * sign. Scaled by 2^-exy, the fma of normal numbers gives that sign.
     * (Unscaled, the C library's fma returns +0 for (-tiny) * tiny + 0.) */
    ARG r = LIBM(ilogb)(x) < LIBM(ilogb)(y)
                ? LIBM(fma)(LIBM(scalbn)(x, -exy), y, LIBM(scalbn)(z, -exy))
                : LIBM(fma)(x, LIBM(scalbn)(y, -exy), LIBM(scalbn)(z, -exy));
    return (RESULT)LIBM(copysign)(0, r);
  }
  ARG ph = x * y;
  if (!isfinite(ph)) return (RESULT)(ph + z); /* beyond the result type's range */
  ARG pl = LIBM(fma)(x, y, -ph);              /* x * y = ph + pl, exactly */
  /* x * y + z = ph + pl + z = s + t + f = u + g + f, exactly. */
  ARG s = ph + z;
  if (!isfinite(s)) return (RESULT)s;
  ARG e = INTERNAL(sum_error)(ph, z, s);
  ARG t = e + pl;
  ARG f = INTERNAL(sum_error)(e, pl, t);
  ARG u = s + t;
  ARG g = INTERNAL(sum_error)(s, t, u);
  /* u is within one unit in the last place of the exact result, on either
   * side, so it rounds to odd with the sign of g + f. When s and t cancel
   * exactly, the exact result is f. */
  if (u == 0) return (RESULT)f;
  return (RESULT)INTERNAL(odd)(u, g + f);
}

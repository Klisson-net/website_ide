/* <float.h> in C23: *_IS_IEC_60559, *_NORM_MAX, *_SNAN, INFINITY and NAN (C23 5.2.5.3.3)
 *
 * C23 adds these macros to <float.h>, for float (FLT_), double (DBL_) and
 * long double (LDBL_):
 *
 *   FLT_IS_IEC_60559   1 if the type has the precision and the exponent range
 *                      of an IEC 60559 (IEEE 754) format, 0 if not
 *   FLT_NORM_MAX       the largest normalized value: FLT_MAX for IEC 60559
 *                      types, but not for a type whose largest value is not
 *                      normalized, such as the long double of some PowerPC
 *                      systems, made of two doubles
 *   FLT_SNAN           a signaling NaN, defined only if the type has them
 *
 * INFINITY and NAN, which were in <math.h>, are now in <float.h>, and their
 * use from <math.h> is obsolescent. Each is defined only if float has an
 * infinity, or a quiet NaN, so #ifdef can test for them.
 *
 * When to use them: to check at compile time that a program gets the floating
 * types it assumes, with #if or static_assert, and to get an infinity, a NaN or
 * the largest normalized value without assuming IEC 60559.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <stdio.h>

/* This program assumes the IEC 60559 binary32 and binary64 formats. */
static_assert(FLT_IS_IEC_60559 && DBL_IS_IEC_60559);

int main(void) {
  printf("float and double are IEC 60559 formats: %s\n",
         FLT_IS_IEC_60559 && DBL_IS_IEC_60559 ? "yes" : "no");
  printf("DBL_NORM_MAX = %g, the same as DBL_MAX: %s\n", DBL_NORM_MAX,
         DBL_NORM_MAX == DBL_MAX ? "yes" : "no");

#ifdef INFINITY
  float infinity = INFINITY;
  printf("INFINITY is above FLT_MAX: %s\n", infinity > FLT_MAX ? "yes" : "no");
#endif
#ifdef NAN
  float quiet = NAN;
  printf("NAN differs from itself: %s\n", quiet != quiet ? "yes" : "no");
#endif
#ifdef DBL_SNAN
  double signaling = DBL_SNAN;
  printf("DBL_SNAN differs from itself: %s\n", signaling != signaling ? "yes" : "no");
#endif
  return 0;
}

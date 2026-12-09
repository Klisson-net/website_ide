/* Unit "math-narrowing": float results from long double arguments (faddl,
 * fsubl, fmull, fdivl, ffmal, fsqrtl). SPDX-License-Identifier: MIT-0 */
#include <float.h>
#define ARG long double
#define ARG_BITS unsigned __int128
#define ARG_MANT LDBL_MANT_DIG
#define ARG_MIN_EXP LDBL_MIN_EXP
#define ARG_SUFFIX l
#define RESULT float
#define NAME(op) f##op##l
#include "narrowing.h"

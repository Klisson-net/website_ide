/* Unit "math-narrowing": double results from long double arguments (daddl,
 * dsubl, dmull, ddivl, dfmal, dsqrtl). SPDX-License-Identifier: MIT-0 */
#include <float.h>
#define ARG long double
#define ARG_BITS unsigned __int128
#define ARG_MANT LDBL_MANT_DIG
#define ARG_MIN_EXP LDBL_MIN_EXP
#define ARG_SUFFIX l
#define RESULT double
#define NAME(op) d##op##l
#include "narrowing.h"

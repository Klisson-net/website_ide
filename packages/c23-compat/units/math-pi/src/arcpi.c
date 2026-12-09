/* Unit "math-pi": asinpi, acospi, atanpi and atan2pi for double, rounded once
 * from a long double pair through round-to-odd. SPDX-License-Identifier: MIT-0 */
#define R double
#define R_SUFFIX
#define FINISH(v, e) ((double)ldexpl(P(odd)(v), e))
#include "arcpi.h"

/* Unit "math-pi": asinpif, acospif, atanpif and atan2pif, rounded once from a
 * long double pair through round-to-odd. SPDX-License-Identifier: MIT-0 */
#define R float
#define R_SUFFIX f
#define FINISH(v, e) ((float)ldexpl(P(odd)(v), e))
#include "arcpi.h"

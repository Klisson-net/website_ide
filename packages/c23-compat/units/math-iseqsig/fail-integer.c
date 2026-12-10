// expect-error: floating point classification requires argument of floating point type (passed in 'int')
/* iseqsig takes real floating arguments only. C23 leaves an integer
 * argument undefined (7.12.17, footnote 287); the unit rejects it at
 * compile time.
 * SPDX-License-Identifier: MIT-0 */
#include <math.h>
int main(void) { return iseqsig(1, 1.0); }

// expect-error: floating point classification requires argument of floating point type (passed in '_Complex double')
/* iseqsig takes real floating arguments only. C23 leaves a complex
 * argument undefined (7.12.17, footnote 287); the unit rejects it at
 * compile time.
 * SPDX-License-Identifier: MIT-0 */
#include <math.h>
int main(void) {
  _Complex double z = 1;
  return iseqsig(1.0, z);
}

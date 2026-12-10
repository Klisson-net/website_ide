// expect-error: invalid operands to binary expression ('double' and 'struct __klisson_tgmath_needs_real_arguments *')
/* With two generic parameters, a complex argument is rejected too, whatever
 * the type of the other (C23 7.27 paragraph 9).
 * SPDX-License-Identifier: MIT-0 */
#include <tgmath.h>
int main(void) {
  _Complex float z = 1;
  return (int)fmaximum(1.0, z);
}

// expect-error: controlling expression type 'struct __klisson_tgmath_needs_real_arguments *' not compatible with any generic association type
/* The C23 type-generic macros of <tgmath.h> for functions that have no
 * complex counterpart take real arguments only: C23 leaves a complex
 * argument undefined (7.27 paragraph 9). The unit rejects it at compile
 * time, with an error that names the reason.
 * SPDX-License-Identifier: MIT-0 */
#include <tgmath.h>
int main(void) {
  _Complex double z = 1;
  return (int)sinpi(z);
}

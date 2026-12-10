// expect-error: controlling expression type 'struct __klisson_tgmath_needs_real_arguments *' not compatible with any generic association type
/* The macros of the functions that round to a narrower type take real
 * arguments only (C23 7.27 paragraph 11: "All arguments shall be real"),
 * also dsqrt, which always calls dsqrtl.
 * SPDX-License-Identifier: MIT-0 */
#include <tgmath.h>
int main(void) {
  _Complex long double z = 1;
  return (int)dsqrt(z);
}

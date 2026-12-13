// expect-error: '__tg_promote' is unavailable
/* A pointer is not an arithmetic argument: the type-generic macros that
 * <tgmath.h> had before C23 still reject it, with the message of Clang's own
 * <tgmath.h>, since every argument that is not bit-precise keeps Clang's
 * selection.
 * SPDX-License-Identifier: MIT-0 */
#include <tgmath.h>
int main(void) {
  double x = 1;
  return (int)sin(&x);
}

// expect-error: function declared 'noreturn' should not return
/* stop returns when status is not 0: it breaks its promise.
 * SPDX-License-Identifier: MIT-0 */
#include <stdlib.h>

[[noreturn]] static void stop(int status) {
  if (status == 0) exit(status);
}

int main(void) { stop(0); }

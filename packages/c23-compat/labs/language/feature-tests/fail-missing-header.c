// expect-error: 'config.h' file not found
/* Without __has_include, a missing optional header stops the build.
 * SPDX-License-Identifier: MIT-0 */
#include "config.h"

int main(void) { return 0; }

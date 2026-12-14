// expect-error: #elifdef after #else
/* The #else branch must come last.
 * SPDX-License-Identifier: MIT-0 */
#ifdef USE_POSTGRES
#define BACKEND 1
#else
#define BACKEND 3
#elifdef USE_SQLITE
#define BACKEND 2
#endif

int main(void) { return BACKEND - 3; }

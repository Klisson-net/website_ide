/* The feature test macro of <math.h> (C23 7.12 paragraph 2). Unit
 * "math-version" of Klisson's C23 compatibility module.
 *
 * A program can test __STDC_VERSION_MATH_H__ to know that <math.h> has what
 * C23 requires, such as sinpi or fadd. With the overlay it has all of it: the
 * C library has what C17 had, and the other math-* units add what C23 added.
 * `pnpm check` refuses a unit that defines a header's version macro while an
 * item that C23 requires of the header is still missing.
 *
 * One limit that the header already had before C23 remains, and C23 did not
 * change it: math_errhandling is MATH_ERREXCEPT, but WebAssembly has no
 * floating-point exceptions, so <fenv.h> does not define FE_DIVBYZERO,
 * FE_INVALID and FE_OVERFLOW, which 7.12 paragraph 20 then requires.
 * README.md lists it among the known limits.
 * SPDX-License-Identifier: MIT-0 */
#ifndef __KLISSON_C23COMPAT_MATH_VERSION_MATH
#define __KLISSON_C23COMPAT_MATH_VERSION_MATH
#define __STDC_VERSION_MATH_H__ 202311L
#endif

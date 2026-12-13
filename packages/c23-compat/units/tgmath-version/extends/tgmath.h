/* The feature test macro of <tgmath.h> (C23 7.27 paragraph 2). Unit
 * "tgmath-version" of Klisson's C23 compatibility module.
 *
 * A program can test __STDC_VERSION_TGMATH_H__ to know that <tgmath.h> has
 * what C23 requires. With the overlay it has all of it: Clang's own header
 * has the 60 type-generic macros of C17, unit tgmath-c23 adds the 46 that
 * C23 added, and units tgmath-conj-real and tgmath-bit-precise make the
 * older ones behave as C23 says. `pnpm check` refuses a unit that defines a
 * header's version macro while an item that C23 requires of the header is
 * still missing.
 * SPDX-License-Identifier: MIT-0 */
#ifndef __KLISSON_C23COMPAT_TGMATH_VERSION_TGMATH
#define __KLISSON_C23COMPAT_TGMATH_VERSION_TGMATH
#define __STDC_VERSION_TGMATH_H__ 202311L
#endif

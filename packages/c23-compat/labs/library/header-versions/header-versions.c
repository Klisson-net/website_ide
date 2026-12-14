/* __STDC_VERSION_MATH_H__ and the other header versions: is a header complete? (C23 7.1.2)
 *
 * Each standard header to which C23 adds names has a version macro:
 * __STDC_VERSION_ followed by the name of the header, such as
 * __STDC_VERSION_MATH_H__ for <math.h> or __STDC_VERSION_STDBIT_H__ for
 * <stdbit.h>, equal to 202311L. __STDC_VERSION__ tells which version of C the
 * compiler follows; these macros tell the same of each header of the C library,
 * which is often older than the compiler: a C library that lacks some of a
 * header's C23 additions leaves its macro undefined. glibc 2.39, for example,
 * has no __STDC_VERSION_MATH_H__, as it lacks sinpi and other functions.
 *
 * In #if, a name that is not a macro counts as 0, so a test such as
 * __STDC_VERSION_MATH_H__ >= 202311L needs no #ifdef.
 *
 * When to use them: in code that must also build with C libraries that lack
 * parts of C23, to choose at compile time between a C23 function and a
 * fallback.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <math.h>
#include <stdbit.h>
#include <stdckdint.h>
#include <stdio.h>
#include <tgmath.h>

/* The sine of an angle in half-turns, with sinpi where <math.h> has it. */
static double sin_of_half_turns(double x) {
#if __STDC_VERSION_MATH_H__ >= 202311L
  return sinpi(x);
#else
  return sin(x * 3.141592653589793);
#endif
}

int main(void) {
#if __STDC_VERSION_STDBIT_H__ >= 202311L
  puts("<stdbit.h>     has all of C23");
#else
  puts("<stdbit.h>     lacks some of C23");
#endif
#if __STDC_VERSION_STDCKDINT_H__ >= 202311L
  puts("<stdckdint.h>  has all of C23");
#else
  puts("<stdckdint.h>  lacks some of C23");
#endif
#if __STDC_VERSION_MATH_H__ >= 202311L
  puts("<math.h>       has all of C23");
#else
  puts("<math.h>       lacks some of C23");
#endif
#if __STDC_VERSION_TGMATH_H__ >= 202311L
  puts("<tgmath.h>     has all of C23");
#else
  puts("<tgmath.h>     lacks some of C23");
#endif
  printf("sine of half a turn: %g\n", sin_of_half_turns(0.5));
  return 0;
}

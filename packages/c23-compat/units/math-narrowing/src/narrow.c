/* Unit "math-narrowing": float results from double arguments (fadd, fsub,
 * fmul, fdiv, ffma, fsqrt). SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <stdint.h>
#define ARG double
#define ARG_BITS uint64_t
#define ARG_MANT DBL_MANT_DIG
#define ARG_MIN_EXP DBL_MIN_EXP
#define ARG_SUFFIX
#define RESULT float
#define NAME(op) f##op
#include "narrowing.h"

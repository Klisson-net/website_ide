/* Arithmetic on pairs, for unit "math-exp-log-pow" (the same as in unit
 * "math-pi", which keeps its own copy so that each unit can be removed on its
 * own, and with P(scale) for any e): a value held as hi + lo, where hi
 * is the value rounded to nearest and lo the rest, carries about twice the
 * precision of its type. The file that includes this defines:
 *
 *   T         the type, double or long double
 *   T_BITS    an unsigned integer type of the same size, for its encoding
 *   SPLIT     2^ceil(p/2) + 1, where p is T's precision (Veltkamp's constant)
 *   PAIR      the name of the pair type
 *   P(name)   the names of these functions
 *
 * They are the classic error-free transformations: Knuth's TwoSum, Dekker's
 * Fast2Sum, and Dekker's product with Veltkamp's splitting, which needs no
 * fma (WebAssembly has no fma instruction, and the C library's fma is slower).
 * A product is exact only if no partial product underflows or overflows, so
 * callers keep their values far from both ends of T's range.
 * SPDX-License-Identifier: MIT-0 */
#include <float.h>
#include <math.h>
#include <string.h>

/* Every operation below must be rounded on its own. */
#pragma STDC FP_CONTRACT OFF

typedef struct {
  T hi, lo;
} PAIR;

/* a + b exactly, as a pair (TwoSum). */
static inline PAIR P(sum)(T a, T b) {
  T s = a + b, bb = s - a;
  return (PAIR){s, (a - (s - bb)) + (b - bb)};
}

/* The same when |a| >= |b| or a is 0 (Fast2Sum). */
static inline PAIR P(fast_sum)(T a, T b) {
  T s = a + b;
  return (PAIR){s, b - (s - a)};
}

/* a * b exactly, as a pair (Dekker's product). */
static inline PAIR P(product)(T a, T b) {
  T c = SPLIT * a, ah = c - (c - a), al = a - ah;
  T d = SPLIT * b, bh = d - (d - b), bl = b - bh;
  T p = a * b;
  return (PAIR){p, ((ah * bh - p) + ah * bl + al * bh) + al * bl};
}

static inline PAIR P(neg)(PAIR a) { return (PAIR){-a.hi, -a.lo}; }

/* Sums and products of pairs: relative errors of a few units of 2^-2p, for
 * sums whose terms do not cancel. */
static inline PAIR P(add)(PAIR a, PAIR b) {
  PAIR s = P(sum)(a.hi, b.hi);
  return P(fast_sum)(s.hi, s.lo + (a.lo + b.lo));
}

static inline PAIR P(mul)(PAIR a, PAIR b) {
  PAIR p = P(product)(a.hi, b.hi);
  return P(fast_sum)(p.hi, p.lo + (a.hi * b.lo + a.lo * b.hi));
}

/* a / b, from the exact remainder of the first quotient. */
static inline PAIR P(div)(PAIR a, PAIR b) {
  T q = a.hi / b.hi;
  PAIR p = P(product)(q, b.hi);
  T r = (((a.hi - p.hi) - p.lo) + a.lo) - q * b.lo;
  return P(fast_sum)(q, r / b.hi);
}

/* hi rounded to odd instead of to nearest: if lo is not 0 and the last bit
 * of hi is 0, hi moves one unit toward hi + lo. Rounding that to a type with
 * at least 2 fewer bits rounds hi + lo once, without the error of rounding
 * twice (S. Boldo and G. Melquiond, IEEE Transactions on Computers 57(4),
 * 2008). */
static inline T P(odd)(PAIR a) {
  T_BITS bits;
  memcpy(&bits, &a.hi, sizeof bits);
  if (a.lo == 0 || (bits & 1) != 0) return a.hi;
  bits = signbit(a.hi) == signbit(a.lo) ? bits + 1 : bits - 1;
  memcpy(&a.hi, &bits, sizeof a.hi);
  return a.hi;
}

#define PAIR_LDEXP(x, e) _Generic((T)0, double: ldexp, long double: ldexpl)(x, e)
#define PAIR_TRUE_MIN _Generic((T)0, double: DBL_TRUE_MIN, long double: LDBL_TRUE_MIN)

/* (hi + lo) 2^e, rounded once, also when the result is subnormal, where the
 * result has fewer bits than T and rounding to odd first would not be enough.
 * For e >= 0, hi 2^e is exact or overflows, like the rounded result. For e <
 * 0, ldexp rounds hi alone. What it dropped, d, is exact, a multiple of
 * ulp(hi), and when it is not half a subnormal step, |d + lo| is below half a
 * step too (|lo| <= ulp(hi)/2), so ldexp was right. When it is half a step, hi
 * 2^e was halfway between two results and lo picks the one nearer to (hi + lo)
 * 2^e. */
static inline T P(scale)(PAIR a, int e) {
  if (e >= 0) return PAIR_LDEXP(a.hi, e);
  T r = PAIR_LDEXP(a.hi, e), half = PAIR_LDEXP(PAIR_TRUE_MIN, -e - 1);
  T d = a.hi - PAIR_LDEXP(r, -e);
  if (d == half && a.lo > 0) return r + PAIR_TRUE_MIN;
  if (d == -half && a.lo < 0) return r - PAIR_TRUE_MIN;
  return r;
}

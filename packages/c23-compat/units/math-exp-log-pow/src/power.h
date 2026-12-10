/* compoundn, pown, powr, rootn and rsqrt for arguments of type T (unit
 * "math-exp-log-pow"). Each returns a P(result): the result is v 2^s, and
 * error bounds the relative error of v (0 when v is exact, or for rsqrt, see
 * below). The file that includes this rounds it once to its result type:
 * long double through P(scale); double and float only when the bounds of v
 * round to the same value, and otherwise from the long double functions
 * (power.c), which is Ziv's strategy.
 *
 * Method. The result is 2^t, t = y log2(a), with a = 1 + x as an exact pair
 * and y = n for compoundn(x, n); a = |x| and y = n for pown(x, n); a = x for
 * powr(x, y); and a = |x|, y = 1/n for rootn(x, n). pown and rootn give the
 * result the sign of x for odd n. P(log2_parts) splits log2(a) into y0 = k +
 * j/4096, exact, and a pair s, |s| < 2^-12.9, and t is kept in two parts, A =
 * y y0 and B = y s. A is exact for powr, the product of two values of T (its
 * low part could only underflow where 2^t rounds to 1), and for compoundn and
 * pown, y0 times an integer below 2^32 (y0 is 0 for any larger n whose result
 * neither overflows nor underflows). For rootn, A = y0/n is exact when it is
 * an integer, and otherwise 2^-2p |A| accurate. Then t = n/4096 + r, n =
 * rint(4096 t), r = (A - n/4096) + B. A.hi - n/4096 is exact as a pair. In T
 * it is exact as well, since both are multiples of ulp(A.hi) and, as |B| <
 * 0.54 |A|, their difference is below |A.hi|, except for some 2^-13 <= |t| <
 * 2^-11, where n/4096 can be nearly 2 |A|: powr(0x1.ffccd649303abp-1,
 * 0x1.ece855302219dp-3) came out wrong while that rounding was not caught.
 * Last, 2^t = u + u expm1(r ln 2), u = 2^(n/4096) from the tables of
 * kernel.h, added by P(add_odd), whose low part is rounded to odd.
 *
 * Accuracy. As A is exact, the error of t is |y| times the error of s, which
 * is relative to s, so small next to a power of 2. There, results such as
 * rootnl(2^16374 (1 + 9 2^-112), 6) and pownl(1 - 2^-113, -5) lie within about
 * 2^-2p of halfway between two values of T. They come out right because A is
 * exact, where one pair for t loses the bits that decide them, and because
 * P(add_odd) keeps the sticky bit that P(add) drops (test.c checks them).
 * Measured against MPFR at 600 bits, over 140,000 results: in long double, s
 * has a relative error of 2^-153.1 at most, and v of 2^-153.9 (|t| + 1) at
 * most, which is 2^-140.4 at most for |t| near 16384. Rounding can then go
 * wrong only for a result within about 2^-27 ulps of halfway, and none is
 * known. In double, the logarithm's series sums its terms from x^3 on in
 * double, and v has a relative error of 2^-70.4 at most (pown, |t| = 879):
 * 0.0573 of POWER_ERROR, |t| 2^-76 + 2^-89, at most, over 2.4 million
 * results. Ziv's test then falls back to long double in about |t| 2^-22.5 of
 * the calls, as for compoundn(0x1.e5b5ead2cp-13, -1796417).
 *
 * Exact results. A result halfway between two values of its type must come
 * out exactly, since no error bound can round it right, and a double or float
 * result that falls back to long double needs it exact there. x^(c/2^k), c
 * and k integers, x = M 2^E with M odd, is dyadic only if M is a perfect
 * 2^k-th power, and then it is (M^(1/2^k))^c 2^(E c / 2^k): P(exact_power)
 * computes that odd integer exactly when it has fewer than 120 bits and c >=
 * 1. When M is 1, x is a power of 2: s is 0, so t is exact, and so is 2^t
 * when t is an integer. Otherwise the result has 120 significant bits or
 * more, or no finite binary expansion, and is neither representable nor
 * halfway. For rootn(x, n), |n| >= 2, a dyadic result r has x = r^n, which T
 * cannot hold if r is halfway between two values of T. For powr, y = c/2^k
 * with k <= POWER_ROOTS covers every dyadic case: an odd M >= 3 that is a
 * 2^k-th power has at least 2^k log2(3) bits, so k <= 5 for 53 bits (double,
 * and float through double) and k <= 6 for 113 (long double).
 *
 * rsqrt(x) = 2^-j / sqrt(m), x = m 4^j, m in [1/2, 2): y0 = 1/sqrt(m) in T,
 * then one step of Newton's method in pairs, y = y0 (1 + d/2 + 3d^2/8), d =
 * 1 - m y0^2. Its error, below 2^-100 relative for double and 2^-220 for
 * long double, is not checked: the result is exact only for m = 1, and never
 * halfway, so rounding is wrong only within 2^-47 ulps of halfway.
 *
 * Special values follow F.10.4.2, F.10.4.6 to F.10.4.9. Results that
 * overflow are infinite, without errno or exception flags: WebAssembly has
 * no floating-point exceptions, and this C library's math_errhandling is
 * MATH_ERREXCEPT.
 * SPDX-License-Identifier: MIT-0 */
#include <stdbool.h>

#include "kernel.h"

#if T_IS_LONG_DOUBLE
#define POWER_MANT_DIG LDBL_MANT_DIG
#define POWER_MAX_EXP LDBL_MAX_EXP
#define POWER_MIN_EXP LDBL_MIN_EXP
#define POWER_ROOTS 6
#define POWER_HUGE 0x1p129L
#define POWER_ERROR(t) (KERNEL_FABS(t) * 0x1p-137L + 0x1p-145L)
#else
#define POWER_MANT_DIG DBL_MANT_DIG
#define POWER_MAX_EXP DBL_MAX_EXP
#define POWER_MIN_EXP DBL_MIN_EXP
#define POWER_ROOTS 5
#define POWER_HUGE 0x1p69
#define POWER_ERROR(t) (KERNEL_FABS(t) * 0x1p-76 + 0x1p-89)
#endif

typedef struct {
  PAIR v; /* the result is v 2^s */
  int s;
  T error; /* bound on the relative error of v; 0 if v is rounded as it is */
} P(result);

static inline P(result) P(exact)(T value) { return (P(result)){{value, 0}, 0, 0}; }

/* +-0 and +-infinity of pown and rootn (F.10.4.6, F.10.4.8): infinite when
 * x is 0 and n < 0 or x is infinite and n > 0, with the sign of x for odd n. */
static inline P(result) P(zero_or_infinity)(T x, long long n) {
  T magnitude = (x == 0) == (n < 0) ? (T)INFINITY : 0;
  return P(exact)((n & 1) != 0 ? KERNEL_FUNCTION(copysign)(magnitude, x) : magnitude);
}

/* n as a pair: two parts that T holds exactly. */
static inline PAIR P(integer)(long long n) {
  long long low = n % 0x100000000;
  return P(sum)((T)(n - low), (T)low);
}

/* |x| = M 2^E with M odd, for finite x != 0. */
static inline unsigned __int128 P(odd_part)(T x, int *E) {
  int e;
  T m = KERNEL_FREXP(KERNEL_FABS(x), &e);
  unsigned __int128 M = (unsigned __int128)KERNEL_LDEXP(m, POWER_MANT_DIG);
  unsigned long long low = (unsigned long long)M;
  int zeros = low != 0 ? __builtin_ctzll(low) : 64 + __builtin_ctzll((unsigned long long)(M >> 64));
  *E = e - POWER_MANT_DIG + zeros;
  return M >> zeros;
}

/* |x|^(c/2^k) exactly, with the given sign, if it is M^(c/2^k) 2^(E c/2^k)
 * with an odd M > 1 and c >= 1, and M^(c/2^k) an integer below 2^120. */
static inline bool P(exact_power)(T x, long long c, int k, T sign, P(result) *r) {
  int E;
  unsigned __int128 M = P(odd_part)(x, &E);
  if (M == 1 || c < 1 || c > 120) return false; /* see the top of this file */
  for (int i = 0; i < k; i++) {
    unsigned __int128 root = (unsigned __int128)KERNEL_FUNCTION(sqrt)((T)M);
    if (E % 2 != 0 || root * root != M) return false;
    M = root;
    E /= 2;
  }
  const unsigned __int128 limit = (unsigned __int128)1 << 120;
  unsigned __int128 R = M;
  for (long long i = 1; i < c; i++) {
    if (R >= limit / M) return false;
    R *= M;
  }
  /* R rounded once to T, and the rest with its sign (exact below 2^2p) */
  T hi = (T)R, lo = (T)(__int128)(R - (unsigned __int128)hi);
  *r = (P(result)){{sign * hi, sign * lo}, E * (int)c, 0};
  return true;
}

/* a + b, like P(add), but with the low part rounded to odd: when a.lo is 0,
 * hi is then a + b rounded to nearest even where a + b is within 2^-2p of
 * halfway, which P(add) can round the wrong way (pair.h, P(odd)). */
static inline PAIR P(add_odd)(PAIR a, PAIR b) {
  PAIR s = P(sum)(a.hi, b.hi);
  return P(fast_sum)(s.hi, P(odd)(P(sum)(s.lo, a.lo + b.lo)));
}

/* sign 2^t with t = A + B, for the parts A = y y0 and B = y s of t = y
 * log2(a), log2(a) = y0 + s (P(log2_parts)). */
static inline P(result) P(general)(PAIR A, PAIR B, T sign) {
  T t = A.hi + B.hi;
  if (t > POWER_MAX_EXP + 1) return P(exact)(sign * (T)INFINITY);
  if (t < POWER_MIN_EXP - POWER_MANT_DIG - 3) return P(exact)(sign * 0);
  /* t = n/4096 + r, with A.hi - n/4096 exact as a pair (see the top of this
   * file): a.lo is 0 except for some 2^-13 <= |t| < 2^-11 */
  T n = KERNEL_RINT(t * 4096);
  PAIR a = P(sum)(A.hi, -n / 4096), d = P(sum)(a.hi, B.hi);
  PAIR r = P(sum)(d.hi, d.lo + ((a.lo + A.lo) + B.lo));
  int e;
  PAIR u = P(exp2_table)((long)n, &e);
  PAIR v = P(add_odd)(u, P(mul)(u, P(expm1)(P(mul)(r, P(ln2)))));
  return (P(result)){{sign * v.hi, sign * v.lo}, e, POWER_ERROR(t)};
}

/* a^y for a pair a > 0 and an integer y, as a pair: A = y y0 is exact when
 * |y| < 2^32 (the pair of y is then y and 0), or y0 = 0. */
static inline P(result) P(integer_power)(PAIR a, long long y, T sign) {
  T y0;
  PAIR s = P(log2_parts)(a, &y0), Y = P(integer)(y);
  return P(general)(P(mul)(Y, (PAIR){y0, 0}), P(mul)(Y, s), sign);
}

static inline P(result) P(rsqrt)(T x) {
  if (isnan(x)) return P(exact)(x + x);
  if (x == 0) return P(exact)(1 / x);
  if (x < 0) return P(exact)((T)NAN);
  if (isinf(x)) return P(exact)(0);
  int e;
  T m = KERNEL_FREXP(x, &e);
  if (e % 2 != 0) m *= 2, e--;
  T y0 = 1 / KERNEL_FUNCTION(sqrt)(m);
  /* d = 1 - m y0^2: m y0^2 is 1 + O(2^-p), so the subtraction is exact */
  PAIR m_square = P(mul)((PAIR){m, 0}, P(product)(y0, y0));
  T d = (1 - m_square.hi) - m_square.lo;
  return (P(result)){P(fast_sum)(y0, y0 * (d / 2 + d * d * (T)0.375)), -e / 2, 0};
}

static inline P(result) P(compoundn)(T x, long long n) {
  if (isnan(x)) return P(exact)(n == 0 ? 1 : x + x);
  if (x < -1) return P(exact)((T)NAN);
  if (n == 0) return P(exact)(1);
  if (x == -1) return P(exact)(n < 0 ? (T)INFINITY : 0);
  if (isinf(x)) return P(exact)(n < 0 ? 0 : (T)INFINITY);
  PAIR a = P(sum)(1, x);
  if (n == 1) return (P(result)){a, 0, 0};
  P(result) r;
  if (a.lo == 0 && P(exact_power)(a.hi, n, 0, 1, &r)) return r;
  return P(integer_power)(a, n, 1);
}

static inline P(result) P(pown)(T x, long long n) {
  if (n == 0) return P(exact)(1);
  if (isnan(x)) return P(exact)(x + x);
  if (x == 0 || isinf(x)) return P(zero_or_infinity)(x, n);
  if (n == 1) return P(exact)(x);
  if (n == -1) return P(exact)(1 / x);
  if (n == 2) return P(exact)(x * x);
  T sign = (n & 1) != 0 && signbit(x) ? -1 : 1;
  P(result) r;
  if (P(exact_power)(x, n, 0, sign, &r)) return r;
  return P(integer_power)((PAIR){KERNEL_FABS(x), 0}, n, sign);
}

/* powr(x, y) = x^y, x the first argument as in F.10.4.7 and IEC 60559 (the
 * synopsis of 7.12.7.7 names the parameters y and x, in that order, but its
 * description and Annex F take the first one as the base). */
static inline P(result) P(powr)(T x, T y) {
  if (isnan(x) || isnan(y)) return P(exact)(x + y);
  if (x < 0) return P(exact)((T)NAN);
  if (x == 0 || isinf(x)) {
    if (y == 0) return P(exact)((T)NAN);
    return P(exact)((x == 0) == (y < 0) ? (T)INFINITY : 0);
  }
  if (x == 1) return P(exact)(isinf(y) ? (T)NAN : 1);
  if (y == 0) return P(exact)(1);
  /* |log2(x)| > 2^-p for x != 1, so |t| > 2^16 for |y| > POWER_HUGE, 2^(p+16):
   * the result is 0 or infinite as for an infinite y, and t is not computed,
   * which would overflow in P(mul) for the largest y. */
  if (KERNEL_FABS(y) > POWER_HUGE) return P(exact)((x < 1) == (y > 0) ? 0 : (T)INFINITY);
  /* exactly rounded operations, which also round right the results that are
   * nearer to halfway than any error bound, such as powrl(1 - 2^-113, -1) */
  if (y == 1) return P(exact)(x);
  if (y == -1) return P(exact)(1 / x);
  if (y == 2) return P(exact)(x * x);
  if (y == 0.5) return P(exact)(KERNEL_FUNCTION(sqrt)(x));
  if (y == -0.5) return P(rsqrt)(x);
  /* y = c/2^k with the smallest k, if it is at most POWER_ROOTS */
  for (int k = 0; k <= POWER_ROOTS; k++) {
    T c = KERNEL_LDEXP(y, k);
    if (c != KERNEL_RINT(c)) continue;
    P(result) r;
    if (KERNEL_FABS(c) <= 120 && P(exact_power)(x, (long long)c, k, 1, &r)) return r;
    break;
  }
  T y0;
  PAIR s = P(log2_parts)((PAIR){x, 0}, &y0);
  return P(general)(P(product)(y, y0), P(mul)((PAIR){y, 0}, s), 1);
}

static inline P(result) P(rootn)(T x, long long n) {
  if (n == 0) return P(exact)((T)NAN);
  if (isnan(x)) return P(exact)(x + x);
  if (x < 0 && (n & 1) == 0) return P(exact)((T)NAN);
  if (x == 0 || isinf(x)) return P(zero_or_infinity)(x, n);
  if (n == 1) return P(exact)(x);
  if (n == -1) return P(exact)(1 / x);
  if (n == 2) return P(exact)(KERNEL_FUNCTION(sqrt)(x));
  if (n == -2) return P(rsqrt)(x);
  /* A = y0/n is exact when it is an integer */
  T y0;
  PAIR s = P(log2_parts)((PAIR){KERNEL_FABS(x), 0}, &y0), N = P(integer)(n);
  return P(general)(P(div)((PAIR){y0, 0}, N), P(div)(s, N), x < 0 ? -1 : 1);
}

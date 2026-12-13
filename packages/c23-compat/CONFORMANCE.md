# Conformance to C23

How each unit is checked against ISO/IEC 9899:2024 (C23), what the checks found, and what they cannot prove. The goal is that a learner's C23 program behaves exactly as the standard says, whether a function comes from this module or, later, from the C library.

**Last full run:** 2026-12-13, `@yowasp/clang` 21.1.4-3 (wasi-libc `93bd1f60`), native reference Clang 18.1.3 with glibc 2.39 and MPFR 4.2.1 (Ubuntu 24.04, as on the GitHub `ubuntu-24.04` runner). `pnpm check`, `pnpm crosscheck` and `pnpm accuracy` pass. [Fault injection](#fault-injection) caught 13 of 14 planted faults in the REL-01a units (the one it missed is a difference that no C program can observe), all 11 in the REL-01b units, after one test was added for a fault the first run missed, and 124 of 134 in the REL-01c units; each of the ten it missed there changes results rarely or not at all on this target, as its table explains.

## The checks

Every check runs in CI on each pull request. "Strict" means `-std=c23` and `-std=c2y` with `-pedantic-errors -Wall -Wextra -Werror`.

| #   | Check              | What it proves                                                                                                                                                                                                                                                                                                                                                                                    | Where                                      |
| --- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| A   | Exact prototypes   | Each function has exactly the type of its C23 synopsis: `static_assert(_Generic(&f, <C23 type>: 1, default: 0))`. Also the result type of each type-generic call.                                                                                                                                                                                                                                 | each unit's `test.c`                       |
| B   | Behaviour          | Edge cases and large samples, compiled strict and compared with `test.expected.txt` line by line. Each function is also called through a pointer, since every library function must be a real function (7.1.4).                                                                                                                                                                                   | `test.c`, check step 5                     |
| C   | Second library     | The same C program built natively against glibc and for WebAssembly with the overlay must print identical output. glibc is an independent implementation of the same C23 functions.                                                                                                                                                                                                               | `crosscheck.c`, `pnpm crosscheck`          |
| D   | Exact names        | Each header the overlay adds or extends declares the identifiers C23 lists for it, all of them, plus reserved names (`__x`, `_X`) only, and nothing at all below C23 (7.1.2, 7.1.3).                                                                                                                                                                                                              | `identifiers` in `unit.json`, check step 8 |
| E   | Macro-safe headers | Header text uses only keywords, reserved names and the unit's own identifiers, so a program may `#define value 1` (or any other ordinary name) before including the header.                                                                                                                                                                                                                       | check step 9                               |
| F   | Include order      | Each overlay header compiles strict when included twice, before and after every other C23 standard header (7.1.2: headers may be included in any order, more than once).                                                                                                                                                                                                                          | check step 10                              |
| G   | Rejected calls     | Calls C23 does not allow, such as `stdc_leading_zeros(true)`, fail to compile with a clear message instead of giving a wrong answer.                                                                                                                                                                                                                                                              | `fail-*.c`, check step 5                   |
| H   | Optimizer          | `memset_explicit` is still called at `-O2` when the buffer is never read again. A plain `memset` in the same function is removed (verified as a control).                                                                                                                                                                                                                                         | `asm-*.c`, check step 5                    |
| I   | No side effects    | C17 programs and C23 programs that use none of it build to the same bytes with and without the overlay; the overlay builds reproducibly.                                                                                                                                                                                                                                                          | check steps 2, 6, 7                        |
| J   | Replacements       | A replaced function is redirected in C23 and C2y and never in C17, the archive defines it, and programs that use only what C17 had print the same with and without it, as they must for a unit that changes the C library's own macros.                                                                                                                                                           | `replaces`, `same-*.c`, check steps 11, 12 |
| K   | Accuracy           | Each function that approximates a mathematical result is compared with GNU MPFR, which rounds correctly, on edge cases, random arguments and arguments next to rounding boundaries. Its largest error, in ulps of the result type, stays within its bound in `unit.json`; a bound of 0.5 ulp requires every result to be correctly rounded. NaNs, infinities and signed zeros must match exactly. | `accuracy.c`, `pnpm accuracy`              |

## Unit by unit

Clause numbers follow ISO/IEC 9899:2024 (N3220 numbering). The letters refer to the checks above.

### stdbit — `<stdbit.h>` (7.18)

- **Only the listed names** (7.18.1): the header makes available `size_t`, `intN_t`, `uintN_t`, `int_leastN_t` and `uint_leastN_t`, and nothing else from `<stddef.h>` or `<stdint.h>` (no `NULL`, `INT8_MAX`…). D, A (sizes). _Fixed on 2026-12-07: the header used to include all of `<stddef.h>` and `<stdint.h>`._
- **Macros**: `__STDC_VERSION_STDBIT_H__` is `202311L`; `__STDC_ENDIAN_LITTLE__`, `__STDC_ENDIAN_BIG__` and `__STDC_ENDIAN_NATIVE__` are distinct and usable in `#if` (7.18.1, 7.18.2). B, C.
- **70 typed functions** (14 families × `uc us ui ul ull`, 7.18.3 to 7.18.16): exact types, including `bool` for `stdc_has_single_bit` and the argument type for `stdc_bit_floor`/`stdc_bit_ceil`. A. Results: every `unsigned char` and `unsigned short` value against a bit-by-bit reference, plus boundaries and 4096 samples for the wider types (B); 20 000 pseudo-random values and all boundaries per type, identical to glibc (C).
- **Type-generic functions**: accept the five standard unsigned types and `unsigned _BitInt(8/16/32/64)`, with the result type C23 gives (A, B, C); reject `bool`, signed types and other `_BitInt` widths (G); evaluate their argument exactly once (B).
- **Edge values**: `stdc_bit_floor(0)` is 0, `stdc_bit_ceil(0)` is 1, and `stdc_bit_ceil` returns 0 when the power of 2 does not fit in the type, as glibc and FreeBSD do. B, C.
- **Macro-safe**: parameters are unnamed in prototypes and reserved (`__value`, `__name`) in macros. E. _Fixed on 2026-12-07: the macros used `name` and `value`._

### memset_explicit — `<string.h>` (7.26.6.2)

- Exact type `void *memset_explicit(void *, int, size_t)`. A.
- Same bytes and return value as `memset` for 2 601 combinations of start, length and value. B.
- The store is never removed, even when the object is not read again, which is the function's purpose. H.
- No cross-check: glibc 2.39 does not have it.

### string-posix-names — `memccpy`, `strndup` in `<string.h>` (7.26.2)

- Declarations only; the definitions are the C library's (musl). Exact types, `restrict` included. A, plus a manual review (see [limits](#what-the-checks-cannot-prove)).
- `memccpy` stops after the first byte equal to `(unsigned char)c` (including `c` values above 255 and negative) and returns the next position, or a null pointer. `strndup` copies at most `n` bytes, always adds the terminator and reads no further than `n` bytes, even from an unterminated array. B, C.

### free_sized — `free_sized`, `free_aligned_sized` in `<stdlib.h>` (7.24.3)

- Exact types. A.
- The blocks are really released: 1 000 rounds of 1 MiB blocks from `malloc`, `calloc` and `realloc` run out of memory otherwise (a planted fault stopped at round 25), plus `aligned_alloc` blocks at alignments 1 to 65 536. A null pointer does nothing. B.
- No cross-check: glibc 2.39 does not have them.

### memalignment — `<stdlib.h>` (7.24.9)

- Exact type `size_t memalignment(const void *)`. A.
- Returns the largest power of 2 that divides the address, 0 for a null pointer: checked at every byte offset of an 8 192-byte buffer aligned to 4 096, on `aligned_alloc` blocks, and at least `alignof(max_align_t)` for `malloc`. B.
- No cross-check: glibc 2.39 does not have it.

### strfrom — `strfromd`, `strfromf`, `strfroml` in `<stdlib.h>` (7.24.1)

- Exact types, `restrict` included. A.
- Equivalent to `snprintf` with the same format, as C23 defines them: identical results for 8 conversions × 7 precisions × 6 buffer sizes × 36 values (B), and identical strings and return values to glibc for 22 formats, 6 buffer sizes (0 with a null pointer up to large enough), special values and 3 000 random bit patterns (C).
- `strfromf` converts its argument to `double` exactly, so the precision applies as for `double`. B, C.

### call_once — `call_once`, `once_flag`, `ONCE_FLAG_INIT` in `<stdlib.h>` (7.24, described in 7.28.2.1)

- Available from `<stdlib.h>` alone, and still compatible when `<threads.h>` is included too. A, D, F.
- `ONCE_FLAG_INIT` initializes static and automatic flags, arrays of flags and structure members. B.
- Each function runs exactly once per flag, with nested calls on other flags. B, C.

### time-posix-names — `gmtime_r`, `localtime_r`, `timegm` in `<time.h>` (7.29)

- Declarations only (musl's definitions). Exact types, `restrict` included. A, manual review.
- `gmtime_r` and `localtime_r` return their buffer; `timegm` inverts `gmtime_r` and normalizes out-of-range fields. Edge dates and 100 000 random times in ±10¹¹ seconds, identical to glibc in UTC. B, C.

### timespec_getres — `<time.h>` (7.29.2)

- Exact type. A.
- `TIME_UTC` is supported and returned; every other base from −1 000 to 1 000 returns 0, as for `timespec_get`; a null pointer is accepted; repeated calls agree. B, C (properties only, since resolutions differ between hosts).

### stdint-widths — `*_WIDTH` macros in `<stdint.h>` (7.22.2, 7.22.3)

- All 33 macros exist, are integer constant expressions usable in `#if`, equal the width of their type (checked against `sizeof` and the type's maximum) and meet the 7.22.3 minimums. B. Exact-width and minimum-width values equal glibc's, and the others keep the same relation to their types. C.

### strtol-binary — `0b` in the `strtol` and `wcstol` families (7.24.1.7, 7.8.2.3, 7.31.4.1.2)

- Replaces the 12 functions (J); exact types, `restrict` included (A). Only a subject sequence with a `0b` or `0B` prefix, in base 0 or 2, is read here; every other input goes to the C library unchanged (J: classic inputs in bases 0, 2, 8, 10, 16 and 36 through all 12 functions).
- Values, end pointer and `errno` at every limit of each type: the most negative value, the largest, one past each (`ERANGE`), a lone prefix (`"0b"` reads the 0 and stops at `b`), signs, leading white space, a null end pointer, and `errno` left alone on success. Narrow and wide functions agree. B.
- Identical to glibc on the cases of `test.c` and 10 000 random inputs made of signs, spaces, `0`, `1`, `b`, `B`, `x` and `2`, printed relative to each type's limits so that 32-bit and 64-bit `long` compare. C. glibc sets no `errno` where musl sets `EINVAL` for an input with no number, which C23 leaves to the implementation; the cross-check ignores that one difference.

### printf-c23 — `%b`, `%B`, `%wN`, `%wfN` in `printf` and `wprintf` (7.23.6.1, 7.31.2.1)

- Replaces the 14 functions (J); exact types (A). `_PRINTF_NAN_LEN_MAX` is 4, the length of `-nan`, the longest NaN this C library prints, and usable in `#if` (B).
- `%wN` and `%wfN` print exactly what the C library prints with `hh`, `h`, no modifier or `ll` for the same type: 552 960 formats (every flag combination, several widths and precisions, edge values, `*` and numbered arguments), `%wNn` stores in exactly its type. B.
- `%b` and `%B` agree with a digit-by-digit reference under 19 200 formats, `#` gives `0b`/`0B` for non-zero values only, and a precision turns the `0` flag off. B. Identical to glibc on every flag, width and precision combination for each conversion and edge value, through `snprintf` and `swprintf` (180 lines, each a digest of 1 120 formats). C.
- Every function: streams, `snprintf` truncated at every size, `swprintf` at every size around the length (−1 unless the output and its null fit), the `v` forms, conversions the C library formats mixed in, and invalid formats (`EINVAL`, nothing written). B.

### scanf-c23 — `%b`, `0b` for `%i`, `%wN`, `%wfN` in `scanf` and `wscanf` (7.23.6.2, 7.31.2.2)

- Replaces the 12 functions (J); exact types (A).
- `%wN` and `%wfN` with `d i o u x X` read exactly what the C library reads with the classic modifier on 46 inputs, with and without a field width, suppressed or not: same result, same stored bytes (between guard bytes), same `%n` count. 6 552 conversions. B.
- `%b` and `%i` read `0b` and `0B`, a prefix with no digit is a matching failure (as musl's `0x`), and the next conversion starts where the C23 one stopped, on strings and on streams. B. Identical to glibc on 3 000 random inputs of up to 19 conversions each through `sscanf` and `swscanf` (35 189 conversions); values outside a type's range are undefined in C23 and differ between the libraries, so they are only counted. C.
- Return values: `EOF` for an input failure before the first assignment, the count after a matching failure; `'*'`, numbered arguments, scansets longer than the engine's buffer and POSIX's `m` are passed to the C library. B.

### inttypes-binary — `PRIb`, `PRIB`, `SCNb` in `<inttypes.h>` (7.8.1)

- All 42 macros exist (D), and `-Wformat` accepts each one with exactly its type (B: the test builds with `-Werror`). Each `SCNb` macro writes exactly the bytes of its type, and the largest value of each type survives a round trip through `PRIb`, `PRIB` and `SCNb`. B. Same printing and reading as glibc for a value of each type's minimum width. C.
- `PRIB` is optional in C23; it is defined because `printf` supports `%B`.

### math-rounding — `roundeven`, `fromfp`, `ufromfp`, `fromfpx`, `ufromfpx`, `FP_INT_*` (7.12, 7.12.9.8 to 7.12.9.11)

- Exact types (A); the five `FP_INT_*` macros are distinct and usable in `#if`, with glibc's values.
- `roundeven` agrees with `rint`, which rounds to nearest even on this target, on 300 000 values per type, many of them ties, plus a table of ties, signed zeros, infinities and the largest non-integers. B.
- `fromfp` and `ufromfp` agree with `ceil`, `floor`, `trunc`, `round` and `roundeven` for every direction, and the range test is checked at every boundary of every width from 1 to the precision plus 2, then widths 0 (always a domain error, giving a NaN), 200 and `UINT_MAX`. C23's example `ufromfp(-3.0, FP_INT_UPWARD, UINT_WIDTH)` is a domain error. B. Identical to glibc on 20 105 lines of in-range results; glibc 2.39 still returns `intmax_t` (the pre-C23 type), so out-of-range cases, whose value it leaves unspecified, are only counted. C.

### math-minmax — the `fmaximum` and `fminimum` families (7.12.12.4 to 7.12.12.11, F.10.9.4, F.10.9.5)

- Exact types of the 24 functions (A). Every pair of −∞, −2, −1.5, −0, +0, 1.5, 2, +∞, a quiet and a signaling NaN, for each function and type, matches a reference built from each value's position in the order, which shares no code with the unit; a NaN result is always quiet. 200 000 random pairs agree with `fmax`, `fmin` and `fabs` where those are exact references. B. Identical to glibc on 20 100 lines. C.
- Direct calls of `fmaximum_numl` and `fminimum_numl` compile (they crash the pinned Clang without the unit's workaround). B.

### math-ieee-bits — `nextup`, `nextdown`, `llogb`, `canonicalize`, `FP_LLOGB0`, `FP_LLOGBNAN` and four classification macros (7.12, 7.12.3, 7.12.6.10, 7.12.11.5 to 7.12.11.7)

- Exact types (A). `FP_LLOGB0` and `FP_LLOGBNAN` are `LONG_MIN`, which 7.12 requires since `FP_ILOGB0` and `FP_ILOGBNAN` are `INT_MIN`.
- On 200 022 encodings per type (every class, both signs, random bits), each result is compared with the encoding read bit by bit: the four macros against the class, `nextup` and `nextdown` against the neighbouring encoding (bits ± 1), `llogb` against `ilogb` and its three special values, and `canonicalize` copies exactly and quiets signaling NaNs. Each macro evaluates its argument once. B. Identical to glibc on 39 831 lines (encodings printed in hexadecimal, since C libraries print subnormals differently with `%a`). C.

### float-snan — `FLT_SNAN`, `DBL_SNAN`, `LDBL_SNAN`, `*_IS_IEC_60559` (5.2.5.3.3)

- The `*_IS_IEC_60559` macros are 1 and usable in `#if`, and the types have the binary32, binary64 and binary128 precision and exponent range. The signaling NaN macros have their types and initialize static, automatic and `constexpr` objects with a signaling NaN, also behind unary `+` and `-`. B.
- No cross-check: on the CI runner these macros come from Clang 18's `<float.h>`, which lacks them.

### math-narrowing — `fadd`, `fsub`, `fmul`, `fdiv`, `ffma`, `fsqrt` and their `l` and `dl` forms (7.12.14, F.10.11)

- Exact types of the 18 functions (A). `FP_FAST_FADD` and the other `FP_FAST_*` macros of 7.12 are not defined, since these functions are slower than the operation in the wider type.
- Each result is the exact result rounded once to the narrower type, as F.10.11 requires, never rounded first to the argument type and then again. The unit computes in the argument type, rounded to odd (Boldo and Melquiond, 2008), using the exact rounding error of the operation, then converts once. B: 200 000 random cases each for `fadd`, `fmul`, `fdiv`, `ffma` and `fsqrt` against an exact `long double` reference; cases where rounding twice gives a different result, checked against glibc first (`fadd(1, 0x1p-24 + 0x1p-60)`, a `fdiv` whose quotient lies 2⁻⁵⁴ above a `float` tie…), for every function; signed zeros of exact and underflowing results; the overflow and underflow thresholds; infinities and NaNs. Each function is also called through a pointer.
- C: identical to glibc on 8 289 lines in C23 and C2y (special values, random pairs, and 4 000 cases next to a tie of the narrower type, with every sign), with `long double` arguments that x87 and binary128 both represent exactly. K: 114 216 cases (6 016 to 7 032 per function: edge values, random arguments, and arguments next to a tie or a power of 2), every result correctly rounded.
- The cross-check found that the C library's `fma` returns +0 for `fma(-0x1p-600, 0x1p-600, +0.0)`, where the result must be −0 (see the README's known limits). The unit no longer relies on it there, and B and C cover those cases.

### math-pi — `sinpi`, `cospi`, `tanpi`, `asinpi`, `acospi`, `atanpi`, `atan2pi` (7.12.4.8 to 7.12.4.14, F.10.1.8 to F.10.1.14)

- Exact types of the 21 functions (A).
- B, for each type: every special value of F.10.1.8 to F.10.1.14 (signed zeros; `sinpi(±n)` is ±0, `cospi(n + ½)` is +0, and `tanpi` is ±0 at integers and ±∞ at half-integers with the signs the standard gives for even and odd n, also for arguments so large that every value of the type is an integer; NaNs for infinities and outside [−1, 1]; the eleven rules of `atan2pi`); the other exact results, `asinpi(±1)`, `acospi(−1)`, `acospi(0)`, `atanpi(±1)` and `atan2pi(±y, ±y)`; values known in closed form (±√½ at the quarter turns, also after a large multiple of 2, and 1/6, 1/3, 2/3 for the arc functions of ±½); symmetries and periods, bit for bit, on 4 000 random arguments per type, with the ranges of the results; monotonicity where the method switches from the sine series to the cosine series; and 4 000 tiny arguments per type, down to the smallest subnormal and next to the smallest normal value, against πx and x/π computed separately in `long double`. Each function is called through a pointer.
- K: 50 796 cases (2 316 to 2 436 per function): special values, random arguments over the whole range, tiny and subnormal arguments, arguments next to the multiples of ½ and next to ±1, and `atan2pi` with |y| close to |x| or far from it. Every `float` and `double` result, and every `sinpil`, `cospil` and `tanpil` result, is correctly rounded (bound 0.501 ulp). `asinpil`, `acospil`, `atanpil` and `atan2pil` stay within 1.34 ulps (bound 2): they keep the error of the C library's `asinl`, `acosl`, `atanl` and `atan2l`. A larger run with another seed, 945 756 cases, found one result that is not correctly rounded, `cospi(-0x1.99eda23e3611ep-3)`, with an error of 0.50004 ulp (the exact value lies within 2⁻¹⁴ ulp of a midpoint, which the method allows), and the `long double` arc functions within 1.75 ulps.
- No C: glibc 2.39 on the CI runner does not have these functions (glibc 2.41 added them).
- The first accuracy run found a result rounded twice: `sinpi(0x1.b78eea68fa92p-1025)`, 0.753 ulp. Rounding to odd before scaling down keeps only one extra bit for results just below the smallest normal value, where two are needed. The unit now corrects that rounding exactly (`scale` in `src/pair.h`), and B and K test that edge.

### math-exp-log-pow — `exp2m1`, `exp10m1`, `log2p1`, `log10p1`, `logp1`, `exp10`, `compoundn`, `pown`, `powr`, `rootn` and `rsqrt` (7.12.6.2, 7.12.6.3, 7.12.6.5, 7.12.6.13, 7.12.6.14, 7.12.6.16, 7.12.7.2, 7.12.7.6 to 7.12.7.9, F.10.3, F.10.4)

- Exact types of the 33 functions (A), with the `long long int` exponents of `compoundn`, `pown` and `rootn`. `exp10` existed before C23 as a C library extension, up to 3.6 ulps off; the unit replaces it (J). C23 and C2y programs call the unit's `exp10`, C17 programs keep the C library's, and a program that only uses the results the C library already had right (10ⁿ for |n| < 16, from its table, and the special values) prints the same with and without the overlay (`same-exp10.c`).
- B, for each type: every special value of F.10.3.2, F.10.3.3, F.10.3.5, F.10.3.13, F.10.3.14 and F.10.3.16 (signed zeros, infinities, −1 and below for the logarithms, NaN); exact results against integers converted with one rounding, 2ⁿ − 1 for every n from −(p + 3) to 127 (p the precision of the type), 10ⁿ for n from 0 to 55 and 10ⁿ − 1 for n from 1 to 38, some of them halfway between two values of the type (2⁵⁴ − 1, 10¹⁶ − 1 and 10²³ for `double`, 2²⁵ − 1 for `float`, 2¹¹⁴ − 1 and 10⁴⁹ for `long double`), where only an exact computation rounds right; `log2p1(2ⁿ − 1) = n` and `log2p1(2⁻ⁿ − 1) = −n` for n up to p, and `log10p1(10ⁿ − 1) = n` wherever 10ⁿ − 1 is exact; the overflow and underflow thresholds, and where `exp2m1` and `exp10m1` round to −1; monotonicity on 400 arguments per function, also across the steps of the kernels' tables; and `logp1` equal to `log1p` bit for bit on 4 000 random arguments for `float` and `double`. Each function is called through a pointer.
- K: 51 252 cases (2 762 to 3 274 per function): special values, integers, random arguments over the whole range, tiny and subnormal arguments, arguments next to the thresholds and to −1, arguments for which the kernels' reduced arguments are largest (where the series that follow the tables count most), and every entry of the tables. Every result of the 15 functions the unit computes is correctly rounded (bound 0.501 ulp). `logp1` and `logp1f` are the C library's `log1p` and `log1pf`, within 0.63 ulp (bound 1). A run about 15 times larger with another seed, 764 772 cases, found every result correctly rounded too, and `logp1f` within 0.75 ulp.
- Every `float` argument: `exp2m1f`, `exp10m1f`, `exp10f`, `log2p1f` and `log10p1f` were checked on all 2³² arguments but the NaNs, 4 278 190 082 each, against glibc's x87 `long double` functions, and against MPFR where those were within 2⁻⁴⁸ of halfway between two floats, zero or NaN: every result is correctly rounded (`exp2m1f` ran before its separate path for integers was removed, see the fault injection below; `exp2m1` and `exp2m1f` were checked again at every integer from −1 100 to 1 100 afterwards). This check runs natively, on x86-64, from the unit's own sources built with `-mlong-double-128`, so that the constants the compiler derives from the tables are the same binary128 values as on WebAssembly (a first build with x87 constants gave a different `log10p1f(0x1.34f8p-12)`), and on every 64th float the native build and the WebAssembly overlay give the same results. It takes about 40 minutes on four cores, so CI does not run it; its program is kept with the task's evidence.
- No C: glibc 2.39 on the CI runner has `exp10` but not the other five functions (glibc 2.40 added them), and its `exp10` is not correctly rounded (2 145 of 2 million random results differ from MPFR's), so K's MPFR is the second library.
- Found while developing: `exp10m1l(49)` came out rounded the wrong way, since 10⁴⁹ − 1 lies only 2⁻¹⁶³ (relative) below 10⁴⁹, which is halfway between two `long double` values, closer than the kernel's error can resolve. `exp10m1` now subtracts 2⁻ⁿ from the exact 5ⁿ for integers n up to 55 (27 for `double`), and B checks it. `exp2m1(1024)` returned a NaN (∞ − ∞ in a pair sum) until the kernel checked for overflow first.

The power functions `compoundn`, `pown`, `powr`, `rootn` and `rsqrt` share the unit's kernels (the method and its error analysis are in `src/power.h`):

- B, for each type: every special value of F.10.4.2 and F.10.4.6 to F.10.4.9, with the exponents 0, ±1, ±2, ±3, `LLONG_MAX`, `LLONG_MIN` and `LLONG_MAX − 1` (an exponent of 0 gives 1 for `pown` even for a NaN and for `compoundn` down to −1, and a NaN for `rootn`; `powr` gives 1 for y = 0 only for a finite x > 0, and a NaN for `powr(1, NaN)` and `powr(NaN, 0)`, unlike `pow`; `powr` takes the base first); exact results mⁿ for every odd m from 3 to 63 and every n while mⁿ < 2¹²⁷, against the integer converted with one rounding, through `pown`, `compoundn` (of m − 1), `powr` (of m, m² and m⁴) and `rootn` (of mⁿ when it is exact), 20 of them halfway between two values of their type (4 `float`, 9 `double`, 7 `long double`), and a subnormal halfway result; `rsqrt` of every power of 4; overflow and underflow of 2ⁿ; bases a few ulps from a power of 2, whose powers lie within about 2⁻²ᵖ of halfway, such as `compoundn(1 − 2⁻⁵³, −2)`, `pownl(1 − 2⁻¹¹³, −5)` and `rootnl(2¹⁶³⁷⁴ (1 + 9 × 2⁻¹¹²), 6)`, also with |t| near the end of the range (the result is 2ᵗ); monotonicity in x and, for `powr`, in y; agreement between `pown` and `powr`, `rootn(x, 2ᵏ)` and `powr(x, 2⁻ᵏ)`, `compoundn(x − 1, n)` and `pown(x, n)`; `rsqrt` and `rsqrtf` against 1/`sqrtl` rounded once; and results that searches found hard, below. Each function is called through a pointer.
- K: 39 420 cases (2 840 to 3 440 per function, 620 for `rsqrt`): every pair of special arguments, random arguments whose results spread over the whole range, bases next to 1 with exponents so large that |t| reaches the end of the range, where the error of the logarithm counts most, exact and halfway results (also subnormal ones), perfect powers for `rootn` and `powr`, bases next to a power of 2, and `powr` results next to 1 for bases next to 2^(j/4096). Every result is correctly rounded (bound 0.501 ulp).
- Measured with MPFR outside CI (the programs are kept with the task's evidence): before its last rounding, a `long double` result is within 2⁻¹⁵³·⁹ (|t| + 1), relative, of the exact one (2⁻¹⁴⁰·⁴ at most, near |t| = 16 384) over 140 000 results, so it can be rounded the wrong way only within about 2⁻²⁷ ulp of halfway, and no such case is known. The `double` computation stays within 0.0573 of the error bound that Ziv's test uses, over 2.4 million results, and falls back to `long double` for about |t| × 2⁻²²·⁵ of the results; a native search of 44 million arguments found two that only the fallback rounds right (`compoundn(0x1.e5b5ead2cp-13, -1796417)` and one more, in B).
- No C: glibc 2.39 on the CI runner does not have these functions (glibc 2.42 added them). K's reference, MPFR 4.2.1, gets two things wrong here, so `scripts/mpfr-reference.c` computes these two functions from other MPFR functions: `mpfr_powr(1, NaN)` returns 1, where C23 requires a NaN (F.10 paragraph 14; F.10.4.7 gives 1 only for a finite y), and `mpfr_compound_si` rounds (2 − 2⁻²⁴)⁻² to 24 bits and (2 − 2⁻⁵³)⁻² to 53 bits the wrong way, to ¼ instead of ¼ + 2⁻²⁵ and ¼ + 2⁻⁵⁴. Neither has been reported upstream yet.
- Found while developing: `powrl` returned a NaN for |y| near the top of the range (the product y log₂(x) overflowed inside a pair), and now returns 0 or ∞ beyond 2¹²⁹ as for an infinite y; `powrl(1 − 2⁻¹¹³, −1)` and `compoundnl(1 − 2⁻¹¹³, −2)` were rounded the wrong way until the last addition kept a sticky bit (rounding its low part to odd) and y = ±1, 2, ±½ became exact operations. t is kept as an exact part and a small one because a single pair loses the bits that decide results next to a power of 2 near the top of the range, such as `rootnl(2¹⁶³⁷⁴ (1 + 9 × 2⁻¹¹²), 6)` (the fault table shows the single pair failing it).
- Found while writing this record: for 2⁻¹³ ≤ |t| < 2⁻¹¹, the reduction's first difference, A − n/4096, could need one more bit than the type has, which the error analysis had not counted. `double` results were then up to 2⁻⁶⁶·⁵ off, far beyond the bound that Ziv's test trusts, and `long double` ones 2⁻¹²⁶·⁵: a search found `powr(0x1.ffccd649303abp-1, 0x1.ece855302219dp-3)` and three more rounded the wrong way. The difference is now exact (a pair), B checks those four results, and K has `powr` results next to 1 for bases next to 2^(j/4096).

### math-iseqsig — `iseqsig` (7.12.17.7, F.10.14.2)

- `iseqsig` is a macro, and its result has type `int` for each of the nine pairs of real floating types (A).
- B: every pair of 19 values of each type (signed zeros, the smallest and largest subnormals, the smallest normal value, 0.1, 0.5, 1 and its successor, −1, the largest values of both signs, `FLT_MAX` and `FLT_TRUE_MIN`, infinities, quiet NaNs of both signs and a signaling NaN), in all nine pairs of types, and 99 999 random pairs for each pair of types (two random values, a value and the same converted to the other type, and a value converted there and back), 903 240 comparisons in all, against a reference that reads the classes and encodings instead of using `==`. Each argument is evaluated once, also when it is a NaN, and a NaN leaves `errno` alone, since `math_errhandling` here is `MATH_ERREXCEPT` only. The macro sets off none of `-Wfloat-equal`, `-Wdouble-promotion` and `-Wconversion`, which a program may turn on: the program asked for that comparison. G: an integer or a complex argument does not compile; C23 leaves both undefined (7.12.17, footnote 287).
- C: identical to glibc on 1 044 lines in C23 and C2y (the special values and 6 144 random pairs for each pair of types, with `long double` values that x87 and binary128 both hold exactly). `errno` is not compared: glibc's `math_errhandling` has `MATH_ERRNO`, so it sets `errno` to `EDOM` for a NaN. glibc also accepts an integer argument, converting it as `<tgmath.h>` would, where this unit rejects it, as the classification macros of `math-ieee-bits` do.
- Found while developing: the first version compared with `==` in the macro itself, so `-Wfloat-equal` flagged every `iseqsig` with two different arguments, pointing into the overlay's header. The comparison now sits in an inline function for each type, chosen with `_Generic`, and B builds a call in every pair of types with those warnings as errors.

### tgmath-c23 — the type-generic macros of `<tgmath.h>` for the new `<math.h>` functions (7.27)

- A: for each of the 46 macros, the type of its result for `float`, `double`, `long double` and integer arguments (`int`, `bool`, `char`, `unsigned long long` and `_BitInt(40)`, which all count as `double`), and, with two generic parameters, for every pair of `float`, `double`, `long double`, `int` and `short`: the usual arithmetic conversions decide, so `fmaximum(1, 2.0f)` is a `double`. The 12 macros of the functions that round to a narrower type return `float` or `double` whatever their arguments. `(sinpi)(x)`, in parentheses, is the `double` function.
- B: 160 calls give the value of the function they select, called directly, in each argument type, with arguments that tell the functions of a family apart (a NaN for the `_num` forms). Selections that the result type cannot show: `fadd(1.0L, 2⁻²⁴ + 2⁻⁸⁰)` is 1 + 2⁻²³, rounded once by `faddl`, where `double` arguments give 1, and likewise for the other `f` macros; the `d` macros always call the `l` function, so `dadd(1.0L, 2⁻⁵³ + 2⁻¹¹⁰)` is 1 + 2⁻⁵²; `llogb(0x1p16000L)` is 16 000. Each argument is evaluated once, and calls in mixed types build with `-Wconversion`, `-Wdouble-promotion` and `-Wfloat-conversion` as errors. G: a complex argument does not compile, with one or two generic parameters and for a narrowing macro (C23 leaves it undefined, 7.27 paragraphs 9 and 11). H: `fromfpx` and `ufromfpx` call the `x` functions, which differ from `fromfp` and `ufromfp` only in the "inexact" exception that WebAssembly does not have.
- No C: natively, Clang compiles with its own `<tgmath.h>`, which has none of these macros (glibc's has some, for GCC only). A one-off comparison with GCC 13 and glibc 2.39's `<tgmath.h>`, which uses `__builtin_tgmath`, on the 29 macros glibc 2.39 has, printed the same 53 lines (types and values of the results; `fromfp` and its relatives by value only, since glibc 2.39 still returns `intmax_t`). Its program is kept with the task's evidence.
- Found while developing: the first version passed integer arguments to the functions unconverted, so `-Wconversion` warned about `sinpi(n)` for a `long long` n, where Clang's own C17 macros, such as `sin(n)`, stay silent. The macros now convert each argument explicitly to the type it counts as, as Clang's do.

### tgmath-conj-real — `conj` of a real argument in `<tgmath.h>` (7.27, 7.3.9.4)

- A: `conj` of a `float`, `double`, `long double` or integer argument has the complex type of the argument's real type, an integer counting as `double`, as for a complex argument.
- B: for 13 values in each real type (signed zeros, ±1.5, subnormals, `FLT_MAX`, infinities and NaNs of both signs), `conj(x)` gives bit for bit what `conjf`, `conj` or `conjl` gives: the argument as the real part and −0 as the imaginary part, which Clang's own `<tgmath.h>` gives as +0. Integer and `bool` arguments give what `conj` gives for the same value as a `double`, and complex arguments still give what the function gives: 239 calls in all. Each argument is evaluated once, and the calls build with `-Wconversion`, `-Wdouble-promotion` and `-Wfloat-conversion` as errors. J: `same-complex-arguments.c` prints the same 81 lines with and without the overlay (`conj`, `sin`, `fabs` and `creal` of complex arguments with special parts).
- No C: natively, Clang compiles with its own `<tgmath.h>`, which has the same fault. GCC 13 with glibc 2.39's `<tgmath.h>` gives −0, as this unit does (a one-off check, kept with the task's evidence).
- Found while developing: before anything in Clang's `<tgmath.h>` was changed, each of the 60 type-generic macros it had before C23 was compared with the function C23 says it calls, for every standard argument type, on special and ordinary values (12 639 calls, bit for bit; the program is kept with the task's evidence). `conj` of a real argument is the only difference. llvm-project fixed it after Clang 22 (`main`, checked 2026-12-13).

### tgmath-bit-precise — bit-precise integer arguments for the type-generic macros of C17 (7.27, 6.2.5)

- A: for each of the 60 macros that `<tgmath.h>` had before C23, an argument of bit-precise type, from `_BitInt(2)` and `unsigned _BitInt(1)` to `unsigned _BitInt(128)`, the widest this target has, gives the result type of the `double` function, as an integer type must (7.27 paragraph 7). With two or three generic parameters it combines with the others by the usual arithmetic conversions: `pow(b, 1.0f)` is a `double`, `pow(b, 1.0L)` a `long double`, and `pow(b, z)` for a `_Complex float` z calls `cpow`.
- B: 310 calls with arguments of six bit-precise types, signed and unsigned, give bit for bit what the same value converted to `double` gives; each argument is evaluated once, and calls in mixed types build with `-Wconversion`, `-Wdouble-promotion` and `-Wfloat-conversion` as errors. G: a pointer argument is still rejected, with the message of Clang's own `<tgmath.h>`. J: `same-standard-types.c` prints the same 592 lines with and without the overlay: for every other argument type (the standard floating, complex and integer types, `bool`, `char`, an enumeration with a fixed underlying type, and Clang's `__fp16`), each macro still selects the function Clang selects. It leaves out `conj` with a real argument, which `tgmath-conj-real` changes.
- No C: natively, Clang's `<tgmath.h>` has the same gap, and GCC 13 has no bit-precise types.
- Found while developing: Clang's `<tgmath.h>` chooses the type for these macros with an overloaded function, `__tg_promote`, which has no overload for the bit-precise types, so `sin(b)` failed with "call to '__tg_promote' is ambiguous" (llvm-project `main` is the same on 2026-12-13). The unit hands `__tg_promote` an `int` for a bit-precise argument only, rather than replacing its selection with a `_Generic` one, which would also have changed other types, such as `__fp16` from `float` to `double`. Also, the C library's `CMPLX`, `CMPLXF` and `CMPLXL` do not compile with `-pedantic-errors`, in C11 and later: musl defines them, for Clang, with a complex initializer that Clang reports as an extension (`-Wcomplex-component-init`). The test writes its complex values with `I` instead.

### math-version — `__STDC_VERSION_MATH_H__` (7.12 paragraph 2)

- A: the macro can be tested in `#if` and equals `202311L`. B: it expands to exactly the token `202311L`, as C23 says. The test also checks what the macro announces: all 294 functions of 7.12 are declared and link (a pointer to each, through the generic function pointer type), the 39 macros are defined, `float_t` and `double_t` are `float` and `double`, as `FLT_EVAL_METHOD` 0 requires, and the `FP_CONTRACT` pragma is accepted. It leaves out what C23 makes optional: the decimal and `_FloatN` functions, Annex F's `totalorder`, `totalordermag`, `getpayload`, `setpayload` and `setpayloadsig`, and the `FP_FAST_*` macros.
- `pnpm check` refuses a unit that defines a header's `__STDC_VERSION_*_H__` macro while an item of that header in the inventory is neither provided nor optional (step 4; `pnpm test` checks the same from the recorded statuses).
- No C: glibc 2.39 does not define `__STDC_VERSION_MATH_H__`.
- Not changed, and older than C23: `math_errhandling` is `MATH_ERREXCEPT`, but `<fenv.h>` cannot define `FE_DIVBYZERO`, `FE_INVALID` and `FE_OVERFLOW`, which 7.12 paragraph 20 then requires, since WebAssembly has no floating-point exceptions ([known limits](README.md#known-limits)).

### tgmath-version — `__STDC_VERSION_TGMATH_H__` (7.27 paragraph 2)

- A, B: the same for `__STDC_VERSION_TGMATH_H__`. The test also checks that `<tgmath.h>` includes `<math.h>` and `<complex.h>` and defines all 106 type-generic macros of 7.27 paragraphs 8 to 11: 17 for real and complex functions, 72 for real functions only, 5 for complex functions only and 12 for the narrowing functions. What each one does is tested by `tgmath-c23`, `tgmath-conj-real` and `tgmath-bit-precise`, and, for the 60 that Clang's header already had, by the comparison described under `tgmath-conj-real`.
- No C: glibc 2.39 does not define `__STDC_VERSION_TGMATH_H__`, and natively Clang compiles with its own `<tgmath.h>`, which does not either.

## Fault injection

To check that the checks catch real mistakes, each fault below was planted in a clean tree, the relevant checks were run, and the file was restored (2026-12-07).

| Fault planted                                                        | Caught by                              |
| -------------------------------------------------------------------- | -------------------------------------- |
| `stdc_bit_ceil(0)` returns 0                                         | B (`FAIL stdc_bit_ceil_uc(0)`…), C     |
| `stdc_*` type-generic forms drop `unsigned _BitInt(64)`              | B, C (compile errors)                  |
| `<stdbit.h>` includes all of `<stdint.h>`                            | D (`declares names C23 does not list`) |
| `memset_explicit` declared `__attribute__((pure))`, so it can vanish | H, B (`-Wunused-value`)                |
| `timegm` takes `const struct tm *`                                   | A                                      |
| extra macro `ONCE_FLAG_DONE` in `<stdlib.h>`                         | D, E                                   |
| `INT_FAST16_WIDTH` is 32                                             | A, B, C                                |
| `memalignment` off by one at some addresses                          | B                                      |
| `free_sized` does not free                                           | B (`allocation failed in round 25`)    |
| `timespec_getres` accepts any non-zero base                          | B, C                                   |
| `strfromd` accepts a field width                                     | B                                      |
| `strfromf` ignores the precision                                     | B (1 260 differences), C               |
| `call_once` runs the function on every call                          | B, C                                   |
| `memccpy` declared without `restrict`                                | **not caught**, see below              |

The REL-01b units, planted the same way on 2026-12-09 (B and C are each unit's `test.c` and `crosscheck.c`):

| Fault planted                                                              | Caught by                                           |
| -------------------------------------------------------------------------- | --------------------------------------------------- |
| `strtol` family ignores the `0B` prefix                                    | B, C (1 486 of 10 046 lines)                        |
| `strtol` reports the most negative binary value as overflow                | B, C                                                |
| `%#B` prints `0b`                                                          | B (4 320 failures), C                               |
| a precision no longer turns the `0` flag off                               | B (42 792 failures), C                              |
| `swprintf` succeeds when the output fills the buffer with no room for null | B, after a test was added (the first run missed it) |
| `snprintf` not redirected (asm label removed)                              | J (`pnpm test`), B, C                               |
| `%i` no longer reads `0b`                                                  | B, C (1 107 of 3 000 lines)                         |
| `%w16d` stores 4 bytes                                                     | B (890 failures), C                                 |
| `"0b"` with no digit read as 0 by `%b`                                     | B, C                                                |
| `SCNb16` is `"b"`                                                          | B, C (`-Wformat` error)                             |
| `PRIB64` lacks the 64-bit modifier                                         | B, C (`-Wformat` error)                             |

A twelfth fault, `vswprintf` returning the count after a failed write, turned out to change nothing: the formatting engine already returns −1 for a failed write.

The REL-01c part 1 units, planted the same way on 2026-12-09:

| Fault planted                                                 | Caught by                        |
| ------------------------------------------------------------- | -------------------------------- |
| `roundeven` rounds ties away from zero                        | B (168 647 failures), C          |
| `fromfp` accepts 2^(width−1)                                  | B (5 718 failures)               |
| `fromfp` accepts width 0                                      | B                                |
| `ufromfp` accepts −1                                          | B (113 287 failures)             |
| `fmaximum` does not order −0 below +0                         | B, C                             |
| the `_num` forms return a NaN when only one argument is a NaN | B, C                             |
| `fmaximum_mag` returns x for equal magnitudes                 | B, C                             |
| `nextup` stops at the largest finite value                    | B, C                             |
| `canonicalize` keeps a signaling NaN                          | B, C                             |
| `issubnormal` misses positive subnormals                      | B, C                             |
| `iscanonical` evaluates its argument twice                    | B                                |
| `FP_LLOGBNAN` is `LONG_MAX`                                   | A (`#error`), C                  |
| `LDBL_SNAN` is a quiet NaN                                    | B                                |
| `llogb(±∞)` falls through to `ilogb`                          | **not caught**: same result here |

The last one cannot be observed on this target: `ilogb(∞)` is `INT_MAX`, and `long` is as wide as `int`, so `LONG_MAX` is the same value. The cross-check runs on a 64-bit native target but compares only the target-independent spelling `LONG_MAX`, and glibc's own `llogb` gives it.

The REL-01c part 2 units, planted the same way on 2026-12-09 (K is `pnpm accuracy`). The first run missed three faults in some checks; the tests named below were added, and the table shows the second run.

| Fault planted                                                                 | Caught by                                              |
| ----------------------------------------------------------------------------- | ------------------------------------------------------ |
| `math-narrowing`: the round-to-odd step removed, so results are rounded twice | B (15 failures), C (1 896 of 8 289 lines), K           |
| `math-narrowing`: the round-to-odd step moves away from the exact value       | B, C, K                                                |
| `fmul` ignores the rounding error of the product                              | B, K (1 294 of 6 256 results)                          |
| `fdiv` takes the remainder's sign without the divisor's                       | B, after the ties were added with every sign; K        |
| `fsqrt` reads the remainder with the wrong sign                               | B; K, after neighbours of exact squares were added     |
| `ffma` uses the C library's `fma` when the product underflows                 | B, C; K, after products far below the range were added |
| `ffma` without the rule for an infinite addend                                | B, C, K                                                |
| `daddl` declared to return `float`                                            | the overlay build (the definition conflicts with it)   |
| `ffma` drops the last of its three error terms                                | **not caught**, see below                              |

The last one may not be observable: that term decides the rounding only when the larger parts of the result add up exactly, and no case among 20 million built for it near ties changed the result when it was removed. The code keeps it, since the argument that the result is correctly rounded counts it.

The `math-pi` unit, planted the same way on 2026-12-09 (it has no C):

| Fault planted                                                 | Caught by                        |
| ------------------------------------------------------------- | -------------------------------- |
| the quadrant taken modulo 2 instead of 4                      | B (465 failures), K              |
| `cospi(n + ½)` returns −0 when n mod 4 is 3                   | B, K                             |
| `sinpi(−n)` returns +0                                        | B (230 failures), K              |
| `tanpi(n + ½)` returns +∞ for odd n                           | B, K                             |
| the sine series divides t⁵ by 4! instead of 5!                | B, K                             |
| a coefficient of the cosine series with the wrong sign        | B, K                             |
| π held in one part instead of two                             | B (1 929 failures), K (0.83 ulp) |
| `sinpi` without its scaled path for tiny arguments            | B, K (1.005 ulps)                |
| subnormal results rounded from the high part alone            | B (200 failures), K (0.59 ulp)   |
| `asinpil` without its scaled path for tiny arguments          | B; K, but within its 2-ulp bound |
| `atan2pi(±0, x < 0)` returns ±0                               | B, K                             |
| `atan2pi(y, −y)` returns ¼ instead of ¾                       | B, K                             |
| the scaled path of `atan2pi` off by one in the exponent       | B (11 065 failures), K           |
| `sinpif` rounds the `double` pair to nearest, then to `float` | **not caught**, see below        |
| 1/π held in one part instead of two                           | **not caught**, see below        |

The last two change results too rarely to be seen. Rounding twice changes a `float` result only when the `double` value falls exactly on a midpoint between two floats, about once in 2²⁹ arguments. A one-part 1/π is off by 2⁻¹¹³, far below the precision of a `float` or `double` result, and it leaves the `long double` arc functions within their 2-ulp bound. The code keeps both, since the argument that the results are correctly rounded counts on them.

The `math-exp-log-pow` unit's exponentials and logarithms, planted the same way on 2026-12-10 (it has no C). The first run missed one fault that K can see; the arguments for which the kernels' reduced arguments are largest were added to K, and the table shows the second run for it.

| Fault planted                                                          | Caught by                                            |
| ---------------------------------------------------------------------- | ---------------------------------------------------- |
| an entry of the 2^(i/64) table with one wrong hex digit, the 20th      | B, K (4.3 × 10⁹ ulps for `exp10l`)                   |
| an entry of the 2^(j/4096) table with the sign of its low part flipped | K (1 247 ulps)                                       |
| `exp10` takes its exact path only up to 10²²                           | B                                                    |
| `exp10m1` subtracts 1 from 5ⁿ instead of 2⁻ⁿ                           | B (70 failures), K                                   |
| the logarithm series with 1/6 for 1/5 (`double`)                       | K, after the arguments above were added (0.5023 ulp) |
| the `long double` exponential series stops at z⁶/6! instead of z⁹/9!   | K                                                    |
| no scaled path for tiny arguments                                      | K (1.24 ulps)                                        |
| subnormal results rounded from the high part alone                     | K (0.64 ulp)                                         |
| `exp2m1` rounds to −1 from 2^−(p−3) instead of 2^−(p+3)                | K                                                    |
| `log2p1(−1)` computed instead of returning −∞                          | B, K                                                 |
| `exp2m1(−0)` returns +0                                                | B, K                                                 |
| `exp10` overflows from 10^307.6 instead of 10^308.25                   | B, K                                                 |
| `logp1l` calls the C library's `log1pl`                                | B, K                                                 |
| the table index skips the second table when j is 1 instead of 0        | K                                                    |
| the logarithm adds n/4095 instead of n/4096                            | B (56 failures), K                                   |
| `log10p1` multiplies by log₁₀(e) instead of log₁₀(2)                   | B, K                                                 |
| the `double` exponential series stops at z⁵/5! instead of z⁶/6!        | **not caught**, see below                            |
| the logarithm series drops the x.hi × x.lo part of x²/2                | **not caught**, see below                            |

The last two change results too rarely to be seen: the dropped terms are below 2⁻⁹⁰ of the result for the exponential series and 2⁻⁶⁶ for the logarithm series, so they can change a `double` result only within 2⁻³⁷ or 2⁻¹³ ulp of halfway between two doubles. The code keeps both, since the error bounds in `src/kernel.h` count them. A nineteenth fault, `exp2m1` without its separate exact path for integers, changed no result at all: for an integer argument the kernel's reduced argument is 0 and 2^x − 1 comes out exactly, so the path was redundant and has been removed.

The `math-exp-log-pow` unit's power functions, planted the same way on 2026-12-10 (it has no C). "K's count" means that `pnpm accuracy` still passes, within the 0.501-ulp bound, but reports results that are not correctly rounded. The first run, of 19 faults, missed five. B then gained the results that need the fallback and the comparison of `rsqrt` with 1/`sqrtl`, three faults were added for the code and tests written since, and the table shows the last run for each.

| Fault planted                                                                     | Caught by                                                             |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| the last addition rounds its low part to nearest, not to odd                      | B (2 failures); K's count: 13 `long double` results                   |
| no fallback: results taken from the `double` computation whatever Ziv's test says | B (7 failures); K's count: 351 results                                |
| the `double` computation's error bound is 0, so Ziv's test always passes          | B (5 failures), after the results that need the fallback were added   |
| no exact path for representable and halfway results                               | B (89 failures); K's count: 23 to 46 results per function             |
| `pown` of a negative x is negative whatever the parity of n                       | B (1 246 failures), K                                                 |
| `rootn` of a negative x and an even n is not a NaN                                | B (24 failures), K                                                    |
| `powr` of a negative x computed from \|x\|                                        | B (207 failures), K                                                   |
| `compoundn`'s domain ends at −2 instead of −1                                     | B (6 failures), K                                                     |
| no guard for the largest \|y\| in `powr`                                          | B (18 failures), K                                                    |
| an integer exponent converted to the type in one part                             | K (369 ulps)                                                          |
| `rsqrt` without its Newton step                                                   | B (84 failures), after `rsqrt` was compared with 1/`sqrtl`; K (1 ulp) |
| the low parts of t dropped from the reduced argument                              | B (712 failures), K                                                   |
| overflow from 2^(`MAX_EXP` − 1) instead of 2^(`MAX_EXP` + 1)                      | B (2 failures), K                                                     |
| underflow to 0 from 2^(`MIN_EXP` − p + 1) instead of 2^(`MIN_EXP` − p − 3)        | B (8 failures), K                                                     |
| `compoundn` rounds 1 + x to the type instead of keeping a pair                    | B (2 failures), K                                                     |
| `powr`'s exact path without square roots, for every type                          | B (25 failures); K's count: 20 to 25 results per type                 |
| `rootn`'s t as one pair, (1/n) log₂\|x\|, without the exact part                  | B (2 failures, `rootnl` near the top of the range)                    |
| A − n/4096 rounded to the type (the code before the fix above)                    | B (4 failures), after the results found by the search were added      |
| `powr`'s exact path without square roots, for `double` and `float` only           | **not caught**: cannot be observed, see below                         |
| the `long double` logarithm's x³/3 with 1/3 in one part                           | **not caught** by a failing check; K's count: one `pownl` result      |
| `rootn`'s A = y0/n computed as y0 × (1/n)                                         | **not caught**, see below                                             |
| A added to B before the reduction                                                 | **not caught**, see below                                             |

The first of the last four cannot be observed: the `double` results it gets wrong are the exact and halfway ones, which fail Ziv's test and fall back to the `long double` computation, whose exact path is complete; the `double` exact path only saves that time. The second makes the logarithm about 2⁻¹⁴² accurate instead of 2⁻¹⁵³, which can change a `long double` result only within about 2⁻¹⁵ ulp of halfway. The last two change t by about 2⁻²ᵖ |t| at most (2⁻²¹² for `long double` near |t| = 16 384), which moved no tested result across a rounding boundary, although results next to a power of 2 lie as close as 2⁻²²¹ to halfway (1 320 such `rootnl` cases were tried for the third). The code keeps the exact forms, since the argument that the results are correctly rounded rests on them.

The `math-iseqsig` unit, planted the same way on 2026-12-10 (G is its `fail-*.c` programs). The `errno` fault first broke the build of the whole archive, whose sources include `<math.h>` without `<errno.h>`; it was planted again with its own declaration of `errno`, and the table shows that run.

| Fault planted                                                   | Caught by                                   |
| --------------------------------------------------------------- | ------------------------------------------- |
| each argument evaluated twice (the type check outside `sizeof`) | B                                           |
| `double` arguments compared as `float`                          | B (42 510 failures), C (216 of 1 044 lines) |
| `!=` instead of `==` for `double`                               | B (301 082 failures), C                     |
| −0 and +0 unequal                                               | B (6 failures), C (6 lines)                 |
| a NaN equal to a NaN                                            | B (349 failures), C (21 lines)              |
| the type chosen from the first argument only                    | B (29 failures), C (18 lines)               |
| `long double` arguments compared as `double`                    | B (75 483 failures), C (274 lines)          |
| a NaN sets `errno` to `EDOM`                                    | B (1 failure)                               |
| a result of type `bool`                                         | A (`static_assert`)                         |
| no type check, so integer and complex arguments are accepted    | G (both `fail-*.c` compile)                 |
| `==` in the macro itself, as in the first version               | B (build error: `-Wfloat-equal`)            |

The `tgmath-c23` unit, planted the same way on 2026-12-10 (H is its `asm-fromfpx.c`). The first run, of 14 faults, missed one: `fromfpx` calling `fromfp`, which no result can show on this target. `asm-fromfpx.c` was added, and a fifteenth fault planted for `ufromfpx`.

| Fault planted                                             | Caught by                                          |
| --------------------------------------------------------- | -------------------------------------------------- |
| integer arguments count as `float`                        | A (`static_assert`)                                |
| the type of two generic arguments from the first one only | A                                                  |
| `long double` arguments select the `double` function      | A                                                  |
| two generic arguments passed in the wrong order           | B (8 failures)                                     |
| the `f` narrowing macros never call the `l` function      | B (6 failures)                                     |
| `dadd` converts its arguments to `double` first           | B (1 failure)                                      |
| arguments passed without the explicit conversion          | B (build error: `-Wimplicit-int-float-conversion`) |
| `fromfp` passes the width and the direction swapped       | B (5 failures)                                     |
| `fmaximum_mag` calls `fmaximum_mag_num`                   | B (3 failures)                                     |
| `sinpi` calls `cospi`                                     | B (5 failures)                                     |
| one generic argument evaluated twice                      | B (1 failure)                                      |
| complex arguments accepted                                | G (all three `fail-*.c` compile)                   |
| the `d` narrowing selection with a `default` association  | G (`fail-complex-narrowing.c` compiles)            |
| `fromfpx` calls `fromfp`                                  | H, after `asm-fromfpx.c` was added                 |
| `ufromfpx` calls `ufromfp`                                | H                                                  |

The `tgmath-conj-real` unit, planted the same way on 2026-12-13 (J is its `same-complex-arguments.c`):

| Fault planted                                                   | Caught by           |
| --------------------------------------------------------------- | ------------------- |
| no fix, so Clang's own `conj`                                   | B (44 failures)     |
| every argument converted to `_Complex double`                   | A (`static_assert`) |
| every argument converted to `_Complex long double`              | A                   |
| the argument evaluated twice                                    | B (69 failures), J  |
| a complex argument loses its imaginary part                     | B (130 failures), J |
| the argument keeps its own type, so the faulty overload is used | B (44 failures)     |

The `tgmath-bit-precise` unit, planted the same way on 2026-12-13 (J is its `same-standard-types.c`):

| Fault planted                                                        | Caught by                                      |
| -------------------------------------------------------------------- | ---------------------------------------------- |
| no fix, so Clang's own `__tg_promote`                                | A (the build fails: the call is ambiguous)     |
| compared with the class of `int`, so bit-precise arguments unchanged | A (ambiguous)                                  |
| a bit-precise argument counts as a `float`                           | A (`static_assert`)                            |
| a bit-precise argument counts as a `long double`                     | A                                              |
| the two branches swapped                                             | A, G (another message), J (232 lines differ)   |
| real floating arguments also become `int`                            | A, J (167 lines)                               |
| complex arguments also become `int`                                  | A, J (67 lines)                                |
| pointer arguments also become `int`                                  | G (rejected, but no longer by Clang's message) |

The `math-version` and `tgmath-version` units, planted the same way on 2026-12-13 (B is each unit's `test.c`). Five faults remove, from another unit, something that the version macro announces:

| Fault planted                                          | Caught by                                                         |
| ------------------------------------------------------ | ----------------------------------------------------------------- |
| `math-version` defines no macro                        | B (`#error`: the test does not build)                             |
| `__STDC_VERSION_MATH_H__` is `202311`, without the `L` | B (`FAIL __STDC_VERSION_MATH_H__ expands to 202311`)              |
| it is `(202311L)`, in parentheses                      | B (`FAIL`)                                                        |
| it is `202312L`                                        | B (`#error`)                                                      |
| `math-iseqsig` loses its `iseqsig` macro               | B of `math-version` (a comparison macro is missing)               |
| `math-ieee-bits` loses its `iszero` macro              | B of `math-version` (a classification macro is missing)           |
| `math-exp-log-pow` loses its `rsqrtl` declaration      | B of `math-version` (`rsqrtl` undeclared)                         |
| `math-rounding` loses `FP_INT_UPWARD`                  | the overlay build, before any test: its own source uses the macro |
| `tgmath-version` defines no macro                      | B (`#error`)                                                      |
| `__STDC_VERSION_TGMATH_H__` is `202311`                | B (`FAIL`)                                                        |
| `tgmath-c23` loses its `rsqrt` macro                   | B of `tgmath-version` (a type-generic macro is missing)           |

The rule that a version macro needs a complete header, planted in `inventory.ts` on 2026-12-13 (`requiredGaps` and `isVersionMacro`, which `pnpm check` step 4 and `pnpm test` use):

| Fault planted                                        | Caught by                                                                   |
| ---------------------------------------------------- | --------------------------------------------------------------------------- |
| `requiredGaps` counts optional items                 | `pnpm test` (2 tests fail)                                                  |
| `requiredGaps` ignores the header                    | `pnpm test` (2 tests)                                                       |
| `requiredGaps` counts the version macro itself       | `pnpm test` (1 test)                                                        |
| `isVersionMacro` misses the trailing underscores     | `pnpm test` (1 test)                                                        |
| the five Annex F functions no longer marked optional | `pnpm test` (1 test), `pnpm check` (`<math.h> still lacks "totalorder", …`) |

## What the checks cannot prove

- **`restrict` and other parameter qualifiers.** C ignores them when comparing function types (6.7.6.3), so check A cannot see them, and no program can tell the difference. They were reviewed by hand against the C23 synopses on 2026-12-07 (Clang's view of every declaration: `memccpy`, `strfromd/f/l`, `gmtime_r` and `localtime_r` have them where C23 does). Repeat this review when a declaration changes.
- **Undefined behaviour is not diagnosed.** `free_sized` with a wrong size, `call_once` called from inside its own function, or an invalid `strfrom*` format are undefined in C23. The module does something safe (releases the block, returns, stores an empty string and returns −1 with `errno` set to `EINVAL`) but cannot detect every misuse.
- **Unspecified output is not compared.** C23 leaves the digit before the point unspecified for `%a` of subnormal numbers (7.23.6.1): glibc prints `0x0.0000000000001p-1022`, musl `0x1p-1074`. Those cases, and `%a` for `long double` (whose format differs between the two targets), are left out of the cross-check.
- **Some units have no second library.** Each one's `unit.json` says why in `crossCheckSkipped`. glibc 2.39, the CI runner's C library, lacks the functions of `memset_explicit`, `free_sized`, `memalignment`, `math-pi` and `math-exp-log-pow` (`pnpm accuracy` compares the last two with GNU MPFR instead). The macros of `float-snan` come from the compiler's `<float.h>`, and Clang 18's has none of them. Natively, Clang compiles with its own `<tgmath.h>`, which lacks what `tgmath-c23` and `tgmath-bit-precise` add and has the fault that `tgmath-conj-real` fixes; one-off comparisons with GCC 13 and glibc 2.39's `<tgmath.h>`, where GCC has the macros, are kept with the task's evidence. Nor does glibc 2.39 define the version macros of `math-version` and `tgmath-version`. Add a `crosscheck.c` when the CI runner gains them.
- **Single thread.** `call_once` assumes the single-threaded `wasm32-wasip1` target.
- **Exact standard wording.** The ISO text itself was not available here. Clause numbers come from the N3220 draft's contents; behaviour from the C23 proposals (N3022 for `<stdbit.h>`, N2840 for `call_once`), glibc's manual and FreeBSD's manual pages, which agree with each other.
- **Clang's format checking.** Clang 21 does not know `%wN` and `%wfN`, so `-Wformat` cannot check them; the tests switch it off around those lines, and B checks the stored and printed types instead. See the README's known limits.
- **Values out of range in `scanf`.** C23 leaves them undefined. This module does what musl does (the largest value, `ERANGE`); glibc differs, so the cross-check skips them.
- **Floating-point exceptions.** WebAssembly has none, so "invalid" and "inexact" cannot be tested; the REL-01c units' handling of them is reviewed by reading only.
- **Browsers.** The checks run the programs in Node.js through the IDE's WASI host. A run in each supported browser comes with the runtime (WEB-05).

## Keeping it true

- Every pull request runs checks A to K in CI.
- Every three months, [UPSTREAM.md](UPSTREAM.md) records whether musl or wasi-libc now provide any of these functions, so units can be removed when the C library catches up.
- When a unit changes, add a test or cross-check line for the change, update this page, and repeat the fault injection for that unit.

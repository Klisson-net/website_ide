/**
 * Annex M.2 of C23 ("Fifth Edition") lists the major changes of the edition.
 * ANNEX_M2 maps each of them, in the annex's order, to the language features
 * (language.ts) and library items (inventory.ts) that make it up, or says why
 * no program can show it. The labs cover the features and items, so this list
 * shows that nothing in the standard's own summary of C23 is left out.
 *
 * Annex M is informative and not complete: <stdckdint.h>, char8_t and the
 * removal of trigraphs, for example, are not in it, but are in language.ts
 * and inventory.ts, which the labs must cover in full.
 */

/** One change of Annex M.2, and where the labs cover it. */
export interface AnnexChange {
  /** The change, in short. */
  readonly change: string;
  /** Language features (language.ts) that make up the change. */
  readonly language?: readonly string[];
  /** Library items (inventory.ts) that make up the change. */
  readonly library?: readonly string[];
  /** For a change that no lab can show, why. */
  readonly noLab?: string;
}

/** Every item of <stdbit.h> in inventory.ts. */
const STDBIT = [
  "<stdbit.h>",
  "__STDC_VERSION_STDBIT_H__",
  "__STDC_ENDIAN_LITTLE__, __STDC_ENDIAN_BIG__, __STDC_ENDIAN_NATIVE__",
  "stdc_leading_zeros",
  "stdc_leading_ones",
  "stdc_trailing_zeros",
  "stdc_trailing_ones",
  "stdc_first_leading_zero",
  "stdc_first_leading_one",
  "stdc_first_trailing_zero",
  "stdc_first_trailing_one",
  "stdc_count_zeros",
  "stdc_count_ones",
  "stdc_has_single_bit",
  "stdc_bit_width",
  "stdc_bit_floor",
  "stdc_bit_ceil",
];

/**
 * The 54 changes of Annex M.2, in its order. The harmonization with ISO/IEC
 * 60559 is one change with five parts in the annex, and five entries here.
 */
export const ANNEX_M2: readonly AnnexChange[] = [
  {
    change: "New keywords: bool, static_assert, true, false, thread_local and others",
    language: ["keywords", "bool-constants"],
  },
  {
    change:
      "Integer width constraints and the sign representations other than two's complement removed",
    language: ["twos-complement"],
    library: ["BITINT_MAXWIDTH and *_WIDTH in <limits.h>", "*_WIDTH in <stdint.h>"],
  },
  { change: "A one-argument static_assert", language: ["static-assert-message"] },
  {
    change: "Function definitions with identifier lists removed",
    language: ["no-identifier-lists"],
  },
  {
    change: "A function declaration with an empty parameter list means (void)",
    language: ["empty-parameter-list"],
  },
  {
    change:
      "From POSIX: extended month names in strftime, and gmtime_r, localtime_r, memccpy, strdup, strndup",
    library: ["strftime %Ob and %OB", "gmtime_r", "localtime_r", "memccpy", "strdup", "strndup"],
  },
  {
    change:
      "TS 18661-1, binary floating point: new <math.h>, <float.h>, <fenv.h> and <stdlib.h> features",
    language: ["iec-60559-binary", "fenv-round"],
    library: [
      "roundeven",
      "fromfp",
      "ufromfp",
      "fromfpx",
      "ufromfpx",
      "FP_INT_* rounding macros",
      "nextup",
      "nextdown",
      "llogb",
      "FP_LLOGB0, FP_LLOGBNAN",
      "canonicalize",
      "iscanonical, issignaling, issubnormal, iszero",
      "iseqsig",
      "fadd, faddl, daddl",
      "fsub, fsubl, dsubl",
      "fmul, fmull, dmull",
      "fdiv, fdivl, ddivl",
      "ffma, ffmal, dfmal",
      "fsqrt, fsqrtl, dsqrtl",
      "strfromd",
      "strfromf",
      "strfroml",
      "FLT_SNAN, DBL_SNAN, LDBL_SNAN",
      "totalorder",
      "totalordermag",
      "getpayload",
      "setpayload",
      "setpayloadsig",
      "fesetexcept, fetestexceptflag",
      "fegetmode, fesetmode, femode_t, FE_DFL_MODE",
    ],
  },
  {
    change: "TS 18661-2, decimal floating point",
    language: ["decimal-floating"],
  },
  {
    change: "TS 18661-3, interchange and extended floating types",
    language: ["interchange-floating"],
  },
  {
    change: "TS 18661-4a, mathematical functions",
    library: [
      "acospi",
      "asinpi",
      "atanpi",
      "atan2pi",
      "cospi",
      "sinpi",
      "tanpi",
      "exp10",
      "exp10m1",
      "exp2m1",
      "log10p1",
      "log2p1",
      "logp1",
      "compoundn",
      "pown",
      "powr",
      "rootn",
      "rsqrt",
    ],
  },
  {
    change: "Maximum and minimum functions of ISO/IEC 60559:2020",
    library: [
      "fmaximum",
      "fminimum",
      "fmaximum_mag",
      "fminimum_mag",
      "fmaximum_num",
      "fminimum_num",
      "fmaximum_mag_num",
      "fminimum_mag_num",
    ],
  },
  {
    change: "DECIMAL_DIG is obsolescent",
    noLab:
      "Nothing new to use: DECIMAL_DIG still works. New code uses FLT_DECIMAL_DIG, " +
      "DBL_DECIMAL_DIG or LDBL_DECIMAL_DIG, which C11 added.",
  },
  {
    change: "Version macros, such as __STDC_VERSION_MATH_H__, in the headers that changed",
    library: [
      "__STDC_VERSION_STDBIT_H__",
      "__STDC_VERSION_STDCKDINT_H__",
      "__STDC_VERSION_MATH_H__",
      "__STDC_VERSION_TGMATH_H__",
      "__STDC_VERSION_STRING_H__",
      "__STDC_VERSION_STDLIB_H__",
      "__STDC_VERSION_STDIO_H__",
      "__STDC_VERSION_TIME_H__",
      "__STDC_VERSION_UCHAR_H__",
      "__STDC_VERSION_WCHAR_H__",
      "__STDC_VERSION_FENV_H__",
      "__STDC_VERSION_ASSERT_H__",
      "__STDC_VERSION_STDDEF_H__",
      "__STDC_VERSION_STDARG_H__",
      "__STDC_VERSION_LIMITS_H__",
      "__STDC_VERSION_STDINT_H__",
      "__STDC_VERSION_FLOAT_H__",
    ],
  },
  {
    change: "Labels before declarations and at the end of a compound statement",
    language: ["labels-anywhere"],
  },
  {
    change:
      "Attributes: deprecated, fallthrough, maybe_unused, nodiscard, noreturn, reproducible and unsequenced",
    language: [
      "attribute-syntax",
      "deprecated",
      "fallthrough",
      "maybe-unused",
      "nodiscard",
      "noreturn",
      "unsequenced-reproducible",
    ],
  },
  { change: "The u8 prefix for character constants", language: ["u8-character-constants"] },
  {
    change: "u8, u and U strings are UTF-8, UTF-16 and UTF-32",
    language: ["unicode-strings", "utf8-string-type"],
  },
  {
    change: "Separate literal and execution encodings for strings and characters",
    noLab:
      "A change of terms: the standard now names the encodings of literals apart from those " +
      "of the execution environment. Programs see no difference; unicode-strings shows the " +
      "encodings that C23 fixes.",
  },
  { change: "mbrtoc8 and c8rtomb in <uchar.h>", library: ["mbrtoc8, c8rtomb", "char8_t"] },
  {
    change: "Storage-class specifiers in compound literals",
    language: ["compound-literal-storage"],
  },
  { change: "The constexpr specifier for objects", language: ["constexpr"] },
  { change: "Initialization with empty braces", language: ["empty-initializer"] },
  { change: "typeof and typeof_unqual", language: ["typeof"] },
  { change: "Improved tag compatibility", language: ["tag-compatibility"] },
  {
    change: "Bit-precise integer types _BitInt(N)",
    language: ["bitint"],
    library: ["BITINT_MAXWIDTH and *_WIDTH in <limits.h>"],
  },
  {
    change: "Enumerations without a fixed underlying type may have values beyond int",
    language: ["enum-wide-values"],
  },
  { change: "Enumerations with a fixed underlying type", language: ["enum-fixed-type"] },
  { change: "The new header <stdbit.h>", library: STDBIT },
  {
    change: "Search functions keep the const of their argument",
    library: [
      "memchr keeps const",
      "strchr keeps const",
      "strpbrk keeps const",
      "strrchr keeps const",
      "strstr keeps const",
      "bsearch keeps const",
      "wcschr keeps const",
      "wcspbrk keeps const",
      "wcsrchr keeps const",
      "wcsstr keeps const",
      "wmemchr keeps const",
    ],
  },
  { change: "#embed", language: ["embed"] },
  { change: "nullptr and nullptr_t", language: ["nullptr"], library: ["nullptr_t"] },
  { change: "__VA_OPT__", language: ["va-opt"] },
  { change: "Variably modified types are mandatory", language: ["variably-modified-types"] },
  { change: "Parameter names may be omitted in definitions", language: ["unnamed-parameters"] },
  {
    change: "Variadic functions without a named parameter, and va_start with one argument",
    language: ["variadic-without-named"],
    library: ["va_start with one argument"],
  },
  { change: "Unicode identifiers (UAX #31)", language: ["unicode-identifiers"] },
  { change: "memset_explicit", library: ["memset_explicit"] },
  { change: "memalignment", library: ["memalignment"] },
  {
    change: "Exact-width, bit-precise and extended integer types may be wider than intmax_t",
    language: ["bitint"],
  },
  {
    change: "Some names of the library are potentially reserved instead of reserved",
    noLab:
      "A change of terms: fewer identifiers are reserved, so fewer programs have undefined " +
      "behaviour. Nothing new to use.",
  },
  {
    change: "call_once is mandatory",
    library: ["call_once, once_flag, ONCE_FLAG_INIT in <stdlib.h>"],
  },
  {
    change: "ptrdiff_t may be 16 bits wide",
    noLab: "Lowers a minimum for small implementations. Nothing new to use.",
  },
  { change: "__has_include", language: ["has-include"] },
  {
    change: "_Imaginary_I and _Complex_I have no qualifier",
    noLab:
      "Only typeof can show the difference, and the pinned C library's _Complex_I already " +
      "has the C23 type, float _Complex. This target has no imaginary types.",
  },
  {
    change:
      "Qualifier-preserving bsearch, memchr, strchr, strpbrk, strrchr, strstr and their wide forms",
    library: [
      "memchr keeps const",
      "strchr keeps const",
      "strpbrk keeps const",
      "strrchr keeps const",
      "strstr keeps const",
      "bsearch keeps const",
      "wcschr keeps const",
      "wcspbrk keeps const",
      "wcsrchr keeps const",
      "wcsstr keeps const",
      "wmemchr keeps const",
    ],
  },
  {
    change: "@, $ and ` in the source and execution character sets",
    language: ["basic-character-set"],
  },
  { change: "Type inference with auto", language: ["auto"] },
  { change: "#elifdef and #elifndef", language: ["elifdef"] },
  { change: "#warning", language: ["warning-directive"] },
  {
    change: "Binary integer constants, and binary input and output",
    language: ["binary-constants"],
    library: [
      "printf %b",
      "printf %B",
      "PRIb and PRIB macros",
      "scanf %b",
      "scanf %i reads 0b",
      "SCNb macros",
      "strtol family reads 0b",
      "strtoimax and strtoumax read 0b",
      "wcstol family reads 0b",
      "wprintf %b",
      "wscanf %b",
    ],
  },
  { change: "Digit separators", language: ["digit-separators"] },
  {
    change: "Mixed wide and narrow string literal concatenation removed",
    language: ["no-mixed-concatenation"],
  },
  {
    change: "More time bases, and timespec_getres, in <time.h>",
    library: ["timespec_getres", "TIME_MONOTONIC, TIME_ACTIVE, TIME_THREAD_ACTIVE"],
  },
  { change: "timegm", library: ["timegm"] },
  {
    change: "realloc with a size of zero has undefined behaviour",
    noLab:
      "No program can show undefined behaviour. To release memory, call free; " +
      "realloc(p, 0) no longer has a meaning to rely on.",
  },
  { change: "free_sized and free_aligned_sized", library: ["free_sized", "free_aligned_sized"] },
  { change: "unreachable", library: ["unreachable"] },
  {
    change: "printf and scanf length modifiers for intN_t and int_fastN_t",
    library: ["printf %wN", "printf %wfN", "scanf %wN and %wfN"],
  },
];

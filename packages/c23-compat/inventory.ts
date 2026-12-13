/**
 * Every C23 library addition this package tracks, with a probe that tells
 * whether a C library provides it. `pnpm check` runs each probe against the
 * pinned toolchain twice: without the overlay, where the result must equal
 * `upstream`, and with it, where every item a unit provides must pass.
 *
 * When the toolchain is upgraded and an `upstream` value no longer matches,
 * the check says so and README.md explains what to change.
 *
 * Clauses refer to ISO/IEC 9899:2024 (C23).
 */

/**
 * - provided: declared in strict C23 mode and links, defined, or behaves as C23 says
 * - hidden: exists, but is declared only when the program defines _GNU_SOURCE
 * - unlinked: declared, but the program does not link
 * - missing: absent, or behaves as before C23
 */
export type Status = "provided" | "hidden" | "unlinked" | "missing";

export type Probe =
  /** The header exists. */
  | { readonly kind: "header" }
  /** Each function is declared by the header and linked from the library. */
  | { readonly kind: "functions"; readonly names: readonly string[] }
  /** Each name is a macro after including the header. */
  | { readonly kind: "macros"; readonly names: readonly string[] }
  /** Each name is a type after including the header. */
  | { readonly kind: "types"; readonly names: readonly string[] }
  /** `code` (inside main, after `top`) compiles and links with no diagnostic. */
  | { readonly kind: "compiles"; readonly code: string; readonly top?: string }
  /**
   * C23 requires a diagnostic for `code`, while `control` (the same code with
   * the constraint respected) must compile cleanly.
   */
  | {
      readonly kind: "rejects";
      readonly code: string;
      readonly control: string;
      readonly top?: string;
    }
  /** The program prints `expect`. `includes` are added before the item's header. */
  | {
      readonly kind: "output";
      readonly code: string;
      readonly expect: string;
      readonly includes?: readonly string[];
    };

export interface InventoryItem {
  /** Stable ID that units list in `provides`. */
  readonly id: string;
  readonly header: string;
  readonly clause: string;
  readonly probe: Probe;
  /** Probe result for the pinned toolchain without this package. */
  readonly upstream: Status;
  /** Backlog task expected to cover it, when no unit does yet. */
  readonly plan?: string;
  readonly note?: string;
}

/** C23 lets an implementation leave the item out: its note starts with "Optional". */
export const isOptional = (item: InventoryItem): boolean =>
  item.note?.startsWith("Optional") === true;

/** The item is a header's feature test macro, such as __STDC_VERSION_MATH_H__. */
export const isVersionMacro = (item: InventoryItem): boolean =>
  /^__STDC_VERSION_\w+_H__$/.test(item.id);

/**
 * The items of `header` that C23 requires but that are not in `provided`,
 * leaving out its version macro and optional items. A header's version macro
 * tells a program that the header has everything C23 requires, so a unit may
 * define it only when this list is empty.
 */
export const requiredGaps = (
  inventory: readonly InventoryItem[],
  header: string,
  provided: ReadonlySet<string>,
): InventoryItem[] =>
  inventory.filter(
    (item) =>
      item.header === header &&
      !isVersionMacro(item) &&
      !isOptional(item) &&
      !provided.has(item.id),
  );

const STDBIT_SUFFIXES = ["uc", "us", "ui", "ul", "ull"] as const;
const STDBIT_ARGS = ["1", "1", "1u", "1ul", "1ull"] as const;

/** One item per <stdbit.h> function family: the five typed functions and the generic one. */
const stdbitFamily = (name: string): InventoryItem => ({
  id: name,
  header: "stdbit.h",
  clause: "7.18",
  probe: {
    kind: "compiles",
    code: [
      ...STDBIT_SUFFIXES.map(
        (suffix, index) => `(void)${name}_${suffix}(${STDBIT_ARGS[index] ?? "1"});`,
      ),
      `(void)${name}(1u);`,
    ].join(" "),
  },
  upstream: "missing",
});

const STDBIT_FAMILIES = [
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

/** C23 makes these search functions return a pointer to const when given one. */
const qualifierPreserving = (
  header: string,
  clause: string,
  name: string,
  call: (argument: string) => string,
  type: string,
  init: string,
  top?: string,
): InventoryItem => ({
  id: `${name} keeps const`,
  header,
  clause,
  probe: {
    kind: "rejects",
    code: `static const ${type} buffer[] = ${init}; ${type} *p = ${call("buffer")}; (void)p;`,
    control: `static ${type} buffer[] = ${init}; ${type} *p = ${call("buffer")}; (void)p;`,
    ...(top === undefined ? {} : { top }),
  },
  upstream: "missing",
  plan: "REL-01d",
});

/** Math functions come in double, float and long double versions. */
const mathFamily = (name: string, upstream: Status = "missing"): InventoryItem => ({
  id: name,
  header: "math.h",
  clause: "7.12",
  probe: { kind: "functions", names: [name, `${name}f`, `${name}l`] },
  upstream,
  plan: "REL-01c",
});

/** Narrowing math operations: float from double and long double, double from long double. */
const narrowingFamily = (op: string, f: string): InventoryItem => ({
  id: `${f}, ${f}l, d${op}l`,
  header: "math.h",
  clause: "7.12",
  probe: { kind: "functions", names: [f, `${f}l`, `d${op}l`] },
  upstream: "missing",
  plan: "REL-01c",
});

const versionMacro = (
  header: string,
  clause: string,
  upstream: Status,
  plan?: string,
): InventoryItem => ({
  id: `__STDC_VERSION_${header.replace(".h", "").toUpperCase()}_H__`,
  header,
  clause,
  probe: {
    kind: "macros",
    names: [`__STDC_VERSION_${header.replace(".h", "").toUpperCase()}_H__`],
  },
  upstream,
  ...(plan === undefined ? {} : { plan }),
  note: "Define it only when the header has everything else C23 requires; pnpm check refuses it otherwise.",
});

export const INVENTORY: readonly InventoryItem[] = [
  // <stdbit.h>: new header.
  {
    id: "<stdbit.h>",
    header: "stdbit.h",
    clause: "7.18",
    probe: { kind: "header" },
    upstream: "missing",
  },
  versionMacro("stdbit.h", "7.18", "missing"),
  {
    id: "__STDC_ENDIAN_LITTLE__, __STDC_ENDIAN_BIG__, __STDC_ENDIAN_NATIVE__",
    header: "stdbit.h",
    clause: "7.18.2",
    probe: {
      kind: "macros",
      names: ["__STDC_ENDIAN_LITTLE__", "__STDC_ENDIAN_BIG__", "__STDC_ENDIAN_NATIVE__"],
    },
    upstream: "missing",
  },
  ...STDBIT_FAMILIES.map(stdbitFamily),

  // <string.h>
  {
    id: "memset_explicit",
    header: "string.h",
    clause: "7.26",
    probe: { kind: "functions", names: ["memset_explicit"] },
    upstream: "missing",
  },
  {
    id: "memccpy",
    header: "string.h",
    clause: "7.26",
    probe: { kind: "functions", names: ["memccpy"] },
    upstream: "hidden",
  },
  {
    id: "strdup",
    header: "string.h",
    clause: "7.26",
    probe: { kind: "functions", names: ["strdup"] },
    upstream: "provided",
  },
  {
    id: "strndup",
    header: "string.h",
    clause: "7.26",
    probe: { kind: "functions", names: ["strndup"] },
    upstream: "hidden",
  },
  qualifierPreserving("string.h", "7.26", "memchr", (b) => `memchr(${b}, 'a', 1)`, "char", '"a"'),
  qualifierPreserving("string.h", "7.26", "strchr", (b) => `strchr(${b}, 'a')`, "char", '"a"'),
  qualifierPreserving("string.h", "7.26", "strpbrk", (b) => `strpbrk(${b}, "a")`, "char", '"a"'),
  qualifierPreserving("string.h", "7.26", "strrchr", (b) => `strrchr(${b}, 'a')`, "char", '"a"'),
  qualifierPreserving("string.h", "7.26", "strstr", (b) => `strstr(${b}, "a")`, "char", '"a"'),
  versionMacro("string.h", "7.26", "missing", "REL-01d"),

  // <stdlib.h>
  {
    id: "free_sized",
    header: "stdlib.h",
    clause: "7.24",
    probe: { kind: "functions", names: ["free_sized"] },
    upstream: "missing",
  },
  {
    id: "free_aligned_sized",
    header: "stdlib.h",
    clause: "7.24",
    probe: { kind: "functions", names: ["free_aligned_sized"] },
    upstream: "missing",
  },
  {
    id: "memalignment",
    header: "stdlib.h",
    clause: "7.24",
    probe: { kind: "functions", names: ["memalignment"] },
    upstream: "missing",
  },
  {
    id: "strfromd",
    header: "stdlib.h",
    clause: "7.24",
    probe: { kind: "functions", names: ["strfromd"] },
    upstream: "missing",
  },
  {
    id: "strfromf",
    header: "stdlib.h",
    clause: "7.24",
    probe: { kind: "functions", names: ["strfromf"] },
    upstream: "missing",
  },
  {
    id: "strfroml",
    header: "stdlib.h",
    clause: "7.24",
    probe: { kind: "functions", names: ["strfroml"] },
    upstream: "missing",
  },
  {
    id: "call_once, once_flag, ONCE_FLAG_INIT in <stdlib.h>",
    header: "stdlib.h",
    clause: "7.24",
    probe: {
      kind: "compiles",
      top: "static void once(void) {}\nstatic once_flag flag = ONCE_FLAG_INIT;",
      code: "call_once(&flag, once);",
    },
    upstream: "missing",
  },
  {
    id: "strtol family reads 0b",
    header: "stdlib.h",
    clause: "7.24",
    probe: {
      kind: "output",
      includes: ["stdio.h"],
      code: 'printf("%ld %lu %lld %llu", strtol("0b101", 0, 0), strtoul("0B11", 0, 0), strtoll("-0b11", 0, 0), strtoull("0b1", 0, 2));',
      expect: "5 3 -3 1",
    },
    upstream: "missing",
    plan: "REL-01b",
  },
  qualifierPreserving(
    "stdlib.h",
    "7.24",
    "bsearch",
    (b) => `bsearch(${b}, ${b}, 1, 1, compare)`,
    "char",
    '"a"',
    "static int compare(const void *a, const void *b) { return *(const char *)a - *(const char *)b; }",
  ),
  versionMacro("stdlib.h", "7.24", "missing", "REL-01d"),

  // <stdio.h>
  {
    id: "printf %b",
    header: "stdio.h",
    clause: "7.23",
    probe: {
      kind: "output",
      code: 'printf("%b %#b %08b", 5u, 5u, 5u);',
      expect: "101 0b101 00000101",
    },
    upstream: "missing",
    plan: "REL-01b",
  },
  {
    id: "printf %B",
    header: "stdio.h",
    clause: "7.23",
    probe: { kind: "output", code: 'printf("%#B", 5u);', expect: "0B101" },
    upstream: "missing",
    plan: "REL-01b",
    note: "Optional in C23; PRIB macros announce it.",
  },
  {
    id: "printf %wN",
    header: "stdio.h",
    clause: "7.23",
    probe: {
      kind: "output",
      includes: ["stdint.h"],
      code: 'printf("%w32d %w64u", (int32_t)-5, (uint64_t)7);',
      expect: "-5 7",
    },
    upstream: "missing",
    plan: "REL-01b",
  },
  {
    id: "printf %wfN",
    header: "stdio.h",
    clause: "7.23",
    probe: {
      kind: "output",
      includes: ["stdint.h"],
      code: 'printf("%wf32d", (int_fast32_t)-5);',
      expect: "-5",
    },
    upstream: "missing",
    plan: "REL-01b",
  },
  {
    id: "scanf %b",
    header: "stdio.h",
    clause: "7.23",
    probe: {
      kind: "output",
      code: 'unsigned u = 0; (void)sscanf("101", "%b", &u); printf("%u", u);',
      expect: "5",
    },
    upstream: "missing",
    plan: "REL-01b",
  },
  {
    id: "scanf %i reads 0b",
    header: "stdio.h",
    clause: "7.23",
    probe: {
      kind: "output",
      code: 'int i = 0; (void)sscanf("0b101", "%i", &i); printf("%d", i);',
      expect: "5",
    },
    upstream: "missing",
    plan: "REL-01b",
  },
  {
    id: "scanf %wN and %wfN",
    header: "stdio.h",
    clause: "7.23",
    probe: {
      kind: "output",
      includes: ["stdint.h"],
      code: 'int32_t a = 0; uint64_t b = 0; int_fast16_t c = 0; (void)sscanf("-5 7 9", "%w32d %w64u %wf16d", &a, &b, &c); printf("%d %llu %d", (int)a, (unsigned long long)b, (int)c);',
      expect: "-5 7 9",
    },
    upstream: "missing",
    plan: "REL-01b",
  },
  {
    id: "_PRINTF_NAN_LEN_MAX",
    header: "stdio.h",
    clause: "7.23",
    probe: { kind: "macros", names: ["_PRINTF_NAN_LEN_MAX"] },
    upstream: "missing",
    plan: "REL-01b",
  },
  versionMacro("stdio.h", "7.23", "missing", "REL-01d"),

  // <inttypes.h>
  {
    id: "PRIb and PRIB macros",
    header: "inttypes.h",
    clause: "7.8",
    probe: {
      kind: "macros",
      names: ["PRIb8", "PRIb32", "PRIb64", "PRIbMAX", "PRIbPTR", "PRIB8", "PRIBFAST16", "PRIBMAX"],
    },
    upstream: "missing",
    plan: "REL-01b",
    note: "PRIB is optional in C23, defined only where printf has %B.",
  },
  {
    id: "SCNb macros",
    header: "inttypes.h",
    clause: "7.8",
    probe: {
      kind: "macros",
      names: ["SCNb8", "SCNb16", "SCNb32", "SCNb64", "SCNbFAST16", "SCNbMAX", "SCNbPTR"],
    },
    upstream: "missing",
    plan: "REL-01b",
  },
  {
    id: "strtoimax and strtoumax read 0b",
    header: "inttypes.h",
    clause: "7.8",
    probe: {
      kind: "output",
      includes: ["stdio.h"],
      code: 'printf("%jd %ju", strtoimax("0b101", 0, 0), strtoumax("0b11", 0, 0));',
      expect: "5 3",
    },
    upstream: "missing",
    plan: "REL-01b",
  },

  // <time.h>
  {
    id: "gmtime_r",
    header: "time.h",
    clause: "7.29",
    probe: { kind: "functions", names: ["gmtime_r"] },
    upstream: "hidden",
  },
  {
    id: "localtime_r",
    header: "time.h",
    clause: "7.29",
    probe: { kind: "functions", names: ["localtime_r"] },
    upstream: "hidden",
  },
  {
    id: "timegm",
    header: "time.h",
    clause: "7.29",
    probe: { kind: "functions", names: ["timegm"] },
    upstream: "hidden",
  },
  {
    id: "timespec_getres",
    header: "time.h",
    clause: "7.29",
    probe: { kind: "functions", names: ["timespec_getres"] },
    upstream: "missing",
  },
  {
    id: "strftime %Ob and %OB",
    header: "time.h",
    clause: "7.29",
    probe: {
      kind: "output",
      includes: ["stdio.h"],
      code: 'char text[32]; struct tm tm = {.tm_mday = 1, .tm_year = 100}; (void)strftime(text, sizeof text, "%Ob|%OB", &tm); printf("%s", text);',
      expect: "Jan|January",
    },
    upstream: "provided",
  },
  {
    id: "TIME_MONOTONIC, TIME_ACTIVE, TIME_THREAD_ACTIVE",
    header: "time.h",
    clause: "7.29",
    probe: { kind: "macros", names: ["TIME_MONOTONIC", "TIME_ACTIVE", "TIME_THREAD_ACTIVE"] },
    upstream: "missing",
    note: "Optional in C23. Not planned.",
  },
  versionMacro("time.h", "7.29", "missing", "REL-01d"),

  // <uchar.h>
  {
    id: "char8_t",
    header: "uchar.h",
    clause: "7.30",
    probe: { kind: "types", names: ["char8_t"] },
    upstream: "missing",
    plan: "REL-01d",
  },
  {
    id: "mbrtoc8, c8rtomb",
    header: "uchar.h",
    clause: "7.30",
    probe: { kind: "functions", names: ["mbrtoc8", "c8rtomb"] },
    upstream: "missing",
    plan: "REL-01d",
  },
  versionMacro("uchar.h", "7.30", "missing", "REL-01d"),

  // <wchar.h>
  {
    id: "wcstol family reads 0b",
    header: "wchar.h",
    clause: "7.31",
    probe: {
      kind: "output",
      includes: ["stdio.h"],
      code: 'printf("%ld", wcstol(L"0b101", 0, 0));',
      expect: "5",
    },
    upstream: "missing",
    plan: "REL-01b",
  },
  {
    id: "wprintf %b",
    header: "wchar.h",
    clause: "7.31",
    probe: {
      kind: "output",
      includes: ["stdio.h"],
      code: 'wchar_t text[16]; (void)swprintf(text, 16, L"%b", 5u); printf("%ls", text);',
      expect: "101",
    },
    upstream: "missing",
    plan: "REL-01b",
  },
  {
    id: "wscanf %b",
    header: "wchar.h",
    clause: "7.31",
    probe: {
      kind: "output",
      includes: ["stdio.h"],
      code: 'unsigned u = 0; (void)swscanf(L"101", L"%b", &u); printf("%u", u);',
      expect: "5",
    },
    upstream: "missing",
    plan: "REL-01b",
  },
  qualifierPreserving("wchar.h", "7.31", "wcschr", (b) => `wcschr(${b}, L'a')`, "wchar_t", 'L"a"'),
  qualifierPreserving(
    "wchar.h",
    "7.31",
    "wcspbrk",
    (b) => `wcspbrk(${b}, L"a")`,
    "wchar_t",
    'L"a"',
  ),
  qualifierPreserving(
    "wchar.h",
    "7.31",
    "wcsrchr",
    (b) => `wcsrchr(${b}, L'a')`,
    "wchar_t",
    'L"a"',
  ),
  qualifierPreserving("wchar.h", "7.31", "wcsstr", (b) => `wcsstr(${b}, L"a")`, "wchar_t", 'L"a"'),
  qualifierPreserving(
    "wchar.h",
    "7.31",
    "wmemchr",
    (b) => `wmemchr(${b}, L'a', 1)`,
    "wchar_t",
    'L"a"',
  ),
  versionMacro("wchar.h", "7.31", "missing", "REL-01d"),

  // <math.h>
  ...["acospi", "asinpi", "atanpi", "atan2pi", "cospi", "sinpi", "tanpi"].map((name) =>
    mathFamily(name),
  ),
  mathFamily("exp10", "hidden"),
  ...["exp10m1", "exp2m1", "log10p1", "log2p1", "logp1"].map((name) => mathFamily(name)),
  ...["compoundn", "pown", "powr", "rootn", "rsqrt"].map((name) => mathFamily(name)),
  ...["roundeven", "fromfp", "ufromfp", "fromfpx", "ufromfpx"].map((name) => mathFamily(name)),
  ...[
    "fmaximum",
    "fminimum",
    "fmaximum_mag",
    "fminimum_mag",
    "fmaximum_num",
    "fminimum_num",
    "fmaximum_mag_num",
    "fminimum_mag_num",
  ].map((name) => mathFamily(name)),
  ...["nextup", "nextdown", "llogb", "canonicalize"].map((name) => mathFamily(name)),
  // Annex F only (F.10.12, F.10.13): declared when the implementation defines
  // __STDC_IEC_60559_BFP__ (or __STDC_IEC_559__) and the program defines
  // __STDC_WANT_IEC_60559_EXT__. This target defines neither, since
  // WebAssembly has no floating-point exceptions or rounding modes.
  ...["totalorder", "totalordermag", "getpayload", "setpayload", "setpayloadsig"].map(
    (name): InventoryItem => ({
      id: name,
      header: "math.h",
      clause: "F.10",
      probe: { kind: "functions", names: [name, `${name}f`, `${name}l`] },
      upstream: "missing",
      note: "Optional: Annex F only, for implementations that define __STDC_IEC_60559_BFP__.",
    }),
  ),
  narrowingFamily("add", "fadd"),
  narrowingFamily("sub", "fsub"),
  narrowingFamily("mul", "fmul"),
  narrowingFamily("div", "fdiv"),
  narrowingFamily("fma", "ffma"),
  narrowingFamily("sqrt", "fsqrt"),
  {
    id: "iscanonical, issignaling, issubnormal, iszero",
    header: "math.h",
    clause: "7.12",
    probe: { kind: "macros", names: ["iscanonical", "issignaling", "issubnormal", "iszero"] },
    upstream: "missing",
    plan: "REL-01c",
  },
  {
    id: "iseqsig",
    header: "math.h",
    clause: "7.12",
    probe: { kind: "macros", names: ["iseqsig"] },
    upstream: "missing",
    plan: "REL-01c",
  },
  {
    id: "FP_INT_* rounding macros",
    header: "math.h",
    clause: "7.12",
    probe: {
      kind: "macros",
      names: [
        "FP_INT_UPWARD",
        "FP_INT_DOWNWARD",
        "FP_INT_TOWARDZERO",
        "FP_INT_TONEARESTFROMZERO",
        "FP_INT_TONEAREST",
      ],
    },
    upstream: "missing",
    plan: "REL-01c",
  },
  {
    id: "FP_LLOGB0, FP_LLOGBNAN",
    header: "math.h",
    clause: "7.12",
    probe: { kind: "macros", names: ["FP_LLOGB0", "FP_LLOGBNAN"] },
    upstream: "missing",
    plan: "REL-01c",
  },
  {
    id: "type-generic macros for the C23 <math.h> functions",
    header: "tgmath.h",
    clause: "7.27",
    // All 46 of 7.27 paragraphs 9 and 11 that are new in C23.
    probe: {
      kind: "macros",
      names: [
        ...["acospi", "asinpi", "atanpi", "atan2pi", "cospi", "sinpi", "tanpi"],
        ...["exp10", "exp10m1", "exp2m1", "log10p1", "log2p1", "logp1"],
        ...["compoundn", "pown", "powr", "rootn", "rsqrt"],
        ...["roundeven", "fromfp", "ufromfp", "fromfpx", "ufromfpx"],
        ...["fmaximum", "fminimum", "fmaximum_mag", "fminimum_mag"],
        ...["fmaximum_num", "fminimum_num", "fmaximum_mag_num", "fminimum_mag_num"],
        ...["nextup", "nextdown", "llogb"],
        ...["fadd", "fsub", "fmul", "fdiv", "ffma", "fsqrt"],
        ...["dadd", "dsub", "dmul", "ddiv", "dfma", "dsqrt"],
      ],
    },
    upstream: "missing",
    plan: "REL-01c",
  },
  {
    id: "bit-precise integer arguments to the type-generic macros",
    header: "tgmath.h",
    clause: "7.27",
    // C23 counts _BitInt(N) among the integer types (6.2.5), which a
    // type-generic macro treats as double (7.27 paragraph 7).
    probe: {
      kind: "compiles",
      code: "_BitInt(40) b = 2; unsigned _BitInt(70) u = 3; double r = sin(b) + pow(u, b) + fma(b, u, b) + carg(u); (void)r;",
    },
    upstream: "missing",
    plan: "REL-01c",
  },
  {
    id: "conj of a real argument",
    header: "tgmath.h",
    clause: "7.27",
    // conj(2.0) calls the complex function conj (7.27 paragraph 10), which
    // negates the sign of the imaginary part: 2 - 0i (7.3.9.4).
    probe: {
      kind: "output",
      includes: ["stdio.h"],
      code: 'printf("%d", signbit(cimag(conj(2.0))) != 0);',
      expect: "1",
    },
    upstream: "missing",
    plan: "REL-01c",
  },
  versionMacro("math.h", "7.12", "missing", "REL-01c"),
  versionMacro("tgmath.h", "7.27", "missing", "REL-01c"),

  // <fenv.h>
  {
    id: "fesetexcept, fetestexceptflag",
    header: "fenv.h",
    clause: "7.6",
    probe: { kind: "functions", names: ["fesetexcept", "fetestexceptflag"] },
    upstream: "missing",
    plan: "REL-01d",
  },
  {
    id: "fegetmode, fesetmode, femode_t, FE_DFL_MODE",
    header: "fenv.h",
    clause: "7.6",
    probe: {
      kind: "compiles",
      code: "femode_t mode; (void)fegetmode(&mode); (void)fesetmode(&mode); (void)fesetmode(FE_DFL_MODE);",
    },
    upstream: "missing",
    plan: "REL-01d",
  },
  versionMacro("fenv.h", "7.6", "missing", "REL-01d"),

  // <assert.h>
  {
    id: "assert(...) takes commas",
    header: "assert.h",
    clause: "7.2",
    probe: { kind: "compiles", code: "assert((int[2]){1, 2}[1] == 2);" },
    upstream: "missing",
    plan: "REL-01d",
  },
  versionMacro("assert.h", "7.2", "missing", "REL-01d"),

  // Headers that Clang provides.
  {
    id: "nullptr_t",
    header: "stddef.h",
    clause: "7.21",
    probe: { kind: "types", names: ["nullptr_t"] },
    upstream: "provided",
  },
  {
    id: "unreachable",
    header: "stddef.h",
    clause: "7.21",
    probe: { kind: "macros", names: ["unreachable"] },
    upstream: "provided",
  },
  versionMacro("stddef.h", "7.21", "missing", "REL-01d"),
  {
    id: "va_start with one argument",
    header: "stdarg.h",
    clause: "7.16",
    probe: {
      kind: "compiles",
      top: "static int first(...) { va_list ap; va_start(ap); int x = va_arg(ap, int); va_end(ap); return x; }",
      code: "(void)first(1);",
    },
    upstream: "provided",
  },
  versionMacro("stdarg.h", "7.16", "missing", "REL-01d"),
  {
    id: "BITINT_MAXWIDTH and *_WIDTH in <limits.h>",
    header: "limits.h",
    clause: "7.10",
    probe: {
      kind: "macros",
      names: ["BITINT_MAXWIDTH", "BOOL_WIDTH", "CHAR_WIDTH", "INT_WIDTH", "LLONG_WIDTH"],
    },
    upstream: "provided",
  },
  versionMacro("limits.h", "7.10", "missing", "REL-01d"),
  {
    id: "*_WIDTH in <stdint.h>",
    header: "stdint.h",
    clause: "7.22",
    probe: {
      kind: "macros",
      names: [
        "INT8_WIDTH",
        "UINT64_WIDTH",
        "INT_LEAST16_WIDTH",
        "UINT_FAST32_WIDTH",
        "INTPTR_WIDTH",
        "UINTMAX_WIDTH",
        "PTRDIFF_WIDTH",
        "SIG_ATOMIC_WIDTH",
        "SIZE_WIDTH",
        "WCHAR_WIDTH",
        "WINT_WIDTH",
      ],
    },
    upstream: "missing",
  },
  versionMacro("stdint.h", "7.22", "missing", "REL-01d"),
  {
    id: "FLT_SNAN, DBL_SNAN, LDBL_SNAN",
    header: "float.h",
    clause: "7.7",
    probe: { kind: "macros", names: ["FLT_SNAN", "DBL_SNAN", "LDBL_SNAN"] },
    upstream: "missing",
    plan: "REL-01c",
  },
  {
    id: "FLT_IS_IEC_60559, DBL_IS_IEC_60559, LDBL_IS_IEC_60559",
    header: "float.h",
    clause: "7.7",
    probe: { kind: "macros", names: ["FLT_IS_IEC_60559", "DBL_IS_IEC_60559", "LDBL_IS_IEC_60559"] },
    upstream: "missing",
    plan: "REL-01c",
  },
  {
    id: "FLT_NORM_MAX, DBL_NORM_MAX, LDBL_NORM_MAX",
    header: "float.h",
    clause: "7.7",
    probe: { kind: "macros", names: ["FLT_NORM_MAX", "DBL_NORM_MAX", "LDBL_NORM_MAX"] },
    upstream: "provided",
  },
  {
    id: "INFINITY and NAN in <float.h>",
    header: "float.h",
    clause: "7.7",
    probe: { kind: "macros", names: ["INFINITY", "NAN"] },
    upstream: "provided",
  },
  versionMacro("float.h", "7.7", "missing", "REL-01d"),
  {
    id: "atomic_char8_t, ATOMIC_CHAR8_T_LOCK_FREE",
    header: "stdatomic.h",
    clause: "7.17",
    probe: {
      kind: "compiles",
      code: "atomic_char8_t c = 0; (void)c; static_assert(ATOMIC_CHAR8_T_LOCK_FREE >= 0);",
    },
    upstream: "provided",
  },
  {
    id: "ckd_add, ckd_sub, ckd_mul",
    header: "stdckdint.h",
    clause: "7.20",
    probe: {
      kind: "compiles",
      code: "int r; (void)ckd_add(&r, 1, 2); (void)ckd_sub(&r, 1, 2); (void)ckd_mul(&r, 1, 2);",
    },
    upstream: "provided",
  },
  versionMacro("stdckdint.h", "7.20", "provided"),
];

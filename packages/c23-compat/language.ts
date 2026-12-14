/**
 * Every feature that C23 adds to, or removes from, the C language, with
 * whether the pinned Clang supports it. inventory.ts lists the library
 * additions; together they are what the labs (labs/README.md) must cover.
 *
 * - A supported feature is shown by at least one lab.
 * - An unsupported one has the reason and a probe: a program that uses the
 *   feature and that the pinned toolchain must still reject with the given
 *   message. `pnpm labs` compiles every probe, so a toolchain upgrade that
 *   brings the feature is noticed: its lab can then be written.
 *
 * annex-m.ts maps each change that Annex M.2 of C23 lists to these features
 * and to the library items, so that nothing in the standard's own list of
 * changes is forgotten.
 *
 * Clauses refer to ISO/IEC 9899:2024 (C23); papers are the WG14 documents
 * that brought each change, as listed on https://clang.llvm.org/c_status.html.
 */

export type FeatureGroup =
  | "keywords"
  | "types"
  | "declarations"
  | "functions"
  | "attributes"
  | "literals"
  | "preprocessor"
  | "floating";

/** Headings for the groups, in the order the coverage table lists them. */
export const FEATURE_GROUPS: Readonly<Record<FeatureGroup, string>> = {
  keywords: "Keywords and constants",
  types: "Types",
  declarations: "Declarations and initialization",
  functions: "Functions and statements",
  attributes: "Attributes",
  literals: "Literals and characters",
  preprocessor: "Preprocessor",
  floating: "Floating point",
};

export type Support =
  /** The pinned Clang supports it; `note` gives known gaps. */
  | { readonly status: "supported"; readonly note?: string }
  /**
   * The pinned toolchain lacks it. `probe` is a complete program that uses the
   * feature, and the compiler's message for it must contain `expect`.
   */
  | {
      readonly status: "unsupported";
      readonly reason: string;
      readonly probe: string;
      readonly expect: string;
    };

export interface LanguageFeature {
  /** Stable ID that labs list in lab.json "language". */
  readonly id: string;
  readonly title: string;
  readonly group: FeatureGroup;
  readonly clause: string;
  /** WG14 papers, or the technical specification, that brought the change. */
  readonly papers: readonly string[];
  readonly support: Support;
}

const SUPPORTED = { status: "supported" } as const;

export const LANGUAGE_FEATURES: readonly LanguageFeature[] = [
  // Keywords and constants
  {
    id: "keywords",
    title: "alignas, alignof, bool, static_assert, thread_local, true and false are keywords",
    group: "keywords",
    clause: "6.4.1",
    papers: ["N2934"],
    support: SUPPORTED,
  },
  {
    id: "bool-constants",
    title: "true and false are constants of type bool, usable in #if",
    group: "keywords",
    clause: "6.4.4.6",
    papers: ["N2935"],
    support: SUPPORTED,
  },
  {
    id: "nullptr",
    title: "nullptr, a null pointer constant of type nullptr_t",
    group: "keywords",
    clause: "6.4.4.6",
    papers: ["N3042"],
    support: SUPPORTED,
  },
  {
    id: "static-assert-message",
    title: "static_assert without a message",
    group: "keywords",
    clause: "6.7.12",
    papers: ["N2665"],
    support: SUPPORTED,
  },

  // Types
  {
    id: "bitint",
    title: "Bit-precise integer types _BitInt(N), and the wb and uwb suffixes",
    group: "types",
    clause: "6.2.5",
    papers: ["N2763", "N2775", "N2969", "N3035"],
    support: SUPPORTED,
  },
  {
    id: "twos-complement",
    title: "Signed integers are two's complement",
    group: "types",
    clause: "6.2.6.2",
    papers: ["N2412"],
    support: SUPPORTED,
  },
  {
    id: "enum-fixed-type",
    title: "Enumerations with a fixed underlying type, enum E : T",
    group: "types",
    clause: "6.7.3.3",
    papers: ["N3030"],
    support: SUPPORTED,
  },
  {
    id: "enum-wide-values",
    title: "Enumeration constants outside the range of int",
    group: "types",
    clause: "6.7.3.3",
    papers: ["N3029"],
    support: SUPPORTED,
  },
  {
    id: "typeof",
    title: "typeof and typeof_unqual",
    group: "types",
    clause: "6.7.3.6",
    papers: ["N2927", "N2930"],
    support: SUPPORTED,
  },
  {
    id: "tag-compatibility",
    title: "A structure, union or enumeration may be defined again with the same tag and members",
    group: "types",
    clause: "6.2.7",
    papers: ["N3037"],
    support: {
      status: "supported",
      note:
        "Clang 21 supports most of it; its status page lists open questions about " +
        "attributes and extensions, so some definitions may be accepted or rejected wrongly. " +
        'The pinned build, which checks its assertions, crashes ("Implicit cast types must be ' +
        'compatible", LLVM issue 174283) when a structure value is copied between two ' +
        "definitions from different scopes; pointers between them work.",
    },
  },
  {
    id: "variably-modified-types",
    title: "Variably modified types, such as pointers to variable length arrays, are mandatory",
    group: "types",
    clause: "6.7.7.3",
    papers: ["N2778"],
    support: SUPPORTED,
  },
  {
    id: "qualified-array-pointers",
    title: "A pointer to an array converts to a pointer to an array of const elements",
    group: "types",
    clause: "6.7.4.1",
    papers: ["N2607"],
    support: {
      status: "supported",
      note:
        "Clang 21 does not give the conditional operator a qualified array type when C23 " +
        "says it should (its status page).",
    },
  },

  // Declarations and initialization
  {
    id: "auto",
    title: "Type inference with auto",
    group: "declarations",
    clause: "6.7.10",
    papers: ["N3007"],
    support: SUPPORTED,
  },
  {
    id: "constexpr",
    title: "constexpr objects",
    group: "declarations",
    clause: "6.7.2",
    papers: ["N3018", "N3006"],
    support: {
      status: "supported",
      note:
        "Clang 21 does not accept a member of a constexpr structure, such as origin.y, in an " +
        "integer constant expression (C23 6.6), only in initializers: LLVM issue 178349, " +
        "fixed after Clang 21.",
    },
  },
  {
    id: "empty-initializer",
    title: "The empty initializer = {}",
    group: "declarations",
    clause: "6.7.11",
    papers: ["N2900", "N3011"],
    support: SUPPORTED,
  },
  {
    id: "compound-literal-storage",
    title: "Storage-class specifiers in compound literals, such as (static int){1}",
    group: "declarations",
    clause: "6.5.3.6",
    papers: ["N3038"],
    support: {
      status: "unsupported",
      reason:
        "Clang 21 does not implement N3038: it rejects a storage-class specifier in a compound literal.",
      probe:
        "static int *answer(void) { return &(static int){42}; }\n" +
        "int main(void) { return *answer() - 42; }\n",
      expect: "error: expected expression",
    },
  },

  // Functions and statements
  {
    id: "empty-parameter-list",
    title: "A function declared with () takes no arguments, as with (void)",
    group: "functions",
    clause: "6.7.7.4",
    papers: ["N2841"],
    support: SUPPORTED,
  },
  {
    id: "no-identifier-lists",
    title: "Function definitions with identifier lists (K&R style) are removed",
    group: "functions",
    clause: "6.9.2",
    papers: ["N2432"],
    support: SUPPORTED,
  },
  {
    id: "unnamed-parameters",
    title: "Parameters without a name in function definitions",
    group: "functions",
    clause: "6.9.2",
    papers: ["N2480"],
    support: SUPPORTED,
  },
  {
    id: "variadic-without-named",
    title: "Variadic functions without a named parameter, and va_start with one argument",
    group: "functions",
    clause: "6.7.7.4",
    papers: ["N2975"],
    support: SUPPORTED,
  },
  {
    id: "labels-anywhere",
    title: "Labels before declarations and at the end of compound statements",
    group: "functions",
    clause: "6.8.2",
    papers: ["N2508"],
    support: SUPPORTED,
  },

  // Attributes
  {
    id: "attribute-syntax",
    title: "Attributes [[...]], with vendor prefixes, __name__ spellings and __has_c_attribute",
    group: "attributes",
    clause: "6.7.13.2",
    papers: ["N2335", "N2554", "N2557", "N2553"],
    support: {
      status: "supported",
      note:
        "Clang 21's __has_c_attribute gives the values of the drafts that brought each " +
        "attribute, such as 202003 for nodiscard, not 202311 as Table M.1 of C23 lists.",
    },
  },
  {
    id: "deprecated",
    title: "The deprecated attribute",
    group: "attributes",
    clause: "6.7.13.5",
    papers: ["N2334"],
    support: SUPPORTED,
  },
  {
    id: "fallthrough",
    title: "The fallthrough attribute",
    group: "attributes",
    clause: "6.7.13.6",
    papers: ["N2408"],
    support: SUPPORTED,
  },
  {
    id: "maybe-unused",
    title: "The maybe_unused attribute, also on labels",
    group: "attributes",
    clause: "6.7.13.4",
    papers: ["N2270", "N2662"],
    support: SUPPORTED,
  },
  {
    id: "nodiscard",
    title: "The nodiscard attribute, with an optional reason",
    group: "attributes",
    clause: "6.7.13.3",
    papers: ["N2267", "N2448"],
    support: SUPPORTED,
  },
  {
    id: "noreturn",
    title: "The noreturn attribute, which makes _Noreturn obsolescent",
    group: "attributes",
    clause: "6.7.13.7",
    papers: ["N2764"],
    support: SUPPORTED,
  },
  {
    id: "unsequenced-reproducible",
    title: "The unsequenced and reproducible attributes of function types",
    group: "attributes",
    clause: "6.7.13.8",
    papers: ["N2956"],
    support: {
      status: "unsupported",
      reason:
        "Clang 21 does not know these attributes: it ignores them with a warning " +
        "(-Wunknown-attributes), and __has_c_attribute gives 0 for them.",
      probe:
        "[[reproducible]] static int twice(int x) { return 2 * x; }\n" +
        "[[unsequenced]] static int square(int x) { return x * x; }\n" +
        "int main(void) { return twice(0) + square(0); }\n",
      expect: "unknown attribute 'reproducible' ignored",
    },
  },

  // Literals and characters
  {
    id: "binary-constants",
    title: "Binary integer constants, such as 0b1010",
    group: "literals",
    clause: "6.4.4.2",
    papers: ["N2549"],
    support: SUPPORTED,
  },
  {
    id: "digit-separators",
    title: "Digit separators, such as 1'000'000",
    group: "literals",
    clause: "6.4.4.2",
    papers: ["N2626"],
    support: SUPPORTED,
  },
  {
    id: "u8-character-constants",
    title: "UTF-8 character constants, such as u8'a'",
    group: "literals",
    clause: "6.4.4.5",
    papers: ["N2418"],
    support: SUPPORTED,
  },
  {
    id: "utf8-string-type",
    title: "UTF-8 string literals are arrays of char8_t, an unsigned char",
    group: "literals",
    clause: "6.4.5",
    papers: ["N2653"],
    support: SUPPORTED,
  },
  {
    id: "unicode-strings",
    title: "u and U strings are UTF-16 and UTF-32",
    group: "literals",
    clause: "6.4.5",
    papers: ["N2728"],
    support: SUPPORTED,
  },
  {
    id: "no-mixed-concatenation",
    title: 'String literals with different prefixes, such as u"a" U"b", do not concatenate',
    group: "literals",
    clause: "6.4.5",
    papers: ["N2594"],
    support: SUPPORTED,
  },
  {
    id: "unicode-identifiers",
    title: "Identifiers in any script, following Unicode Standard Annex 31",
    group: "literals",
    clause: "6.4.2.1",
    papers: ["N2836", "N2939", "N2828"],
    support: SUPPORTED,
  },
  {
    id: "basic-character-set",
    title: "@, $ and ` are in the basic character set",
    group: "literals",
    clause: "5.2.1",
    papers: ["N2701"],
    support: SUPPORTED,
  },
  {
    id: "no-trigraphs",
    title: "Trigraphs are removed: ??! is three characters",
    group: "literals",
    clause: "5.2.1",
    papers: ["N2940"],
    support: SUPPORTED,
  },

  // Preprocessor
  {
    id: "embed",
    title: "#embed and __has_embed",
    group: "preprocessor",
    clause: "6.10.4",
    papers: ["N3017"],
    support: SUPPORTED,
  },
  {
    id: "has-include",
    title: "__has_include",
    group: "preprocessor",
    clause: "6.10.2",
    papers: ["N2799"],
    support: SUPPORTED,
  },
  {
    id: "elifdef",
    title: "#elifdef and #elifndef",
    group: "preprocessor",
    clause: "6.10.2",
    papers: ["N2645"],
    support: SUPPORTED,
  },
  {
    id: "warning-directive",
    title: "#warning",
    group: "preprocessor",
    clause: "6.10.7",
    papers: ["N2686"],
    support: SUPPORTED,
  },
  {
    id: "va-opt",
    title: "__VA_OPT__",
    group: "preprocessor",
    clause: "6.10.5.1",
    papers: ["N3033"],
    support: SUPPORTED,
  },
  {
    id: "stdc-version",
    title: "__STDC_VERSION__ is 202311L",
    group: "preprocessor",
    clause: "6.10.10.2",
    papers: [],
    support: SUPPORTED,
  },

  // Floating point
  {
    id: "decimal-floating",
    title: "Decimal floating types _Decimal32, _Decimal64 and _Decimal128",
    group: "floating",
    clause: "6.2.5",
    papers: ["TS 18661-2"],
    support: {
      status: "unsupported",
      reason:
        "Optional in C23 (__STDC_IEC_60559_DFP__), and Clang 21 does not implement decimal " +
        "floating types.",
      probe: "int main(void) { _Decimal64 d = 1.0dd; return d == 1.0dd ? 0 : 1; }\n",
      expect: "decimal type extension not supported",
    },
  },
  {
    id: "interchange-floating",
    title: "Interchange and extended floating types _FloatN and _FloatNx (Annex H)",
    group: "floating",
    clause: "H.2",
    papers: ["TS 18661-3"],
    support: {
      status: "unsupported",
      reason:
        "Optional in C23 (__STDC_IEC_60559_TYPES__). Clang 21 has none of them for wasm32: " +
        "_Float16 is not supported on this target, and _Float32, _Float64, _Float128 and the " +
        "x types are unknown.",
      probe: "int main(void) { _Float32 x = 1.0f32; return x == 1.0f32 ? 0 : 1; }\n",
      expect: "use of undeclared identifier '_Float32'",
    },
  },
  {
    id: "iec-60559-binary",
    title: "__STDC_IEC_60559_BFP__: conformance to Annex F for binary floating point",
    group: "floating",
    clause: "6.10.10.4",
    papers: ["TS 18661-1"],
    support: {
      status: "unsupported",
      reason:
        "Optional in C23. Neither Clang 21 nor wasi-libc defines it: Annex F requires the " +
        "ISO/IEC 60559 exception flags and rounding directions, and WebAssembly has no " +
        "exception flags and rounds to nearest only.",
      probe:
        "#ifndef __STDC_IEC_60559_BFP__\n" +
        '#error "__STDC_IEC_60559_BFP__ is not defined"\n' +
        "#endif\n" +
        "int main(void) { return 0; }\n",
      expect: "__STDC_IEC_60559_BFP__ is not defined",
    },
  },
  {
    id: "fenv-round",
    title: "#pragma STDC FENV_ROUND: a rounding direction for a block",
    group: "floating",
    clause: "7.6.2",
    papers: ["TS 18661-1"],
    support: {
      status: "unsupported",
      reason:
        "WebAssembly has a single rounding mode, so Clang 21 ignores the pragma on this target, " +
        "with a warning, and <fenv.h> defines no other direction than FE_TONEAREST.",
      probe:
        "#include <fenv.h>\n" +
        "int main(void) {\n" +
        "#pragma STDC FENV_ROUND FE_TONEAREST\n" +
        "  return 0;\n" +
        "}\n",
      expect: "'#pragma FENV_ROUND' is not supported on this target",
    },
  },
];

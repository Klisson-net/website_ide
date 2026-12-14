/* Attributes: the [[...]] syntax and __has_c_attribute (C23 6.7.13 and
 * 6.10.2)
 *
 * C23 gives attributes a standard syntax: [[name]] or [[name(arguments)]],
 * before a declaration, after the name it declares, or before a statement.
 * The standard attributes are deprecated, fallthrough, maybe_unused,
 * nodiscard and noreturn, each shown by a lab of its own, and unsequenced
 * and reproducible, which the pinned Clang does not support yet. Several
 * may share the brackets: [[deprecated, maybe_unused]].
 *
 * Compilers add their own attributes under a prefix, such as [[gnu::cold]].
 * Every attribute also has a spelling between double underscores,
 * [[__nodiscard__]], which no macro named nodiscard can break: headers use it.
 *
 * __has_c_attribute(name) tells the preprocessor whether the compiler knows
 * an attribute: non-zero (a date in the form yyyymm) if it does, 0 if not.
 * A compiler ignores an attribute it does not know, with a warning, which
 * also catches misspellings (fail-misspelled.c).
 *
 * When to use them: to state what a declaration means, so that the compiler
 * can check it: a result that must be used, an intended fall-through, a
 * function that never returns. Test a vendor attribute with
 * __has_c_attribute before using it in portable code, as COLD does below.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

/* A vendor attribute, only where the compiler knows it. */
#if __has_c_attribute(gnu::cold)
#define COLD [[gnu::cold]]
#else
#define COLD
#endif

COLD static void report_error(const char *message) { fprintf(stderr, "error: %s\n", message); }

/* The underscore spelling, as a header would write it. */
[[__nodiscard__]] static int parse_digit(char c) { return c >= '0' && c <= '9' ? c - '0' : -1; }

/* Two attributes in one list: kept for old callers, unused here. */
[[deprecated("use parse_digit"), maybe_unused]] static int digit_value(char c) { return c - '0'; }

static const char *known(long value) { return value > 0 ? "yes" : "no"; }

int main(void) {
  printf("__has_c_attribute(deprecated): %s\n", known(__has_c_attribute(deprecated)));
  printf("__has_c_attribute(fallthrough): %s\n", known(__has_c_attribute(fallthrough)));
  printf("__has_c_attribute(maybe_unused): %s\n", known(__has_c_attribute(maybe_unused)));
  printf("__has_c_attribute(nodiscard): %s\n", known(__has_c_attribute(nodiscard)));
  printf("__has_c_attribute(noreturn): %s\n", known(__has_c_attribute(noreturn)));
  printf("__has_c_attribute(no_such_attribute): %d\n", __has_c_attribute(no_such_attribute));

  int digit = parse_digit('7');
  if (digit < 0) report_error("not a digit");
  printf("parse_digit('7') = %d\n", digit);
  return 0;
}

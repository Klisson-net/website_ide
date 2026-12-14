/* Identifiers in any script: größe, π, 距離 (C23 6.4.2.1 and Annex D)
 *
 * C23 defines identifiers with the Unicode Standard Annex 31: a letter of any
 * script (the XID_Start property) or _, followed by letters, digits, marks
 * and connectors (XID_Continue), in Normalization Form C. größe, π, Δx and
 * 距離 are identifiers. Emoji, symbols and punctuation are not letters, and
 * cannot be used (fail-emoji.c).
 *
 * A universal character name such as π spells the same identifier as π:
 * every C23 compiler accepts that form, and Clang and GCC also accept the
 * characters themselves in a UTF-8 source file, as below.
 *
 * When to use it: for names in the language of the people who read the code,
 * and for mathematical names that read best as symbols. Keep the names of
 * functions that other projects call in ASCII if their users may not be able
 * to type these characters.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

constexpr double π = 3.14159265358979;

static double périmètre(double rayon) { return 2 * π * rayon; }

int main(void) {
  int größe = 180;
  double Δx = 0.25;
  int 距離 = 42;
  double π_half = π / 2; /* the same identifier as π_half */

  printf("périmètre(2) = %.4f\n", périmètre(2));
  printf("größe = %d cm, Δx = %g, 距離 = %d km\n", größe, Δx, 距離);
  printf("π_half = %.4f\n", π_half);
  return 0;
}

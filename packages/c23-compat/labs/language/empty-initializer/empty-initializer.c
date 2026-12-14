/* = {}: the empty initializer (C23 6.7.11)
 *
 * In C23, = {} initializes any object as if it had static storage duration:
 * arithmetic values to zero, pointers to null, every member of a structure
 * and every element of an array likewise, and the first member of a union.
 * It works for scalars too (int x = {};), and it is the only initializer that
 * a variable length array accepts (fail-vla-values.c).
 *
 * Before C23, the usual form was = {0}, which sets the first member or
 * element explicitly and the rest implicitly, as if the first one mattered.
 * = {} says "all zero" directly.
 *
 * When to use it: to start any local variable, structure or array from a
 * known all-zero state, in particular in macros that do not know the type,
 * and to clear a variable length array.
 *
 * SPDX-License-Identifier: MIT-0 */
#include <stdio.h>

struct settings {
  int volume;
  double brightness;
  const char *theme;
  bool muted;
};

int main(void) {
  int count = {};
  double ratio = {};
  char *name = {};
  struct settings settings = {};
  int histogram[8] = {};

  printf("count = %d, ratio = %g, name is %s\n", count, ratio, name == nullptr ? "null" : "set");
  printf("settings: volume %d, brightness %g, theme %s, muted %s\n", settings.volume,
         settings.brightness, settings.theme == nullptr ? "null" : settings.theme,
         settings.muted ? "true" : "false");

  int sum = 0;
  for (int i = 0; i < 8; i++) sum += histogram[i];
  printf("sum of the histogram = %d\n", sum);

  int size = 5; /* as if computed at run time */
  int scores[size] = {};
  scores[size - 1] = 7;
  printf("scores: %d %d %d %d %d\n", scores[0], scores[1], scores[2], scores[3], scores[4]);
  return 0;
}

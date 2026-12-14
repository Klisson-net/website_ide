// expect-error: variable-sized object may not be initialized
/* A variable length array accepts = {} only: its size, and so the number of
 * values it needs, is not known when compiling.
 * SPDX-License-Identifier: MIT-0 */
int main(void) {
  int size = 3;
  int scores[size] = {1};
  return scores[0];
}

// expect-error: type 'struct point' has incompatible definitions
/* A second definition must repeat the members exactly: here a name differs.
 * SPDX-License-Identifier: MIT-0 */
struct point {
  int x;
  int y;
};
struct point {
  int x;
  int z;
};

int main(void) { return 0; }

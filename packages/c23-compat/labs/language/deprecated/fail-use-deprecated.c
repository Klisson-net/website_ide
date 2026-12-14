// expect-error: 'area' is deprecated: use rectangle_area, which refuses negative sizes
/* A call to a deprecated function: the warning shows the reason.
 * SPDX-License-Identifier: MIT-0 */
[[deprecated("use rectangle_area, which refuses negative sizes")]]
static double area(double width, double height) { return width * height; }

int main(void) { return (int)area(3, 4) - 12; }

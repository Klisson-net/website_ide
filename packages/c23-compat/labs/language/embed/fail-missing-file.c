// expect-error: 'missing.bin' file not found
/* #embed of a file that does not exist stops the build; test it first with
 * __has_embed when it is optional.
 * SPDX-License-Identifier: MIT-0 */
static const unsigned char data[] = {
#embed "missing.bin"
};

int main(void) { return data[0]; }

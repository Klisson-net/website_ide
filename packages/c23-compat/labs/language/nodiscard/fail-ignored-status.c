// expect-error: ignoring return value of type 'status' declared with 'nodiscard' attribute
/* struct status is nodiscard, so the result of save must be used.
 * SPDX-License-Identifier: MIT-0 */
struct [[nodiscard]] status {
  int code;
};

static struct status save(void) { return (struct status){.code = 0}; }

int main(void) {
  save();
  return 0;
}

# Upstream status and quarterly check

Every unit in this module is temporary: it should disappear once the C library provides the same function. This page records where each unit stands upstream and keeps a log of checks, one every three months, capped at 20 checks (about five years).

**Next check due: 2027-03-07** (check 2 of 20).

## Where the functions have to come from

A unit can be removed only when the compiler the IDE ships provides the function. The chain is:

1. **musl** adds it in a release ([git log](https://git.musl-libc.org/cgit/musl/log/), [mailing list](https://www.openwall.com/lists/musl/)).
2. **wasi-libc** imports that musl release; its C library code is a git subtree of musl, at v1.2.6 on 2026-12-07 ([repository](https://github.com/WebAssembly/wasi-libc)).
3. **wasi-sdk** ships a release with that wasi-libc ([releases](https://github.com/WebAssembly/wasi-sdk/releases)).
4. **`@yowasp/clang`** ships a release built on it ([npm](https://www.npmjs.com/package/@yowasp/clang)).
5. This repository upgrades its pinned `@yowasp/clang`, and `pnpm check` reports which units the C library now covers ([README](README.md#when-the-toolchain-is-upgraded)).

`<tgmath.h>` is Clang's own header, not musl's, so for units `tgmath-c23`, `tgmath-conj-real`, `tgmath-bit-precise` and `tgmath-version` the chain starts at llvm-project (`clang/lib/Headers/tgmath.h`), whose release then reaches wasi-sdk and `@yowasp/clang`.

## Upstream status by unit

As of check 1 (2026-12-07); the four REL-01b units were added on 2026-12-09, and the REL-01c units from 2026-12-09 to 2026-12-13. Every unit except the REL-01c ones already has a patch posted to the musl mailing list, none merged. The maintainer agreed with most of the C23 additions in principle in [March 2024](https://www.openwall.com/lists/musl/2024/03/01/6). Do not send duplicate patches.

| Unit                                                                                        | Upstream patch                                                                                                                                                                                                                    | Status            |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `stdbit`                                                                                    | J. Gustedt, [C23 stdbit.h 0/2](https://www.openwall.com/lists/musl/2023/05/31/58), [1/2](https://www.openwall.com/lists/musl/2023/05/31/59), [2/2](https://www.openwall.com/lists/musl/2023/05/31/60)                             | posted 2023-05-31 |
| `memset_explicit`                                                                           | A. P. Bachmann, [memset_explicit](https://www.openwall.com/lists/musl/2024/03/19/4)                                                                                                                                               | posted 2024-03-19 |
| `string-posix-names`                                                                        | J. Gustedt, [C23 divers headers 05/17](https://www.openwall.com/lists/musl/2023/05/31/20)                                                                                                                                         | posted 2023-05-31 |
| `free_sized`                                                                                | J. Gustedt, [C23 new stdlib 1/3](https://www.openwall.com/lists/musl/2023/05/31/26)                                                                                                                                               | posted 2023-05-31 |
| `memalignment`                                                                              | J. Gustedt, [C23 new stdlib 2/3](https://www.openwall.com/lists/musl/2023/05/31/27)                                                                                                                                               | posted 2023-05-31 |
| `strfrom`                                                                                   | J. Gustedt, [C23 new stdlib 3/3](https://www.openwall.com/lists/musl/2023/05/31/28)                                                                                                                                               | posted 2023-05-31 |
| `call_once`                                                                                 | J. Gustedt, [C23 divers headers 03/17](https://www.openwall.com/lists/musl/2023/05/31/14)                                                                                                                                         | posted 2023-05-31 |
| `time-posix-names`                                                                          | J. Gustedt, [C23 divers headers 04/17](https://www.openwall.com/lists/musl/2023/05/31/12)                                                                                                                                         | posted 2023-05-31 |
| `timespec_getres`                                                                           | J. Gustedt, [C23 time 1/1](https://www.openwall.com/lists/musl/2023/05/31/35)                                                                                                                                                     | posted 2023-05-31 |
| `stdint-widths`                                                                             | J. Gustedt, [C23 divers headers 01/17](https://www.openwall.com/lists/musl/2023/05/31/10), [02/17](https://www.openwall.com/lists/musl/2023/05/31/18)                                                                             | posted 2023-05-31 |
| `printf-c23`                                                                                | J. Gustedt, [C23 printf 1/3](https://www.openwall.com/lists/musl/2023/05/31/38) (`%b`, `%B`), [2/3](https://www.openwall.com/lists/musl/2023/05/31/39) (`%wN`), [3/3](https://www.openwall.com/lists/musl/2023/05/31/40) (`%wfN`) | posted 2023-05-31 |
| `scanf-c23`                                                                                 | J. Gustedt, [C23 scanf 1/3](https://www.openwall.com/lists/musl/2023/05/31/41) (`%b`, `0b`), [3/3](https://www.openwall.com/lists/musl/2023/05/31/43) (`%wN`, `%wfN`)                                                             | posted 2023-05-31 |
| `strtol-binary`                                                                             | J. Gustedt, [C23 scanf 1/3](https://www.openwall.com/lists/musl/2023/05/31/41): `0b` in musl's integer reader, which `strtol` and `wcstol` share with `scanf`                                                                     | posted 2023-05-31 |
| `inttypes-binary`                                                                           | J. Gustedt, [C23 scanf 2/3](https://www.openwall.com/lists/musl/2023/05/31/42) (`SCNb`); no patch subject names `PRIb` or `PRIB`                                                                                                  | posted 2023-05-31 |
| `math-rounding`, `math-minmax`, `math-ieee-bits`, `float-snan`, `math-narrowing`, `math-pi` | none found: Gustedt's 2023-05-31 series has no `<math.h>` or `<float.h>` patch (subjects checked 2026-12-09)                                                                                                                      | —                 |
| `math-exp-log-pow`, `math-iseqsig`                                                          | none found, the same check                                                                                                                                                                                                        | —                 |
| `tgmath-c23`                                                                                | none needed in musl: Clang's `<tgmath.h>` has none of the C23 macros (llvm-project `main` checked 2026-12-10)                                                                                                                     | —                 |
| `tgmath-conj-real`                                                                          | none needed: llvm-project `main` already has the fix, after Clang 22 (`__tg_conj` of a real argument calls `conj`; checked 2026-12-13)                                                                                            | fixed in `main`   |
| `tgmath-bit-precise`                                                                        | none found: llvm-project `main`'s `<tgmath.h>` still has no `__tg_promote` overload for bit-precise types (checked 2026-12-13)                                                                                                    | —                 |
| `math-version`                                                                              | none possible yet: wasi-libc `main`'s `<math.h>`, which is musl's, has neither the macro nor the C23 functions it announces (checked 2026-12-13)                                                                                  | —                 |
| `tgmath-version`                                                                            | none found: llvm-project `main`'s `<tgmath.h>` does not define `__STDC_VERSION_TGMATH_H__` (checked 2026-12-13)                                                                                                                   | —                 |

Gustedt keeps the whole series on the `c23-v11` branch of his musl fork (forge.icube.unistra.fr/icps/musl). For the planned tasks: no musl patch was found for the new `<math.h>` functions (REL-01c).

## How to do a check

Read only. Nothing is posted upstream without the owner's approval.

1. **musl**: read the [git log](https://git.musl-libc.org/cgit/musl/log/) since the last check. Note any new release and any commit that adds one of the functions above. Search the [mailing list](https://www.openwall.com/lists/musl/) for "C23" to see replies to the patches in the table.
2. **wasi-libc**: read its [commits](https://github.com/WebAssembly/wasi-libc/commits/main) and the musl version named in its README, and search its issues and pull requests for "C23" and the function names.
3. **wasi-sdk** and **`@yowasp/clang`**: note the latest releases (`npm view @yowasp/clang dist-tags`).
4. **If a newer `@yowasp/clang` exists**: on a scratch branch, change its version in the workspace catalog (`pnpm-workspace.yaml`), run `pnpm install` and `pnpm check`. Its messages say which units the C library now covers. Also note whether it still crashes on `__builtin_fmaximum_numl` (see the README's known limits): if not, the assembler names in `units/math-minmax/extends/math.h` can go with the upgrade. Do not merge this as part of the check: upgrading the compiler is its own task, done together with the browser compiler.
5. **Clang**: check whether the pinned Clang's `-Wformat` knows `%wN` and `%wfN` (llvm-project pull request 199991; Clang 21.1.4 does not). Until it does, C23 programs that use them fail to build with `-Wall -Werror` (see [Known limits](README.md#known-limits)). Also check whether Clang's `<tgmath.h>` has gained the C23 type-generic macros (Clang 21.1.4 has none): once the pinned Clang has them, unit `tgmath-c23` can go. The fix that unit `tgmath-conj-real` stands in for is in llvm-project `main` but not in Clang 22: `pnpm check` reports when the pinned Clang has it.
6. **glibc on the CI runner**: if `pnpm crosscheck` now finds `memset_explicit`, `free_sized` or `memalignment` in the runner's glibc, add a `crosscheck.c` for that unit (see [CONFORMANCE.md](CONFORMANCE.md)). The same goes for `sinpi` and the other π functions once the runner has glibc 2.41 or later, for `exp2m1`, `exp10m1`, `log2p1`, `log10p1` and `logp1` with glibc 2.40 or later, and for `compoundn`, `pown`, `powr`, `rootn` and `rsqrt` with glibc 2.42 or later.
7. **Record it**: add a row to the log below, with what changed for each unit ("no change" is a result), set **Next check due** to three months later, and update the status table if anything moved. Commit with the task ID, for example `docs(REL-01a): record upstream check 2`.

If a check finds that a unit can be removed, follow [Removing a unit](README.md#removing-a-unit) in a separate task.

## When to stop

- **After check 20** (due 2031-09-07), stop the routine. If units remain, the upstream path has stalled for five years: raise it with the owner as a decision, for example keeping the units as permanent, fully maintained code, switching to another C library, contributing upstream, or showing C23 as desktop-only on the web IDE.
- **Earlier**, when the last unit has been removed: write "module removed" in the last row and stop.

## Check log

| #   | Date       | Toolchain checked                                                                    | What changed upstream, by unit                                                                                                                                                                                                                                      | Units removed | Next due   |
| --- | ---------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ---------- |
| 1   | 2026-12-07 | `@yowasp/clang` 21.1.4-3, wasi-libc `93bd1f60` (musl 1.2.6); wasi-sdk 34 checked too | Baseline. All 10 units: patch posted to musl (table above), not merged. musl git (to October 2026): no C23 library commit. wasi-libc: still musl 1.2.6, no open issue about C23. glibc 2.39 on the CI runner: no `memset_explicit`, `free_sized` or `memalignment`. | none          | 2027-03-07 |

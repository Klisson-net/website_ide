# @klisson/c23-compat

C23 library functions that the browser C toolchain does not have yet, packaged so that each one can be removed on its own once the C library provides it.

**Tasks:** REL-01a (the module), REL-01b (formatted I/O and `0b` parsing), REL-01c (`<math.h>` and `<float.h>`) and REL-12 (the [C23 labs](labs/README.md)), proposed for the [implementation checklist](https://github.com/Klisson-net/project-info/blob/main/TODO.md). **Status:** not yet used by the IDE. The C toolchain bundle ([`packages/toolchain`](../toolchain), WEB-02) ships it as `c23-compat.tar`; compiling from the IDE is WEB-05. [Using it from the runtime](#using-it-from-the-runtime) is the contract for them.

## Why it exists

Clang 21 accepts the whole C23 _language_, but the C library it compiles against, wasi-libc (based on musl), has almost none of the C23 _library_ additions: no `<stdbit.h>`, no `memset_explicit`, no `printf("%b")` (found by WEB-01b, see [C standards (C89 to C23)](../../experiments/web-01-clang-wasm/README.md#c-standards-c89-to-c23)). Neither musl 1.2.6 (March 2026) nor the wasi-libc in wasi-sdk 34 (August 2026) adds them. This module fills the gaps for programs compiled as C23 or later, until wasi-libc catches up.

It is an **overlay**: extra headers and a small static library that sit beside the C library, never a modified copy of it. Removing it restores the toolchain exactly as shipped.

## What it provides

[INVENTORY.md](INVENTORY.md) lists all 145 C23 library items this module tracks, with each one's status in the pinned C library, with the overlay, and the unit or planned task that covers it. Summary for `@yowasp/clang` 21.1.4-3 (wasi-libc `93bd1f60`):

| Unit                                             | Adds                                                                                                                                                             | Kind                         |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| [`stdbit`](units/stdbit)                         | `<stdbit.h>`: all 14 function families for the 5 unsigned types, the type-generic forms (which also accept `unsigned _BitInt(8/16/32/64)`) and the endian macros | New header and functions     |
| [`memset_explicit`](units/memset_explicit)       | `memset_explicit` in `<string.h>`                                                                                                                                | New function                 |
| [`string-posix-names`](units/string-posix-names) | `memccpy`, `strndup` declared in `<string.h>`                                                                                                                    | Declarations only            |
| [`free_sized`](units/free_sized)                 | `free_sized`, `free_aligned_sized` in `<stdlib.h>`                                                                                                               | New functions                |
| [`memalignment`](units/memalignment)             | `memalignment` in `<stdlib.h>`                                                                                                                                   | New function                 |
| [`strfrom`](units/strfrom)                       | `strfromd`, `strfromf`, `strfroml` in `<stdlib.h>`                                                                                                               | New functions                |
| [`call_once`](units/call_once)                   | `call_once`, `once_flag`, `ONCE_FLAG_INIT` in `<stdlib.h>`                                                                                                       | New function and definitions |
| [`time-posix-names`](units/time-posix-names)     | `gmtime_r`, `localtime_r`, `timegm` declared in `<time.h>`                                                                                                       | Declarations only            |
| [`timespec_getres`](units/timespec_getres)       | `timespec_getres` in `<time.h>`                                                                                                                                  | New function                 |
| [`stdint-widths`](units/stdint-widths)           | `INT8_WIDTH` … `WINT_WIDTH` in `<stdint.h>`                                                                                                                      | Macros only                  |
| [`strtol-binary`](units/strtol-binary)           | `0b` and `0B` prefixes in `strtol`, `strtoll`, `strtoul`, `strtoull`, `strtoimax`, `strtoumax` and the six `wcsto*` equivalents                                  | Replaced functions           |
| [`printf-c23`](units/printf-c23)                 | `%b`, `%B`, `%wN` and `%wfN` in the 14 `printf` and `wprintf` functions; `_PRINTF_NAN_LEN_MAX` in `<stdio.h>`                                                    | Replaced functions           |
| [`scanf-c23`](units/scanf-c23)                   | `%b`, `0b` for `%i`, `%wN` and `%wfN` in the 12 `scanf` and `wscanf` functions                                                                                   | Replaced functions           |
| [`inttypes-binary`](units/inttypes-binary)       | `PRIb…`, `PRIB…` and `SCNb…` in `<inttypes.h>`                                                                                                                   | Macros only                  |
| [`math-rounding`](units/math-rounding)           | `roundeven`, `fromfp`, `ufromfp`, `fromfpx`, `ufromfpx` and `FP_INT_*` in `<math.h>`                                                                             | New functions                |
| [`math-minmax`](units/math-minmax)               | `fmaximum`, `fminimum` and their `_mag`, `_num` and `_mag_num` forms in `<math.h>`                                                                               | New functions                |
| [`math-ieee-bits`](units/math-ieee-bits)         | `nextup`, `nextdown`, `llogb`, `canonicalize`, `FP_LLOGB0`, `FP_LLOGBNAN`, `iscanonical`, `issignaling`, `issubnormal`, `iszero` in `<math.h>`                   | New functions and macros     |
| [`float-snan`](units/float-snan)                 | `FLT_SNAN`, `DBL_SNAN`, `LDBL_SNAN` and `*_IS_IEC_60559` in `<float.h>`                                                                                          | Macros only                  |
| [`math-narrowing`](units/math-narrowing)         | `fadd`, `fsub`, `fmul`, `fdiv`, `ffma`, `fsqrt` and their `…l` and `d…l` forms in `<math.h>`: one operation rounded once to a narrower type                      | New functions                |
| [`math-pi`](units/math-pi)                       | `sinpi`, `cospi`, `tanpi`, `asinpi`, `acospi`, `atanpi` and `atan2pi` in `<math.h>`: trigonometric functions that measure angles in half-revolutions             | New functions                |
| [`math-exp-log-pow`](units/math-exp-log-pow)     | `exp2m1`, `exp10m1`, `log2p1`, `log10p1`, `logp1`, `compoundn`, `pown`, `powr`, `rootn` and `rsqrt` in `<math.h>`, and `exp10` declared and correctly rounded    | New and replaced functions   |
| [`math-iseqsig`](units/math-iseqsig)             | `iseqsig` in `<math.h>`: the equality comparison for which a NaN argument is a domain error                                                                      | New macro                    |
| [`tgmath-c23`](units/tgmath-c23)                 | the type-generic macros of `<tgmath.h>` for the functions C23 adds to `<math.h>`, 46 from `acospi` to `dsqrt`                                                    | Macros only                  |
| [`tgmath-conj-real`](units/tgmath-conj-real)     | `conj` in `<tgmath.h>` with a real argument: the complex conjugate, whose imaginary part is −0, as the `conj` function gives                                     | Changed macros               |
| [`tgmath-bit-precise`](units/tgmath-bit-precise) | bit-precise integer arguments, `_BitInt(N)`, for the 60 type-generic macros that `<tgmath.h>` had before C23, such as `sin` and `pow`                            | Changed macros               |
| [`math-version`](units/math-version)             | `__STDC_VERSION_MATH_H__`, which tells a program that `<math.h>` has everything C23 requires                                                                     | Version macro                |
| [`tgmath-version`](units/tgmath-version)         | `__STDC_VERSION_TGMATH_H__`, which tells a program that `<tgmath.h>` has everything C23 requires                                                                 | Version macro                |

"Declarations only" means the C library already contains the function but declares it only for POSIX or GNU programs, so a strict `-std=c23` program cannot call it. "Changed macros" means the unit changes what macros of the C library's own header do, where C23 requires it, and nothing else. A "Version macro" unit defines a header's `__STDC_VERSION_*_H__` macro once the C library and the other units give the header everything C23 requires of it, which `pnpm check` verifies.

Still missing, and planned as a separate task (proposed in the handbook checklist):

- **REL-01d** — `char8_t`, `mbrtoc8`, `c8rtomb`; `const`-preserving `strchr`, `bsearch`, `wcschr` and relatives; `assert(...)` with commas; the new `<fenv.h>` functions; and the `__STDC_VERSION_*_H__` macros of headers that become complete.

`totalorder`, `totalordermag`, `getpayload`, `setpayload` and `setpayloadsig` are not planned. C23 declares them only for implementations that define `__STDC_IEC_60559_BFP__` and programs that define `__STDC_WANT_IEC_60559_EXT__` (Annex F). This target defines neither, because WebAssembly has no floating-point exceptions or rounding modes. Apart from them, and from the decimal and `_FloatN` functions, which C23 also makes optional, the overlay gives `<math.h>` everything C23 lists.

## C23 labs

[labs/](labs/README.md) holds short, commented programs that each show one C23 addition, of the language or of the library, with the exact output each prints. They are examples to read and copy (MIT-0), and the C23 test suite: `pnpm labs` builds each one as strict C23 with the overlay and compares its output.

[language.ts](language.ts) lists the features that C23 adds to the language, with the ones the pinned Clang lacks and why, as [inventory.ts](inventory.ts) lists the library additions. [annex-m.ts](annex-m.ts) maps each change of the standard's own list, Annex M.2, to those features and library items. Each feature that the pinned Clang supports and each item that the C library or a unit provides has a lab, which `pnpm test` and `pnpm labs` check; [labs/COVERAGE.md](labs/COVERAGE.md) lists every feature and item with its labs, or the reason that none shows it.

## How it works

For a program compiled with `-std=c23` or `-std=c2y`, and only then, the runtime adds the overlay:

```text
c23-compat/include/stdbit.h                          a new header, copied from units/stdbit/include
c23-compat/include/string.h                          generated wrapper (below)
c23-compat/include/__klisson_c23compat/<unit>/string.h  one unit's additions to <string.h>
c23-compat/lib/libc23compat.a                        every unit's src/*.c, compiled
```

and two arguments: `-isystem c23-compat/include` on every compile step and `c23-compat/lib/libc23compat.a` on the link step. A generated wrapper looks like this:

```c
#include_next <string.h>          /* the C library's own header, unchanged */
#if defined(__STDC_VERSION__) && __STDC_VERSION__ >= 202311L
#include <__klisson_c23compat/memset_explicit/string.h>
#include <__klisson_c23compat/string-posix-names/string.h>
#endif
```

Properties that `pnpm check` verifies on every run:

- **Nothing changes for older standards.** C17 and earlier programs never get the overlay, and even if they did, the wrappers add nothing below C23: a C17 program that names its own function `memalignment` builds to the same bytes either way.
- **Nothing is added that a program does not use.** A C23 program that calls none of these functions links to exactly the same bytes with and without the overlay. The linker takes a function from the archive only when the program calls it.
- **The build is reproducible.** Two builds produce identical files (SHA-256 in `dist/manifest.json`).
- **Strict C23 is respected.** Every unit's test compiles with `-std=c23` and `-std=c2y`, `-pedantic-errors -Wall -Wextra -Werror`.
- **The headers match C23 exactly.** Each function has its C23 type, each header declares exactly the names C23 lists for it (plus reserved ones), a program may define ordinary names as macros before including it, and it can be included in any order and more than once.

### Replacing a function the C library already has

C23 changed some functions that the C library already defines: `printf` gained `%b`, `strtol` reads `0b`. A unit cannot simply define `printf` again, since the C library's archive already does. Instead, its `extends/` header redeclares the function with an assembler name, as glibc does for its own C23 `strtol`:

```c
int printf(const char *restrict, ...) __asm__("__klisson_c23_printf");
```

Because the header does this only under the C23 guard, a C23 program's calls to `printf` link to `__klisson_c23_printf` in `libc23compat.a`, while C17 programs, and the C library's own calls, still reach the C library's `printf`. The prototype is unchanged, so `&printf`, `-Wformat` and the builtin optimisations keep working. The replacement handles only what C23 added and passes everything else to the C library's function, which it reaches by its real name (`__asm__("vfprintf")`). A format without a C23 conversion goes straight to the C library, so its output and speed are exactly the C library's.

The unit lists the functions in `replaces` in `unit.json`. `pnpm check` then verifies (steps 11 and 12) that each is redirected in C23 and C2y and not in C17, that the archive defines every replacement, and that each `same-*.c` program, which uses only what C17 already had, prints the same with and without the overlay.

`pnpm crosscheck` also compares the results with a second implementation, the native glibc. [CONFORMANCE.md](CONFORMANCE.md) maps each C23 requirement to the check that covers it, with the results of planting deliberate faults and the limits of the checks. [UPSTREAM.md](UPSTREAM.md) tracks each unit's upstream patch and holds the quarterly check log.

## Commands

Run them in `packages/c23-compat`, or from the repository root with `pnpm --filter @klisson/c23-compat <command>`.

| Command                                   | What it does                                                                                                          |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                              | All checks below, with the pinned toolchain (about two minutes). CI runs it on every pull request.                    |
| `pnpm crosscheck`                         | Builds each `crosscheck.c` natively and for WebAssembly and compares the output. CI runs it too.                      |
| `pnpm check --markdown > INVENTORY.md`    | The same, then rewrites [INVENTORY.md](INVENTORY.md). Commit it whenever an item's status changes.                    |
| `pnpm accuracy`                           | Compares the results of the math functions with GNU MPFR and checks each function's error bound. CI runs it too.      |
| `pnpm labs`                               | Builds and runs every [C23 lab](labs/README.md) with the overlay and compares its output. CI runs it too.             |
| `pnpm labs --markdown > labs/COVERAGE.md` | The same, then rewrites [labs/COVERAGE.md](labs/COVERAGE.md). Commit it whenever a lab, a feature or an item changes. |
| `pnpm build`                              | Writes the overlay and `manifest.json` to `dist/` for the runtime to bundle.                                          |
| `pnpm test`                               | Fast checks without the compiler: units, labs, inventory, generated headers and labs/COVERAGE.md agree.               |

`pnpm check`:

1. loads every unit and checks that it only provides items listed in [inventory.ts](inventory.ts), each by one unit;
2. builds the overlay twice and compares the results;
3. probes every inventory item **without** the overlay and compares the result with the `upstream` status recorded in `inventory.ts`;
4. probes every item **with** the overlay: items a unit provides must pass, and nothing else may change;
5. compiles, runs and compares every unit's `test.c` with `test.expected.txt`, in C23 and C2y, checks that each `fail-*.c` is rejected with its expected message, and that the `-O2` assembly of each `asm-*.c` matches its `expect-asm` line;
6. checks that a program using none of it is byte-identical with and without the overlay;
7. checks that a C17 program is byte-identical with and without the overlay, even when it uses the new names for its own functions;
8. checks that each header the overlay adds or extends declares exactly the `identifiers` its units list, plus reserved names, and nothing below C23;
9. checks that the overlay's header text uses no name a program may define as a macro;
10. compiles each of those headers twice, before and after every other standard header;
11. for a unit that `replaces` functions: checks that C23 and C2y programs call the replacements and C17 programs never do, and that the archive defines them;
12. checks that each unit's `same-*.c` prints the same with and without the overlay.

`pnpm crosscheck` compiles each unit's `crosscheck.c` with the native compiler (`clang`, or `KLISSON_NATIVE_CC`) and C library, runs it in UTC, then builds it for WebAssembly with the overlay in C23 and C2y, and requires identical output. CI runs it on Ubuntu 24.04 (Clang 18, glibc 2.39).

`pnpm accuracy` checks the functions that approximate a mathematical result, such as `fadd` or `sinpi`. Each such unit has an `accuracy.c` that prints one line per case, `function arguments = result`, in C's hexadecimal notation. The script runs it for WebAssembly with the overlay and passes the lines to [`scripts/mpfr-reference.c`](scripts/mpfr-reference.c), a native program built against [GNU MPFR](https://www.mpfr.org/), which computes each exact value and the error of the result in units in the last place (ulps) of its type. Each function's largest error must stay within its bound in `unit.json` (`"accuracy"`); a bound of 0.5 means correctly rounded, so every result must then be the exact value rounded to nearest. NaNs, infinities and signed zeros must match exactly. `pnpm accuracy <unit>` checks only that unit. It needs a native C compiler and MPFR 4.2 or later with its headers (`apt-get install libmpfr-dev` on Debian and Ubuntu, `brew install mpfr` on macOS); CI installs MPFR 4.2.1 on Ubuntu 24.04. MPFR is only a test tool: nothing of it goes into the overlay or into programs.

The probes use the same Clang, LLD and wasi-libc as the browser (`@yowasp/clang`, run by Node.js), and run programs under the IDE's WASI host (`@bjorn3/browser_wasi_shim`).

## Layout of a unit

A unit is one folder in `units/`. Nothing else lists the units, so adding or deleting the folder is the whole change.

```text
units/memset_explicit/
  unit.json            title, C23 clause, the inventory items it provides ("provides"),
                       every name C23 adds to the header for them ("identifiers"),
                       and the C library functions it replaces ("replaces", optional)
  extends/string.h     declarations appended to <string.h> (optional)
  include/<name>.h     a header the C library does not have at all (optional)
  src/*.c              definitions compiled into libc23compat.a (optional)
  src/*.h              private headers that only this unit's src/*.c include (optional)
  test.c               a program that exercises everything the unit adds
  test.expected.txt    its exact standard output
  fail-*.c             programs that must not compile (optional); the first line
                       says what the error must contain: // expect-error: ...
  asm-*.c              programs whose -O2 assembly must match a regular expression
                       (optional): // expect-asm: ...
  crosscheck.c         a program whose output must equal a native C library's
  same-*.c             for a unit that replaces functions or changes the C library's
                       own macros: programs using only what C17 had, whose output
                       must not change with the overlay
  accuracy.c           for functions that approximate a result: prints the cases
                       that `pnpm accuracy` compares with MPFR (optional)
```

`unit.json` may also give `testLinkFlags` for the unit's test, as `strfrom` does to link the long-double `printf` support, and, with `accuracy.c`, `accuracy`: the largest error `pnpm accuracy` accepts for each function, in ulps, as in `{"fadd{,l}": 0.5}`. `identifiers` may use braces, as in `"stdc_leading_zeros{,_uc,_us}"`, and is empty for a unit that adds reserved names only, such as one that only `replaces` functions or changes the C library's own macros. A unit without `crosscheck.c` must say why in `crossCheckSkipped`, usually because the native C library does not have the function yet.

## Adding a unit

1. Check [INVENTORY.md](INVENTORY.md). If the item is not listed, add it to [inventory.ts](inventory.ts) with a probe and `upstream: "missing"` (or `"hidden"`), and run `pnpm check` to confirm the status.
2. Create `units/<id>/` with `unit.json` (including `identifiers`), the header additions or new header, the sources, `test.c` and `test.expected.txt`, and `crosscheck.c` where the native C library has the function. For a function that approximates a mathematical result, add `accuracy.c` and the `accuracy` bounds. Copy an existing unit of the same kind. In `test.c`, assert each function's exact C23 type, as the other units do.
3. Follow the rules:
   - Declare things only for C23 and later. The wrappers already do this for `extends/`; a new header in `include/` should `#error` below C23, as `stdbit.h` does.
   - Use reserved names (`__klisson_…`, `__KLISSON_…`) for anything that is not part of the standard, and no parameter names in declarations.
   - Do not define a function the C library already defines. Replace it as described in [Replacing a function the C library already has](#replacing-a-function-the-c-library-already-has), list it in `replaces`, keep the C library's behaviour for everything C23 did not change, and add a `same-*.c` that shows it.
   - Change a macro of the C library's own header, as `tgmath-conj-real` does, only where C23 requires it, keep everything else as it was, and add a `same-*.c` that shows it.
   - Define a header's `__STDC_VERSION_*_H__` macro, as `math-version` does, only when every other item of that header in `inventory.ts` is provided, by the C library or a unit, or marked optional (a note that starts with "Optional"). `pnpm check` refuses it otherwise.
   - Where C23 leaves behaviour undefined and the unit chooses something, write it in a comment and test it.
   - Mark every file that ends up in programs `SPDX-License-Identifier: MIT-0` (see [Licence](#licence)).
4. Write a [lab](labs/README.md#adding-a-lab) for what the unit provides, or add its items to the `lab.json` of a lab that already shows them: `pnpm test` fails until every provided item has one.
5. Run `pnpm check`, `pnpm crosscheck` and, for a unit with `accuracy.c`, `pnpm accuracy`, then `pnpm check --markdown > INVENTORY.md` and `pnpm labs --markdown > labs/COVERAGE.md`, add the unit to [CONFORMANCE.md](CONFORMANCE.md) and its upstream patch to [UPSTREAM.md](UPSTREAM.md), re-pin the toolchain bundle (see [Updating a unit](#updating-a-unit)), and commit with the task ID.

## Updating a unit

Edit its files and run `pnpm check`. If the output changes on purpose, update `test.expected.txt` and explain why in the commit. Any change to a unit changes the overlay, and with it the [toolchain bundle](../toolchain/README.md) that ships it: run `pnpm build`, then `pnpm --filter @klisson/toolchain bundle --update-pin`, and commit `packages/toolchain/src/pinned.ts` with the change.

## When the toolchain is upgraded

This module must use the same `@yowasp/clang` version as the browser compiler (today 21.1.4-3, as in the WEB-01 experiment). To upgrade:

1. Change the version of `@yowasp/clang` in the workspace catalog (`pnpm-workspace.yaml`), which this package and the [toolchain bundle](../toolchain/README.md) share, and run `pnpm install`.
2. Run `pnpm check`. Each difference from the recorded inventory is reported with what to do:

| Message                                                                               | What it means                                   | What to do                                                                                                                                          |
| ------------------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `"X": the C library now provides it, so units/U must not.`                            | wasi-libc caught up on X.                       | [Remove](#removing-a-unit) X from unit U (or the whole unit), and set X to `upstream: "provided"` in `inventory.ts`.                                |
| `inventory.ts "X": expected upstream "missing", found "hidden"` (or any other change) | The C library changed X, but no unit covers it. | Record the new status in `inventory.ts`. If X is now provided, the planned task for it may no longer be needed.                                     |
| `units/U/test.c ... does not build cleanly` or a different output                     | The new compiler or library interacts with U.   | Read the diagnostic. A redeclaration conflict usually means the C library now declares the function: check its probe, then remove it from the unit. |
| `units/U defines __STDC_VERSION_X_H__, but <x.h> still lacks "Y"`                     | Y, which C23 requires, is no longer provided.   | Provide Y again (an item was added to the inventory, or a unit was removed), or remove unit U until the header is complete.                         |

3. Run `pnpm labs`. Read a lab that no longer builds cleanly, or prints something else, as a unit's test above. When the new compiler brings a C23 language feature that [language.ts](language.ts) marks unsupported, `pnpm labs` says `language.ts: "X" now compiles with the pinned toolchain`: mark X supported and [write its lab](labs/README.md#adding-a-lab). When only the compiler's message changed (`the probe of "X" is rejected, but not with ...`), check that X is still unsupported and update its `expect`.
4. When `pnpm check` and `pnpm labs` pass, regenerate INVENTORY.md and labs/COVERAGE.md, run `pnpm test`, which asks for a lab for any item that the C library now provides, re-pin the toolchain bundle (see [Updating a unit](#updating-a-unit)) and commit everything together with the toolchain change.

## Removing a unit

When wasi-libc provides what a unit adds, `pnpm check` says so. Then:

1. Delete the unit's folder, `units/<id>/`. If only some of its items are now provided, remove just those declarations, sources and test lines instead, and remove them from `provides`.
2. In `inventory.ts`, set those items to `upstream: "provided"`.
3. Run `pnpm check`, `pnpm check --markdown > INVENTORY.md` and `pnpm labs --markdown > labs/COVERAGE.md`, update the unit table above, remove the unit from [CONFORMANCE.md](CONFORMANCE.md), note the removal in the [check log](UPSTREAM.md#check-log), and re-pin the toolchain bundle (see [Updating a unit](#updating-a-unit)). The labs stay: they now show what the C library provides.
4. Commit with the task ID of the toolchain upgrade.

Programs need no change: they keep including the standard header and calling the standard function, which now comes from the C library.

## Removing the whole module

When the last unit is gone, or the runtime no longer needs any of it:

1. Remove the overlay from the runtime: the `standards`, `compileFlags` and `linkInputs` from `dist/manifest.json`, and the bundled `c23-compat/` files (WEB-02, WEB-05).
2. Remove the CI steps `pnpm --filter @klisson/c23-compat check`, `crosscheck`, `accuracy` and `labs`, and the MPFR installation before them, in `.github/workflows/ci.yml`, and their rows in the root `AGENTS.md`.
3. Remove the `./packages/c23-compat` reference in the root `tsconfig.json`, the `packages/c23-compat/INVENTORY.md` and `packages/c23-compat/labs/COVERAGE.md` lines in `.prettierignore` and the row in the root README's workspace layout.
4. Delete `packages/c23-compat/` and run `pnpm install` to drop its dependencies from `pnpm-lock.yaml`.
5. Search the repository for `c23-compat` and `c23compat`; nothing should remain.

## Using it from the runtime

`pnpm build` writes `dist/manifest.json` and `dist/c23-compat/`. The runtime:

1. bundles `dist/c23-compat/` with the toolchain and verifies each file against the SHA-256 in the manifest (WEB-02);
2. checks that the manifest's `toolchain` equals the compiler it loads, and refuses to use the overlay otherwise;
3. for a project whose standard is in `standards` (today `c23` and `c2y`), places `c23-compat/` in the compiler's working directory, adds `compileFlags` to every compile step and adds `linkInputs` after the program's object files on the link step;
4. for every other standard, adds nothing.

The overlay is 42 files, 270 KB uncompressed (the archive is 212 KB).

## Known limits

- **`strfroml` formats like `printf("%Lf")`:** in this toolchain both need the program to be linked with `-lc-printscan-long-double`, or the C library stops the program with a message. Linking it by default is a profile decision (CORE-02).
- **Invalid `strfrom*` formats.** C23 leaves anything other than `%[.precision]` followed by one of `a A e E f F g G` undefined. These functions store an empty string, set `errno` to `EINVAL` and return -1.
- **Clang 21 crashes on `fmaximum_numl` and `fminimum_numl`.** It treats them as builtins and cannot lower the long double ones for WebAssembly. Unit `math-minmax` declares them with an assembler name, which makes Clang call the function instead. Remove that once the pinned Clang compiles `__builtin_fmaximum_numl`.
- **No floating-point exceptions.** WebAssembly has none, so the "invalid" and "inexact" exceptions that C23 describes for `fromfp`, `fromfpx` and signaling NaNs cannot be observed. `fromfp` and its relatives raise them where `<fenv.h>` defines them; the `fmaximum` family and `canonicalize` do not, and would need to on a target with exceptions. `iseqsig` with a NaN argument is a domain error, which raises "invalid" too, so here it changes nothing: `errno` stays as it was, since `math_errhandling` has no `MATH_ERRNO` (glibc, whose `math_errhandling` has it, sets `errno` to `EDOM`).
- **`math_errhandling` promises exceptions that do not exist.** The C library sets it to `MATH_ERREXCEPT`, and every C standard since C99 then requires `<fenv.h>` to define `FE_DIVBYZERO`, `FE_INVALID` and `FE_OVERFLOW` (C23 7.12 paragraph 20). This target's `<fenv.h>` cannot, since WebAssembly has no floating-point exceptions, and `MATH_ERRNO` would not be true either: the C library's math functions never set `errno`. So a program that tests `math_errhandling & MATH_ERREXCEPT` and then uses `FE_INVALID` does not compile, in every C standard. Unit `math-version` still defines `__STDC_VERSION_MATH_H__`, because C23 did not change this and the header had the same limit in C17.
- **The C library's `long double` exponentials and logarithms only have `double` precision.** On this target `expl`, `expm1l`, `logl`, `log1pl`, `log2l`, `log10l` and `powl` convert to `double` and back, so their results can be about 2⁶⁰ ulps off, and they overflow at the `double` limits; only `exp2l` of these is a real binary128 function. The hyperbolic functions built on them, `sinhl`, `coshl`, `tanhl`, `asinhl`, `acoshl` and `atanhl`, have the same precision: up to about 2⁶³ ulps off on 200 random arguments each. C23 did not change them, so this module leaves them as they are (fixing them would be a task of its own), but its own `long double` functions do not use them: `exp2m1l`, `log2p1l`, `logp1l` and the others are correctly rounded. `logp1l` and `log1pl` are therefore the same function but not the same results; `logp1` and `logp1f` are `log1p` and `log1pf` exactly, within 0.75 ulp.
- **`long double` exponentials, logarithms and powers are slow.** binary128 arithmetic is done in software in WebAssembly, and the unit's `long double` functions take about 12 to 17 µs a call, and 22 to 24 µs for the powers (3 µs for `rsqrtl`), where the C library's `exp2l` takes 1.5 µs; the `double` and `float` ones take 40 to 100 ns, and 140 to 250 ns for the powers (15 ns for `rsqrt`).
- **`long double` powers are correctly rounded except, in theory, within about 2⁻²⁷ ulp of halfway.** Their error before the last rounding is measured, not proven, and is far too small to be seen otherwise: no such result is known. The `double` and `float` powers check their error bound on every call and compute again in `long double` when it is not small enough (Ziv's strategy). The measurements are in [CONFORMANCE.md](CONFORMANCE.md).
- **`asinpil`, `acospil`, `atanpil` and `atan2pil` are within 2 ulps, not correctly rounded.** They divide the C library's `asinl`, `acosl`, `atanl` and `atan2l` by π, and keep those functions' error: up to 1.75 ulps in the tests. Every other π function, including the `float` and `double` forms of these four, is within 0.501 ulp and correctly rounded in almost every case. Correctly rounded `long double` forms would need their own approximations of the arc functions; they can come later if a course needs them.
- **The C library's `fma` loses the sign of a zero when the product underflows.** `fma(-0x1p-600, 0x1p-600, 0.0)` returns +0, where the exact result is negative and rounds to −0 (glibc gives −0). C23 did not change `fma`, so this module leaves it as it is; the narrowing `ffma`, `ffmal` and `dfmal` do not depend on it. Not reported upstream yet.
- **Single thread.** `call_once` assumes the single-threaded `wasm32-wasip1` target. A threaded target would need the C library's implementation.
- **Tested in Chromium only** (headless Chromium 158, through the same compiler and WASI host), like WEB-01. Firefox and Safari follow with the runtime's browser matrix (F-03, WEB-05).
- **Not everything can be checked automatically.** [CONFORMANCE.md](CONFORMANCE.md#what-the-checks-cannot-prove) lists what the checks cannot prove, such as `restrict` qualifiers (reviewed by hand) and undefined behaviour.
- **Clang 21 does not know `%wN` and `%wfN` yet.** With `-Wformat` (part of `-Wall`) it warns about every `%w32d`, and `-Werror` turns the warning into an error, although the program is valid C23 and runs correctly. Support is pending upstream (llvm-project pull request 199991); until a Clang with it is pinned, the IDE should explain this warning rather than hide it. `%b`, `%B` and the `PRIb`/`SCNb` macros are already checked correctly.
- **Formats with a C23 conversion are slower.** The replacements format each conversion of such a format through the C library separately, so a `printf` with `%b` costs a few C library calls; formats without one cost a single extra check.
- **Numbered arguments (`%1$d`) stop at 9 in `printf` formats with a C23 conversion**, as in musl (its `NL_ARGMAX`), and must not leave gaps or mix with unnumbered ones, as POSIX requires.
- **`stdint-widths` values are for wasm32.** Its test checks each width against the type's size and maximum, so a different target fails the check instead of compiling with wrong values.

## Licence

The files that end up inside compiled programs (everything in `units/`) are licensed under [MIT-0](units/LICENSE), so programs that learners build and share carry no conditions from Klisson. The [labs](labs/README.md) are MIT-0 too ([licence](labs/LICENSE)), so that anyone can copy them. The scripts that build and check the module are part of the Klisson platform and follow the repository's licence, AGPL-3.0-or-later. GNU MPFR (LGPL-3.0-or-later), which `pnpm accuracy` uses as its reference, is only linked into that native test program and never distributed. The package's `license` field, `AGPL-3.0-or-later AND MIT-0`, records both.

C23 references are to ISO/IEC 9899:2024. The implementation is original; no code was copied from other C libraries.

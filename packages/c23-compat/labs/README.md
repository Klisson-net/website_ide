# C23 labs

Short, commented C programs that each show one thing C23 added to the language or the library, with the exact output each one prints. They are examples to read and copy, and together they are the C23 test suite: `pnpm labs` builds every one as strict C23 with the [overlay](../README.md) and compares what it prints with its expected output, in CI on every pull request.

**Task:** REL-12 in the [implementation checklist](https://github.com/Klisson-net/project-info/blob/main/TODO.md).

A lab shows how to use a feature, with typical cases and the mistakes the compiler catches. It does not replace the tests of the [units](../units), which check every function of the overlay exhaustively.

## Running the labs

### With the pinned toolchain

Run these in `packages/c23-compat`, or from the repository root with `pnpm --filter @klisson/c23-compat labs`:

```sh
pnpm labs                                   # build, run and check every lab
pnpm labs nullptr                           # only the labs named, printing what each printed
pnpm labs --markdown > labs/COVERAGE.md     # every lab, then rewrite the coverage list
```

`pnpm labs` uses the compiler and C library of the browser IDE (`@yowasp/clang`, run by Node.js) and runs the programs under the IDE's WASI host, as `pnpm check` does. For each lab it checks that:

1. the program compiles with `-std=c23 -pedantic-errors -Wall -Wextra -Werror` without a single warning;
2. it exits with status 0, writes nothing to standard error and prints exactly `expected.txt`;
3. each of its `fail-*.c` programs does not compile, and the compiler's message contains the text of its `// expect-error:` line.

It also compiles a probe of every language feature that the pinned Clang lacks (below) and checks that the compiler still rejects it, with the same message. A compiler upgrade that brings one of them fails this check, so that its lab gets written. Last, it checks that the labs cover C23, as the next section says.

### From a plain command line

Each lab is one C file, so any Clang that targets WebAssembly can build it. Write the overlay to `dist/` with `pnpm build`, then compile with Clang and a wasi-libc sysroot, adding the overlay's include directory and library, and run the program with a WASI runtime such as [Wasmtime](https://wasmtime.dev/):

```sh
clang --target=wasm32-wasip1 --sysroot=/path/to/wasi-sysroot \
  -std=c23 -pedantic-errors -Wall -Wextra -Werror \
  -isystem dist/c23-compat/include \
  labs/language/nullptr/nullptr.c dist/c23-compat/lib/libc23compat.a \
  -o nullptr.wasm
wasmtime nullptr.wasm
```

Add the `linkFlags` of the lab's `lab.json`, if it has any, at the end. Clang also needs its runtime library for WebAssembly, `libclang_rt.builtins` (on Debian and Ubuntu, the `libclang-rt-21-dev-wasm32` package for Clang 21).

The overlay is checked against the C library of the pinned toolchain (wasi-libc `93bd1f60`, in `@yowasp/clang` 21.1.4-3), so use that sysroot or run `pnpm check` with yours first. The `@yowasp/clang` package holds that C library in `gen/llvm-resources.tar`. Make a sysroot of its two `wasm32-wasip1` folders only: the archive's `include` folder also holds the pinned Clang's own headers, such as `stdatomic.h` and `stdckdint.h`, which would hide those of your Clang.

```sh
mkdir -p /tmp/yowasp /tmp/wasi-sysroot/include /tmp/wasi-sysroot/lib
tar -xf node_modules/@yowasp/clang/gen/llvm-resources.tar -C /tmp/yowasp
cp -r /tmp/yowasp/include/wasm32-wasip1 /tmp/wasi-sysroot/include/
cp -r /tmp/yowasp/lib/wasm32-wasip1 /tmp/wasi-sysroot/lib/
```

Built this way with Clang 21.1.8 and run with Wasmtime 51, every lab prints its expected output and every `fail-*.c` is refused with its message, as with `pnpm labs`.

The language labs need no overlay: a C23 compiler and its C library build them, such as Clang 21 on Linux. GCC 14 builds all but two: it lacks `#embed`, which GCC 15 adds, and gives `__STDC_VERSION__` its draft value, 202000. A library lab needs a C library that has the functions it shows.

## What the labs cover

Two lists in the package name everything that C23 added, by stable IDs that the labs give in their `lab.json`:

- [language.ts](../language.ts): the features of the language, from `nullptr` to `#embed`, grouped as keywords, types, declarations, functions, attributes, literals, preprocessor and floating point. The features that the pinned Clang does not support are listed there too, each with the reason and a probe program, such as storage-class specifiers in compound literals (`(static int){42}`), the `unsequenced` and `reproducible` attributes, and the optional decimal and interchange floating types.
- [inventory.ts](../inventory.ts): the additions to the library, function by function and macro by macro, with whether the pinned C library or a unit of the overlay provides each one ([INVENTORY.md](../INVENTORY.md)).

[annex-m.ts](../annex-m.ts) maps each change of Annex M.2 of C23, the standard's own list of what changed, to those features and items, or says why no program can show it (such as `realloc` with a size of zero becoming undefined).

Every language feature that the pinned Clang supports, and every library item that the pinned toolchain or a unit of the overlay provides, has at least one lab, and a lab claims only features and items that are there: `pnpm test` and `pnpm labs` fail otherwise. The rest wait for the toolchain: a feature that Clang lacks, an item planned for a later task (REL-01d), or an item that C23 makes optional and this target does not provide. [COVERAGE.md](COVERAGE.md) lists them all, each with its labs or the reason that none shows it, and the changes of Annex M.2 with their labs. `pnpm labs --markdown` writes it, and `pnpm test` checks that it is up to date.

## Layout of a lab

A lab is one folder in `labs/language/` (features of the language, such as `nullptr` or `#embed`) or `labs/library/` (functions, macros and types of the standard headers). Nothing else lists the labs, so adding the folder is the whole change.

```text
labs/language/nullptr/
  lab.json        "title": one line for people;
                  "language": the C23 language features it shows (IDs in language.ts);
                  "library": the C23 library items it shows (IDs in inventory.ts);
                  "linkFlags": extra link arguments, such as -lc-printscan-long-double
                  (optional). A lab shows at least one feature or item.
  nullptr.c       the program, named after the folder
  expected.txt    its exact standard output
  fail-*.c        programs that must not compile (optional): what C23 rejects, or what
                  the compiler warns about; the first line gives the message:
                  // expect-error: ...
  other files     data that the programs #include or #embed (optional)
```

## Writing a lab

- **Open with a comment** that names the feature and its C23 clause, says in a few sentences what it does, and says when to use it, in a paragraph that starts with "When to use it:", then `SPDX-License-Identifier: MIT-0`. Copy an existing lab of the same kind.
- **Keep it short and typical.** Show the feature as a program would use it, print results that a reader can check by hand, and put what the compiler rejects in a `fail-*.c`.
- **Print only what C23 specifies**, so that the expected output is the same with every conforming compiler and C library: no addresses, no sizes of `long` or of `long double`, no implementation-defined values unless the lab is about them and says so.
- **Compile cleanly with the strict flags.** A lab may silence one warning that the pinned Clang wrongly gives on valid C23, such as `-Wformat` on `%w32d`, with `#pragma GCC diagnostic ignored`, and only with a comment just before it that says why.
- **Need nothing at run time:** no arguments, no standard input, no files. A program reads its data from strings, or embeds it with `#embed`.
- **Work out the expected output by hand** from the C23 text, before running the lab. When the two differ, find out which one is wrong.

## Adding a lab

1. Create `labs/<kind>/<id>/` with `lab.json`, `<id>.c` and `expected.txt`, and `fail-*.c` files where they help.
2. Run `pnpm labs <id>` until it passes, then `pnpm labs --markdown > labs/COVERAGE.md` and `pnpm test`.
3. Commit with the task ID, COVERAGE.md included.

A new unit, or a toolchain upgrade that brings a feature or an item, needs its lab in the same change: until one shows it, `pnpm test` says `no lab shows "X"`. An existing lab may take it, in its `lab.json`, where the lab already shows it or is the natural place for it.

## Licence

The labs are licensed under [MIT-0](LICENSE): copy them into your own projects without conditions. C23 references are to ISO/IEC 9899:2024.

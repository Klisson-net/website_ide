# Klisson browser IDE

Klisson (pronounced /kli.sɔ̃/, "K-Li-SSON") is a planned, free C and C++ workspace that runs on your own computer. This repository holds the browser IDE and the portable TypeScript packages it shares with the desktop app and the Academy.

**Current preview.** The IDE compiles one C17 file with Clang and runs it in the browser after a [verified compiler download](packages/toolchain/README.md). Enter standard input before pressing **Run**. A program can read it with `scanf` until it reaches the end of the supplied text. The IDE streams standard output and standard error as the program writes them. **Stop** interrupts the run and keeps the output already received. The program works in a folder of its own, which the page lists after the run, and gets nothing else from the browser: a program that asks for more, such as network access, is not started. See [how the runtime handles streams, limits, capabilities and files](packages/browser-runtime/README.md).

The preview uses a plain text area. Saving, a terminal that accepts input during execution and C++ support are still planned. The [project handbook](https://github.com/Klisson-net/project-info) records the product decisions, and its [implementation checklist](https://github.com/Klisson-net/project-info/blob/main/TODO.md) defines the tasks.

### Compiler messages (IDE-10)

Click an underlined error or warning, or press Ctrl+F8 (Command+F8 on a Mac) to cycle through messages and Enter to open one. The editor puts the caret at the reported position. The numbers in the transcript are Clang's original line and byte column. The editor accounts for UTF-8, including accented letters, before moving the caret.

If you edit the source during or after a build, the previous messages stay visible. Run again or restore the exact draft to enable navigation. Messages without a valid position in `main.c` stay as text. Program output is always separate and cannot create navigation buttons.

### Keyboard commands (F-14a)

| Action                            | Windows, Linux and ChromeOS | macOS               |
| --------------------------------- | --------------------------- | ------------------- |
| Run the current draft             | Ctrl+Enter                  | Command+Enter       |
| Stop the current build or program | Ctrl+Shift+Enter            | Command+Shift+Enter |
| Focus the next compiler message   | Ctrl+F8                     | Command+F8          |

Run and Stop work from the source and standard input boxes. Focus stays where you were typing. The buttons show the active shortcuts. When the browser includes buttons in the Tab order, you can also use Tab and then Enter or Space. [How commands are bound](packages/core/README.md#workspace-commands-f-14a).

## Requirements

| Tool    | Version              | Where it is pinned                                                              |
| ------- | -------------------- | ------------------------------------------------------------------------------- |
| Node.js | 26.14.0 (Active LTS) | `.nvmrc`; `engines` accepts 26.14 or newer within Node 26                       |
| pnpm    | 12.26.0              | `packageManager` in `package.json`, with its integrity hash in `pnpm-lock.yaml` |

Node 26 no longer ships Corepack. Install pnpm with its [installation guide](https://pnpm.io/installation). An installed pnpm 10 or newer switches to the pinned release automatically.

## Getting started

```sh
pnpm install --frozen-lockfile
pnpm build   # production build in apps/ide/dist, C toolchain bundle included
pnpm dev     # start the IDE at http://localhost:5173
```

Run in the IDE needs the C toolchain bundle, which `pnpm build` makes. To build only the bundle, run `pnpm --filter @klisson/toolchain bundle`.

## Checks

| Command             | What it checks                                                                |
| ------------------- | ----------------------------------------------------------------------------- |
| `pnpm format:check` | Formatting with Prettier (`pnpm format` fixes it)                             |
| `pnpm lint`         | ESLint with type-aware rules; any warning fails                               |
| `pnpm test`         | Unit tests with Vitest across the workspace                                   |
| `pnpm typecheck`    | Strict TypeScript across every project (`tsc --build`)                        |
| `pnpm build`        | Production build                                                              |
| `pnpm test:e2e`     | Playwright browser tests against the production build; run `pnpm build` first |

GitHub Actions runs all of them on every pull request and on pushes to `main`. A failure in any of them fails the check.

The first `pnpm test:e2e` on a machine needs the browsers: run `pnpm --filter @klisson/ide exec playwright install chromium firefox webkit` (on Linux, `--with-deps` also installs the system libraries they need). The browser tests (the IDE's [run tests](apps/ide/e2e/run.e2e.ts) and the [toolchain bundle check](packages/toolchain/README.md#browser-check)) run in Chromium, Firefox and WebKit, the engines of the [target browsers](https://github.com/Klisson-net/project-info/blob/main/docs/architecture.md#first-targets); `pnpm test:e2e --project=chromium` runs one of them. CI runs all three on Linux, and WebKit again on macOS. Branded Chrome and Edge, Safari itself and Firefox ESR are not part of these tests.

## Workspace layout

| Path                       | Contents                                                                     |
| -------------------------- | ---------------------------------------------------------------------------- |
| `apps/ide`                 | Browser IDE application (React, Vite, TypeScript)                            |
| `packages/core`            | Portable project model: stable project and file IDs, manifest format         |
| `packages/storage`         | Record envelope, migrations and data inventory (F-13)                        |
| `packages/toolchain`       | Pinned, digest-checked C toolchain bundle and its loader (WEB-02)            |
| `packages/browser-runtime` | Builds and runs one C17 file in browser workers with that bundle (WEB-05)    |
| `packages/*`               | Portable shared packages, added as tasks need them                           |
| `experiments/*`            | Frozen evaluation records (WEB-01), each with its own toolchain and lockfile |

The C23 compatibility module, C23 library functions that wasi-libc lacks, has its own repository, [C23_compat](https://github.com/S-L-A-K-E-R/C23_compat). `packages/toolchain` takes its overlay from one of its releases, pinned like any other package ([The C23 overlay](packages/toolchain/README.md#the-c23-overlay)).

Shared tool versions live in the `catalog` section of `pnpm-workspace.yaml`. The [repository and package map](https://github.com/Klisson-net/desktop-ide/blob/main/docs/repositories-and-packages.md) lists the proposed packages and the dependencies each may have.

TypeScript stays on 6.0 until typescript-eslint supports TypeScript 7.

## Contributing

Follow the handbook's [incremental development policy](https://github.com/Klisson-net/project-info/blob/main/docs/development-workflow.md): one checklist task per change, with its tests and evidence.

## Licence

This repository is licensed under the GNU Affero General Public License, version 3 or any later version (AGPL-3.0-or-later). See [LICENSE](LICENSE). Contributions are accepted under the same licence. The handbook explains [what each Klisson licence covers and how to ask for commercial permissions](https://github.com/Klisson-net/project-info/blob/main/docs/source-and-permissions.md).

# Working on the Klisson browser IDE

This repository holds the Klisson browser IDE and the portable TypeScript packages it shares with the desktop app and the Academy. These are its local instructions. They add to the project-wide policy and never replace it.

## Read the central policy first

The project-wide instructions for every assistant (Claude, Codex, ChatGPT and others) are in the handbook repository:

- [Shared agent instructions (AGENTS.md)](https://github.com/Klisson-net/project-info/blob/main/AGENTS.md): stack, reading order, rights and handoff rules. Read it before changing anything.
- [Incremental development policy](https://github.com/Klisson-net/project-info/blob/main/docs/development-workflow.md): the mandatory "one brick at a time" workflow.
- [Implementation checklist (TODO.md)](https://github.com/Klisson-net/project-info/blob/main/TODO.md): task IDs and their "done when" criteria.

If you cannot open these links, stop and ask for the handbook instead of guessing its rules. Where this file and the central policy differ, the central policy wins.

In short: one checklist task per change and per commit, with its tests and documentation; the task ID in the commit subject, as in `feat(CORE-01): …` or `docs(F-08): …`; no unrelated refactoring, renaming, reformatting or dependency upgrades; commit and push only when the founder authorizes it.

## Setup

Node.js and pnpm are pinned. Use exactly these versions:

| Tool    | Version | Pinned in                                  |
| ------- | ------- | ------------------------------------------ |
| Node.js | 26.14.0 | `.nvmrc` (`engines` accepts 26.14 to < 27) |
| pnpm    | 12.26.0 | `packageManager` in `package.json`         |

```sh
pnpm install --frozen-lockfile
pnpm dev     # IDE at http://localhost:5173
pnpm build   # production build in apps/ide/dist
```

## Checks to run before handing off

CI (`.github/workflows/ci.yml`) runs all of these on every pull request. Run the ones your change touches, and report which ones you actually ran.

| Command                                   | What it checks                                                                   |
| ----------------------------------------- | -------------------------------------------------------------------------------- |
| `pnpm format:check`                       | Prettier formatting, Markdown included (`pnpm format` fixes it)                  |
| `pnpm lint`                               | ESLint with type-aware rules; any warning fails                                  |
| `pnpm test`                               | Vitest unit tests across the workspace                                           |
| `pnpm typecheck`                          | Strict TypeScript across every project (`tsc --build`)                           |
| `pnpm build`                              | Production build                                                                 |
| `pnpm test:e2e`                           | Playwright browser tests in Chromium, Firefox and WebKit; run `pnpm build` first |
| `pnpm --filter @klisson/toolchain bundle` | C toolchain bundle: reproducible, within budget and equal to `src/pinned.ts`     |

The first `pnpm test:e2e` on a machine needs `pnpm --filter @klisson/ide exec playwright install chromium firefox webkit` (on Linux, add `--with-deps` for the system libraries). `pnpm test:e2e --project=chromium` runs one engine.

## Repository rules

- **Layout.** `apps/ide` is the React and Vite app. `packages/*` are portable packages that must not depend on the browser app. Shared tool versions live in the `catalog` of `pnpm-workspace.yaml`; reference them with `catalog:`.
- **Experiments are frozen.** `experiments/*` are evaluation records (WEB-01) with their own toolchain and lockfile. Do not edit, format or upgrade them as part of other work.
- **Exact bytes.** `packages/core/fixtures/` must keep its exact bytes. Do not reformat it by hand.
- **C23 compatibility module.** It has its own repository, [S-L-A-K-E-R/C23_compat](https://github.com/S-L-A-K-E-R/C23_compat), and comes here as a pinned release of its `c23-compat` package. Change its units there, then move to the new release here, as `packages/toolchain/README.md` says ("The C23 overlay"). Its compiler version must match the browser compiler's: a compiler upgrade happens there first.
- **Toolchain bundle.** A change to anything the bundle contains (compiler, sysroot, the c23-compat release, notices) changes its pinned manifest digest: run `pnpm --filter @klisson/toolchain bundle --update-pin` and commit `packages/toolchain/src/pinned.ts` with the change. See `packages/toolchain/README.md`.
- **Pinned versions.** TypeScript stays on 6.0 until typescript-eslint supports 7. GitHub Actions are pinned by commit SHA. A dependency change needs its own task and review.
- **Licences.** Platform code is AGPL-3.0-or-later (`LICENSE`). Files that end up inside compiled student programs, such as the C23 compatibility runtime, are MIT-0. Keep each file's licence as stated.

# @klisson/toolchain

The C toolchain bundle for the browser IDE: one versioned folder with the compiler, the C sysroot, the C23 compatibility overlay and their licences, described by a manifest that pins the size and SHA-256 of every file. The package also holds the loader that downloads a bundle, verifies it before anything uses it, and keeps the verified files in the browser for the next visit.

**Tasks:** WEB-02 — Package pinned compiler, linker and sysroot, WEB-03 — Add download progress, cancellation and retry, and WEB-04 — Cache compiler assets separately from source, in the [implementation checklist](https://github.com/Klisson-net/project-info/blob/main/TODO.md). **Status:** the browser IDE loads the bundle through the [browser runtime](../browser-runtime/README.md) (WEB-05). Hosting and updates are WEB-15.

## What a bundle contains

`pnpm bundle` writes `dist/bundle/<id>/`, for example `dist/bundle/c-yowasp-clang-21.1.4-3-69cdecae97ab/`:

| File               | Role       | Contents                                                                                                 | Size    | gzip    |
| ------------------ | ---------- | -------------------------------------------------------------------------------------------------------- | ------- | ------- |
| `manifest.json`    |            | What the bundle is, and the size and SHA-256 of every file below                                         | 7.4 KB  |         |
| `llvm.core.wasm`   | `compiler` | Clang 21.1.4 and LLD, unchanged from `@yowasp/clang` 21.1.4-3                                            | 72.7 MB | 22.1 MB |
| `llvm.core2-4`     | `compiler` | Three small modules of the same build (`llvm.core2.wasm`, `llvm.core3.wasm`, `llvm.core4.wasm`)          | 44 KB   | 16 KB   |
| `sysroot-c.tar`    | `sysroot`  | wasi-libc headers and libraries, Clang's own headers, compiler-rt; no C++ standard library               | 11.0 MB | 1.4 MB  |
| `c23-compat.tar`   | `overlay`  | The C23 overlay of the pinned [c23-compat](#the-c23-overlay) release, for `-std=c23` and `-std=c2y` only | 317 KB  | 88 KB   |
| `NOTICES.txt`      | `notices`  | Licence texts of everything above ([notices/](notices))                                                  | 114 KB  | 11 KB   |
| **Total download** |            |                                                                                                          | 84 MB   | 23.6 MB |

Sizes are from `pnpm bundle` (gzip level 9). The C package's budget is 30 MB compressed ([architecture, "First targets"](https://github.com/Klisson-net/project-info/blob/main/docs/architecture.md)); `pnpm bundle` fails above it.

**C only.** A project is C or C++, never both, so a C project must not download the C++ standard library. `sysroot-c.tar` is `@yowasp/clang`'s `llvm-resources.tar` with the C++-only entries left out ([scripts/sysroot.ts](scripts/sysroot.ts): libc++ headers and libraries, libc++ module sources and CUDA's C++ wrappers; 1,923 of 2,462 entries, 17.2 of 27.7 MB of file data). Every other entry is copied byte for byte and in order. The C++ add-on (WEB-11) will be packed from the entries left out.

**Reproducible.** The same inputs give the same bytes: the compiler files are copied, the sysroot entries are copied, and the overlay archive is written with sorted paths, zero timestamps and fixed owners and modes ([src/tar.ts](src/tar.ts)). The bundle ID ends with the first 12 hexadecimal digits of a SHA-256 over every file's name and digest, so different content always gets a different folder.

## Trust chain

1. The app's own code, served from its origin under its Content Security Policy, contains the bundle ID and the SHA-256 of its `manifest.json` ([src/pinned.ts](src/pinned.ts), generated).
2. `loadVerifiedBundle` downloads `<base>/<id>/manifest.json` and refuses it unless its SHA-256 is the pinned one. It then checks the manifest's structure strictly: known format and version, safe file names, one sysroot, licence notices, and no unknown keys.
3. It downloads each file the manifest lists, stops reading as soon as a file is longer than declared, and refuses any file whose size or SHA-256 differs.
4. It returns all files or throws a `BundleError` (`download`, `manifest-digest`, `manifest-invalid`, `file-size`, `file-digest` or `cancelled`, with the file's name). Nothing is activated from a partial or altered bundle.

A later task can replace the pinned digest with a signed manifest, so that the bundle can be updated without an app release (F-09, WEB-15).

## Progress, cancellation and retry

`new BundleDownload(baseUrl, pin, options).load(signal)` is the same download with control over it ([src/verify.ts](src/verify.ts)); `loadVerifiedBundle` is a one-shot shortcut.

- **Progress.** `onProgress` receives the file being loaded, its attempt number, the bytes received out of the bundle's total, from the manifest to the last byte, and its `source`: `network` while it downloads, `cache` once if it came from the cache below. The total is 0 until the manifest is verified.
- **Cancellation.** Aborting the `AbortSignal` stops the current request, a retry wait or a read within one chunk, and `load` rejects with `cancelled`.
- **Automatic retries.** A network failure, an interrupted or short download, and HTTP 408, 429 or 5xx are retried twice per file, after 1 s and then 2 s (`retries`, `retryDelayMs`). A wrong digest, a file longer than declared, a changed manifest and other HTTP errors are not retried: the same server would send the same answer. `BundleError.retryable` tells the app whether offering "Try again" makes sense.
- **Trying again.** Calling `load` again on the same `BundleDownload` keeps the verified manifest and files and downloads only the rest, starting the interrupted file from its beginning. Only one `load` runs at a time.
- **Never half a bundle.** `load` resolves only when every file is verified. A cancelled or failed download leaves nothing for the compiler to use, and the download runs in a worker, apart from the page and its documents.

## Cache between visits

With `store: cacheStorageStore()`, a `BundleDownload` keeps the verified bundle in the browser and uses it again on later visits ([src/cache.ts](src/cache.ts)).

- **Apart from documents.** The files go into a Cache Storage cache of their own, `klisson-toolchain`, under keys such as `https://toolchain.klisson.invalid/<bundle ID>/<file>`, a reserved domain that no request reaches. Documents will be kept elsewhere, in OPFS and IndexedDB (IDE-11, IDE-21). Clearing this cache never touches them, and if the browser evicts it, the next visit simply downloads again.
- **Checked going in and coming out.** Only verified files are stored. On every load, the stored manifest must have the pinned SHA-256, and each stored file must have the manifest's size and SHA-256. Stored files are read with the same size limit as downloads. A copy that fails is deleted and downloaded again, and the other stored files are still used.
- **Warm load.** When the whole bundle is stored and intact, `load` makes no request at all.
- **Versions never mix.** Keys start with the bundle ID, and every file is checked against the pinned manifest anyway.
- **Store failures are not errors.** Without Cache Storage (outside a secure context, or when the browser refuses it) or when storage is full, the loader downloads as before.

## Using a bundle

`@yowasp/clang` fetches its files from URLs next to its own module. Two pieces make it use the verified bundle instead, and only it:

- **[vite-plugin.ts](vite-plugin.ts)** (`yowaspAssets()`) rewrites those URLs in the app build to `klisson-toolchain:/<file>`, an address that no network request can reach. Vite therefore no longer copies the unverified toolchain (C++ library included) into the app, and nothing can download it by mistake. The build fails if `@yowasp/clang` ever locates its files differently.
- **`createToolchainFetch(bundle)`** ([src/activate.ts](src/activate.ts)) answers those addresses from the verified files and refuses every other request. A dedicated compiler worker installs it as its global `fetch` and only then imports `@yowasp/clang`, which keeps that `fetch`. From then on the worker has no network access at all.

For a project whose standard is in an overlay's `standards`, the runtime adds the overlay's files to the compiler's working directory (`overlayFiles` checks each against the manifest), its `compileFlags` to every compile step and its `linkInputs` after the program's objects on the link step ([the rules of c23-compat's manifest](https://github.com/S-L-A-K-E-R/C23_compat/blob/main/README.md#the-manifest)).

**Serving the bundle.** `toolchainBundle()`, also in [vite-plugin.ts](vite-plugin.ts), serves the pinned bundle to an app at `<base>toolchain/<bundle ID>/`: from `dist/bundle/` while `vite` runs, and copied into the build output so that `vite preview` or a static host serves it too. It serves and copies only `manifest.json` and the files it lists, and fails unless that manifest has the pinned SHA-256, so an app cannot ship a bundle its own loader would refuse. Build the bundle first. Hosting it elsewhere, with the right headers, is WEB-15.

[check/worker.ts](check/worker.ts) shows the whole sequence, and the browser runtime's compiler worker does the same for the IDE.

## Commands

| Command                                                | What it does                                                                                              |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @klisson/toolchain bundle`              | Builds `dist/bundle/<id>/`, prints sizes, and fails if it is over budget or differs from `src/pinned.ts`. |
| `pnpm --filter @klisson/toolchain bundle --update-pin` | The same, but rewrites `src/pinned.ts`. Commit it with the change that caused it.                         |
| `pnpm --filter @klisson/toolchain build`               | `bundle`, then builds the check page in `dist/check/` with the bundle beside it.                          |
| `pnpm --filter @klisson/toolchain test`                | Unit tests: manifest parser, loader, cache, archive format, C sysroot split, Vite plugins, pin.           |
| `pnpm --filter @klisson/toolchain test:e2e`            | The browser check below. Run `build` first.                                                               |

`bundle` takes the C23 overlay already built, from the `c23-compat` package that `pnpm install` downloads ([The C23 overlay](#the-c23-overlay)).

**When the pin changes.** Any change to a bundled file changes the manifest, so `bundle` fails until `src/pinned.ts` is updated. That includes upgrading `@yowasp/clang` (also add its C library revision to `LIBC_BY_YOWASP` in [scripts/bundle.ts](scripts/bundle.ts) after checking it) and moving to another c23-compat release. Removing the C23 overlay altogether means deleting its entry in `scripts/bundle.ts` and the `c23-compat` dependency; the manifest format allows a bundle without overlays.

## The C23 overlay

The overlay comes from [c23-compat](https://github.com/S-L-A-K-E-R/C23_compat), the C23 compatibility module, which has its own repository since REL-11. `package.json` names one of its releases by the address of the release's package file, and `pnpm-lock.yaml` records that file's hash (`integrity`), so `pnpm install --frozen-lockfile` refuses any other bytes. The package holds the overlay already built, `dist/c23-compat/` with its `dist/manifest.json`, and no code.

`bundle` reads the package through its exports (`c23-compat/manifest.json`, `c23-compat/LICENSE` and `c23-compat/package.json`). It refuses the package unless its manifest has a format it reads, the overlay was built for the bundled `@yowasp/clang`, and every overlay file has the SHA-256 that the manifest gives. `NOTICES.txt` names the release and links to its source.

To move to another release:

1. Change the address in `package.json` to the new release's `.tgz` file, and run `pnpm install` to update `pnpm-lock.yaml`.
2. Run `pnpm --filter @klisson/toolchain bundle --update-pin`. `NOTICES.txt` changes with the version, and `c23-compat.tar` as the release's changelog says.
3. Run `pnpm test`, `pnpm build` and `pnpm test:e2e`.
4. Commit `package.json`, `pnpm-lock.yaml` and `src/pinned.ts` together.

A release is built for one `@yowasp/clang` version, which its manifest's `toolchain` names. A compiler upgrade therefore happens in c23-compat first, as a new major version, and then here, with `@yowasp/clang` and the new release together.

## Browser check

`pnpm test:e2e` serves `dist/check/` with `vite preview` and runs [e2e/bundle.e2e.ts](e2e/bundle.e2e.ts) in a fresh profile of Chromium, Firefox and WebKit for each case, under the same Content Security Policy the IDE uses:

| Case                   | Expected                                                                                                                                                                                                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean download         | The manifest and its 7 files are each downloaded once, and nothing else; `clang --version` equals the manifest's; strict C17 hello world and a strict C23 `<stdbit.h>` program compile, link and run; the worker's other requests are refused |
| Without the overlay    | The same C23 program fails with `'stdbit.h' file not found`                                                                                                                                                                                   |
| C++ with the C bundle  | `#include <iostream>` fails with `'iostream' file not found`                                                                                                                                                                                  |
| One bit changed        | `file-digest` on `sysroot-c.tar`; the toolchain's JavaScript is never loaded                                                                                                                                                                  |
| One byte missing       | Retried twice, then `file-size` on `llvm.core4.wasm`                                                                                                                                                                                          |
| Manifest edited        | `manifest-digest`; no other file is downloaded                                                                                                                                                                                                |
| Manifest missing (404) | `download` on `manifest.json`, not retried                                                                                                                                                                                                    |
| Cancel, then Try again | Cancelled while `sysroot-c.tar` is downloading: the draft typed in the page and the page itself are unchanged and the toolchain is not loaded; Try again downloads only `sysroot-c.tar` and the rest, then builds                             |
| Connection reset       | `llvm.core3.wasm` fails once and is retried automatically; everything else is downloaded once                                                                                                                                                 |
| Server busy (503) ×3   | Rejected as retryable after the automatic retries; Try again downloads only `NOTICES.txt`, then builds                                                                                                                                        |
| Second visit           | After a reload, no bundle file is requested: all 8 come verified from the `klisson-toolchain` cache, the only cache the page created, and C17 and C23 still build                                                                             |
| Damaged cache          | One bit changed in the cached `sysroot-c.tar`, one byte cut from `llvm.core2.wasm` and a space added to the manifest: after a reload only those three are downloaded again, and the visit after that downloads nothing                        |

## Known limits

- **Browser engines, not branded browsers.** The browser check runs in Playwright's Chromium, Firefox and WebKit, on Linux in CI and in WebKit on macOS too. Branded Chrome and Edge, Safari itself and Firefox ESR are not covered.
- **Private browsing.** In WebKit's ephemeral test contexts, which behave like private browsing, the cache the worker filled was empty again after a reload, so every visit downloads the bundle; the two cache cases therefore use a persistent profile, like an ordinary browser window. Safari's own private windows are not tested.
- **Older bundles stay cached.** A new bundle ID does not remove the previous bundle's files. Removing them, while keeping the last usable bundle during an update, is WEB-15.
- **The page itself is not cached.** A warm load still needs the server for the app's HTML and JavaScript. Working offline is WEB-13 and WEB-15.
- **Secure contexts only.** Cache Storage needs HTTPS or `localhost`; elsewhere every visit downloads the bundle.
- **Checking costs time.** Every load hashes the 84 MB bundle again, cached or not. Load times on classroom hardware are WEB-13's.
- **Drafts.** The IDE does not save drafts yet (IDE-11). The browser check shows that a cancelled or failed download leaves the page and an unsaved draft in it untouched, which is what WEB-03 requires of the download; persistence itself is tested with IDE-11.
- **No partial-file resume.** An interrupted file is downloaded again from its start, not with an HTTP range request.
- **Peak memory.** The loader holds the whole bundle (84 MB) until the toolchain has taken its copy. Measuring compiler memory is WEB-12.
- **The URL rewrite depends on `@yowasp/clang`'s internals.** The Vite plugin and its unit test fail loudly if they change.
- **The manifest is pinned, not signed.** A new bundle needs an app release until signed manifests exist.
- **Licences.** `NOTICES.txt` covers what the bundle redistributes. The YoWASP packaging's licence is still an open question (its repository says Apache-2.0, its `package.json` ISC; F-07), and its licence text is from the repository's default branch because the package has no tag for 21.1.4-3. The notices for the app's own JavaScript, including the YoWASP runtime and `@bjorn3/browser_wasi_shim`, are F-07's.

## Licence

The scripts and loader are part of the Klisson platform: AGPL-3.0-or-later. The files in [notices/](notices) are unmodified licence texts of the third-party software they name.

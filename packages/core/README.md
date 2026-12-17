# @klisson/core

Portable Klisson contracts. This package must run unchanged in a browser, a worker, Node.js and the desktop webview, so its sources use only ECMAScript 2023: no DOM, no Node.js and no wall-clock time. `tsconfig.lib.json` leaves out the DOM and Node.js types, so the typecheck fails if the sources use them.

## Project file model (CORE-01)

A **project** has a stable project ID and an ordered list of files. Each **file** has a stable file ID, a project-relative path and its contents as bytes.

- IDs never change when a file is renamed or moved, so diagnostics, notebook cells and exercises can refer to a file by ID. New IDs are `prj_` or `fil_` followed by 128 random bits in lowercase hexadecimal, from a random source the caller passes in, such as `globalThis.crypto`.
- Paths are kept exactly as stored. The model compares them as exact strings and never normalizes case, Unicode or `.` segments.
- File bytes are never decoded or re-encoded. Line endings, byte-order marks and a missing final newline survive a round trip.

The **manifest** records the project ID and each file's ID and path, in project order. File bytes are stored separately under their paths. `serializeProjectManifest` writes it deterministically, so saving an unchanged project reproduces the same manifest bytes.

```json
{
  "format": "klisson-project",
  "formatVersion": 0,
  "projectId": "prj_3e1e0f9139fd77012d1d5774efab74eb",
  "files": [{ "id": "fil_d639a673435a0a4ba8c819b537446179", "path": "main.c" }]
}
```

Format version 0 is experimental. `parseProjectManifest` reports every problem it finds with a code, a message and a JSON Pointer. It rejects unknown fields rather than dropping them on the next save, and refuses other formats and versions without changing the input.

### Fixtures

`fixtures/projects` holds a C17 and a C++17 multi-file project with CRLF line endings, a UTF-8 byte-order mark, non-ASCII text and a header without a final newline. `.gitattributes`, `.editorconfig` and `.prettierignore` exempt them from line-ending conversion and formatting. The tests check that each fixture round-trips byte for byte.

### Not covered yet

| Topic                                                                 | Task           |
| --------------------------------------------------------------------- | -------------- |
| Rejecting unsafe paths (`..`, absolute, case or Unicode collisions)   | CORE-08        |
| Size limits for manifests and files                                   | CORE-08        |
| Immutable source snapshots for runs                                   | CORE-03        |
| Language standard and toolchain profile                               | CORE-02        |
| Where the manifest is stored, and files on disk that it does not list | IDE-11, IDE-14 |
| Duplicate keys inside a manifest object (`JSON.parse` keeps the last) | Open           |

## Record and profile IDs (F-13)

`createRecordId` and `createProfileId` make the IDs of stored records (`rec_`) and local profiles (`prf_`), in the same form as project and file IDs. A record ID is never a storage counter, so records from different devices and exports never collide. All of a learner's data belongs to a profile ID, even while a device has only one profile. [`@klisson/storage`](../storage/README.md) uses both in its record envelope.

## Compiler diagnostics (CORE-04)

A `Diagnostic` carries a severity, message, original location (if given) and a nullable editor range. Only a non-null range names a project file by its stable ID. A linker error can have no location, and a message about a system header can have a location without an editor range.

Call `sourceMapper(sources)` once per build with the **exact text compiled**, keyed by project path and file ID. Preserve line endings and any UTF-8 byte-order mark when decoding bytes. Omit files that cannot be decoded as UTF-8. Pass the returned function a relative path, start and optional exclusive end. The input positions count lines and UTF-8 bytes from one. The result counts lines and UTF-16 columns from one and UTF-16 offsets from zero. A missing end gives a caret. For example, after `é🌍` on line one, byte column 7 maps to editor column 4 and offset 3.

The mapper indexes lines on demand. A path outside the supplied set, an ambiguous path, a position inside a multibyte character, a reversed range or a position past a line returns `null`. It never opens a file. The caller must match the build to the editor revision before navigating. The [browser adapter](../browser-runtime/src/diagnostics.ts) reads the compiler's plain text, keeping compiler-specific parsing out of this package.

## Workspace commands (F-14a)

`commandRegistry(platform, definitions, overrides)` binds stable command IDs to label keys, availability, per-platform shortcuts and actions for the current workspace state. A control gets its binding by ID. The keyboard goes through the same invocation and availability check. A host should consume the event only when `handleKey` returns true. The browser adapter also checks AltGraph.

Override a shortcut by ID or pass `null` to remove it. Bindings use the names from `aria-keyshortcuts`, for example `Control+Shift+Enter` or `Meta+K`. The current grammar allows Control or Meta, optional Shift, and Enter, A–Z, 0–9 or F1–F12. The two defaults use Enter so they need no layout-specific letter, digit or punctuation. Some combinations may already belong to the browser or operating system.

Construct a new registry before applying changes. A swap can be made in one operation. An invalid chord raises a RangeError and a duplicate raises a `ShortcutConflict` naming both commands. The previous registry still works. The settings editor, validation of persisted preferences and storage are deferred to IDE-17. This package never reads the keyboard or device storage directly.

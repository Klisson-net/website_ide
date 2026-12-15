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

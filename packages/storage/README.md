# @klisson/storage

Portable storage contracts (F-13): the envelope every stored record and exported file is written in, record kinds with their migrations, the inventory of every place Klisson keeps data, and a record store that runs over any backend. Like `@klisson/core`, this package uses only ECMAScript 2023 plus the platform's `TextEncoder` and `TextDecoder`, so it runs unchanged in a browser, a worker, Node.js and the desktop webview. The platform adapters (IndexedDB and the origin private file system) come with IDE-21.

Why it exists: once a release writes drafts, settings or progress into a learner's browser, those bytes stay there for years and cannot be fixed in place. The handbook's [stored data rule](https://github.com/Klisson-net/project-info/blob/main/docs/long-term-foundations.md#1-stored-data-and-exchanged-files-carry-a-version) explains the reasoning; this package is its first implementation.

## The record envelope

Every record Klisson stores, such as settings, draft metadata or progress, and every file it exports, such as a project archive's index or a progress backup, is one UTF-8 JSON object:

```json
{
  "format": "klisson-record",
  "envelope": 0,
  "kind": "test.note",
  "formatVersion": 2,
  "id": "rec_00000000000000000000000000000a02",
  "revision": 1,
  "writer": "0.3.0",
  "profile": "prf_5e1f0c2a9b8d4e3f7a6b5c4d3e2f1a0b",
  "body": { "title": "Pointeurs", "text": "*p = 42;", "tags": ["c17", "pointers"] }
}
```

| Field           | Meaning                                                                                                                                              |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format`        | Always `klisson-record`, so that a file can be recognised                                                                                            |
| `envelope`      | Version of this layout, 0 for now                                                                                                                    |
| `kind`          | What the body holds, dotted with its owner first, such as `ide.settings`                                                                             |
| `formatVersion` | Version of that kind's body format, from 0                                                                                                           |
| `id`            | `rec_` and 128 random bits (`@klisson/core`), never a storage counter, so records from different devices or exports never collide                    |
| `revision`      | 1 when created, one more on every write, so that two tabs cannot overwrite each other unnoticed                                                      |
| `writer`        | The Klisson version that last wrote it, so that a message can say which release a record needs                                                       |
| `profile`       | The local profile (`prf_` and 128 random bits) the record belongs to, or `null` for a device-wide record such as the window layout                   |
| `body`          | The kind's data, plain JSON only: `undefined`, `NaN`, dates, maps and holes are refused, because `JSON.stringify` would silently drop or change them |

`format`, `envelope`, `kind`, `formatVersion` and `writer` are frozen: a later envelope version keeps them with the same meaning, so every release can at least say what a record is and who wrote it. Unknown fields are refused rather than dropped, because the next save would lose them. `encodeRecord` writes the fields in a fixed order with two-space indentation and a final newline, so rewriting an unchanged record reproduces its bytes.

## Record kinds and migrations

`defineRecordKind` declares a kind's current format version, a `check` for bodies of that version, and one migration for each older version it still supports. It refuses a definition whose migrations do not form one unbroken chain, so a release cannot ship with a gap. `decodeRecord(bytes, catalogue)` then classifies any stored record or exchanged file without changing it:

| Status             | Meaning                                                                                 | Writable |
| ------------------ | --------------------------------------------------------------------------------------- | -------- |
| `current`          | In this release's format                                                                | Yes      |
| `older`            | Migrated in memory, step by step, to the current format                                 | Yes      |
| `newer`            | Written by a newer release: a higher envelope or format version. The writer is reported | No       |
| `unknown-kind`     | A kind this release does not know, probably added by a newer release                    | No       |
| `unsupported-old`  | Older than the oldest version this release can migrate                                  | No       |
| `invalid`          | Damaged: not UTF-8, not JSON, a broken envelope or a body its kind rejects              | No       |
| `migration-failed` | A migration threw or produced a body the kind rejects                                   | No       |

A record that cannot be written is never "repaired": its bytes stay exactly as they are, and the result carries the kind, version and writer that could be read, with issue codes and JSON Pointers. Messages in this package are for developers; interfaces show the codes, as the [interface languages rules](https://github.com/Klisson-net/project-info/blob/main/docs/languages.md#rules-for-every-interface) require.

## The data inventory

`defineStoreInventory` lists each place Klisson keeps data: its ID, its platform name, where it lives (IndexedDB, the origin private file system, Cache Storage, local storage or memory), whether it holds `user-data` or a replaceable `cache`, whether it belongs to the `device` or to a `profile`, how long it is kept, and which record kinds it holds. The inventory refuses user data the browser may drop on its own, two stores with one ID or platform name, and a kind kept in two stores. Platform names start with `klisson`, so Klisson's stores can be told apart from those of other apps on the same origin.

`KLISSON_STORES` is Klisson's own inventory. Today it lists one store, because the browser IDE keeps nothing else yet:

| Store               | Platform name       | Location      | Content | Scope  | Retention                                     |
| ------------------- | ------------------- | ------------- | ------- | ------ | --------------------------------------------- |
| `toolchain.bundles` | `klisson-toolchain` | Cache Storage | Cache   | Device | Until evicted; WEB-15 will remove old bundles |

A record store can only be opened through its inventory entry: `openRecordStore` throws `unregistered-store` before any platform storage is reached, and adapters receive the entry, not a free name. `test/inventory-usage.test.ts` also reads every source file of the apps and packages and fails if one uses Cache Storage, IndexedDB, local or session storage, the origin private file system, a file picker or cookies without implementing a registered store. Adding a store therefore takes its inventory entry, its code and its line in that test, in one change. Export-everything and erase-everything (IDE-25) can then rely on the inventory being complete.

## The record store

`openRecordStore` opens a registered store for one profile, or for the device, over a `StorageBackend`: three operations, `read`, `list` and an atomic compare-and-swap `swap`. IndexedDB provides the swap with one read-write transaction and the origin private file system with a Web Lock; `memoryBackend` serves tests and session-only stores. Keys of a profile-scoped store start with `profiles/<profile ID>/`, so one profile's data can be exported or erased by prefix.

- `create` stores a new record with a random ID and revision 1.
- `read` returns the record, migrating and committing an older one first.
- `update` and `remove` take the revision the caller read and report `conflict` if another tab wrote since.
- `migrateAll` migrates every record that needs it and reports each one: current, migrated, kept read-only with its reason, or busy.

### Migrations keep the original until the migrated copy is committed

A migration writes the original bytes into a journal next to the record, swaps the record to the migrated bytes, then removes the journal. At every moment the original exists either under the record's key or in the journal, until the migrated copy is in place. The next session's `recover` finishes the job: if the record is missing or torn, it puts the original back; if it holds a valid record, it keeps it. The tests crash a migration at each of its three steps, both cleanly and with a torn write that leaves half a record behind, and check this invariant after every change.

## Checks

```sh
pnpm --filter @klisson/storage test   # or pnpm test for the whole workspace
```

The tests use fixtures in `fixtures/records` written as older and newer releases would: a note in format versions 0, 1 and 2 (Klisson 0.1.0 to 0.3.0), a version 3 note and a version 1 envelope from future releases, an unknown kind and a record cut in half. Their bytes are exact (`.gitattributes`, `.prettierignore`); they contain non-ASCII text and an emoji.

## Not covered yet

| Topic                                                                       | Task                  |
| --------------------------------------------------------------------------- | --------------------- |
| IndexedDB and origin private file system backends, and their crash tests    | IDE-21                |
| The first real record kinds: drafts, settings, progress                     | IDE-11, IDE-17, AC-10 |
| Settings with scopes (device, profile, project, managed)                    | IDE-17                |
| Creating and choosing the local profile                                     | IDE-11, LATER-06      |
| The project manifest (`klisson-project`, CORE-01) moving into this envelope | IDE-14 (proposed)     |
| Seeing, exporting and erasing every store                                   | IDE-25                |
| Size limits for records, and quota failures                                 | IDE-16                |
| Duplicate keys inside a record (`JSON.parse` keeps the last)                | Open                  |

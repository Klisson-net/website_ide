export {
  memoryBackend,
  type BackendProvider,
  type MemoryBackend,
  type StorageBackend,
} from "./backend";
export {
  checkEnvelope,
  encodeRecord,
  ENVELOPE_VERSION,
  isKind,
  KIND_PATTERN,
  MAX_KIND_LENGTH,
  readHeader,
  RECORD_FORMAT,
  type HeaderResult,
  type RecordEnvelope,
  type RecordHeader,
  type RecordIssue,
  type RecordIssueCode,
} from "./envelope";
export { StorageError, type StorageErrorCode } from "./errors";
export {
  defineStoreInventory,
  KLISSON_STORES,
  type StoreContent,
  type StoreDescriptor,
  type StoreInventory,
  type StoreLocation,
  type StoreRetention,
  type StoreScope,
} from "./inventory";
export { findNonJson, MAX_JSON_DEPTH, type JsonValue } from "./json";
export {
  decodeRecord,
  defineKindCatalogue,
  defineRecordKind,
  type DecodedRecord,
  type KindCatalogue,
  type ReadOnlyReason,
  type ReadOnlyRecord,
  type RecordKind,
  type RecordKindDefinition,
  type RecordMigration,
} from "./kinds";
export {
  openRecordStore,
  type MigrationReport,
  type ReadOnlyResult,
  type ReadResult,
  type RecordStore,
  type RecordStoreOptions,
  type WriteResult,
} from "./store";
export { isKlissonVersion, MAX_VERSION_LENGTH, type KlissonVersion } from "./version";

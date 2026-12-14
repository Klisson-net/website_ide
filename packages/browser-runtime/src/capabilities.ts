/**
 * What a program may ask the browser for (WEB-09): the WebAssembly imports
 * the runner grants, and the check that refuses a program asking for
 * anything else before it starts.
 *
 * A WebAssembly program has no authority of its own. Everything it can reach
 * outside its memory, it reaches through the functions it imports, so the
 * imports are its capabilities (handbook, "Security and quality": "The
 * guest's actual authority comes from its host imports"). The runner grants
 * a fixed list of WASI preview 1 functions and the memory it creates for the
 * program, and nothing else:
 *
 * - Before instantiation, `refusedImports` compares every import the module
 *   declares with the list. A program asking for anything else does not
 *   start, and the outcome names what it asked for.
 * - The import object given to the browser holds only the granted functions
 *   (`grantedImports`), so even without the check a program could not link
 *   to anything else.
 *
 * The granted functions act only on what the runner gives the program: its
 * arguments, no environment, the clocks, random bytes, its three standard
 * streams and its virtual directory (virtual-files.ts). Networking (the
 * `sock_*` functions) and signals (`proc_raise`) are not granted, and
 * neither is any function outside `wasi_snapshot_preview1`, such as a
 * JavaScript function imported with clang's `import_module` attribute or the
 * threads proposal's `wasi.thread-spawn`.
 *
 * Nothing here touches the page or a worker, so the same code runs in the
 * runner worker and in Node.js tests.
 */
import { MEMORY_IMPORT } from "./memory.ts";

/** The WASI version the toolchain targets (`wasm32-wasip1`). */
export const WASI_MODULE = "wasi_snapshot_preview1";

/** What a WebAssembly import can be. */
export type ImportKind = WebAssembly.ImportExportKind | "tag";

/** One import a module declares. */
export interface ProgramImport {
  readonly module: string;
  readonly name: string;
  readonly kind: ImportKind;
}

/**
 * What a granted function gives the program, for documentation and tests:
 * each function belongs to exactly one capability.
 */
export type GrantedCapability =
  /** Its name, `main`, as its only argument. */
  | "arguments"
  /** Its environment variables: none. */
  | "environment"
  /** The time, and waiting for a while (`sleep`). */
  | "clocks"
  /** Random bytes, from the browser's `crypto.getRandomValues`. */
  | "random"
  /** Ending itself with an exit code, and yielding. */
  | "process"
  /** Its standard streams and the files and folders of its virtual directory. */
  | "files";

/**
 * A capability no program is given. Named so that the page can say what the
 * program asked for in words; an import that belongs to none is "unknown".
 */
export type RefusedCapability =
  /** Sockets: `sock_accept`, `sock_recv`, `sock_send`, `sock_shutdown`. */
  | "network"
  /** Raising a signal: `proc_raise`. */
  | "signals"
  /** Starting a thread: `wasi.thread-spawn`. */
  | "threads"
  /** Anything else: a function of another module, an unknown WASI function, a table or a global. */
  | "unknown";

/** An import the runner refused, and the capability it belongs to. */
export interface RefusedImport extends ProgramImport {
  readonly capability: RefusedCapability;
}

/**
 * The WASI preview 1 functions a program may import, and what each gives
 * it. Every function the shim provides is either here or refused below.
 */
export const GRANTED_WASI_FUNCTIONS: ReadonlyMap<string, GrantedCapability> = new Map<
  string,
  GrantedCapability
>([
  ["args_get", "arguments"],
  ["args_sizes_get", "arguments"],
  ["environ_get", "environment"],
  ["environ_sizes_get", "environment"],
  ["clock_res_get", "clocks"],
  ["clock_time_get", "clocks"],
  // Only clock subscriptions are supported: it is how `sleep` waits.
  ["poll_oneoff", "clocks"],
  ["random_get", "random"],
  ["proc_exit", "process"],
  ["sched_yield", "process"],
  ["fd_advise", "files"],
  ["fd_allocate", "files"],
  ["fd_close", "files"],
  ["fd_datasync", "files"],
  ["fd_fdstat_get", "files"],
  ["fd_fdstat_set_flags", "files"],
  ["fd_fdstat_set_rights", "files"],
  ["fd_filestat_get", "files"],
  ["fd_filestat_set_size", "files"],
  ["fd_filestat_set_times", "files"],
  ["fd_pread", "files"],
  ["fd_prestat_dir_name", "files"],
  ["fd_prestat_get", "files"],
  ["fd_pwrite", "files"],
  ["fd_read", "files"],
  ["fd_readdir", "files"],
  ["fd_renumber", "files"],
  ["fd_seek", "files"],
  ["fd_sync", "files"],
  ["fd_tell", "files"],
  ["fd_write", "files"],
  ["path_create_directory", "files"],
  ["path_filestat_get", "files"],
  ["path_filestat_set_times", "files"],
  // Hard and symbolic links are not supported in the virtual directory:
  // these fail with ENOTSUP, inside it.
  ["path_link", "files"],
  ["path_open", "files"],
  ["path_readlink", "files"],
  ["path_remove_directory", "files"],
  ["path_rename", "files"],
  ["path_symlink", "files"],
  ["path_unlink_file", "files"],
]);

/** WASI functions that exist but are never granted, by what they would give. */
const REFUSED_WASI_FUNCTIONS: ReadonlyMap<string, RefusedCapability> = new Map<
  string,
  RefusedCapability
>([
  ["sock_accept", "network"],
  ["sock_recv", "network"],
  ["sock_send", "network"],
  ["sock_shutdown", "network"],
  ["proc_raise", "signals"],
]);

/** What an import that is not granted would give the program. */
function refusedCapability({ module, name, kind }: ProgramImport): RefusedCapability {
  if (kind === "function" && module === WASI_MODULE) {
    return REFUSED_WASI_FUNCTIONS.get(name) ?? "unknown";
  }
  if (kind === "function" && module === "wasi" && name === "thread-spawn") return "threads";
  return "unknown";
}

/** True for an import the runner grants: the program's memory or a granted WASI function. */
export function isGranted({ module, name, kind }: ProgramImport): boolean {
  if (kind === "memory") return module === MEMORY_IMPORT.module && name === MEMORY_IMPORT.name;
  return kind === "function" && module === WASI_MODULE && GRANTED_WASI_FUNCTIONS.has(name);
}

/**
 * The imports of `module` the runner does not grant, in the module's order;
 * none means the program may start. Whether the memory import has the form
 * the memory limit needs is memory.ts's check.
 */
export function refusedImports(module: WebAssembly.Module): RefusedImport[] {
  return WebAssembly.Module.imports(module)
    .filter((entry) => !isGranted(entry))
    .map((entry) => ({ ...entry, capability: refusedCapability(entry) }));
}

/** A WASI host's functions, by name, as the shim provides them. */
export type WasiFunctions = Readonly<Record<string, (...args: never[]) => unknown>>;

/**
 * The `wasi_snapshot_preview1` import object: only the granted functions of
 * `host`. Throws if the host lacks one, which would be a mistake in the
 * runner, not in the program.
 */
export function grantedImports(host: WasiFunctions): Record<string, (...args: never[]) => unknown> {
  const granted: Record<string, (...args: never[]) => unknown> = {};
  for (const name of GRANTED_WASI_FUNCTIONS.keys()) {
    const implementation = host[name];
    if (implementation === undefined) {
      throw new Error(`Klisson runtime: the WASI host has no ${name} function.`);
    }
    granted[name] = implementation;
  }
  return granted;
}

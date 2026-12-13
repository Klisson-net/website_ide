/**
 * How the browser IDE builds a C file (WEB-05): strict ISO C17 for the
 * toolchain's WebAssembly target.
 *
 * This is the only profile until CORE-02 defines the language-standard and
 * toolchain profile model. Nothing in a project can change these arguments: a
 * project supplies source bytes, never compiler options (F-10 threat model,
 * "Source to compiler").
 */

/** The ISO edition passed to `-std`: C17, never the compiler's default GNU dialect. */
export const C17_STANDARD = "c17";

/** The name the source is compiled under, as diagnostics show it. */
export const SOURCE_FILE = "main.c";

/** The program the linker writes. */
export const PROGRAM_FILE = "main.wasm";

/** The name the program runs under: its `argv[0]`. */
export const PROGRAM_NAME = "main";

const COMPILE_FLAGS = [
  // The bundle's only target: WebAssembly with WASI preview 1 (wasi-libc).
  "--target=wasm32-wasip1",
  `-std=${C17_STANDARD}`,
  // Anything outside ISO C17, such as a GNU extension, is an error, so the
  // chosen standard means something (WEB-01 finding).
  "-pedantic-errors",
  // Common mistakes are reported, as warnings.
  "-Wall",
  "-Wextra",
  // The quickest build, and code that runs as written.
  "-O0",
  // Plain text: the IDE shows diagnostics as text.
  "-fno-color-diagnostics",
] as const;

const LINK_FLAGS = [
  // The stack sits below the program's data, so a stack overflow traps
  // instead of silently overwriting global variables (as in WEB-01).
  "-Wl,--stack-first",
  // 1 MiB of stack instead of the linker's default 64 KiB.
  "-Wl,-z,stack-size=1048576",
  // The program has no memory of its own: it imports one, which the runner
  // creates with the run's memory limit as its maximum size (WEB-08,
  // memory.ts). Its stack and data are laid out exactly as before.
  "-Wl,--import-memory",
  // It still exports that memory, where the WASI host reads and writes it.
  "-Wl,--export-memory",
] as const;

/** The clang arguments that compile and link SOURCE_FILE into PROGRAM_FILE as strict C17. */
export const c17BuildArguments = (): string[] => [
  ...COMPILE_FLAGS,
  ...LINK_FLAGS,
  SOURCE_FILE,
  "-o",
  PROGRAM_FILE,
];

// Real programs, built with the npm copy of the bundle's toolchain, using
// their virtual directory and asking for capabilities they are not given
// (WEB-09).
import { beforeAll, describe, expect, it } from "vitest";
import { MAX_OPEN_FILES } from "../src/host.ts";
import { c17BuildArguments, PROGRAM_FILE, SOURCE_FILE } from "../src/profile.ts";
import { runProgram, type RunResult } from "../src/run.ts";
import { NO_OUTPUT } from "../src/streams.ts";
import { VirtualFilesError, type VirtualFile } from "../src/virtual-files.ts";
import { bytes, clang, loadClang, program, streamText } from "./helpers.ts";

beforeAll(loadClang, 60_000);

/** The C helpers every program here uses: `report` prints an errno by name. */
const PRELUDE = `#include <errno.h>
#include <stdio.h>
#include <string.h>
static const char *errno_name(int e) {
    switch (e) {
    case 0: return "OK";
    case EBADF: return "EBADF";
    case ENOENT: return "ENOENT";
    case ENOTCAPABLE: return "ENOTCAPABLE";
    case ENOSPC: return "ENOSPC";
    case EMFILE: return "EMFILE";
    case EILSEQ: return "EILSEQ";
    case ENAMETOOLONG: return "ENAMETOOLONG";
    case ENOTSUP: return "ENOTSUP";
    case EISDIR: return "EISDIR";
    default: return strerror(e);
    }
}
static void report(const char *what, int ok) {
    printf("%s: %s\\n", what, ok ? "OK" : errno_name(errno));
    errno = 0;
}
`;

/** Builds `body` after the prelude and runs it with `files` and `limits`. */
async function run(
  body: string,
  files: VirtualFile[] = [],
  limits: Parameters<typeof runProgram>[1] = {},
): Promise<RunResult & { stdout: string }> {
  const result = await runProgram(await program(PRELUDE + body), { files, ...limits });
  return { ...result, stdout: streamText(result.output, "stdout") };
}

const file = (path: string, data: string): VirtualFile => ({ path, data: bytes(data) });
const texts = (files: readonly VirtualFile[]): Record<string, string> =>
  Object.fromEntries(files.map(({ path, data }) => [path, new TextDecoder().decode(data)]));

describe("runProgram: the program's files (WEB-09)", () => {
  it("reads its input files and leaves the files it writes in the result", async () => {
    const input = file("numbers.txt", "3 4\n");
    const result = await run(
      `#include <sys/stat.h>
int main(void) {
    int a, b;
    FILE *in = fopen("numbers.txt", "r");
    report("open numbers.txt", in != NULL);
    if (in == NULL || fscanf(in, "%d %d", &a, &b) != 2) return 1;
    fclose(in);
    FILE *out = fopen("results/sum.txt", "w");
    report("open results/sum.txt", out != NULL);
    report("mkdir results", mkdir("results", 0700) == 0);
    out = fopen("results/sum.txt", "w");
    fprintf(out, "%d\\n", a + b);
    report("close", fclose(out) == 0);
    return 0;
}
`,
      [input],
    );

    expect(result.stdout).toBe(
      [
        "open numbers.txt: OK",
        "open results/sum.txt: ENOENT",
        "mkdir results: OK",
        "close: OK",
        "",
      ].join("\n"),
    );
    expect(result).toMatchObject({ kind: "exited", exitCode: 0, fileLimit: null });
    expect(texts(result.files)).toEqual({ "numbers.txt": "3 4\n", "results/sum.txt": "7\n" });
    // The caller's input is never changed.
    expect(new TextDecoder().decode(input.data)).toBe("3 4\n");
  });

  it("sees only its directory: absolute paths stay inside it and .. cannot leave it", async () => {
    const result = await run(
      `#include <dirent.h>
#include <unistd.h>
int main(void) {
    report("open /secret.txt", fopen("/secret.txt", "r") != NULL);
    report("open ../secret.txt", fopen("../secret.txt", "r") != NULL);
    report("open /../secret.txt", fopen("/../secret.txt", "r") != NULL);
    report("open /etc/passwd", fopen("/etc/passwd", "r") != NULL);
    report("open /dev/stdout", fopen("/dev/stdout", "w") != NULL);
    report("open ../../../../tmp/x", fopen("../../../../tmp/x", "w") != NULL);
    char cwd[64];
    printf("cwd: %s\\n", getcwd(cwd, sizeof cwd));
    DIR *dir = opendir("/");
    struct dirent *entry;
    while ((entry = readdir(dir)) != NULL) printf("entry: %s\\n", entry->d_name);
    closedir(dir);
    return 0;
}
`,
      [file("secret.txt", "s")],
    );

    expect(result.stdout).toBe(
      [
        "open /secret.txt: OK",
        "open ../secret.txt: ENOTCAPABLE",
        "open /../secret.txt: ENOTCAPABLE",
        "open /etc/passwd: ENOENT",
        "open /dev/stdout: ENOENT",
        "open ../../../../tmp/x: ENOTCAPABLE",
        "cwd: /",
        "entry: .",
        "entry: ..",
        "entry: secret.txt",
        "",
      ].join("\n"),
    );
    expect(texts(result.files)).toEqual({ "secret.txt": "s" });
  });

  it("cannot write a file it opened for reading, nor read one it opened for writing", async () => {
    const result = await run(
      `#include <fcntl.h>
#include <unistd.h>
int main(void) {
    char c;
    int in = open("in.txt", O_RDONLY);
    report("write to O_RDONLY", write(in, "x", 1) == 1);
    report("ftruncate O_RDONLY", ftruncate(in, 0) == 0);
    int out = open("in.txt", O_WRONLY);
    report("read from O_WRONLY", read(out, &c, 1) == 1);
    FILE *file = fopen("in.txt", "r");
    int refused = fputs("x", file) == EOF && ferror(file);
    printf("fputs to \\"r\\": %s\\n", refused ? "EOF and error" : "written");
    return 0;
}
`,
      [file("in.txt", "unchanged")],
    );

    expect(result.stdout).toBe(
      [
        "write to O_RDONLY: EBADF",
        "ftruncate O_RDONLY: EBADF",
        "read from O_WRONLY: EBADF",
        'fputs to "r": EOF and error',
        "",
      ].join("\n"),
    );
    expect(texts(result.files)).toEqual({ "in.txt": "unchanged" });
  });

  it("gives each run a new directory", async () => {
    const source = `int main(void) {
    report("open left.txt", fopen("left.txt", "r") != NULL);
    FILE *out = fopen("left.txt", "w");
    fputs("x", out);
    fclose(out);
    return 0;
}
`;
    const first = await run(source);
    const second = await run(source);

    expect(first.stdout).toBe("open left.txt: ENOENT\n");
    expect(second.stdout).toBe("open left.txt: ENOENT\n");
    expect(texts(second.files)).toEqual({ "left.txt": "x" });
  });

  it("renames, deletes, stats and lists as a C program expects", async () => {
    const result = await run(
      `#include <sys/stat.h>
#include <unistd.h>
int main(void) {
    struct stat info;
    report("stat a.txt", stat("a.txt", &info) == 0);
    printf("size %lld, regular %d, modified %d\\n", (long long)info.st_size,
           S_ISREG(info.st_mode), info.st_mtime > 1700000000);
    report("rename a.txt b.txt", rename("a.txt", "b.txt") == 0);
    report("stat a.txt", stat("a.txt", &info) == 0);
    report("remove c.txt", remove("c.txt") == 0);
    report("remove missing", remove("missing") == 0);
    report("link", link("b.txt", "d.txt") == 0);
    report("symlink", symlink("b.txt", "e.txt") == 0);
    return 0;
}
`,
      [file("a.txt", "12345"), file("c.txt", "")],
    );

    expect(result.stdout).toBe(
      [
        "stat a.txt: OK",
        "size 5, regular 1, modified 1",
        "rename a.txt b.txt: OK",
        "stat a.txt: ENOENT",
        "remove c.txt: OK",
        "remove missing: ENOENT",
        "link: ENOTSUP",
        "symlink: ENOTSUP",
        "",
      ].join("\n"),
    );
    expect(texts(result.files)).toEqual({ "b.txt": "12345" });
  });

  it("refuses input files that break the rules before anything runs", async () => {
    const wasm = await program("int main(void) { return 0; }\n");

    await expect(runProgram(wasm, { files: [file("../x", "")] })).rejects.toBeInstanceOf(
      VirtualFilesError,
    );
    await expect(
      runProgram(wasm, { files: [file("a", "12")], limits: { files: 1 } }),
    ).rejects.toMatchObject({ code: "files-limit" });
  });
});

describe("runProgram: file limits (WEB-09)", () => {
  it("fails writes past the bytes limit with ENOSPC, and the program goes on", async () => {
    const result = await run(
      `int main(void) {
    static char block[1000];
    FILE *out = fopen("big.bin", "wb");
    size_t total = 0;
    for (int i = 0; i < 100; i++) {
        size_t n = fwrite(block, 1, sizeof block, out);
        total += n;
        if (n < sizeof block) break;
    }
    report("short fwrite", 0);
    printf("written %zu, error %d\\n", total, ferror(out) != 0);
    fclose(out);
    return 0;
}
`,
      [file("in.txt", "x".repeat(500))],
      { limits: { files: 10_000 } },
    );

    expect(result).toMatchObject({ kind: "exited", exitCode: 0, fileLimit: "files" });
    // 500 bytes of input and 9,500 written fill the 10,000 bytes.
    expect(result.stdout).toBe("short fwrite: ENOSPC\nwritten 9500, error 1\n");
    const big = result.files.find((entry) => entry.path === "big.bin");
    expect(big?.data.length).toBe(9_500);
  });

  it("fails creating files past the count limit with ENOSPC", async () => {
    const result = await run(
      `int main(void) {
    int made = 0;
    for (;;) {
        char name[32];
        snprintf(name, sizeof name, "f%d", made);
        FILE *out = fopen(name, "w");
        if (out == NULL) break;
        fclose(out);
        made++;
    }
    report("then", 0);
    printf("made %d\\n", made);
    return 0;
}
`,
      [file("d/in.txt", "")],
      { limits: { fileCount: 50 } },
    );

    expect(result.stdout).toBe("then: ENOSPC\nmade 48\n");
    expect(result).toMatchObject({ kind: "exited", fileLimit: "fileCount" });
    expect(result.files).toHaveLength(49);
  });

  it(`refuses more than ${String(MAX_OPEN_FILES)} open files with EMFILE`, async () => {
    // The loop is bounded so that a missing limit fails the test instead of
    // running until the program runs out of memory.
    const result = await run(`#include <fcntl.h>
#include <unistd.h>
int main(void) {
    int count = 0;
    int last = -1;
    for (int i = 0; i < ${String(MAX_OPEN_FILES + 10)}; i++) {
        int fd = open("one.txt", O_RDONLY | O_CREAT, 0600);
        if (fd < 0) break;
        last = fd;
        count++;
    }
    report("then", 0);
    printf("opened %d, last %d\\n", count, last);
    close(10);
    printf("reused %d\\n", open("one.txt", O_RDONLY));
    return 0;
}
`);

    // 0, 1 and 2 are the standard streams, 3 the directory.
    expect(result.stdout).toBe(
      `then: EMFILE\nopened ${String(MAX_OPEN_FILES - 4)}, last ${String(MAX_OPEN_FILES - 1)}\nreused 10\n`,
    );
  });
});

describe("runProgram: paths the host checks (WEB-09)", () => {
  it("refuses a path that is not UTF-8 or is longer than PATH_MAX", async () => {
    const result = await run(`#include <stdlib.h>
int main(void) {
    report("open invalid UTF-8", fopen("caf\\xe9.txt", "w") != NULL);
    char *long_path = malloc(5000);
    memset(long_path, 'a', 4999);
    long_path[4999] = 0;
    report("open a 4999-byte path", fopen(long_path, "w") != NULL);
    report("open caf\\xc3\\xa9.txt", fopen("caf\\xc3\\xa9.txt", "w") != NULL);
    return 0;
}
`);

    expect(result.stdout).toBe(
      [
        "open invalid UTF-8: EILSEQ",
        "open a 4999-byte path: ENAMETOOLONG",
        "open café.txt: OK",
        "",
      ].join("\n"),
    );
    expect(result.files.map((entry) => entry.path)).toEqual(["café.txt"]);
  });
});

describe("runProgram: refused capabilities (WEB-09)", () => {
  const nothing = { output: [], counts: NO_OUTPUT, files: [], fileLimit: null };

  it("refuses a program that uses sockets before it runs, naming the network", async () => {
    const wasm = await program(
      [
        "#include <stdio.h>",
        "#include <sys/socket.h>",
        "int main(void) {",
        '  puts("started");',
        "  return shutdown(0, SHUT_RDWR);",
        "}",
        "",
      ].join("\n"),
    );

    await expect(runProgram(wasm)).resolves.toEqual({
      kind: "refused",
      imports: [
        {
          module: "wasi_snapshot_preview1",
          name: "sock_shutdown",
          kind: "function",
          capability: "network",
        },
      ],
      ...nothing,
    });
  });

  it("refuses a program that imports a JavaScript function, and gives its files back untouched", async () => {
    const wasm = await program(
      [
        '__attribute__((import_module("env"), import_name("fetch"))) int fetch(const char *);',
        'int main(void) { return fetch("https://example.org/"); }',
        "",
      ].join("\n"),
    );
    const files = [file("in.txt", "kept")];

    const result = await runProgram(wasm, { files });

    expect(result).toMatchObject({
      kind: "refused",
      imports: [{ module: "env", name: "fetch", kind: "function", capability: "unknown" }],
    });
    expect(texts(result.files)).toEqual({ "in.txt": "kept" });
  });

  it("uses the memory it created even if the program exports none", async () => {
    // The profile's arguments without --export-memory.
    const args = c17BuildArguments().filter((arg) => arg !== "-Wl,--export-memory");
    const result = await clang(args, {
      [SOURCE_FILE]: bytes('#include <stdio.h>\nint main(void) { puts("hi"); return 0; }\n'),
    });
    const wasm = result.files[PROGRAM_FILE];
    if (!(wasm instanceof Uint8Array)) throw new Error(result.output);
    const exports = WebAssembly.Module.exports(await WebAssembly.compile(wasm as BufferSource));

    expect(exports.map((entry) => entry.name)).not.toContain("memory");
    const ran = await runProgram(wasm);
    expect(ran).toMatchObject({ kind: "exited", exitCode: 0 });
    expect(streamText(ran.output, "stdout")).toBe("hi\n");
  });
});

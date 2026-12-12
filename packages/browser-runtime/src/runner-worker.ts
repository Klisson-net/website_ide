/**
 * The runner worker: runs one linked program, sends its output to the page
 * as the program writes it, and reports how it ended. The page starts a new
 * runner for every run and terminates it afterwards, so a program never
 * shares a worker with the compiler, and its memory is released as soon as
 * it ends.
 */
import { chunksForPage, OutputForwarder } from "./forward.ts";
import type { ProgramEnded, RunnerMessage, RunRequest } from "./protocol.ts";
import { runProgram } from "./run.ts";

interface RunnerScope {
  onmessage: ((event: MessageEvent<RunRequest>) => void) | null;
  postMessage(message: RunnerMessage): void;
}
const scope = globalThis as unknown as RunnerScope;

scope.onmessage = (event) => {
  const { runId, wasm, stdin, limits } = event.data;
  const forwarder = new OutputForwarder(({ chunks, counts }) => {
    scope.postMessage({ kind: "output", runId, chunks: chunksForPage(chunks), counts });
  });
  void runProgram(wasm, { stdin, limits, onOutput: forwarder.write }).then((result) => {
    forwarder.flush();
    // The page already has the output from the messages above.
    const ended: ProgramEnded =
      result.kind === "exited"
        ? { kind: "exited", exitCode: result.exitCode, counts: result.counts }
        : { kind: "runtime-failure", message: result.message, counts: result.counts };
    scope.postMessage({ kind: "ran", runId, result: ended });
  });
};

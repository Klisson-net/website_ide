/**
 * The runner worker: runs one linked program, sends its output to the page
 * as the program writes it, and reports how it ended, with the files it
 * left. The page starts a new runner for every run and terminates it
 * afterwards, so a program never shares a worker with the compiler, and its
 * memory and its directory are released as soon as it ends.
 */
import { chunksForPage, OutputForwarder } from "./forward.ts";
import { programEnded, transferables, type RunnerMessage, type RunRequest } from "./protocol.ts";
import { runProgram } from "./run.ts";

interface RunnerScope {
  onmessage: ((event: MessageEvent<RunRequest>) => void) | null;
  postMessage(message: RunnerMessage, transfer?: Transferable[]): void;
}
const scope = globalThis as unknown as RunnerScope;

scope.onmessage = (event) => {
  const { runId, wasm, stdin, files, limits } = event.data;
  const forwarder = new OutputForwarder(({ chunks, counts }) => {
    scope.postMessage({ kind: "output", runId, chunks: chunksForPage(chunks), counts });
  });
  void runProgram(wasm, { stdin, files, limits, onOutput: forwarder.write }).then((result) => {
    forwarder.flush();
    // The page already has the output from the messages above.
    const ended = programEnded(result);
    scope.postMessage({ kind: "ran", runId, result: ended }, transferables(ended));
  }, rethrow);
};

/**
 * Reports a run that rejected, such as one with invalid limits or files
 * (which the page checks first), as an uncaught error: the page sees the
 * worker's error event and ends the run as failed, instead of waiting for
 * its time limit.
 */
function rethrow(error: unknown): void {
  setTimeout(() => {
    throw error;
  });
}

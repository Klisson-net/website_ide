import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("App", () => {
  const html = renderToStaticMarkup(<App />);

  it("names the workspace and says that nothing is saved yet", () => {
    expect(html).toContain("<h1>Klisson IDE</h1>");
    expect(html).toContain("Nothing is saved yet");
  });

  it("opens with a hello-world main.c, a Run button, an unavailable Stop and a ready status", () => {
    expect(html).toContain('<label for="source">main.c</label>');
    expect(html).toContain("printf(&quot;Hello, world!\\n&quot;);");
    expect(html).toMatch(
      /<button [^>]*data-command="klisson\.run" aria-disabled="false"[^>]*>Run<kbd/,
    );
    expect(html).toMatch(
      /<button [^>]*data-command="klisson\.stop" aria-disabled="true"[^>]*>Stop<kbd/,
    );
    expect(html).toContain(
      '<p class="status" role="status">Ready. The first run downloads the C compiler.</p>',
    );
  });

  it("has an empty standard input box with a label and a hint", () => {
    expect(html).toContain('<label for="stdin">Standard input</label>');
    expect(html).toMatch(
      /<textarea id="stdin" dir="ltr" aria-describedby="stdin-hint"[^>]*><\/textarea>/,
    );
    expect(html).toContain('<p id="stdin-hint" class="hint">Given to the program when it starts');
  });

  it("keeps compiler messages apart from the program's output", () => {
    expect(html).toContain('<h2 id="diagnostics-title">Compiler messages</h2>');
    expect(html).toContain('<h2 id="output-title">Program output</h2>');
  });
});

import { createFileId } from "@klisson/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CompilerMessages } from "./CompilerMessages";
import { compilerTranscript } from "./run-view";

const fileId = createFileId(crypto);
function render(transcript: string | null, current = true) {
  return renderToStaticMarkup(
    <CompilerMessages
      shortcut="Control+F8"
      current={current}
      navigate={vi.fn()}
      transcript={compilerTranscript(transcript, fileId, "int value;\n")}
    />,
  );
}

describe("CompilerMessages", () => {
  it("distinguishes an absent transcript from a clean build", () => {
    expect(render(null)).toContain('dir="ltr"></pre>');
    expect(render(" \n")).toContain(">None</pre>");
  });

  it("keeps the order of fatal errors, excerpts, carets, notes and unknown text", () => {
    const html = render(
      "main.c:1:1: fatal error: bad\n 1 | int value;\n   | ^\nmain.c:1:5: note: here\nend\n",
    );
    expect(html).toContain('class="diagnostic error"');
    expect(html).toContain('class="diagnostic note"');
    expect(html.match(/data-command="klisson.goToDiagnostic"/g)).toHaveLength(2);
    expect(html).toContain("bad</button>\n 1 | int value;\n   | ^\n<button");
    expect(html).toContain("here</button>\nend</pre>");
  });

  it("escapes compiler text including apparent HTML in a clickable header", () => {
    const html = render("main.c:1:1: warning: <script>code</script>\n  1 | <button>\n");
    expect(html).toContain("&lt;script&gt;code&lt;/script&gt;</button>");
    expect(html).toContain("&lt;button&gt;");
    expect(html).not.toContain("<script>");
  });

  it.each([
    "other.h:1:1: error: missing",
    "main.c:1:99: error: past end",
    "wasm-ld: error: unresolved",
    "unrecognised text",
  ])("offers no action or hint for %s", (line) => {
    const html = render(line);
    expect(html).toContain(line);
    expect(html).not.toContain("<button");
    expect(html).not.toContain('class="hint"');
  });

  it("advertises the next-message command only when there is a current target", () => {
    const line = "main.c:1:5: warning: unused";
    const html = render(line);
    expect(html).toContain('aria-keyshortcuts="Control+F8"');
    expect(html).toContain("Ctrl+F8");
    expect(render(line, false)).not.toContain("F8");
    expect(render(null)).not.toContain("F8");
    expect(render("wasm-ld: error: missing")).not.toContain("F8");
  });

  it("shows the old warning without a jump action after editing", () => {
    const html = render("main.c:1:1: warning: previous", false);
    expect(html).toContain("The source has changed");
    expect(html).toContain('<span class="diagnostic warning">main.c:1:1: warning: previous</span>');
    expect(html).not.toContain("<button");
  });
});

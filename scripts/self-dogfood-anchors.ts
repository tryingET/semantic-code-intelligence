// Anchors for the self-hosted CLI dogfood, computed from the document's current text.
//
// The dogfood used to carry a hard-coded diff hunk and a fixed line range for
// docs/project/product-posture.md. Any edit to that document then broke the public
// Alpha gate (AK9168: red since 960f51ca, 2026-11-02). Deriving both from the text keeps
// the dogfood about SCI's behaviour, not about the document's layout.

const CONTEXT_LINES = 3;

/** Lines of `text` without the empty element that a trailing newline produces. */
function fileLines(text: string): string[] {
    const lines = text.split('\n');
    if (lines.at(-1) === '') lines.pop();
    return lines;
}

/** A unified diff that inserts `marker` on the line after the document's first `# ` title. */
export function buildTitleMarkerPatch(target: string, text: string, marker: string): string {
    const lines = fileLines(text);
    const title = lines.findIndex((line) => line.startsWith('# '));
    if (title < 0) throw new Error(`${target}: no "# title" line to anchor the marker patch`);

    const first = Math.max(0, title - CONTEXT_LINES + 1);
    const last = Math.min(lines.length, title + 1 + CONTEXT_LINES);
    const before = lines.slice(first, title + 1).map((line) => ` ${line}`);
    const after = lines.slice(title + 1, last).map((line) => ` ${line}`);
    const oldCount = last - first;

    return [
        `diff --git a/${target} b/${target}`,
        `--- a/${target}`,
        `+++ b/${target}`,
        `@@ -${first + 1},${oldCount} +${first + 1},${oldCount + 1} @@`,
        ...before,
        `+${marker}`,
        ...after,
        '',
    ].join('\n');
}

/** A 1-based inclusive line range around the first line that contains `needle`. */
export function readRangeAround(
    text: string,
    needle: string,
    before = 10,
    after = 10
): { startLine: number; endLine: number } {
    const lines = fileLines(text);
    const at = lines.findIndex((line) => line.includes(needle));
    if (at < 0) throw new Error(`no line contains "${needle}"`);
    return { startLine: Math.max(1, at + 1 - before), endLine: Math.min(lines.length, at + 1 + after) };
}

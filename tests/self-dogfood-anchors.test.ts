import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildTitleMarkerPatch, readRangeAround } from '../scripts/self-dogfood-anchors';

const TARGET = 'docs/project/product-posture.md';
const MARKER = '<!-- self-hosted-cli-dogfood snapshot-only marker -->';
const posture = readFileSync(join(import.meta.dir, '..', TARGET), 'utf8');

function gitApply(
    text: string,
    patch: string,
    check: boolean
): { status: number | null; stderr: string; after: string } {
    const dir = mkdtempSync(join(tmpdir(), 'sci-self-dogfood-anchor-'));
    try {
        spawnSync('git', ['init', '-q'], { cwd: dir });
        spawnSync('mkdir', ['-p', 'docs/project'], { cwd: dir });
        writeFileSync(join(dir, TARGET), text);
        writeFileSync(join(dir, 'p.diff'), patch);
        const proc = spawnSync('git', ['apply', ...(check ? ['--check'] : []), 'p.diff'], {
            cwd: dir,
            encoding: 'utf8',
        });
        return { status: proc.status, stderr: proc.stderr, after: readFileSync(join(dir, TARGET), 'utf8') };
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

function insertAfter(text: string, needle: string, extra: string[]): string {
    const lines = text.split('\n');
    const at = lines.findIndex((line) => line.startsWith(needle));
    lines.splice(at + 1, 0, ...extra);
    return lines.join('\n');
}

describe('self-hosted CLI dogfood anchors', () => {
    test('Scenario: the marker patch applies to the posture document as it is today', () => {
        // Given the current product posture document
        // When the dogfood builds its snapshot-only marker patch from the document's own text
        const patch = buildTitleMarkerPatch(TARGET, posture, MARKER);
        const applied = gitApply(posture, patch, false);

        // Then git accepts the patch, and the marker lands right after the title
        expect(applied.stderr).toBe('');
        expect(applied.status).toBe(0);
        const lines = applied.after.split('\n');
        expect(lines[lines.indexOf('# Product posture') + 1]).toBe(MARKER);
    });

    test('Scenario: editing the posture below or above the title does not break the marker patch', () => {
        // Given a posture whose lines around and below the title changed, as when a status block was added
        const edited = insertAfter(posture, '# Product posture', [
            '',
            '## Status: an inserted block',
            '',
            'Some text.',
        ]);

        // When the marker patch is built from the edited text
        const patch = buildTitleMarkerPatch(TARGET, edited, MARKER);

        // Then it still applies cleanly
        expect(gitApply(edited, patch, true).status).toBe(0);
    });

    test('Scenario: the read range follows the alpha-evidence heading when sections above it grow', () => {
        // Given a posture with six new lines above "Current alpha evidence", as the 2026-09-05 work adds
        const heading = '### Current alpha evidence';
        const grown = insertAfter(posture, '## Position', ['', '### Added', '', 'one', 'two', 'three']);
        const headingLine = grown.split('\n').indexOf(heading) + 1;

        // When the dogfood chooses the lines to read
        const range = readRangeAround(grown, 'Current alpha evidence');

        // Then the heading is inside the range, wherever it moved
        expect(range.startLine).toBeLessThanOrEqual(headingLine);
        expect(range.endLine).toBeGreaterThanOrEqual(headingLine);
        expect(range.startLine).toBeGreaterThanOrEqual(1);
    });

    test('Scenario: a missing anchor fails loudly instead of producing a silent ok:false', () => {
        // Given documents without the title or without the evidence heading
        // When the anchors are computed, Then each names what is missing
        expect(() => buildTitleMarkerPatch(TARGET, 'no title here\n', MARKER)).toThrow('# title');
        expect(() => readRangeAround(posture, 'No such heading anywhere')).toThrow('No such heading anywhere');
    });
});

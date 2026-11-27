import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A heartbeat interval no other process on the machine is likely to sleep for, so the
// leftover check below can attribute a `sleep` process to this runner.
const HEARTBEAT_SEC = '4711';

function heartbeatSleeps(): string[] {
    const proc = spawnSync('pgrep', ['-f', '-x', `sleep ${HEARTBEAT_SEC}`], { encoding: 'utf8' });
    return proc.stdout.split('\n').filter(Boolean);
}

describe('test-progress-batch heartbeat', () => {
    test('Scenario: a finished batch neither holds the caller pipes nor leaves its heartbeat behind', () => {
        // Given one batch whose bun run ends at once, and a heartbeat far longer than the batch
        const dir = mkdtempSync(join(tmpdir(), 'sci-batch-heartbeat-'));
        try {
            const list = join(dir, 'files.lst');
            writeFileSync(list, 'tests/does-not-exist.heartbeat.test.ts\n');
            expect(heartbeatSleeps()).toEqual([]);

            // When a caller reads the runner's stdout and stderr through pipes until they close
            const started = Date.now();
            const proc = spawnSync('bash', ['bin/test-progress-batch.sh'], {
                cwd: process.cwd(),
                encoding: 'utf8',
                timeout: 20_000,
                env: {
                    ...process.env,
                    FILE_LIST: list,
                    REPORT_FILE: join(dir, 'report.jsonl'),
                    BATCH_SIZE: '1',
                    TIMEOUT: '1000',
                    HEARTBEAT_SEC,
                    BUN_JOBS: '1',
                },
            });
            const elapsedMs = Date.now() - started;

            // Then the pipes close when the batch ends, not when the heartbeat sleep would end
            expect(proc.error).toBeUndefined();
            expect(proc.status).toBe(1);
            expect(elapsedMs).toBeLessThan(15_000);
            // And no heartbeat sleep outlives the runner
            expect(heartbeatSleeps()).toEqual([]);
        } finally {
            spawnSync('pkill', ['-f', '-x', `sleep ${HEARTBEAT_SEC}`]);
            rmSync(dir, { recursive: true, force: true });
        }
    }, 30_000);
});

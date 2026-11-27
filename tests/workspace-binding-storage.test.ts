import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { loadOrCreateWorkspaceBinding } from '../src/core/workspace-binding.js';
import { createBindingFile, ensureBindingStorage, readBindingFile } from '../src/core/workspace-binding-storage.js';

const roots: string[] = [];
const realLstat = fs.lstat;
const realMkdir = fs.mkdir;
const refusal = { code: 'InvalidParams', data: { reason: 'workspace_binding_mismatch' } };

function barrier() {
    let release = () => {};
    const promise = new Promise<void>((resolve) => {
        release = resolve;
    });
    return { promise, release };
}

async function fixture() {
    const root = await fs.mkdtemp(path.join(tmpdir(), 'sci-binding-storage-'));
    roots.push(root);
    const binding = await loadOrCreateWorkspaceBinding(root);
    const storage = await ensureBindingStorage(root, async (value) => {
        const realRoot = await fs.realpath(value);
        const stat = await fs.stat(realRoot, { bigint: true });
        return { realRoot, device: stat.dev.toString(), inode: stat.ino.toString() };
    });
    const text = await fs.readFile(storage.bindingPath, 'utf8');
    const stat = await fs.stat(storage.bindingPath, { bigint: true });
    const lock = path.join(storage.nexusDirectory.realRoot, '.workspace-binding.lock');
    return { root, binding, storage, text, stat, lock };
}

async function unchanged(f: Awaited<ReturnType<typeof fixture>>) {
    expect(await fs.readFile(f.storage.bindingPath, 'utf8')).toBe(f.text);
    const stat = await fs.stat(f.storage.bindingPath, { bigint: true });
    expect([stat.dev, stat.ino, stat.mtimeNs, stat.mode]).toEqual([
        f.stat.dev,
        f.stat.ino,
        f.stat.mtimeNs,
        f.stat.mode,
    ]);
}

afterEach(async () => {
    mock.restore();
    await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

describe('binding storage contention barriers', () => {
    test('held creation lock waits then returns exact published binding, not missing', async () => {
        const f = await fixture();
        await fs.mkdir(f.lock, { mode: 0o700 });
        const rechecked = barrier();
        const releaseRead = barrier();
        let inspections = 0;
        spyOn(fs, 'lstat').mockImplementation((async (...args: Parameters<typeof fs.lstat>) => {
            if (args[0] === f.lock && ++inspections === 2) {
                rechecked.release();
                await releaseRead.promise;
            }
            return realLstat(...args);
        }) as typeof fs.lstat);
        const result = readBindingFile(f.storage).then(
            (value) => ({ kind: 'settled', value }),
            (error) => ({ kind: 'rejected', error })
        );
        try {
            // The second actual lock inspection proves waiting, without a scheduling sleep.
            const event = await Promise.race([result, rechecked.promise.then(() => ({ kind: 'rechecked' }))]);
            expect(event.kind).toBe('rechecked');
            await fs.rmdir(f.lock);
            releaseRead.release();
            expect(await result).toEqual({ kind: 'settled', value: f.text });
            await unchanged(f);
            expect((await loadOrCreateWorkspaceBinding(f.root)).workspace).toEqual(f.binding.workspace);
        } finally {
            releaseRead.release();
            await fs.rmdir(f.lock).catch(() => undefined);
            await result;
        }
    });

    test('EEXIST then owner release before lstat is transient, not corruption', async () => {
        const f = await fixture();
        await fs.mkdir(f.lock, { mode: 0o700 });
        const contended = barrier();
        const ownerReleased = barrier();
        let sawContention = false;
        spyOn(fs, 'mkdir').mockImplementation((async (...args: Parameters<typeof fs.mkdir>) => {
            try {
                return await realMkdir(...args);
            } catch (error) {
                if (args[0] === f.lock && (error as NodeJS.ErrnoException).code === 'EEXIST' && !sawContention) {
                    sawContention = true;
                    contended.release();
                    await ownerReleased.promise;
                }
                throw error;
            }
        }) as typeof fs.mkdir);
        const result = createBindingFile(f.storage, 'must not replace the published identity').then(
            () => ({ kind: 'created' }),
            (error) => ({ kind: 'rejected', error })
        );
        try {
            await contended.promise;
            await fs.rmdir(f.lock);
            ownerReleased.release();
            expect(await result).toEqual({ kind: 'created' });
            expect(sawContention).toBe(true);
            await unchanged(f);
            expect((await loadOrCreateWorkspaceBinding(f.root)).workspace).toEqual(f.binding.workspace);
        } finally {
            ownerReleased.release();
            await result;
        }
    });

    test('owner read remains nonblocking while its lock exists', async () => {
        const f = await fixture();
        await fs.mkdir(f.lock, { mode: 0o700 });
        const owned = await fs.stat(f.lock);
        expect(await readBindingFile(f.storage, { allowWhileLocked: true })).toBe(f.text);
        expect((await fs.stat(f.lock)).ino).toBe(owned.ino);
        await unchanged(f);
    });

    for (const operation of ['read', 'create'] as const) {
        test(`${operation}: stuck valid lock times out without stealing or changing identity`, async () => {
            const f = await fixture();
            await fs.mkdir(f.lock, { mode: 0o700 });
            const owned = await fs.stat(f.lock);
            // Advance the existing 10s budget deterministically; no production timing seam.
            let clockReads = 0;
            spyOn(Date, 'now').mockImplementation(() => (clockReads++ === 0 ? 0 : 10_001));
            const pending =
                operation === 'read' ? readBindingFile(f.storage) : createBindingFile(f.storage, 'must not replace');
            await expect(pending).rejects.toMatchObject(refusal);
            expect((await fs.stat(f.lock)).ino).toBe(owned.ino);
            await unchanged(f);
        });

        for (const kind of ['file', 'symlink'] as const) {
            test(`${operation}: ${kind} lock refuses without deletion or rewrite`, async () => {
                const f = await fixture();
                if (kind === 'file') await fs.writeFile(f.lock, 'not a lock directory');
                else await fs.symlink(f.root, f.lock);
                const before = await fs.lstat(f.lock);
                const pending =
                    operation === 'read'
                        ? readBindingFile(f.storage)
                        : createBindingFile(f.storage, 'must not replace');
                await expect(pending).rejects.toMatchObject(refusal);
                expect((await fs.lstat(f.lock)).ino).toBe(before.ino);
                await unchanged(f);
            });
        }

        for (const code of ['EACCES', 'EIO', 'ENOTDIR']) {
            test(`${operation}: ${code} lock inspection is not a retryable disappearance`, async () => {
                const f = await fixture();
                await fs.mkdir(f.lock, { mode: 0o700 });
                let inspections = 0;
                spyOn(fs, 'lstat').mockImplementation((async (...args: Parameters<typeof fs.lstat>) => {
                    if (args[0] === f.lock) {
                        inspections++;
                        throw Object.assign(new Error('synthetic filesystem refusal'), { code });
                    }
                    return realLstat(...args);
                }) as typeof fs.lstat);
                const pending =
                    operation === 'read'
                        ? readBindingFile(f.storage)
                        : createBindingFile(f.storage, 'must not replace');
                await expect(pending).rejects.toMatchObject(refusal);
                expect(inspections).toBe(1);
                await unchanged(f);
            });
        }
    }

    test('repeated EEXIST-to-ENOENT churn retains the creation deadline', async () => {
        const f = await fixture();
        let attempts = 0;
        spyOn(fs, 'mkdir').mockImplementation((async (...args: Parameters<typeof fs.mkdir>) => {
            if (args[0] === f.lock) {
                attempts++;
                throw Object.assign(new Error('synthetic contention'), { code: 'EEXIST' });
            }
            return realMkdir(...args);
        }) as typeof fs.mkdir);
        let clockReads = 0;
        spyOn(Date, 'now').mockImplementation(() => clockReads++ * 4_000);
        await expect(createBindingFile(f.storage, 'must not replace')).rejects.toMatchObject(refusal);
        expect(attempts).toBe(3);
        await unchanged(f);
    });

    test('storage replacement during a contended read remains a refusal', async () => {
        const f = await fixture();
        await fs.mkdir(f.lock, { mode: 0o700 });
        const inspected = barrier();
        const replaced = barrier();
        let intercepted = false;
        spyOn(fs, 'lstat').mockImplementation((async (...args: Parameters<typeof fs.lstat>) => {
            const stat = await realLstat(...args);
            if (args[0] === f.lock && !intercepted) {
                intercepted = true;
                inspected.release();
                await replaced.promise;
            }
            return stat;
        }) as typeof fs.lstat);
        const result = readBindingFile(f.storage).then(
            (value) => ({ kind: 'settled', value }),
            (error) => ({ kind: 'rejected', error })
        );
        try {
            await inspected.promise;
            await fs.rename(f.storage.nexusDirectory.realRoot, `${f.storage.nexusDirectory.realRoot}-moved`);
            await fs.mkdir(f.storage.nexusDirectory.realRoot, { mode: 0o700 });
            replaced.release();
            expect(await result).toMatchObject({ kind: 'rejected', error: refusal });
            expect(await fs.readFile(`${f.storage.nexusDirectory.realRoot}-moved/workspace-binding.json`, 'utf8')).toBe(
                f.text
            );
        } finally {
            replaced.release();
            await result;
        }
    });

    test('creator refuses to remove a replacement lock it does not own', async () => {
        const f = await fixture();
        // Only this owned synthetic fixture is reset to exercise first publication.
        await fs.unlink(f.storage.bindingPath);
        const realRename = fs.rename;
        const movedLock = `${f.lock}-owned`;
        let replaced = false;
        spyOn(fs, 'rename').mockImplementation(async (oldPath, newPath) => {
            await realRename(oldPath, newPath);
            if (newPath === f.storage.bindingPath) {
                await realRename(f.lock, movedLock);
                await fs.mkdir(f.lock, { mode: 0o700 });
                replaced = true;
            }
        });
        await expect(createBindingFile(f.storage, f.text)).rejects.toMatchObject(refusal);
        expect(replaced).toBe(true);
        expect((await fs.stat(f.lock)).ino).not.toBe((await fs.stat(movedLock)).ino);
        expect(await fs.readFile(f.storage.bindingPath, 'utf8')).toBe(f.text);
    });

    for (const corrupt of ['', '{"truncated":']) {
        test(`corrupt binding ${JSON.stringify(corrupt)} never receives a replacement identity`, async () => {
            const f = await fixture();
            await fs.writeFile(f.storage.bindingPath, corrupt, { mode: 0o600 });
            const before = await fs.stat(f.storage.bindingPath);
            await expect(loadOrCreateWorkspaceBinding(f.root)).rejects.toMatchObject(refusal);
            expect(await fs.readFile(f.storage.bindingPath, 'utf8')).toBe(corrupt);
            expect((await fs.stat(f.storage.bindingPath)).ino).toBe(before.ino);
        });
    }
});

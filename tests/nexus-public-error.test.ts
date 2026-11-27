import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { handleAdapterError, type McpAdapterErrorEnvelope, toMcpError } from '../src/adapters/error-mapper.js';
import { CoreError, publicCoreErrorData, workspaceBoundaryError } from '../src/core/errors.js';
import { type WorkspaceReferenceReason, workspaceReferenceError } from '../src/core/workspace-ref.js';

// Independent wire expectations: do not generate the oracle from the implementation's map.
const RECOVERY = [
    [
        'workspace_ref_required',
        'A workspace reference is required for this operation',
        'Obtain the current workspace reference and retry without changing roots.',
    ],
    [
        'workspace_ref_mismatch',
        'The workspace reference does not match the configured workspace',
        'Start or resume the operation in the target repository workspace.',
    ],
    [
        'workspace_binding_mismatch',
        'The configured workspace binding is unavailable or has changed',
        'Start a fresh process in the intended repository workspace.',
    ],
    [
        'workspace_path_invalid',
        'The workspace path reference is invalid',
        'Use a normalized repository-relative path in the bound workspace.',
    ],
    [
        'workspace_path_unresolved',
        'The workspace path does not resolve in the configured workspace',
        'Verify the current workspace and the repository-relative path.',
    ],
    [
        'workspace_state_changed',
        'The workspace changed while the operation was running',
        'Retry from a stable workspace state before planning or applying changes.',
    ],
    [
        'workspace_state_unavailable',
        'A complete workspace state receipt could not be produced',
        'Use a bounded repository workspace whose complete state can be verified.',
    ],
] as const satisfies ReadonlyArray<readonly [WorkspaceReferenceReason, string, string]>;

function expectedEnvelope(reason: string, message: string, remediation: string) {
    return {
        isError: true,
        error: { code: 'InvalidParams', message, data: { reason, remediation } },
        content: [{ type: 'text', text: message }],
    };
}

for (const mode of ['production', 'test', 'debug'] as const) {
    test(`normal source adapter public wire contract under ${mode} environment`, () => {
        const snippet = `
            import { handleAdapterError } from './src/adapters/error-mapper.ts';
            import { workspaceReferenceError } from './src/core/workspace-ref.ts';
            const reasons = ${JSON.stringify(RECOVERY.map(([reason]) => reason))};
            console.log(JSON.stringify(reasons.map(reason => handleAdapterError(workspaceReferenceError(reason), 'mcp'))));
        `;
        const child = spawnSync(process.execPath, ['--no-env-file', '-e', snippet], {
            cwd: process.cwd(),
            env: {
                PATH: process.env.PATH,
                HOME: process.env.HOME,
                TMPDIR: process.env.TMPDIR,
                NODE_ENV: mode === 'test' ? 'test' : 'production',
                DEBUG: mode === 'debug' ? '1' : '0',
            },
            encoding: 'utf8',
            timeout: 20_000,
        });
        expect(child.status, child.stderr).toBe(0);
        expect(child.stderr).toBe('');
        expect(JSON.parse(child.stdout)).toEqual(
            RECOVERY.map(([reason, message, remediation]) => expectedEnvelope(reason, message, remediation))
        );
    });
}

describe('NEXUS public recovery projection', () => {
    for (const [reason, message, remediation] of RECOVERY) {
        test(`${reason}: owner-authored fields replace diagnostic data and prose across adapters`, () => {
            const error = new CoreError('InvalidParams', 'secret /private/repo/file.ts token=synthetic', {
                reason,
                remediation: 'read /private/credential.txt',
                path: '/private/repo/file.ts',
                password: 'synthetic-secret', // ubs:ignore -- synthetic fixture: proves it never reaches the wire
                nested: { stack: '/private/stack.ts' },
            });
            expect(publicCoreErrorData(error)).toEqual({ reason, remediation });
            expect(handleAdapterError(error, 'mcp')).toEqual(expectedEnvelope(reason, message, remediation));
            expect(handleAdapterError(error, 'cli')).toBe(message);
            expect(handleAdapterError(error, 'http')).toEqual({
                status: 400,
                error: message,
                details: { code: 'InvalidParams', message, data: { reason, remediation } },
            });
            expect(handleAdapterError(error, 'lsp')).toEqual({ code: -32602, message, data: { reason, remediation } });
            const rpcError = toMcpError(error);
            expect(rpcError.code).toBe(-32602);
            expect(rpcError.data).toEqual({ reason, remediation });
            expect(rpcError.message).toContain(message);
            expect(JSON.stringify(handleAdapterError(error, 'mcp'))).not.toMatch(
                /private|synthetic|password|nested|stack/
            );
            // Factory semantics remain unchanged; public sanitization is not root admission.
            const original = workspaceReferenceError(reason);
            expect(original.message).toBe(message);
            expect(original.data).toEqual({ reason, remediation });
        });
    }

    test('outside_workspace retains its prior public wire shape', () => {
        expect(handleAdapterError(workspaceBoundaryError('/private/label'), 'mcp')).toEqual(
            expectedEnvelope(
                'outside_workspace',
                'Requested path must stay within the configured workspace',
                'Use a path within the configured workspace, expressed as a workspace-relative path or a contained absolute path.'
            )
        );
    });

    test('unknown, malformed and prototype-shaped reasons cannot become public recovery', () => {
        for (const reason of [
            undefined,
            null,
            42,
            {},
            [],
            'future_reason',
            'toString',
            '__proto__',
            'workspace_ref_mismatch/secret',
        ]) {
            expect(publicCoreErrorData(new CoreError('InvalidParams', 'unclassified', { reason }))).toBeUndefined();
        }
        expect(
            publicCoreErrorData(new CoreError('Internal', 'wrong category', { reason: 'workspace_ref_mismatch' }))
        ).toBeUndefined();
    });

    test('returned public data cannot mutate future recovery text', () => {
        const error = workspaceReferenceError('workspace_path_unresolved');
        const first = publicCoreErrorData(error);
        if (!first) throw new Error('Expected public recovery data');
        first.remediation = 'caller-mutated text';
        const envelope = handleAdapterError(error, 'mcp') as McpAdapterErrorEnvelope;
        expect(envelope.error.data.remediation).toBe('Verify the current workspace and the repository-relative path.');
    });
});

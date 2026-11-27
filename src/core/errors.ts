/**
 * CoreError: protocol-agnostic error for tool execution and validation.
 * Adapters should avoid throwing protocol-specific errors; servers map CoreError
 * to protocol errors (MCP JSON-RPC, HTTP status, LSP codes, CLI exits).
 */
export type CoreErrorCode = 'UnknownTool' | 'InvalidParams' | 'Internal';

export const WORKSPACE_BOUNDARY_REASON = 'outside_workspace' as const;
export const WORKSPACE_BOUNDARY_MESSAGE = 'Requested path must stay within the configured workspace' as const;
export const WORKSPACE_BOUNDARY_REMEDIATION =
    'Use a path within the configured workspace, expressed as a workspace-relative path or a contained absolute path.' as const;

export type WorkspaceReferenceReason =
    | 'workspace_ref_required'
    | 'workspace_ref_mismatch'
    | 'workspace_binding_mismatch'
    | 'workspace_path_invalid'
    | 'workspace_path_unresolved'
    | 'workspace_state_changed'
    | 'workspace_state_unavailable';

const REFERENCE_MESSAGES: Record<WorkspaceReferenceReason, string> = {
    workspace_ref_required: 'A workspace reference is required for this operation',
    workspace_ref_mismatch: 'The workspace reference does not match the configured workspace',
    workspace_binding_mismatch: 'The configured workspace binding is unavailable or has changed',
    workspace_path_invalid: 'The workspace path reference is invalid',
    workspace_path_unresolved: 'The workspace path does not resolve in the configured workspace',
    workspace_state_changed: 'The workspace changed while the operation was running',
    workspace_state_unavailable: 'A complete workspace state receipt could not be produced',
};

const REFERENCE_REMEDIATION: Record<WorkspaceReferenceReason, string> = {
    workspace_ref_required: 'Obtain the current workspace reference and retry without changing roots.',
    workspace_ref_mismatch: 'Start or resume the operation in the target repository workspace.',
    workspace_binding_mismatch: 'Start a fresh process in the intended repository workspace.',
    workspace_path_invalid: 'Use a normalized repository-relative path in the bound workspace.',
    workspace_path_unresolved: 'Verify the current workspace and the repository-relative path.',
    workspace_state_changed: 'Retry from a stable workspace state before planning or applying changes.',
    workspace_state_unavailable: 'Use a bounded repository workspace whose complete state can be verified.',
};

export type PublicCoreErrorData = {
    reason: typeof WORKSPACE_BOUNDARY_REASON | WorkspaceReferenceReason;
    remediation: string;
};

export type PublicCoreError = { message: string; data: PublicCoreErrorData };

export class CoreError extends Error {
    code: CoreErrorCode;
    data?: any;
    constructor(code: CoreErrorCode, message: string, data?: any) {
        super(message);
        this.code = code;
        this.data = data;
        this.name = 'CoreError';
    }
}

export function isCoreError(err: unknown): err is CoreError {
    return (
        !!err && typeof err === 'object' && (err as any).name === 'CoreError' && typeof (err as any).code === 'string'
    );
}

export function workspaceBoundaryError(inputLabel: string): CoreError {
    return new CoreError('InvalidParams', `${inputLabel} must stay within the workspace`, {
        reason: WORKSPACE_BOUNDARY_REASON,
        remediation: WORKSPACE_BOUNDARY_REMEDIATION,
    } satisfies PublicCoreErrorData);
}

export function workspaceReferenceError(reason: WorkspaceReferenceReason): CoreError {
    return new CoreError('InvalidParams', REFERENCE_MESSAGES[reason], {
        reason,
        remediation: REFERENCE_REMEDIATION[reason],
    });
}

/**
 * Public recovery is an owner-authored contract, not debug diagnostics. Construct
 * fresh bounded fields from the recognized reason; never copy caller prose/data.
 */
export function publicCoreError(error: unknown): PublicCoreError | undefined {
    if (!isCoreError(error) || error.code !== 'InvalidParams') return undefined;
    const reason: unknown = error.data?.reason;
    if (reason === WORKSPACE_BOUNDARY_REASON) {
        return {
            message: WORKSPACE_BOUNDARY_MESSAGE,
            data: { reason, remediation: WORKSPACE_BOUNDARY_REMEDIATION },
        };
    }
    if (typeof reason !== 'string' || !Object.keys(REFERENCE_MESSAGES).includes(reason)) return undefined;
    const knownReason = reason as WorkspaceReferenceReason;
    return {
        message: REFERENCE_MESSAGES[knownReason],
        data: { reason: knownReason, remediation: REFERENCE_REMEDIATION[knownReason] },
    };
}

/** Backward-compatible data-only projection for existing callers. */
export function publicCoreErrorData(error: unknown): PublicCoreErrorData | undefined {
    return publicCoreError(error)?.data;
}

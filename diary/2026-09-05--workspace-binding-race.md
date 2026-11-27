---
summary: "AK5446 bounded binding-creation contention repair: deterministic before/after proof, isolated and integrated private gates, and preserved failure receipts."
read_when:
  - "Reviewing the workspace-binding creation race or the separate task5438/5446 validation subjects."
type: "evidence"
---

# Task5446 — legitimate binding-creation contention

## Authority and bounded change

The controller assigned separate task5446 after the task5438 broad suite exposed a pre-existing concurrency failure. Current task/scope and done/guardrail v1 were read through the approved exclusive AK gate from this owning repository; claim succeeded as `sci5446-binding`. This is not task closure or shared-runtime approval.

Only `src/core/workspace-binding-storage.ts` and new `tests/workspace-binding-storage.test.ts` implement this repair. The caller, schema, root/state/containment logic, identity factory and task5438 error projection are unchanged. This diary is the third task5446 path. No binding data outside owned synthetic fixtures was modified.

The caller's post-create read could encounter another creator's legitimate lock while that creator checked the already-published binding. Previously the read returned `null`, and the caller treated this as a missing binding. A separate `mkdir`/`lstat` interleaving treated an owner's legitimate release after `EEXIST` as corruption.

The storage repair:

- waits for valid creation contention within the existing ten-second budget instead of returning missing; storage identity is revalidated after each wait;
- retains the lock owner's nonblocking internal read;
- reuses the existing strict lock probe after `EEXIST`, allowing only `ENOENT` disappearance or valid-directory contention to reach the bounded retry;
- preserves malformed/symlink/inaccessible-lock refusal, ownership checks, atomic publication, permissions, corruption rejection and identity preservation. It never deletes a stale lock, steals ownership, remints an existing identity or resets runtime state.

## Regression-first proof

External private receipt root (not a tracked repository artifact): `$HOME/.local/state/pi-quests/tmp/sci5446-binding.JwT5u8`, relative to the producing operator's home directory.

The new tests use real synthetic directories and narrowly restored filesystem-call spies to control ordering, not sleeps hoping to hit a race. A held-lock test requires a second observed lock inspection before releasing the owner. An `EEXIST` barrier releases the real fixture lock before the contender's `lstat`. Negative coverage includes file/symlink locks, injected `EACCES`/`EIO`/`ENOTDIR`, stuck locks and bounded churn using a deterministic clock, storage-directory replacement, refusal to delete a replacement lock, and empty/malformed persisted bindings. Existing-file bytes, inode, modification time and permissions are checked for no rewrite.

- Initial new-test baseline in the owner checkout: **15 pass / 4 fail**.
- Finalized twenty-test suite on exact HEAD `bbeebdfd1935afff65b8e8dcd1aa46753a229440` plus tests only: **15 pass / 5 fail**. The added churn assertion proves retries remain bounded rather than silently stopping at the old false-corruption branch.
- Same isolated subject with only the storage repair: **29 pass / 0 fail**, 117 assertions, including all nine existing binding tests. These exercise 32 concurrent first-creation calls, sixteen independent producer processes, restart stability, permissions, nested repository refusal and state receipts.
- Typecheck passed for both declared `tsgo` projects in the owner checkout and each private subject. Biome checks passed for the two task5446 implementation/test paths after test formatting/import cleanup.

The original task5438 failed broad gate (**1466 pass / 1 fail / 43 skip**) and first-trial unchanged-HEAD reproduction remain retained at `sci5438-producer.UzSFHN`; the original test-result directory was also copied into this receipt root before further work. These results are not erased or waived by the new passing subjects.

## Private gate subjects and prerequisite correction

Both subjects were materialized from a Git archive of the exact HEAD above, then given private Git metadata by fetching that exact local commit and resetting the private index without altering source. Thus the canonical runner's Git fingerprint checks ran against each subject, not the shared checkout. Each subject uses a read-only-consumption symlink to the installed `node_modules`; this is not dependency-hermetic proof. That symlink is excluded only by the private repository's `.git/info/exclude`. No source policy or validator was changed.

1. **Isolated race subject:** exact HEAD plus only storage and new storage tests.
   - Initial broad attempt had no generated `dist/lsp/lsp.js`, which `tests/test-helpers.ts` requires. It stopped after slice1: **41/42 batches**, **427 pass / 6 fail / 16 skip**, six LSP request timeouts. This is an incomplete failed gate, not a storage diagnosis.
   - Corrective action was the declared `bun run build:all` prerequisite in the private subject only: all seven targets passed. No repair source changed between these two broad attempts.
   - One corrected `BUN_JOBS=1 just test`, **20:24:35–20:27:08Z**: **165/165 batches**, **1474 pass / 0 fail / 43 skip**, exit0. Existing skips were unchanged; none were added or forced.
2. **Integrated wave subject:** a separate private exact-HEAD checkout plus the six reviewed task5438 files and the two task5446 source/test files.
   - Both typecheck and private `bun run build:all` passed.
   - `BUN_JOBS=1 just test`, **20:27:57–20:30:27Z**: **166/166 batches**, **1487 pass / 0 fail / 43 skip**, exit0.

These are distinct isolated-patch and integrated-wave source/build/test results, not a commit or installation claim. Both broad runs passed the canonical unchanged-worktree fingerprint. Source and private build identities are recorded in `isolated-subject.txt` and `integrated-subject.txt`.

## Selected immutable receipts

| Receipt | SHA256 |
|---|---|
| `isolated-review.diff` (storage and twenty tests, before this diary) | `eceb7a6f50900b1e4c0013c02178edff3cd7632e8f92c0f58b2c77554a554664` |
| `isolated-before.stderr` | `83eaecbf5f5dced3ff25482699af7d0738428cf7575a1f2f303f5069365d1d57` |
| `isolated-focused.stderr` | `f1ac320cc221f526dedac4edb0e763dc211feb53c3e8acc218d2c8c55366d4a9` |
| `isolated-broad.stderr` (missing build prerequisite) | `b0fe067304926f63f28f46ef6cb039c2f207979ef9c2786032238aa4eb0ce412` |
| `isolated-broad-built.stderr` | `992abbf4bc75e90cdbf4deec73f7d79f0246e769b4f130919a3719d56cb94708` |
| `integrated-broad.stderr` | `de0c032d64c5132f618f52e39f584087181998f6340c614f0321611dfaf35cf1` |
| `isolated-subject.txt` | `d13e813b40519c14add59f22f47840a08e67a942a634588a0156d50f4f762a82` |
| `integrated-subject.txt` | `7233c3942efc1fac0c0952da2f6ff5c3b35d0ed6c05e7f24373995e17ae2da75` |

## Proof ceiling and next gate

The six task5438 paths remain byte-identical to the independently source-reviewed delta `11a2767764987397397442818347a96ce2ab3e66024a8e290d6dd1e2c35311b9`. Shared `dist/mcp/mcp.js` remains hash-identical to the pre-task artifact. No shared build, install, restart, publication, global setting, database recovery, canonical DB test or extra executor was used.

Task5439's private-v2 error-contract evidence is separate from these new task5446 subjects; it is not silently recertified for the new integrated private build. The storage tests do not prove hostile same-UID exclusion or eliminate all possible filesystem races.

Independent task5446 diff review and parent integration approval remain required. Canonical evidence/closeout, commits and shared activation are not claimed here. Private scratch hashes are review receipts, not canonical AK evidence or durable publication.

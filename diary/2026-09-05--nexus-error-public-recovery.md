---
summary: "AK5438 source repair of production NEXUS error projection, with regression proof and an independently reproduced baseline validation blocker."
read_when:
  - "Reviewing normal-mode NEXUS public error fields or task5438 proof ceilings."
type: "evidence"
---

# Task5438 — normal-mode NEXUS public recovery

## Scope and implementation

Task5438 was claimed through the approved AK exclusive gate from this owning repository as `sci5438-producer`. Done/guardrail contracts are v1; task closure, shared activation and independent integration acceptance are not claimed here.

The root defect is a producer/consumer mismatch: workspace-reference errors contain typed recovery data, but the prior normal-mode adapter only preserved the older `outside_workspace` public classification. NEXUS fields survived test/debug mode or hand-built fixtures but were lost in normal operation.

The source repair moves the unchanged seven workspace-reference messages/remediations and factory into `src/core/errors.ts`, re-exporting the original factory/type from `src/core/workspace-ref.ts`. The new public projection creates fresh fixed message/data fields for recognized `InvalidParams` reasons. `src/adapters/error-mapper.ts` uses those fields for MCP tool errors and other existing adapter mappings. Unknown-error fallback semantics are not certified or broadened by this patch. No workspace containment, root admission, state hashing, binding storage, snapshot or apply semantics were changed.

## Verification observed

External private evidence root (not a tracked repository artifact): `$HOME/.local/state/pi-quests/tmp/sci5438-producer.UzSFHN`, relative to the producing operator's home directory.

- Native target-root `explore_symbol_impact(publicCoreErrorData, src/core/errors.ts)` confirmed the definition with workspace/state-bound evidence. This was pre-repair real-task navigation proof, not repaired-runtime proof; it contrasts with the parent controller's wrong-root requests.
- New `tests/nexus-public-error.test.ts`: regression baseline **4 pass / 9 fail**. Tests use independent literal wire expectations and isolated production/test/debug subprocess environments, plus adversarial diagnostic data, wrong-category/unknown/prototype-shaped reasons and data-copy independence.
- Repaired focused run (`nexus-public-error`, `mcp-tool-call-error`, `cli-workflow-error-parity`): **25 pass / 0 fail**, 149 assertions.
- Both declared `tsgo` projects passed. The first typecheck caught ES2021-incompatible `Object.hasOwn`; the final own-key guard uses `Object.keys(...).includes(...)` without changing the configured target or accepting inherited names.
- Canonical `BUN_JOBS=1 just test`, 19:52:20–19:55:11Z: **exit1**, 164/165 file batches passed; parsed Bun totals **1466 pass / 1 fail / 43 skip**. These are failure-bearing results, not a green gate.
- The failure was `tests/workspace-binding.test.ts` → `mints exactly one identity across concurrent producer processes`: one of sixteen synthetic producers received `workspace_binding_mismatch`.
- The exact failure reproduced on the first bounded trial against an isolated `git archive HEAD` baseline at `bbeebdfd1935afff65b8e8dcd1aa46753a229440`, without task5438 source changes. It is therefore observed baseline behavior, not merely presumed unrelated. Binding/storage files are forbidden by task5438 scope and were not repaired here.
- Controller independently reviewed the initial three-source-file/new-test diff (SHA256 `4d57db84a073aadcd04a6d8d293d2c0008ec581908e78ec10b98bd8ca88dc5c4`) and returned source PASS. Final ES2021/lint-compatible own-key expression, import ordering and these documentation additions require the final delta review; initial review is not silently extended.

## Build and activation boundary

`bun run build:all` would replace `dist`, which current shared SCI sessions select through `SCI_MCP_COMMAND`. It was not run. Controller explicitly approved a private-scratch MCP build using the audited `build-server.ts` MCP entry, target and external-module flags with only the output destination changed. The first private artifact bundled482 modules; shared `dist/mcp/mcp.js` hash remained unchanged. Companion task5439 owns real normal-mode private transport checks and reports their exact artifact identity separately.

The private build is not declared shared-build gate parity, installation, reload, public publication or operator-session activation. Do not install/restart the shared runtime or close task5438 from these source-level receipts. No canonical society DB was used by tests and no recovery/migration operation was performed.

## Remaining gates

- Final exact-diff review and private producer/companion transport evidence.
- Lawful disposition of the independently reproduced baseline concurrent-binding failure; no scope expansion or validator suppression under task5438.
- Declared build/broad/package gates and separately approved shared-runtime integration/activation.
- Canonical task evidence, close-check and closure only after their requirements are actually satisfied.

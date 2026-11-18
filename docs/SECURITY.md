# SentinelRCA — Security Architecture & Remediation Guardrails

In autonomous and AI-assisted engineering systems, safety is non-negotiable. **SentinelRCA** is engineered from the ground up to prevent arbitrary command execution, unauthorized changes, and destructive remediation.

---

## 1. Zero-Trust Allowlisted Remediation Policy

SentinelRCA completely forbids open-ended or arbitrary shell execution. The remediation engine accepts only four strictly allowlisted action types:

```mermaid
flowchart TD
    Req[Proposed Remediation Action] --> Policy{RemediationPolicy Validator}
    
    Policy -->|revert_commit| V1[Verify SHA is 7-40 hex chars & no shell metacharacters]
    Policy -->|restore_config| V2[Verify relative path, no '..', valid yaml/json/env extension]
    Policy -->|reset_fault| V3[Verify valid service identifier]
    Policy -->|manual_investigation| V4[Flag for human review with zero side-effects]
    
    Policy -->|Any other action e.g. bash, rm, curl, sudo| Reject[DisallowedRemediationActionError: Rejected]
```

### Prohibited Operations (Zero Exception)
- `subprocess.run(shell=True)` with user or LLM supplied strings.
- Arbitrary script execution (e.g. `curl https://... | sh`).
- Deletion of directories or database drops (`DROP TABLE`, `rm -rf`).
- Execution of commands without explicit human approval.

---

## 2. Command Injection & Parameter Sanitization

All action parameters undergo strict regular expression and structural sanitization:

### Commit SHA Sanitization
```python
VALID_SHA_PATTERN = re.compile(r"^[0-9a-fA-F]{7,40}$")
```
- Prevents command chaining (e.g. `9b33dae; rm -rf /` or `9b33dae | cat /etc/passwd`).
- Rejects any whitespace, semicolons, backticks, dollar signs, quotes, or newlines.

### File Path & Directory Traversal Defense
```python
p = Path(file_path)
if p.is_absolute() or ".." in p.parts:
    raise InvalidRemediationParametersError(f"Directory traversal disallowed: '{file_path}'")
```
- Ensures all file mutations remain confined within the targeted repository.
- Rejects relative escape vectors (`../../system32`, `/etc/shadow`).

---

## 3. Hermetic Git Worktree Sandboxing

No remediation change is ever applied directly to the live production branch or running containers. SentinelRCA creates an isolated Git worktree:

```mermaid
sequenceDiagram
    participant Repo as Live Service Repo (victim_services)
    participant Sandbox as Isolated Worktree (sandboxes/sb_xxx)
    participant Validator as Syntax & AST Compiler

    Repo->>Sandbox: git worktree add -b remediation_sb sandboxes/sb_xxx HEAD
    Note over Sandbox: Hermetic copy on separate branch
    Sandbox->>Sandbox: git revert --no-commit <sha> OR restore config.yaml
    Sandbox->>Validator: py_compile.compile() & yaml.safe_load()
    alt Syntax / Parse Failure
        Validator-->>Sandbox: Compilation Failed
        Sandbox->>Repo: git worktree remove --force sandboxes/sb_xxx
        Note over Repo: Live production state untouched!
    else Compilation Passed
        Validator-->>Sandbox: Verification Success
        Sandbox->>Repo: git revert --no-edit <sha> on live repo
        Sandbox->>Repo: git worktree remove --force sandboxes/sb_xxx
    end
```

### Cleanup Guarantee

Worktrees are wrapped in Python asynchronous context managers:
```python
async with WorktreeSandbox(repo_dir=VICTIM_DIR, sandbox_id=f"sb_{inc_id}") as sandbox:
    app_res = sandbox.apply_action(action_type, parameters)
    verified, msg = sandbox.verify_sandbox()
    if verified:
        sandbox.promote_to_live(action_type, parameters)
```
The `__aexit__` implementation guarantees that `git worktree remove --force` and `git branch -D` are executed in a `finally` block, ensuring no leftover sandbox directories or locked Git index files remain on disk.

---

## 4. Human Approval Gate & State Machine Governance

SentinelRCA enforces an explicit separation between diagnosis and remediation:

1. **State Isolation**: When diagnosis completes, the incident transitions to `DIAGNOSIS_READY`.
2. **Proposal Phase**: When remediation is suggested, the incident transitions to `AWAITING_APPROVAL`.
3. **Execution Gate**: The `approve_and_execute` API requires an explicit authenticated engineer identity (`approved_by: "alice_sre"`).
4. **Rejection Safety**: If an engineer clicks "Reject Fix", the incident transitions to `REJECTED`, the proposal is archived, and zero code changes are applied.

---

## 5. Audit Logging & Compliance

All remediation attempts are written to the immutable `remediation_audits` database table:
- Unique remediation UUID (`rem_xxxxxxxxxxxx`).
- Associated incident ID.
- Action type and JSON parameters.
- Calculated risk level (`LOW`, `MEDIUM`, `HIGH`).
- Approver identity and timestamp.
- Detailed stdout/stderr logs from sandbox compilation and promotion.
- Synthetic traffic recovery burst verification metrics.

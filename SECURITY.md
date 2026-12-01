# Security

## What this gate is

`dsh-publish-redact` is a **pre-execute content gate** for DeepSeek Harness. It scans text that a publish/export tool call exposes, turns findings into a release checklist, and denies the call while any item is not explicitly approved.

It is **not** an egress firewall. It sees:

- string arguments of the tool call;
- publish commands written in a shell tool call;
- documents the call references (bounded, text extensions only);
- for repository-level publishes, `README.md`, root `readme*.md`, `docs/**` text documents.

It does not see traffic from other processes, browsers, remote machines, or tools whose publish action is not expressed in the call.

## Data flow

1. `tools/pre-execute` receives the tool name and arguments.
2. A deterministic scanner (no model, no network) finds candidate commercial fields and credentials.
3. Findings are converted into content-addressed checklist items.
4. Checklist state is read/written at `$DSH_HOME/publish-redact.json` (or `config.statePath`).
5. If a finding in the current call is `pending` or `rejected`, the call is denied and `next()` is not called.
6. Attempt metadata is appended to the same local JSON file.

No scanned manuscript text is persisted. No raw secret is persisted. Findings store a masked snippet, the category, line number, source label and a SHA-256 fingerprint of `(category, line, matched value)`.

## Secret handling

- Known credential shapes are replaced with `[已隐藏]` in the match, snippet, tool output and denial reason.
- The snippet renderer always starts from the redacted line, so a secret cannot leak through another category's preview.
- Placeholder-shaped credentials (`sk-xxxx`, `<YOUR_KEY>`, `{{TOKEN}}`) are classified as unconfirmed fields rather than live secrets. They still block until approved.
- A credential that has actually appeared in published content must be rotated. Removing it from the source after publication does not undo exposure. The panel copy states this.

## Persistence

- State file mode is requested as `0600`; on Windows file ACLs are inherited from the parent directory.
- Writes use a same-directory temporary file plus rename.
- If persistence fails, the in-process checklist still gates; only durability is lost, and a `persistFailed` counter increments.
- The state file contains masked snippets, which can still reveal that a price or customer name existed. Treat it as local operational data, not as a publishable artifact.

## Failure policy

Publish-path failures **fail closed**:

- scanner exception → deny;
- scan truncated by file/character limits → deny;
- strict mode with no visible content → deny.

Panel/UI failures fail open for the gate: if the web route or browser panel is unavailable, `tools/pre-execute` still runs. A missing panel is not a reason to stop reviewing every publish.

## Deliberate limits

- Customer names are not detected by NER. Only labelled fields, customer-case sections and the configured `customerNames` list count.
- Price/inventory patterns are heuristic. A missed pattern is possible; this is a guardrail, not a complete commercial review.
- Text extensions only. PDFs, DOCX, images and binaries are not parsed.
- Only `content`/`strict` modes; there is no per-user or per-tenant policy server.
- The plugin can be unloaded/disabled by a user with full profile access. That is outside its threat model.

## Reporting

Please open a private security advisory or an issue at:

https://github.com/dingchenhui0618-arch/dsh-publish-redact/issues

Include the exact pattern, expected category, and a minimal synthetic sample. Do not paste a live credential. If you believe a real secret was exposed, rotate it first; opening an issue does not un-publish it.

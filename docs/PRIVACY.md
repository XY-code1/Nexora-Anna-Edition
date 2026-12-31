# Privacy & Access

## Data handling

- The user explicitly submits conversation text to Anna's LLM for one extraction request.
- Nexora Memory does not persist that raw conversation by default.
- Extracted candidates are stored in Anna Persistent Storage (APS) in app scope.
- No Markdown Vault, Obsidian folder, private Git backup, Nexora Vault, or local MCP gateway is read or uploaded.
- Development and automated tests use synthetic data only.

## Access policy

| Level | Anna AI result |
|---|---|
| `allowed` | confirmed full content, only when relevant |
| `summary-only` | confirmed explicit summary, only when relevant |
| `denied` | nothing |
| missing/invalid | nothing (fail closed) |

Candidate and rejected memories are never returned as authorized context. The AI cannot confirm long-term memory or grant itself access.

## User controls

The Privacy & Access page identifies APS cloud persistence and provides:

- per-memory access selection;
- preview of minimum authorized context;
- export of all memory and audit data as JSON;
- deletion of all app data from APS.

## Production privacy acceptance

Before release, verify with real APS that deletion makes the key unavailable, exported data is complete, stale ETags cannot restore deleted data, logs contain no conversation text or signed URLs, and every denied/candidate/rejected fixture produces an empty disclosure.

## Temporary chat and optional review

Talk with me sends each message and at most two preceding user/assistant pairs to Anna Host. It does not send the memory library. Six exchanges are retained in component state, discarded on leaving chat. The app does not store the transcript in APS or browser storage. This is not a claim about Anna retention: developer Harness RPC logs can display request content. Use synthetic data only.

Wrap up is local. Choosing a user message and editing it is local. Preview explicitly sends only the edited excerpt for a separate extraction; no automatic submission. A verbatim-excerpt guard is not a guarantee against sensitive paraphrases: inspect all fields. Send to review writes the selected structured candidate and audit event to cloud APS; confirmation and access are separate. Existing Find memories is a separate direct extraction flow.

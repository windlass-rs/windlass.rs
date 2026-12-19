---
title: Callers and approvals
description: Every call names its caller. A policy allows, denies or asks a person, and handlers check they act on what was approved.
---

Every call carries a `Caller`. The approval policy decides from the caller, the action and the input. When it asks, a person answers, and the answer can be remembered for the session.

## Callers

| Caller | Who |
|---|---|
| `Ui { client }` | The desktop app: palette, keybinding, button. |
| `Cli { client }` | The app's CLI, run by the user. |
| `Agent { session }` | A built-in agent, in one chat session. |
| `Mcp { client }` | An external MCP client, by its client name. |
| `AgentCli { harness }` | A coding agent running the app's CLI through its shell tool (`claude-code`, `codex`, ...). |

`Ui` and `Cli` act for the user. Everything else is an agent (`Caller::is_agent`). `AgentCli` is detected from environment variables the harness sets. That detection is a label, not authentication.

## Policies

A policy implements `ApprovalPolicy`:

```rust
pub trait ApprovalPolicy: Send + Sync {
    fn check(&self, caller: &Caller, spec: &ActionSpec, input: &Value) -> Decision;

    fn check_with_target(&self, caller: &Caller, spec: &ActionSpec, input: &Value)
        -> (Decision, TargetCheck) { /* default: check(), no target */ }

    fn shared_services(&self) -> Services { Services::new() }
}
```

A `Decision` is one of:

- `Allow`
- `Deny(reason)`: the call fails with `denied`.
- `Ask(prompt)`: a person must confirm. An `allow_session` answer covers this caller and this action.
- `AskScoped { prompt, scope }`: `Some(key)` remembers the answer for one key only (one target, say). `None` remembers nothing, so every call asks.
- `AskWith(Ask)`: ask, with the grant scope and an `ApprovalContext` (the rule that asked, why, and the target).

The kernel ships two policies. `DefaultPolicy`, used when you install none, lets `Ui` and `Cli` run anything and denies every agent. `AllowAll` is for tests.

An action can also ask on its own. `Action::always_ask` returns `Some(what)` when this input makes a change agents must never make unasked. The registry then asks every time, whatever the policy said short of a deny, and remembers nothing. The user's own clients are not affected.

A rule-file engine (caller, action glob, decision, first match wins, with conditions each app plugs in) is **planned** for wave 2. Today it lives in Dispatcher.

## Approvals

The `ApprovalBroker` parks a call the policy wants confirmed until someone answers with `respond`:

- `allow_once` runs this call.
- `allow_session` runs it and remembers a grant for the same caller (and scope) until the broker is dropped, which is a daemon restart. Grants can be listed and revoked.
- `deny` fails the call with `denied`.

Nobody answering within the timeout (10 minutes by default) is a denial. In `NoResponder` mode, used when nothing can answer (an embedded CLI run), asks are denied at once with the product's message, and session grants still apply. Without a broker at all, an ask fails with `approval_required`.

Approvals show the input with credentials masked. `redact` masks string fields whose key contains `token`, `secret`, `password`, `authorization`, `api_key` or `cookie`, and the value of name/value pairs with such a name. A product can override `Product::redact_input` to mask more.

## Targets

A prompt that says "run `query.run`" isn't enough to decide. People need to see what the call will touch: this connection, tagged `prod`, a `DELETE`. That is the approval target.

- The product's policy resolves it in `check_with_target`, without reading any secret, and wraps its own type in an `ApprovalTarget::new("database", target)`.
- Approvals show its JSON under that key in the `ApprovalContext`.
- The handler gets it back, typed, with `cx.approved_target::<DbTarget>()`, and compares it with what it is about to do.

The last step closes a time-of-check to time-of-use gap. If a saved query or a connection file changes while an approval is pending, Quarry's handler resolves the target again, sees it differs, and fails with `conflict` instead of running something nobody approved.

`TargetCheck` is what the policy hands the handler: `NotApplicable`, `Unresolved` (the target couldn't be worked out), or `Resolved(ApprovalTarget)`.

## Audit

The registry hands one `AuditRecord` per call to the `AuditSink` you install: time, caller, action, input, outcome and duration. The input is as the caller sent it. A sink that writes to disk must mask it first, for example with `redact`. The default sink, `NoopAudit`, discards records. A file sink is in each app today (Dispatcher's host, Quarry's `audit.rs`), not yet in the kernel.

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

A policy implements `ApprovalPolicy`. The registry calls `decide`, after the action's [target resolver](#targets) (if it has one) worked out what the call will touch:

```rust
pub trait ApprovalPolicy: Send + Sync {
    fn check(&self, caller: &Caller, spec: &ActionSpec, input: &Value) -> Decision;

    fn decide(&self, caller: &Caller, spec: &ActionSpec, input: &Value, target: TargetCheck)
        -> (Decision, TargetCheck) { /* default: check(), target passed through */ }

    fn resolvers(&self) -> Resolvers { Resolvers::new() }
    fn shared_services(&self) -> Services { Services::new() }

    // also check_with_target, for policies that resolve the target themselves
}
```

`spec` carries the call's effective side effect: the stronger of the declared one and the one the resolved target reports. A `Decision` is one of:

- `Allow`
- `Deny(reason)`: the call fails with `denied`.
- An ask: a person must confirm. Every ask is one `Ask`: the prompt, what an `allow_session` answer remembers (`GrantScope::Action` for the whole action, `Key(..)` for one target, `Never` for nothing, so every call asks) and an `ApprovalContext` (the rule that asked, why, and the target). Build it with `Decision::ask`, `Decision::ask_scoped` or `Ask::new(..).into()`. The older `Ask(prompt)` and `AskScoped { prompt, scope }` shorthands still work and become an `Ask`.

The kernel ships two policies. `DefaultPolicy`, used when you install none, lets `Ui` and `Cli` run anything and denies every agent. `AllowAll` is for tests.

An action can also ask on its own. `Action::always_ask` returns `Some(what)` when this input makes a change agents must never make unasked. The registry then asks every time, whatever the policy said short of a deny, and remembers nothing. The user's own clients are not affected.

## The rule engine

Most apps don't write a policy by hand. `windlass_core::policy` holds a rule engine, `PolicyEngine<R: Rule>`, and an app wraps it with its prompts and grant scopes. Dispatcher and Quarry both do.

A rule matches the caller (`any-agent`, `mcp:<client>`, `agent-cli:<harness>`, ...), the action (an id or a `prefix*` glob) and the call's effective side effect, plus conditions the app plugs in, and decides `allow`, `ask` or `deny`. The first rule that matches decides, in this order:

1. **Fixed** rules the app ships and no file can change (approvals, secrets and rule changes are the user's alone).
2. **User** rules from the user's policy file, top to bottom.
3. **Built-in** rules the app ships, ending with one that matches everything.

A policy file committed in a workspace is checked on its own and can only make the result stricter. The user's own clients act for the user, so no rule applies to them. The engine reloads files when they change, adds and removes rules without losing comments, and explains a decision (`explain`: every rule checked, and why it didn't match).

An app owns its rule type, and with it the file format. It implements `Rule`, and each condition key it supports becomes a `Condition` over its resolved target. Quarry's rules add `connection`, `kind` (`read`, `write`, `ddl`, `unknown`), `tags` and `workspace`; Dispatcher's add host, environment and method. Quarry's built-in rules, as a file:

```toml
[[rule]]
id = "prod"
tags = ["prod", "production"]
decision = "ask"
allow_session = false
note = "connections tagged prod: every agent call asks"

[[rule]]
id = "reads"
kind = "read"
decision = "allow"
note = "reads run read-only"
```

## Approvals

The `ApprovalBroker` parks a call the policy wants confirmed until someone answers with `respond`:

- `allow_once` runs this call.
- `allow_session` runs it and remembers a grant for the same caller (and scope) until the broker is dropped, which is a daemon restart. Grants can be listed and revoked.
- `deny` fails the call with `denied`.

Apps answer through four actions, `approval.list`, `approval.respond`, `approval.grants` and `approval.revoke`. Each app's fixed rules keep them for the user's own clients. Today each app registers its own copy; moving them into the kernel is in progress ([#102](https://github.com/windlass-rs/dispatcher/pull/102)).

Nobody answering within the timeout (10 minutes by default) is a denial. In `NoResponder` mode, used when nothing can answer (an embedded CLI run), asks are denied at once with the product's message, and session grants still apply. Without a broker at all, an ask fails with `approval_required`.

Approvals show the input with credentials masked. `redact` masks string fields whose key contains `token`, `secret`, `password`, `authorization`, `api_key` or `cookie`, and the value of name/value pairs with such a name. A product can override `Product::redact_input` to mask more.

## Targets

A prompt that says "run `query.run`" isn't enough to decide. People need to see what the call will touch: this connection, tagged `prod`, a `DELETE`. That is the approval target.

- The app registers a `TargetResolver` per action (`RegistryBuilder::resolver`, or with its policy through `ApprovalPolicy::resolvers`). It is async, runs after input validation and before the policy, and can use the registry's services, except the secret store: nothing is approved yet, so it never reads a secret.
- It returns a `TargetCheck`: `NotApplicable`, `Unresolved` (the target couldn't be worked out), or `Resolved(ApprovalTarget)`. An `ApprovalTarget::new("database", target)` wraps the app's own type. `with_effect` reports a stronger side effect for this call, such as a statement that writes.
- Approvals show the target's JSON under its key in the `ApprovalContext`.
- The handler gets it back, typed, with `cx.approved_target::<DbTarget>()`, and compares it with what it is about to do.

The last step closes a time-of-check to time-of-use gap. If a saved query or a connection file changes while an approval is pending, Quarry's handler resolves the target again, sees it differs, and fails with `conflict` instead of running something nobody approved.

## Audit

The registry hands one `AuditRecord` per call to the `AuditSink` you install: time, caller, action, input, outcome, duration, the effective side effect and the invocation id. The input is as the caller sent it. The default sink, `NoopAudit`, discards records.

`windlass_core::file_audit::FileAudit` is the sink both apps use: an append-only JSON Lines file, written on a background thread, rotated by size (10 MB, three old files kept by default), mode 0600 on Unix. The app chooses which records it keeps, how inputs are masked (for every action or per action) and where the file lives, usually `AppIdentity::audit_path`. Quarry also replaces the string and number literals in SQL with `?` before it writes them, so `ALTER ROLE app PASSWORD 'secret'` is logged as `ALTER ROLE app PASSWORD ?`. Approvals still show the SQL as written: the user must see what they approve.

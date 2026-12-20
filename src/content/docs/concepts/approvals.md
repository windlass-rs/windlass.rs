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
| `Mcp { client }` | An external MCP client, by its client name. Another Windlass app calling through the [app mesh](/app-mesh/#cross-app-calls) is `app:<name>`, a prefix no client can claim for itself. |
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

Most apps don't write a policy by hand. `windlass_core::policy` holds a rule engine, `PolicyEngine<R: Rule>`, and `EnginePolicy<R>` turns it into the registry's `ApprovalPolicy` (see [below](#enginepolicy)). Quarry, Capstan and the [notes example](/build-an-app/) use both; Dispatcher has its own adapter around the same engine.

A rule matches the caller (`any-agent`, `mcp:<client>`, `agent-cli:<harness>`, ...), the action (an id or a `prefix*` glob) and the call's effective side effect, plus conditions the app plugs in, and decides `allow`, `ask` or `deny`. The first rule that matches decides, in this order:

1. **Fixed** rules the app ships and no file can change (approvals, secrets and rule changes are the user's alone).
2. **User** rules from the user's policy file, top to bottom.
3. **Built-in** rules the app ships, ending with one that matches everything.

A policy file committed in a workspace is checked on its own and can only make the result stricter. The user's own clients act for the user, so no rule applies to them.

A policy file that can't be read or parsed fails closed. In place of the user's rules the engine puts one rule, `user:invalid-file`, that asks about every call, with the reason `your policy file is invalid, so agents are asked for everything until you fix it: <error>`. Fixed rules still come first, so their denials stay denials, and the user's own clients are still never asked. A file that was valid and later broke does the same, rather than keep its old rules; fixing it brings the rules back on the next call. A missing file is just no user rules. While the file is invalid, `[approvals]` timeouts fall back to the defaults and `PolicyEngine::visible` hides every item, because the user's deny rules may have been hiding some. A workspace policy file fails the same way, as `workspace:invalid-file` ([#134](https://github.com/windlass-rs/dispatcher/pull/134)). The engine reloads files when they change, adds and removes rules without losing comments, and explains a decision (`explain`: every rule checked, and why it didn't match).

An app owns its rule type, and with it the file format. Quarry's rules add `connection`, `kind` (`read`, `write`, `ddl`, `unknown`), `tags`, `workspace`, and for Neon `branch`, `session_branch` and `default_branch`; Dispatcher's add host, environment and method. Quarry's built-in rules, as a file:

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

### Rule types and conditions

`policy_rule!` writes a rule type: one plain struct with the kernel's keys (`id`, `note`, `caller`, `action`, `effect`, `decision`, `allow_session`) plus the app's own, and `deny_unknown_fields`, so a typo in a policy file is an error with its line and column. The app then implements `Rule`: its target type, and a `Condition` for each of its keys that is set. The notes example's:

```rust
windlass_core::policy_rule! {
    pub struct NoteRule {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub workspace: Option<WorkspaceMatch>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub tags: Option<Vec<String>>,
    }
}
```

A condition is declared once and does three things:

- `check` matches the call's subject (caller, action, effect, target), or says why not. `policy.test` shows those reasons.
- `describe` says it in words for rule listings (`tagged private`).
- `explain`, optional, says why this call matched when that is more useful than the rule's note: which workspace isn't approved, and the command that approves it. The deciding rule's first explaining condition becomes the reason a denial or prompt shows.

Writing a rule back into a policy file needs nothing more: the kernel serializes the rule's own keys, after the kernel's. A product whose kernel keys need their own documentation (Dispatcher's, with its published schema) can still implement `RuleFields` by hand.

### `EnginePolicy`

`EnginePolicy<R>` does what every app used to write around the engine: run the resolvers for agents' calls, build the subject, evaluate, and turn the result into a `Decision`. A deny says "<caller> cannot run <action>: <reason>". An ask carries the prompt, what "allow for session" covers (the action, unless the rule says `allow_session = false`), and the deciding rule, its reason and the target. The user's own clients run anything, and their calls aren't resolved.

```rust
EnginePolicy::new(PolicyEngine::from_rule_files(FIXED_RULES, BUILTIN_RULES).with_file(path))
    .hooks(Words)
    .resolve(&["note.get", "note.create" /* ... */], ResolveFn(resolve))
```

The app's words come in through `PolicyHooks`, and every hook has a default: `prompt` ("<caller> wants to run <action>"), `reason`, `grant_key` (remember a grant for one target, such as one connection, instead of the whole action), `hand_off` (what the handler gets back from `approved_target`) and `caller_label`. The notes example overrides only the prompt. Quarry overrides the prompt, three reasons, the grant key and the hand-off.

`EnginePolicy` shares the engine with the actions as a service, so they can ask it too:

- **`PolicyEngine::allows(caller, action, effect, target)`**: whether the rules would let the call through (an ask counts as allowed).
- **`PolicyEngine::visible(caller, action, effect, items, target)`**: the items the caller may see. An action that lists or searches many items keeps only those the rules wouldn't deny the read action on, so a rule that hides one item from `note.get` hides it from `note.list` and `note.search` too.

### `policy.rules` and `policy.test`

`register_policy_actions::<P, R>` adds two read-only actions for any app on `EnginePolicy`: `policy.rules` lists the rules in the order they are checked, with their source, and `policy.test` explains a call (every rule checked, and why it didn't match). `policy.test` reads action titles and side effects from the registry's `ActionCatalog` service. Both are for the user: `policy.test` resolves any workspace it is given, so an app denies `policy.*` to agents in its fixed rules. With `windlass-cli`'s standard commands they are `<app> policy rules` and `<app> policy test`; `policy rules` lists `user:invalid-file` and says the file is INVALID while it is.

## Approvals

The `ApprovalBroker` parks a call the policy wants confirmed until someone answers with `respond`:

- `allow_once` runs this call.
- `allow_session` runs it and remembers a grant for the same caller (and scope) until the broker is dropped, which is a daemon restart. Grants can be listed and revoked.
- `deny` fails the call with `denied`.

Apps answer through four kernel actions, `approval.list`, `approval.respond`, `approval.grants` and `approval.revoke`, registered with `register_approval_actions` (or `register_approval_actions_adjusted`, to adjust their specs). Agents never answer approvals: the registry denies `approval.*` to every agent, whatever the policy says. With `windlass-cli`'s standard commands the console is `<app> approvals list|watch|allow|deny|grants|revoke`. A desktop app on `windlass-ui` shows them as [approval cards](/concepts/desktop-app/#the-rest-of-the-shell), and `windlass approvals` or `<app> approvals --all-apps` answers every running app's in [one inbox](/app-mesh/#one-approvals-inbox).

Nobody answering within the timeout (10 minutes by default) is a denial. In `NoResponder` mode, used when nothing can answer (an embedded CLI run), asks are denied at once with the product's message, and session grants still apply. Without a broker at all, an ask fails with `approval_required`.

Approvals show the input with credentials masked. `redact` masks string fields whose key contains `token`, `secret`, `password`, `authorization`, `api_key` or `cookie`, and the value of name/value pairs with such a name. A product can override `Product::redact_input` to mask more.

## Targets

A prompt that says "run `query.run`" isn't enough to decide. People need to see what the call will touch: this connection, tagged `prod`, a `DELETE`. That is the approval target.

- The app registers a `TargetResolver` per action (`RegistryBuilder::resolver`, or with its policy through `ApprovalPolicy::resolvers`). It is async, runs after input validation and before the policy, and can use the registry's services, except the secret store: nothing is approved yet, so it never reads a secret.
- It returns a `TargetCheck`: `NotApplicable`, `Unresolved` (the target couldn't be worked out), or `Resolved(ApprovalTarget)`. An `ApprovalTarget::new("database", target)` wraps the app's own type. `with_effect` reports a stronger side effect for this call, such as a statement that writes.
- Approvals show the target's JSON under its key in the `ApprovalContext`.
- The handler gets it back, typed, with `cx.approved_target::<DbTarget>()`, and compares it with what it is about to do.

The last step closes a time-of-check to time-of-use gap: what runs must be what was approved. Quarry's handlers run exactly the SQL in the approved target, which carries its SHA-256, checked before running, so a saved query rewritten while the prompt was open can't swap in another statement; a call whose target couldn't be resolved never runs SQL that appeared afterwards, and fails with `conflict` ([#128](https://github.com/windlass-rs/dispatcher/pull/128)). Capstan's handlers refuse to run if the context was repointed while the call waited, or if a selector now matches more objects than were approved.

## What the user confirmed

A policy can only be as good as the data it reads. Workspaces live in folders an agent can write to, so two kernel files record what the user confirmed, outside every workspace, in the app's config directory. Both are JSON files that only the user's own clients add to. They are re-read on every call, so a daemon sees what the CLI just recorded, and every write holds an OS lock and keeps what other processes wrote.

- **`KnownRoots`** (`windlass_core::known_roots`): the workspaces the user created or approved for agents, by id and canonical path. A workspace an agent wrote, or a copy of an approved one elsewhere (same id, so the same keychain entries), is refused before anything in it is used. Its path is `AppIdentity::known_roots_path()`.
- **`TrustedFingerprints`** (`windlass_core::trusted`): per object inside a root (scope and name), the fingerprint the user confirmed, plus *pinned* labels. A product records an object's fingerprint, such as the server a connection points to, and uses its secret only while `check` still finds that fingerprint. Only the user's own clients can `trust` an entry; an agent gets `NotTheUser`. Pinned labels are ones that make the policy stricter, such as `prod`: the product adds them to what the files say, so an edit to a file can't remove them. A trusted-fingerprints file that can't be read counts as empty: nothing is trusted, so secrets aren't used rather than sent anywhere.

Dispatcher uses `TrustedFingerprints` for its secret bindings: `secret-hosts.json` records, per workspace, each secret and environment with the origins the user's own sends took it to, so an agent's send to another origin asks ([Secrets](/concepts/secrets/#where-a-secret-may-go)).

Quarry uses both: known workspaces, and `trusted-connections.json` (`$QUARRY_TRUSTED_CONNECTIONS_FILE`), which binds each connection's password or Neon API key to its engine, user, host, port, database and Neon project and pins its `prod` tags. After a change, no call sends the secret until the user runs `quarry connection trust NAME`. See the [threat model](/security/#point-your-credentials-at-a-host-of-its-choice).

## Audit

The registry hands one `AuditRecord` per call to the `AuditSink` you install: time, caller, action, input, outcome, duration, the effective side effect and the invocation id. The input is as the caller sent it. The default sink, `NoopAudit`, discards records.

`windlass_core::file_audit::FileAudit` is the sink every app uses: an append-only JSON Lines file, written on a background thread, rotated by size (10 MB, three old files kept by default), mode 0600 on Unix. The app chooses which records it keeps, how inputs are masked (for every action or per action) and where the file lives. `FileAudit::for_product::<P>` builds one that masks inputs the way the product's approvals do (`Product::redact_input`); Capstan uses it, so `pod.exec`'s stdin and credential-looking arguments never reach its log. The file usually lives at `AppIdentity::audit_log_path` (`audit_path`, with a `<PREFIX>_AUDIT_LOG` override). Quarry also replaces the string and number literals in SQL with `?` before it writes them, so `ALTER ROLE app PASSWORD 'secret'` is logged as `ALTER ROLE app PASSWORD ?`. Approvals still show the SQL as written: the user must see what they approve.

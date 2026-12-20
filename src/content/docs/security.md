---
title: Threat model
description: What Windlass apps defend against when a coding agent uses them, what they don't, and the review findings that shaped it.
---

Windlass apps are built for one situation: you run a coding agent (Claude Code, Codex, Cursor, ...) and let it use your tools, with your credentials, against your real systems. This page says what the kernel and the apps on it promise in that situation, how, and where the promise stops.

It describes the code on `main` in the [dispatcher repository](https://github.com/windlass-rs/dispatcher). None of it is released except Dispatcher, and the API changes weekly. To report a problem, see [`SECURITY.md`](https://github.com/windlass-rs/dispatcher/blob/main/SECURITY.md).

## The short version

- **Who we defend against:** a coding agent using an app through MCP or the app's CLI, including one that can also write files in your repositories.
- **Who we don't:** a process with a full shell as your OS user. It can edit your own config files, talk to the sockets as you and ask the keychain for secrets, as it can for every other tool on your machine. That is the trust boundary: the same OS user.

Windlass is a guard rail for agents you chose to run, not a sandbox.

## What an agent can't do

An agent here is any caller that isn't your own app or CLI: an MCP client (`Caller::Mcp`), the app's CLI run by a detected coding agent (`Caller::AgentCli`), the built-in agent, or another app on the [mesh](/app-mesh/).

### Bypass the policy or the approvals

Every call goes through `Registry::invoke`: input validation, the target resolver, the approval policy, the handler, an event and an audit record. The desktop app, the CLI, the daemon and the MCP server all reach handlers through it. See [Callers and approvals](/concepts/approvals/).

- The registry denies `approval.*` to every agent, whatever the policy says, so an agent can never answer its own approval.
- The apps deny agents `secret.*` and the policy actions, so they can't store a credential or change the rules. On the kernel's rule engine these are fixed rules, checked before the user's own, which no policy file can change.
- A policy file committed in a workspace can only make decisions stricter.
- A broken policy file fails closed. If your own `policy.toml` can't be read or parsed, its rules are replaced by one rule, `user:invalid-file`, that asks about every agent call, with the parse error in the prompt, until you fix the file. The fixed rules still come first, so their denials stay denials, and your own app and CLI are never asked. Before, the user's rules were silently dropped and the built-in defaults decided, so a typo next to a `deny` rule let agents through ([#134](https://github.com/windlass-rs/dispatcher/pull/134)). A broken workspace policy file already failed closed (`workspace:invalid-file`).
- Agents only use workspaces you created or approved ([`KnownRoots`](/concepts/approvals/#what-the-user-confirmed)). A workspace an agent wrote, or a copy of an approved one elsewhere, is refused before any connection or secret is touched.
- Nobody answering is a denial (after 10 minutes by default). Where nothing can answer, asks are denied at once.

### See secrets

Secret values live in the OS keychain (or `<PREFIX>_SECRET_*` variables in CI), never in workspace files, logs, `Debug` output or action outputs. See [Secrets](/concepts/secrets/).

- Approvals and audit lines mask inputs; each app can mask more (`Product::redact_input`).
- Quarry replaces SQL literals with `?` in its audit log.
- Capstan masks a Kubernetes Secret's `data` and `stringData`, kubectl's last-applied annotation and credential-looking env literals for every caller, including in diffs (`•••• (changed)`). Revealing a value (`resource.reveal`) is user-only.
- Dispatcher keeps secret values out of what it returns, masking them in responses and history ([details](https://dispatche.rs/guides/security/)).

### Run something other than what was approved

An approval is for a specific target: this connection and this statement, this context and this diff. A time-of-check to time-of-use gap would let an agent get one thing approved and run another.

- The handler gets the approved target back (`cx.approved_target::<T>()`) and checks it against what it is about to do.
- Quarry runs exactly the SQL the approval showed. The target carries its SHA-256, which is checked before running, so a saved query rewritten while the prompt was open can't swap in another statement ([#128](https://github.com/windlass-rs/dispatcher/pull/128)).
- Capstan refuses an approved call if the context was repointed while it waited, or if a selector now matches more objects than were approved.

### Point your credentials at a host of its choice

An agent that can edit files in a workspace can change where a secret goes: change a connection file's `host` to a server it runs, then call an allowed read. The kernel's answer is [`TrustedFingerprints`](/concepts/approvals/#what-the-user-confirmed): a file you own, outside every workspace, that records what you confirmed.

- Quarry records each connection's fingerprint (engine, user, host, port, database, Neon project). A password or Neon API key is sent only while the connection still matches. After a change, nobody's call sends it, yours included, until you run `quarry connection trust NAME`, which agents can't call ([#128](https://github.com/windlass-rs/dispatcher/pull/128)).
- Your `prod` tags are pinned in the same record. A tag removed from the file keeps counting until you confirm the connection again; a tag added to the file counts at once.
- Settings that decide where a credential goes come from you, not the caller's environment: `QUARRY_NEON_API_URL` is honoured only in debug builds.
- Capstan binds its `prod` tags to the context's fingerprint (server URL and kubeconfig user) in your `capstan.toml`. A repointed context loses its tags, a stale `prod` tag still counts, and prod-looking names count as prod until you say otherwise.
- Dispatcher binds each workspace secret to the origins (scheme, host and port) your own sends took it to, in a file you own outside every workspace. An agent or MCP client whose send would take a secret to another origin is asked, one prompt per secret and origin, naming the secret, the new origin and the ones it is bound to. "Allow once" covers that send. "Allow for session" lasts until Dispatcher restarts and is never written down. A host is added for good only by your own send or by `dispatch secret hosts NAME --env ENV --add ORIGIN`, which agents can't run ([#130](https://github.com/windlass-rs/dispatcher/pull/130)). The check runs before the transport is picked, so it covers every send mode; a secret you have never sent anywhere asks too, until your first send binds it.
- When Dispatcher or Quarry reaches a cluster service through a [Capstan forward](/app-mesh/#working-together), the binding and the fingerprint name the service (`capstan://kind-dev/shop/service/api:8080`), never the forward's `127.0.0.1` port. Repointing the environment or connection at another cluster is a new host.

### Pass as another app on the mesh

Cross-app calls arrive as `app:<name>`, which rules can match. The callee sees only the app, never the agent behind it, and treats it like an agent unless you add a rule for it. A caller's name is normally self-reported, so the kernel reserves the prefix: self-reported names starting with `app:` are rewritten to `app_`, and a daemon accepts an `app:<name>` connection only from the process that `<name>`'s discovery entry names, checked by the socket peer's pid. See [App mesh: Security](/app-mesh/#security) ([#117](https://github.com/windlass-rs/dispatcher/pull/117)) and [Working together](/app-mesh/#working-together) ([#133](https://github.com/windlass-rs/dispatcher/pull/133)).

## What it doesn't defend against

- **A process with a full shell as you.** It can edit your policy file, `capstan.toml`, the known-roots and trusted-fingerprints files, write a false mesh discovery entry, connect to the sockets as your own CLI (`Caller::Cli`, which no rule applies to), and read the keychain items your user can read. The files and sockets are mode 0700/0600, so this boundary is your OS user, not the app.
- **An agent hiding that it is one.** The CLI detects coding agents from variables their harnesses set (`CLAUDECODE`, `CODEX_SANDBOX`, ...). That is a label, not authentication: an agent with a shell can unset them and look like you. Keep your harness's own permission prompts on for shell commands. MCP clients report their own name, so write rules that must hold for every agent with `caller = "any-agent"`.
- **What a classifier can't see.** Quarry classifies SQL, but a function in your own schema that writes looks like a read. The best defense is the database's: give agents a connection that logs in as a read-only role.
- **A careless "allow for session".** It means what it says: later calls in that scope run without asking. Things that must always ask (Quarry's unknown statements, anything on prod, Capstan's `pod.exec`) can't be granted for a session.
- **Two prompts for one send.** An agent's Dispatcher send that the policy asks about and that carries an unbound secret gets two prompts, the rule's and then the secret's. Read both: allowing the first doesn't answer the second.
- **Other users and the network** are out of scope too: the daemon listens on a private Unix socket, and the optional MCP HTTP endpoint is on `127.0.0.1` with a token.

## Findings from the independent review

An independent security review of the code found the Quarry issues below, and the same class of issue in Dispatcher. Each was reproduced with a failing test first, then fixed: Quarry's in [#128](https://github.com/windlass-rs/dispatcher/pull/128), Dispatcher's in [#130](https://github.com/windlass-rs/dispatcher/pull/130). This is not a formal external audit.

| Finding | Severity | Fix |
|---|---|---|
| `COPY ... TO PROGRAM` and server-file `COPY` were a plain write, so a session grant for writes covered running shell commands on the database server | high | They, and the rest of that class (`CREATE EXTENSION`, foreign tables, untrusted-language functions, roles, MySQL `FEDERATED` tables, ...), are unknown: asked every time, never grantable |
| A saved query could be rewritten between the approval and the run | medium | The approved SQL runs, checked by its SHA-256 |
| An agent that can write files could point a connection at its own server, or drop a `prod` tag | high | Connections are bound to a fingerprint you confirm (`TrustedFingerprints`, `quarry connection trust`); `prod` tags are pinned |
| Dispatcher: an agent that can write files could change an environment's `base_url` to its own host, and an allowed send (loopback, private hosts, `dev`) carried your keychain token there without asking | high (the class of Quarry's connection finding) | Secrets are bound to the hosts you sent them to; an agent's send to another host asks (`fixed:secret-hosts`), and only you add a host for good ([#130](https://github.com/windlass-rs/dispatcher/pull/130)) |
| `QUARRY_NEON_API_URL` from the caller's environment could send the Neon API key elsewhere | medium | Honoured in debug builds only; a proxy goes in your own `config.toml` |
| An agent could repoint a connection to its own Neon branch without asking | medium | `connection.use_branch` asks every time |
| DuckDB writes granted to an agent ran with external access and extension autoload on | medium | Every agent call runs in DuckDB's sandbox: no files, URLs, other databases or extension autoloading, configuration locked |

Since then, one more fail-open was found and fixed in the kernel, so it applies to every app:

| Finding | Fix |
|---|---|
| An unreadable or invalid user `policy.toml` kept the last good rules (none at startup) and only logged the error, so the built-in defaults decided for agents | One rule, `user:invalid-file`, asks about every agent call until the file is fixed; `<app> policy rules` says the file is INVALID ([#134](https://github.com/windlass-rs/dispatcher/pull/134)) |

## Per app

- **Dispatcher:** its [security model](https://dispatche.rs/guides/security/) page.
- **Quarry:** "Safety, in layers" on the [Apps page](/apps/#quarry) and in the [`quarry-core` README](https://github.com/windlass-rs/dispatcher/blob/main/crates/quarry-core/README.md).
- **Capstan:** its policy on the [Apps page](/apps/#capstan) and in [`docs/plans/capstan.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/capstan.md).

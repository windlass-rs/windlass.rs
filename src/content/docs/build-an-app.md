---
title: Build an app (preview)
description: A step-by-step guide to a small app on Windlass, following the notes example in the dispatcher repository. The API is not stable.
---

:::caution[Preview: the API changes weekly]
No `windlass-*` crate is on crates.io, and the API changes from week to week. Depend on the kernel by git, pinned to a commit, and expect names and signatures to move until [wave 4](/roadmap/#wave-4-windlass-on-its-own). Every excerpt on this page is from [`examples/notes`](https://github.com/windlass-rs/dispatcher/tree/main/examples/notes) on `main`; when this page and the example disagree, the example is right.
:::

This guide builds **Notes**, a small local-first notes app: Markdown notes in a folder you can put in git, a `notes` CLI, a per-user daemon, approvals in your terminal, an MCP server for Claude Code, Codex, Cursor and others, and a policy that keeps notes tagged `private` away from every agent. It is the complete app in [`examples/notes`](https://github.com/windlass-rs/dispatcher/tree/main/examples/notes), built only on `windlass-*` crates. Its README is the same walkthrough, shorter.

What you end up with:

```console
$ notes init journal --name Journal
workspace "Journal" at /Users/me/journal (agents may use it)
$ cd journal
$ notes new Groceries --tag home --body "eggs, milk"
saved groceries
$ notes new Diary --tag private --body "thoughts about eggs"
saved diary
$ NOTES_CALLER=agent:demo notes search eggs      # a coding agent
groceries: eggs, milk
$ NOTES_CALLER=agent:demo notes get diary
error: Agent "demo" (via the CLI) cannot run note.get: notes tagged private are the user's alone
```

## How long it takes, honestly

- **The first version took about an hour of agent time**, half of it reading the kernel and Quarry. The plan's budget for a person new to the kernel is a day. What was hard is in [`example-friction.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/example-friction.md), and most of it is fixed now (see [What the kernel fixed](#what-the-kernel-fixed-since-the-first-version)).
- **Today the app is about 1,170 lines of code**, tests excluded. Counted without blank lines, comments or `#[cfg(test)]` modules, on `main` at the merge of [#119](https://github.com/windlass-rs/dispatcher/pull/119):

| # | File | Lines | What it is |
|---|---|---|---|
| 1 | `src/workspace.rs` | 235 | `notes.toml`, `notes/*.md`, TOML front matter. Plain Rust, no kernel. |
| 2 | `src/lib.rs` | 77 | `NOTES` (`AppIdentity`), the `Notes` product, `registry()` |
| 3 | `src/actions.rs` | 353 | Eight actions: `workspace.init`, `note.list`, `note.get`, `note.create`, `note.update`, `note.delete`, `note.search`, `note.publish` |
| 4 | `src/policy/fixed.toml`, `builtin.toml` | 47 | The rules, as data |
| 5 | `src/policy/rule.rs` | 74 | `NoteRule` (`policy_rule!`) and its `workspace` and `tags` conditions |
| 6 | `src/policy/mod.rs` | 98 | The target, its resolver, the engine and `EnginePolicy` |
| 7 | `src/mcp.rs` | 36 | Tool groups, hidden actions, instructions |
| 8 | `src/main.rs` | 213 | The note commands (clap), their output, the `AppRuntime`, and the opt-in `docs export` |
| | `Cargo.toml` | 38 | |

About 590 lines are the app itself (the workspace and the action bodies) and about 220 its policy, all of it domain: the target, the conditions, the rules. The glue for the CLI, the daemon and MCP is about 85 lines of `main.rs`. In the first version it was 700. The opt-in reference docs add about 20 more, and joining the [app mesh](/app-mesh/) is one method call. The tests are about 740 more lines: actions, the policy as a table, and two end-to-end tests through a real daemon and a real MCP session.

## 1. Cargo setup

Until wave 4, the kernel crates live in the [dispatcher repository](https://github.com/windlass-rs/dispatcher/tree/main/crates) under `crates/windlass-*`. Depend on them by git, pinned to a commit (here the merge of [#119](https://github.com/windlass-rs/dispatcher/pull/119), the newest when this page was written). They need Rust 1.100 or newer and edition 2024.

```toml
[dependencies]
windlass-core = { git = "https://github.com/windlass-rs/dispatcher", rev = "c94657c5fa770e687c8cd15f3b91c7a7196e3937" }
windlass-protocol = { git = "https://github.com/windlass-rs/dispatcher", rev = "c94657c5fa770e687c8cd15f3b91c7a7196e3937" }
windlass-daemon = { git = "https://github.com/windlass-rs/dispatcher", rev = "c94657c5fa770e687c8cd15f3b91c7a7196e3937" }
windlass-mcp = { git = "https://github.com/windlass-rs/dispatcher", rev = "c94657c5fa770e687c8cd15f3b91c7a7196e3937" }
# `clap`: the standard subcommands (daemon, approvals, mcp, policy, ...).
windlass-cli = { git = "https://github.com/windlass-rs/dispatcher", rev = "c94657c5fa770e687c8cd15f3b91c7a7196e3937", features = ["clap"] }
anyhow = "1"
clap = { version = "4.6", features = ["derive"] }
futures = "0.3"
schemars = "1.2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
thiserror = "2"
tokio = { version = "1", features = ["rt-multi-thread"] }
toml = "1.2"
uuid = { version = "1", features = ["v4"] }

[dev-dependencies]
tempfile = "3"
tokio = { version = "1", features = ["macros", "rt-multi-thread"] }
```

Notes needs no secrets, so it leaves out `windlass-keychain`. The optional steps below add `windlass-docs` ([step 11](#11-reference-docs-optional)) and `windlass-ui` ([step 12](#12-a-desktop-app-optional)). An app that stores secrets adds it as its [`SecretStore`](/concepts/secrets/), under its identity's keychain service, and its actions read them with `cx.secret_store()`.

Notes is a library (`notes`) plus a binary (`notes`, `src/main.rs`): the CLI, the daemon and the tests all build the app through the library.

## 2. The workspace: plain files first

Write the app's data layer before anything that knows about callers. Notes keeps a workspace as a directory meant for git: `notes.toml` (an id and a name) and one Markdown file per note, with TOML front matter:

```text
+++
title = "Groceries"
tags = ["home"]
+++
Eggs, milk.
```

`src/workspace.rs` is ordinary Rust: `Workspace::init`, `open`, `find` (the nearest `notes.toml` above a directory), `list`, `get`, `create`, `write`, `delete`, `publish`, and a `thiserror` enum. Nothing in it mentions the kernel. Test it on its own.

## 3. Identity and product

Two values tell the kernel who the app is. `AppIdentity` is every name and path: the socket, the `NOTES_*` variables, the keychain service, the MCP server name, the audit log, the policy file. `Product` is the registry's type parameter: its event type and the words approvals use. From `src/lib.rs`:

```rust
pub const NOTES: AppIdentity =
    AppIdentity::new("notes", "Notes", "NOTES", env!("CARGO_PKG_VERSION"))
        .with_socket_file("notes.sock");

/// The product marker the registry and broker are generic over.
#[derive(Debug)]
pub enum Notes {}

impl Product for Notes {
    // No events of its own: the kernel's (actions, jobs, approvals).
    type Event = windlass_core::events::Event;
    // "nobody can answer approvals here: ask the user to run `notes daemon
    // start` and `notes approvals watch`", and the like.
    windlass_core::cli_product_texts!(program: "notes", env_prefix: "NOTES");
}

pub type Registry = windlass_core::action::Registry<Notes>;
```

`cli_product_texts!` writes the five texts a `Product` needs for an app whose approvals are answered in `<program> approvals watch`. An app with a desktop app writes its own. The identity's helpers derive the paths, each with a `NOTES_*` override: `policy_path()` (`$NOTES_POLICY_FILE`, else `policy.toml` in the config directory), `audit_log_path()` (`$NOTES_AUDIT_LOG`), `known_roots_path()` (`$NOTES_KNOWN_ROOTS`), and `config_file` and `state_file` for files of your own. See [Products and identity](/concepts/products/).

## 4. Actions

Every capability is an action: an id, an input and an output type (both `JsonSchema`), a side effect and a handler. Notes has eight. `note.create`, from `src/actions.rs`:

```rust
#[derive(Debug, Serialize, Deserialize, JsonSchema)]
pub struct CreateInput {
    #[serde(flatten)]
    pub at: At,
    pub title: String,
    /// Markdown.
    #[serde(default)]
    pub body: String,
    #[serde(default)]
    pub tags: Vec<String>,
}

impl Action for NoteCreate {
    const ID: &'static str = "note.create";
    const TITLE: &'static str = "New Note";
    const DESCRIPTION: &'static str = "Creates a note; its id is made from the title.";
    const SIDE_EFFECT: SideEffect = SideEffect::Write;
    type Input = CreateInput;
    type Output = Note;

    fn run(
        &self,
        cx: ActionContext,
        input: CreateInput,
    ) -> BoxFuture<'static, Result<Note, ActionError>> {
        run!({
            let ws = open(&cx, input.at.workspace.as_deref())?;
            ws.create(&input.title, &input.body, input.tags)
                .map_err(error)
        })
    }
}
```

`run!` is a three-line local macro for `async move { ... }.boxed()`; `error` maps `WorkspaceError` to `ActionError` codes (`not_found`, `invalid_input`, `failed`).

**Which workspace?** One daemon serves every workspace of the user, so a call must name one. Each input has an optional `workspace` field (`At`); when it's absent the handler uses the client root, the directory the CLI or `notes mcp` runs in, which the kernel carries with every call:

```rust
fn open(cx: &ActionContext, named: Option<&str>) -> Result<Workspace, ActionError> {
    let named = named.or_else(|| cx.client_root().and_then(|p| p.to_str()));
    cx.service::<NotesHome>()?.open(named).map_err(error)
}
```

**Side effects** are `Read`, `Write` or `External`. `note.publish` only copies a note to `outbox/`, but it stands in for something that leaves the machine, so it is `External`: the rules ask every time, and MCP marks the tool open-world.

**Check what was approved.** A handler that acts on a note compares it with the target the user approved, and refuses if the note changed while the approval waited (gained `private`, say):

```rust
fn check_approved(cx: &ActionContext, ws: &Workspace, note: &Note) -> Result<(), ActionError> {
    match cx.approved_target::<NoteTarget>() {
        Some(approved) if approved.tags != NoteTarget::of(ws, note).tags => Err(
            ActionError::conflict("the note changed while waiting for approval; try again"),
        ),
        _ => Ok(()),
    }
}
```

See [Actions and side effects](/concepts/actions/).

## 5. Rules: TOML, `policy_rule!` and conditions

The policy is data. Rules are checked first match wins, in three tiers: the app's **fixed** rules, then the user's `policy.toml`, then the app's **built-in** rules. The user's own CLI runs anything; agents (MCP clients, coding agents running `notes`) go through the rules.

`src/policy/fixed.toml`, which no policy file can loosen:

```toml
[[rule]]
id = "workspace-init"
action = "workspace.init"
decision = "deny"
note = "only the user creates and approves workspaces"

[[rule]]
id = "policy"
action = "policy.*"
decision = "deny"
note = "the approval rules are explained to the user only"

[[rule]]
id = "known-roots"
workspace = "unapproved"
decision = "deny"
note = "the workspace is not one the user approved for agents"

[[rule]]
id = "private"
action = "note.*"
tags = ["private"]
decision = "deny"
note = "notes tagged private are the user's alone"
```

`src/policy/builtin.toml` (comments trimmed):

```toml
[[rule]]
id = "delete"
action = "note.delete"
decision = "ask"
allow_session = false
note = "deleting a note asks every time"

[[rule]]
id = "external"
effect = "external"
decision = "ask"
allow_session = false
note = "publishing asks every time"

[[rule]]
id = "writes"
effect = "write"
decision = "ask"
note = "changes to notes ask"

[[rule]]
id = "reads"
effect = "read"
decision = "allow"
note = "reading notes is allowed"

[[rule]]
id = "ask"
decision = "ask"
note = "other actions ask"
```

`id`, `caller`, `action`, `effect`, `decision`, `allow_session` and `note` are the kernel's keys. `workspace` and `tags` are the app's, and the rule type is where they are declared. `policy_rule!` writes the struct with the kernel's fields plus yours, keeping `deny_unknown_fields` and exact TOML error positions. From `src/policy/rule.rs`:

```rust
windlass_core::policy_rule! {
    /// One `[[rule]]`; the first rule whose conditions all match decides.
    pub struct NoteRule {
        /// Whether the user approved the call's workspace for agents.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub workspace: Option<WorkspaceMatch>,
        /// Matches when the note carries any of these tags (case-insensitive).
        #[serde(default, skip_serializing_if = "Option::is_none")]
        pub tags: Option<Vec<String>>,
    }
}

impl Rule for NoteRule {
    type Target = NoteTarget;
    const USER_CLIENTS_REASON: &'static str = "your own `notes` commands act for you";
    const LIST_HINT: &'static str = "";

    fn conditions(&self) -> Result<Vec<Arc<dyn Condition<NoteTarget>>>, RuleError> {
        let mut out: Vec<Arc<dyn Condition<NoteTarget>>> = Vec::new();
        if let Some(workspace) = self.workspace {
            out.push(Arc::new(Workspace(workspace)));
        }
        if let Some(tags) = &self.tags {
            if tags.is_empty() {
                return Err(RuleError::Condition("`tags = []` matches nothing".into()));
            }
            out.push(Arc::new(Tags(tags.clone())));
        }
        Ok(out)
    }
}
```

Each condition is declared once. It matches (`check`, which says why not when it doesn't), says itself in words for rule listings (`describe`), and, when it knows more than the rule's note, explains the match (`explain`). The `workspace` condition explains which workspace isn't approved and how to approve it:

```rust
impl Condition<NoteTarget> for Workspace {
    fn check(&self, s: &Subject<'_, NoteTarget>, _: &RuleHead<'_>) -> Result<(), String> {
        let target = s.target.ok_or("the call names no workspace")?;
        match (self.0, target.unapproved.is_some()) {
            (WorkspaceMatch::Unapproved, true) | (WorkspaceMatch::Approved, false) => Ok(()),
            (WorkspaceMatch::Unapproved, false) => Err("the workspace is approved".into()),
            (WorkspaceMatch::Approved, true) => Err("the workspace is not approved".into()),
        }
    }

    fn describe(&self) -> String {
        format!("{:?} workspace", self.0).to_lowercase()
    }

    /// Which workspace isn't approved, and how to approve it.
    fn explain(&self, s: &Subject<'_, NoteTarget>, _: &RuleHead<'_>) -> Option<String> {
        s.target?.unapproved.clone()
    }
}
```

Writing the conditions back into a policy file is the kernel's default (it serializes the rule's non-kernel keys), so a rule type has nothing else to implement. See [the rule engine](/concepts/approvals/#the-rule-engine).

## 6. The resolver and `EnginePolicy`

Conditions match a **target**: what the call will touch, worked out before the rules run. Notes' is the workspace, whether the user approved it, the note and its tags:

```rust
pub struct NoteTarget {
    pub workspace: PathBuf,
    pub note: Option<String>,
    pub tags: Vec<String>,
    /// Why the workspace isn't approved for agents, if it isn't.
    pub unapproved: Option<String>,
}
```

The resolver opens the call's workspace, checks it against the roots the user approved (`notes init` approves one; a copy elsewhere is refused), and reads the note's tags from its front matter. It returns `TargetCheck::Resolved(ApprovalTarget::new("note", target))`, or `Unresolved` when the workspace can't be opened and the action will report why. See `resolve` in [`src/policy/mod.rs`](https://github.com/windlass-rs/dispatcher/blob/main/examples/notes/src/policy/mod.rs).

`EnginePolicy` turns the engine into the registry's approval policy: it runs the resolvers for agents' calls, evaluates, builds the deny message or the ask (prompt, "allow for session" scope, the deciding rule and its reason), hands the target to the handler, and shares the engine with the actions. An app only supplies its words, through `PolicyHooks`; every hook has a default. Notes overrides only the prompt:

```rust
pub const FIXED_RULES: &str = include_str!("fixed.toml");
pub const BUILTIN_RULES: &str = include_str!("builtin.toml");

pub type NotesEngine = PolicyEngine<NoteRule>;
pub type NotesPolicy = EnginePolicy<NoteRule>;

pub fn engine() -> NotesEngine {
    PolicyEngine::from_rule_files(FIXED_RULES, BUILTIN_RULES)
}

pub fn policy(user_file: Option<PathBuf>) -> NotesPolicy {
    let engine = match user_file {
        Some(path) => engine().with_file(path),
        None => engine(),
    };
    EnginePolicy::new(engine)
        .hooks(Words)
        .resolve(RESOLVED, ResolveFn(resolve))
}

/// The prompt names the note.
struct Words;

impl PolicyHooks<NoteRule> for Words {
    fn prompt(&self, call: &Call<'_, NoteTarget>) -> String {
        let on = call
            .target
            .and_then(|n| n.note.as_deref())
            .map(|n| format!(" on {n:?}"))
            .unwrap_or_default();
        format!(
            "{} wants to run {}{on}",
            caller_label(call.caller),
            call.spec.id
        )
    }
}
```

The other hooks are `reason`, `grant_key` (what "allow for session" covers: by default the whole action), `hand_off` (what the handler gets back) and `caller_label`. The user's file is re-read when it changes.

**Listings.** `note.list` and `note.search` return many notes, and no per-call rule can hide one of them. They keep only the notes the rules wouldn't deny `note.get` on, with `PolicyEngine::visible`, so the one `fixed:private` rule hides the diary everywhere. While the user's policy file is invalid, `visible` hides every note from agents, since the user's own deny rules may have been hiding some:

```rust
fn visible_notes(cx: &ActionContext, ws: &Workspace) -> Result<Vec<Note>, ActionError> {
    let notes = ws.list().map_err(error)?;
    Ok(cx.service::<NotesEngine>()?.visible(
        cx.caller(),
        NoteGet::ID,
        NoteGet::SIDE_EFFECT,
        notes,
        |n| NoteTarget::of(ws, n),
    ))
}
```

## 7. The registry

One function puts the app together. The CLI, the daemon and the tests all call it, with a different approval broker:

```rust
pub fn registry(options: Options) -> Result<Arc<Registry>, RegistryError> {
    let mut builder = Registry::builder()
        .policy(policy::policy(options.policy_file))
        .approvals(options.broker)
        .service(options.home);
    builder.insert_service_arc(options.known);
    if let Some(audit) = options.audit {
        builder = builder.shared_audit(audit);
    }
    actions::register(&mut builder)?;
    register_approval_actions(&mut builder)?;
    register_policy_actions::<_, policy::NoteRule>(&mut builder)?;
    Ok(builder.build())
}
```

- `actions::register` registers the eight note actions.
- `register_approval_actions` adds the kernel's `approval.list`, `approval.respond`, `approval.grants` and `approval.revoke`. Agents can never answer approvals.
- `register_policy_actions` adds the kernel's `policy.rules` (every rule, with its source) and `policy.test` (explain a call: every rule checked, and why it didn't match). They read the engine `EnginePolicy` shares, and the action specs from the registry's `ActionCatalog` service. Notes' fixed rules keep both for the user.
- `NotesHome` (the default workspace) and `KnownRoots` (the approved workspaces) are services, read by the resolver and the handlers.

## 8. The CLI: `AppRuntime` and `run_main`

With the `clap` feature, `windlass-cli` brings the standard subcommands: `actions list|export`, `call`, `daemon run|start|stop|restart|status`, `approvals list|watch|allow|deny|grants|revoke` (with `--all-apps` for every app on the mesh), `policy rules|test`, `mcp`, `mcp config`, `setup` and `completions`. An app flattens them into its parser next to its own commands:

```rust
#[derive(Debug, Parser)]
#[command(
    name = "notes",
    version,
    about = "Local-first Markdown notes your coding agent can use safely"
)]
struct Cli {
    #[command(flatten)]
    global: GlobalArgs,
    /// The workspace (default: the nearest notes.toml above the current directory).
    #[arg(short, long, global = true, value_name = "DIR")]
    workspace: Option<PathBuf>,
    #[command(subcommand)]
    command: Command,
}

#[derive(Debug, Subcommand)]
enum Command {
    /// Make a directory a workspace (and approve it for agents).
    Init {
        path: Option<PathBuf>,
        #[arg(long)]
        name: Option<String>,
    },
    // ... List, Get, New, Edit, Rm, Search, Publish, and the hidden Docs (step 11)
    #[command(flatten)]
    Standard(StandardCommand),
}
```

The standard commands need four things from the app, which it gives through `AppRuntime`: the registry in-process, the registry in the daemon, what MCP serves, and the MCP HTTP port.

```rust
/// Notes joins the app mesh: its daemon is listed by `windlass approvals`
/// and `windlass mcp`.
static APP: LazyLock<CliApp> =
    LazyLock::new(|| CliApp::new(NOTES, "notes", env!("CARGO_PKG_VERSION")).with_mesh(true));

impl AppRuntime for NotesApp {
    type Product = Notes;

    fn cli(&self) -> &CliApp {
        &APP
    }

    /// Nobody can answer an approval here: an agent's "ask" is denied at
    /// once (and the CLI exits 3).
    fn embedded_registry(&self, root: Option<&Path>) -> anyhow::Result<Arc<Registry>> {
        Self::registry(root, ApprovalBroker::no_responder())
    }

    /// Agents' asks wait for `notes approvals watch`.
    fn daemon_registry(&self) -> anyhow::Result<Arc<Registry>> {
        Self::registry(None, ApprovalBroker::interactive())
    }

    fn mcp_product(&self) -> Arc<McpProduct> {
        notes::mcp::product()
    }

    fn mcp_http_addr(&self) -> SocketAddr {
        SocketAddr::from(([127, 0, 0, 1], 7379))
    }
}
```

`with_mesh(true)` is optional: it makes `notes daemon run` write a discovery entry, so the [app mesh](/app-mesh/)'s `windlass approvals` and `windlass mcp` find Notes next to the other apps. `NotesApp::registry` (in `main.rs`) opens the audit log at `NOTES.audit_log_path()` through `windlass_cli::audit::open` and calls `notes::registry` with `NOTES.policy_path()`. `setup_next_steps` and `mcp_http_product` are optional.

`main` hands everything to `run_main`, which prints errors, picks the exit code (0 ok, 1 failed, 2 usage or workspace, 3 an approval nobody could answer) and flushes the audit log:

```rust
fn main() -> ExitCode {
    let cli: Cli = commands::parse(&NotesApp);
    windlass_cli::run_main(&APP, || run(&cli))
}
```

In `run`, a standard command goes to `commands::run`. A note command becomes one action call through `commands::open`, which uses a running daemon if one answers and otherwise the in-process registry (`--daemon` starts one, `--no-daemon` and `$CI` force in-process), and sends the workspace as the client root:

```rust
let runtime = tokio::runtime::Runtime::new()?;
let out = runtime.block_on(async {
    let backend = commands::open(&NotesApp, &cli.global, root.as_deref()).await?;
    let call = Invocation::new(action, input, APP.caller());
    anyhow::Ok(backend.backend.invoke(call).await.map_err(Exit::from)?)
})?;
```

`APP.caller()` is `Caller::Cli`, or `Caller::AgentCli { harness }` when a coding agent runs the CLI (detected from `CLAUDECODE`, `CODEX_SANDBOX`, ... or `NOTES_CALLER=agent:<name>`). The rest of `main.rs` is printing.

## 9. The daemon

There is no daemon code to write. `notes daemon run` is the kernel's `windlass_cli::daemon::run_foreground`, which builds `daemon_registry()` on the daemon's runtime and serves it with `windlass_daemon::RegistryApp`: a ready `DaemonApp` over a registry, with the lock, socket, idle exit and upgrade checks of [the daemon](/concepts/daemon/). `notes daemon start` starts it in the background, and `notes approvals watch` answers what agents wait for:

```console
$ notes daemon start
$ notes approvals watch                        # your terminal
? Claude Code (via the CLI) wants to run note.create on "Plan"
Allow note.create? [y]es once / [s]ession / [n]o:

$ notes new Plan --body "ship it"               # the agent's terminal
waiting for the user's approval in `notes approvals watch` (asked by builtin:writes: changes to notes ask)
saved plan
```

Without a daemon an agent's ask is denied at once, with how to start one, and the CLI exits 3.

An app whose daemon does more than serve its registry (a file watcher, a browser bridge) implements `DaemonApp` itself, as Dispatcher does.

## 10. MCP

`src/mcp.rs` describes the MCP server with a `McpProduct`: the identity, instructions, tool groups and what to hide.

```rust
pub fn product() -> Arc<McpProduct> {
    let mut hidden = HiddenActions::default();
    // Only the user creates and approves workspaces.
    hidden.ids.push("workspace.init".into());
    Arc::new(McpProduct {
        identity: NOTES,
        instructions: INSTRUCTIONS.into(),
        tools: ToolCatalog {
            groups: vec![
                ToolGroupDef::new("core").ids([
                    "note.list",
                    "note.get",
                    "note.search",
                    "note.create",
                    "note.update",
                ]),
                ToolGroupDef::new("extra"),
            ],
            fallback: 1,
            default: GroupSet::of(0),
            example: "core,extra".into(),
            hidden,
            // `notes mcp` fills the workspace in from its own directory.
            hidden_arguments: vec![(Text::Borrowed("note.*"), Text::Borrowed("workspace"))],
            shape_by_reference: Vec::new(),
        },
        approval_hint: Notes::APPROVAL_HINT.into(),
    })
}
```

`notes mcp` serves it on stdio, proxying to the daemon, with five tools by default (`--tools all` adds `note.delete` and `note.publish`). `notes mcp config --client claude-code` prints the client config, `--apply` merges it, and `notes setup` does it for every coding agent it finds. `notes daemon run --mcp-http` also serves MCP over streamable HTTP on `127.0.0.1:7379`, where `?root=` on the URL names the workspace. See [MCP](/concepts/mcp/).

## 11. Reference docs (optional)

Every app on the standard commands already has `notes actions export`: every action's id, side effect and JSON Schemas in one JSON file (format 1), from the app's own registry. Reference pages are one more opt-in crate, `windlass-docs`, with its `command` feature:

```toml
windlass-docs = { git = "https://github.com/windlass-rs/dispatcher", rev = "c94657c5fa770e687c8cd15f3b91c7a7196e3937", features = ["command"] }
```

Notes adds `docs export --out DIR` as a hidden command, next to the note commands:

```rust
    /// The reference docs (`docs export --out DIR`): opt-in, from
    /// `windlass-docs`.
    #[command(hide = true)]
    Docs(windlass_docs::command::DocsArgs),
```

`run` hands it to the crate, with what the reference documents beyond actions and commands: the schema of `notes.toml`, which `workspace.rs` derives with `JsonSchema` and exports with `windlass_core::action::input_schema_for::<Manifest>()`.

```rust
        Command::Docs(args) => {
            return windlass_docs::command::run::<_, Cli>(&NotesApp, &docs(), args);
        }
```

```rust
/// What the reference documents beyond actions and commands.
fn docs() -> DocsConfig {
    DocsConfig {
        files: vec![FileSchema::new(
            "manifest",
            notes::workspace::MANIFEST,
            "The workspace manifest. Its presence marks the workspace root.",
            notes::workspace::manifest_schema(),
        )],
        ..DocsConfig::default()
    }
}
```

`notes docs export --out docs/generated/notes` writes `actions.json`, `cli.json`, `schemas/manifest.json` and Starlight-ready Markdown under `reference/`: a page per action, per command and per file. The output is deterministic, so commit it and check it in CI, as the dispatcher repository does with `scripts/generated-docs.sh --check`. See [Generated docs](/concepts/generated-docs/).

## 12. A desktop app (optional)

Notes has no desktop app; Quarry's ([`crates/quarry-app`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-app)) is the full example. What follows is how Notes would start one on `windlass-ui`, the GPUI app shell. It compiles against the kernel at the pinned commit, but it isn't part of the example. Add `windlass-ui` at the same commit, and `gpui = "=0.3.0"`, the exact version `windlass-ui` is built on:

```toml
windlass-ui = { git = "https://github.com/windlass-rs/dispatcher", rev = "c94657c5fa770e687c8cd15f3b91c7a7196e3937" }
gpui = "=0.3.0"
```

The window reaches its actions through an `AppConnection`: the daemon first (started with `notes daemon start` when none runs; an outdated, idle one is replaced), else the registry in this process. The embedded registry gets an interactive broker, because this window answers approvals:

```rust
use std::sync::Arc;

use futures::future::BoxFuture;
use gpui::Context;
use notes::{Event, NOTES, NotesHome, Options};
use serde_json::{Value, json};
use windlass_core::action::{ActionError, ApprovalBroker};
use windlass_protocol::RegistryBackend;
use windlass_ui::RuntimeBackend;
use windlass_ui::connection::{AppConnection, ConnectOptions, DynBackend};
use windlass_ui::settings::{Settings, SettingsSection};

/// The window's handle on Notes' actions.
pub type Api = AppConnection<Event>;

/// The daemon first (started with `notes daemon start` if it isn't
/// running), else the registry in this process.
pub fn connect() -> Result<Api, String> {
    let options = ConnectOptions::new(NOTES, "notes", env!("CARGO_PKG_VERSION"), || {
        // The registry on a tokio runtime of its own: GPUI has its own executor.
        let backend = RuntimeBackend::build("notes-app", || {
            let registry = notes::registry(Options {
                home: NotesHome { default: None },
                known: notes::known_roots(),
                policy_file: NOTES.policy_path(),
                audit: None,
                // This window answers approvals itself.
                broker: ApprovalBroker::interactive(),
            })
            .map_err(|e| e.to_string())?;
            Ok(Arc::new(
                RegistryBackend::try_tokio(registry).map_err(|e| e.to_string())?,
            ))
        })?;
        Ok(Arc::new(backend) as DynBackend<Event>)
    });
    AppConnection::connect(options, &format!("app-{}", std::process::id()))
}

/// The kernel's settings frame plus what only Notes has.
pub fn settings(api: Api, cx: &mut Context<Settings<Event>>) -> Settings<Event> {
    Settings::new(api, cx)
        .path("Approved workspaces", NOTES.known_roots_path())
        .section(
            SettingsSection::new("Notes").row("Notes are", "Markdown files in the workspace"),
        )
}

/// Any action, as the window's own `Ui` caller: a `'static` future GPUI's
/// `cx.spawn` can await.
pub fn notes_in(api: &Api, workspace: &str) -> BoxFuture<'static, Result<Value, ActionError>> {
    api.call("note.list", json!({ "workspace": workspace }))
}
```

- Call `connect` before the event loop starts: it can wait a few seconds for a daemon to start. `NOTES_NO_DAEMON=1` skips the daemon.
- The embedded registry here has no audit log, to keep the sample short. A real app opens it the way `NotesApp::registry` in `main.rs` does.
- Every call from the window runs as its `Caller::Ui`, through the same policy and audit as the CLI's. With the daemon, an agent's call through `notes mcp` that needs approval shows up in this window as an approval card (`windlass_ui::approvals`), and every window sees the same events.
- `Settings` is the kernel's settings frame: where actions run, with a switch between the daemon and the embedded registry, the policy file and the audit log. An app adds its own paths and sections. When the switch emits `SettingsEvent::Reconnect`, the app calls `api.reconnect(..)`.
- The shell also has the command palette (usually one entry per action), a data grid, the status bar and dialogs. See [Desktop app](/concepts/desktop-app/).

The window never changes a note itself. If it needs something no action does, add the action first, so the CLI and agents can do it too.

## 13. Tests

Notes' tests build the registry in-process on a temp workspace, and call it as each kind of caller. `tests/common/mod.rs`:

```rust
let registry = notes::registry(Options {
    home: NotesHome {
        default: Some(ws.root().to_owned()),
    },
    known: Arc::clone(&known),
    policy_file: None,
    audit: None,
    broker: ApprovalBroker::no_responder(),
})
.unwrap();
```

With `no_responder`, an ask fails at once with the product's `NO_RESPONDER_MESSAGE`, so a test can tell `allow`, `ask` and `deny` apart without a person. Three kinds of test cover the app:

- **Actions** (`tests/actions.rs`): the user writes, reads and publishes; an agent never sees a private note, not by id, in a listing or in a search; agents only use approved workspaces.
- **The policy as a table** (`tests/policy.rs`): caller, action, target, then the decision, the deciding rule and whether "allow for session" is offered, checked on the engine and again through the registry. User rules come before the built-in ones and can't loosen a fixed one.
- **End to end** (`tests/e2e.rs`): the real `notes` binary with a temp `HOME`, its own socket and no agent variables. An agent's write waits until the test answers the approval, and an MCP session through the daemon never returns the diary. Every daemon a test starts is stopped.

```sh
cargo test -p windlass-example-notes    # in the dispatcher repository
```

## What the kernel fixed since the first version

The first Notes had a `backend.rs` that filled in each call's workspace, a `daemon.rs`, a hand-written `ApprovalPolicy` and a 433-line `main.rs`. [#112](https://github.com/windlass-rs/dispatcher/pull/112) and [#113](https://github.com/windlass-rs/dispatcher/pull/113) moved that into the kernel:

- **Policy** (#112): `EnginePolicy` and `PolicyHooks` instead of each app's adapter, `policy_rule!` instead of seven repeated fields, `Condition::describe` and `explain`, `PolicyEngine::visible` and `allows`, and the kernel's `policy.rules` and `policy.test`. Non-test policy code in Notes went from 346 to 171 lines.
- **Runtime** (#113): the standard subcommands and `AppRuntime`, `run_main`, `RegistryApp` and `daemon run --mcp-http`, the client root in the handshake and `?root=` over MCP HTTP, the `AppIdentity` path helpers, `cli_product_texts!`, `MapInvocation` for backends that only change the call, and a `RegistryBackend` that returns an error instead of panicking outside a runtime. `main.rs`, `backend.rs`, `daemon.rs` and `mcp.rs` went from 572 to 231 lines (`backend.rs` and `daemon.rs` are gone), and Notes gained `actions`, `call`, `policy`, `setup`, `completions` and `daemon run --mcp-http`.

Since then the kernel gained what Notes opts into in a line or two: `actions export` and `windlass-docs` ([#114](https://github.com/windlass-rs/dispatcher/pull/114), [step 11](#11-reference-docs-optional)) and the [app mesh](/app-mesh/) ([#117](https://github.com/windlass-rs/dispatcher/pull/117)). For desktop apps, `AppConnection`, the settings frame and the runtime bridge moved from Quarry's app into `windlass-ui` ([#118](https://github.com/windlass-rs/dispatcher/pull/118), [step 12](#12-a-desktop-app-optional)).

Quarry moved onto all of it too. What is still open is in [`example-friction.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/example-friction.md) and [`quarry-friction.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/quarry-friction.md).

## Not covered yet

- **A generic workspace.** Notes writes its own `workspace.rs`. A kernel workspace (a directory of TOML files in git, finding the root, concurrent-edit checks, the file watcher) is [planned](/roadmap/#wave-3-domain-only-apps-quarry-desktop-and-v01).
- **A project template**, and crates on crates.io: [wave 4](/roadmap/#wave-4-windlass-on-its-own).

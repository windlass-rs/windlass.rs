---
title: Actions and side effects
description: Every capability is a typed action with an id, schemas, a side effect and a handler.
---

In a Windlass app, every capability is an action. Creating a note, running a query, sending a request: each is one action. The desktop app, the CLI and agents don't get their own code paths. They call actions.

## What an action is

An action is a type that implements `windlass_core::action::Action`:

```rust
impl Action for NoteCreate {
    const ID: &'static str = "note.create";
    const TITLE: &'static str = "Create Note";          // palette label
    const DESCRIPTION: &'static str = "Creates a note."; // for agents and MCP
    const SIDE_EFFECT: SideEffect = SideEffect::Write;
    type Input = CreateInput;   // Deserialize + JsonSchema
    type Output = CreateOutput; // Serialize + JsonSchema

    fn run(&self, cx: ActionContext, input: CreateInput)
        -> BoxFuture<'static, Result<CreateOutput, ActionError>> { /* ... */ }
}
```

- **Id.** Two or more dotted, lowercase segments: `[a-z][a-z0-9_]*`, like `note.create` or `query.run`. The first segment is the namespace. The registry checks it when you register the action.
- **Schemas.** The input and output schemas are JSON Schema 2020-12, generated from the Rust types with `schemars`. Subschemas are inlined, so the root has no `$ref` and can go straight to MCP clients and LLM tool APIs. The input root must be an object.
- **Side effect.** One of three values.
- **Handler.** `run` returns a `'static` future. Clone what you need from `self` and the context before the `async move` block.

Actions that can't be typed at compile time (tools from an external MCP server, for example) implement `ErasedHandler` instead: JSON in, JSON out. They can be added and removed at run time with `Registry::register_runtime`.

## Side effects

| Value | Meaning |
|---|---|
| <span class="wl-effect" data-effect="read">read</span> | Only reads state. |
| <span class="wl-effect" data-effect="write">write</span> | Changes local state: files in the workspace, in-memory state. |
| <span class="wl-effect" data-effect="external">external</span> | Leaves the machine or the app: the network, other processes, devices. |

Policies use the side effect to decide. For example, Quarry lets agents run `read` actions and asks before `write`.

The side effect is declared per action, and a call can report a stronger one. Quarry's `query.run` is declared `external`; its target resolver classifies the SQL, and a statement that writes reports that with `ApprovalTarget::with_effect`. The policy and the audit record see the stronger of the two, the call's effective side effect. The declared value in the spec doesn't change.

## The pipeline

`Registry::invoke` runs every call through the same steps:

1. Look up the action.
2. Validate the input against its schema.
3. Run the action's [target resolver](/concepts/approvals/#targets), if it has one, to work out what the call will touch.
4. Ask the [approval policy](/concepts/approvals/). If it asks, wait for a person (when an approval broker is installed).
5. Run the handler.
6. In debug builds, validate the output against its schema.
7. Emit an `ActionCompleted` or `ActionFailed` [event](/concepts/events-and-jobs/).
8. Record an audit record, including for unknown actions, invalid input and denials.

Each call gets an `InvocationId` when it is made. Its pending approval, its events and its audit record carry the same id.

`Registry::invoke_typed::<A>` does the same with typed input and output.

## Errors

Handlers return `ActionError { code, message, details }`. The codes are `not_found`, `invalid_input`, `denied`, `approval_required`, `failed`, `cancelled`, `transport`, `internal`, `unsupported` and `conflict`. Clients map them to exit codes or tool errors. Dispatcher's CLI, for example, exits 2 on `invalid_input` and `not_found`.

## Services

Handlers reach shared state through services: a type map on the registry. Install one with `RegistryBuilder::service` and read it with `cx.service::<T>()`. A missing service is an `internal` error that names the type.

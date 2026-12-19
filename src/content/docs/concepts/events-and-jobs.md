---
title: Events and jobs
description: An event bus clients refresh from, and background jobs that run the same pipeline.
---

## Events

The registry emits events on an `EventBus`, a broadcast channel. Clients subscribe and refresh what changed. With a daemon, every window, CLI and agent connected to it sees the same events.

The kernel's own `Event` variants:

| Event | When |
|---|---|
| `ActionCompleted`, `ActionFailed` | A call finished. |
| `ActionsChanged` | Run-time actions were added, removed or changed. Re-fetch the list. |
| `JobStarted`, `JobProgress`, `JobLog`, `JobFinished` | A background job's life. |
| `ApprovalRequested`, `ApprovalResolved` | A call waits for a person, and how that ended. |

Events serialize as `{ "type": "action_completed", ... }`.

An app adds its own events by choosing the bus's item type: anything `Clone + Send + Sync` that converts `From<windlass_core::events::Event>`. Quarry uses an untagged enum, so the kernel's events stay unchanged on the wire:

```rust
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(untagged)]
pub enum QuarryEvent {
    Kernel(KernelEvent),
    Quarry(DomainEvent), // e.g. QueryFinished { connection, kind, row_count, .. }
}
```

A handler gets the app's bus back with `cx.event_bus::<QuarryEvent>()`. Kernel code that doesn't know the app's type emits through the `EventSink` trait, which every `EventBus` implements.

A subscriber that falls more than 1024 events behind gets `Lagged` and should resync from the source of truth.

## Jobs

Any call can run in the background. `Registry::spawn_job(invocation, spawner)` returns a `JobId` at once and runs the same pipeline as `invoke`: a lookup, validation or policy failure ends the job as failed.

- The app supplies the `Spawner` (for example `tokio::runtime::Handle::spawn`). The kernel has no runtime of its own.
- A handler reports with `cx.progress(...)` and `cx.log(level, message)`, and checks `cx.is_cancelled()`.
- `registry.job_manager()` lists jobs, returns one with its result, cancels one, and removes finished ones.
- Actions that should normally run this way set `LONG_RUNNING = true`, a hint for clients.

Job and approval ids are time-ordered, so they sort by creation time.

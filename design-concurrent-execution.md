# Design: Concurrent Task Execution

## Context

The Gmail connector needs to ingest ~100K messages. The efficient pattern is:
1. **List** message IDs via `messages.list` (paginated, 500/page — cheap)
2. **Hydrate** each message via `messages.get(id)` (one API call per message — expensive)

Today, the framework processes everything single-threaded: one task claimed, executed, completed, then the next. A `Step.forAll(GmailMessage).loadFields(...)` loads a page of 500 refs, passes them to a `Loader.entityBatched()` call, and awaits it synchronously. The connector has to implement its own internal concurrency (semaphores, `Promise.all`) inside the loader to avoid serial execution.

This is the wrong abstraction boundary. Every connector that does "list N things, then hydrate each" (Gmail, Linear, GitHub, Jira) has the same need. Concurrency should be a framework capability, not a per-connector concern.

### Driving use case

The Gmail connector's sync plan:

```
Step.forRoot(root).loadCollection("labels")
Step.forRoot(root).loadCollection("messages")    ← source: lists IDs, derives stubs
Step.forAll(GmailMessage).loadFields("body", …)  ← hydration: one API call per message
```

The `forAll` step is where concurrency matters. 500 refs per page, each needing an independent API call. At 25 concurrent requests, a page takes ~20s. Sequentially, it takes ~200s.

## Current Execution Model

```
SyncExecutor.drainTasks()
  └── while (not done):
        task = taskStore.claim()         ← one at a time
        result = await executeTask(task) ← blocks until complete
        spawn children / unblock dependents
```

### What exists

| Primitive | Status | Notes |
|-----------|--------|-------|
| `Loader.entityBatched()` | Exists | Loader receives all refs in a page as a batch |
| `FlowController` | Interface only | `acquire(op)` / `release(token)` — `NoOpFlowController` permits everything |
| `Step.concurrent()` | Exists | Creates synthetic parent, but children still drain FIFO |
| Task dependencies | Exists | `blockedBy` / `parentId` tracking in task store |
| Tuning | Exists | `refPageSize: 500` controls page size |

### What's missing

1. **Concurrent drain loop** — ability to execute multiple tasks in parallel
2. **FlowController implementation** — actual semaphore that limits concurrent API calls
3. **Per-entity task granularity** — option to spawn individual tasks per ref (vs. inline page processing)

## Proposal

### Level 1: Concurrent workers in the drain loop

The simplest change with the broadest impact. Instead of claiming and executing one task at a time, run N workers:

```typescript
// Current
while (!done) {
  const task = await taskStore.claim(syncId);
  await executeTask(task);
}

// Proposed
const workers = Array.from({ length: concurrency }, () =>
  (async () => {
    while (!done) {
      const task = await taskStore.claim(syncId);
      if (!task) { await backoff(); continue; }
      await executeTask(task);
    }
  })()
);
await Promise.all(workers);
```

**Impact**: All `Step.concurrent()` children actually run in parallel. Independent `forAll` pages overlap. The task store's `claim()` already respects `blockedBy`, so dependency ordering is preserved.

**Configuration**: `SyncExecutor.create({ concurrency: 5 })` — number of parallel workers. Default: 1 (backward-compatible).

**What this doesn't solve**: A single `forAll.loadFields()` page of 500 entities is still one task, processed inline. The 500 individual API calls within that task are still the connector's problem.

### Level 2: Per-entity task spawning for `forAll.loadFields()`

Instead of processing all 500 refs inline within a single task, the `forAll.loadFields()` handler spawns individual (or sub-batched) tasks:

```
Current:
  Task: "forAll GmailMessage loadFields"
    → query 500 refs
    → call loader.load(all500refs)  ← one giant synchronous call
    → store results
    → if more pages, spawn continuation

Proposed:
  Task: "forAll GmailMessage loadFields" (coordinator)
    → query 500 refs
    → spawn 500 child tasks (or 20 batches of 25)
    → mark self as awaiting_children

  Child tasks: "loadFields GmailMessage ref-123"
    → call loader.load(ref)   ← or loader.load(batch of 25)
    → store result
```

Combined with Level 1 (concurrent workers), these child tasks execute N-at-a-time automatically. The framework controls concurrency. The connector's entity loader is trivially simple:

```typescript
const MessageContentLoader = Loader.entity({
  name: "gmail:message:content",
  entity: GmailMessage,
  async load(ref, ctx) {
    const msg = await ctx.api.getMessage(originalId(ref));
    return EntityInput.create(ref, { body: msg.body, from: msg.from, ... });
  },
});
```

No semaphores. No batching logic. The framework does it.

### Level 3: FlowController as a real semaphore

Implement `FlowController` as a concurrency limiter scoped per operation kind:

```typescript
const controller = FlowController.create({
  "api-read": { concurrency: 25 },   // max 25 concurrent API calls
  "store": { concurrency: 10 },       // max 10 concurrent storage writes
});
```

This lives between the worker pool and the actual loader execution. Even with 50 workers, only 25 API calls happen concurrently. This replaces the per-connector throttle classes.

**Connector-level configuration**: The connector could declare its rate limits in `ConnectorDef`:

```typescript
ConnectorDef.create({
  name: "gmail",
  flowLimits: { "api-read": 25 },  // Gmail allows ~50 req/s, we target 25
  ...
});
```

## Recommended Approach

**Start with Level 1** — concurrent workers in the drain loop. It's a small change (~30 lines in `SyncExecutor`), backward-compatible (default concurrency: 1), and immediately benefits any plan using `Step.concurrent()` or independent steps.

**Then Level 2** — per-entity task spawning. This is the key architectural shift that separates "what to load" (connector) from "how fast to load it" (framework). It requires changes to `DefaultTaskRunner.executeForAllLoadFields()` to spawn child tasks instead of processing inline.

**Level 3 follows naturally** — once per-entity tasks exist, FlowController becomes the rate limiter between the worker pool and the loaders. Each loader invocation `acquire()`s before calling the API and `release()`s after.

## Impact on the Gmail Connector

With Levels 1+2 in place, the Gmail connector changes to:

**Source** (simplified — just lists IDs):
```typescript
const MessagesPageSource = Loader.paginatedSource({
  async fetch(_ref, page, ctx) {
    const result = await ctx.api.listMessageIds(page.cursor);
    // Return lightweight stubs — just IDs and threadId from the list response
    return SourcePage.from({ messages: result.messages }, !!result.nextPageToken, result.nextPageToken);
  },
});
```

**Derivation** (creates stubs):
```typescript
const MessagesLoader = Loader.deriveEntities(MessagesPageSource, {
  extract(data) {
    return data.messages.map(m =>
      EntityInput.create(GmailMessage.ref(stableId("message", m.id)), {
        messageId: m.id,
        threadId: m.threadId,
        // body, from, to, etc. — NOT populated yet
      })
    );
  },
});
```

**Entity loader** (hydrates one message):
```typescript
const MessageContentLoader = Loader.entity({
  name: "gmail:message:content",
  entity: GmailMessage,
  async load(ref, ctx) {
    const msg = await ctx.api.getMessage(/* recover original ID from ref */);
    return EntityInput.create(ref, {
      from: headers.from,
      to: headers.to,
      body: stripQuotedText(extractBody(msg.payload)),
      ...
    });
  },
});
```

**Sync plan** adds one step:
```typescript
SyncPlan.create([
  Step.forRoot(rootRef).loadCollection("labels"),
  Step.forRoot(rootRef).loadCollection("messages"),
  Step.forAll(GmailMessage).loadFields("body", "from", "to", ...),
]);
```

The framework handles the rest — 25 concurrent hydrations, progress tracking per message, individual retry on failure.

## Open Questions

1. **Ref → original ID mapping**: When the entity loader receives a ref like `GmailMessage.ref("a1b2c3...")` (a stableId hash), how does it recover the original Gmail message ID to call `getMessage(id)`? Options: (a) store `messageId` as a field in the stub, load it back; (b) use the original API ID as the entity ID directly instead of hashing.

2. **Partial entity updates**: The stub derivation stores `{ messageId, threadId }`. The hydration loader stores `{ body, from, to, ... }`. Does `engine.store()` merge fields, or does it overwrite the whole entity? If overwrite, the hydration loader needs to include all fields.

3. **Task store thread safety**: With multiple concurrent workers calling `claim()`, the in-memory task store needs to be safe against double-claiming. Current implementation uses a simple loop — may need a mutex or atomic claim.

4. **Backpressure**: If workers produce child tasks faster than they're consumed, the task queue grows. Need a bound or backpressure mechanism.

## Files to Modify (Framework)

- `packages/execution/src/sync-executor.ts` — concurrent drain loop (Level 1)
- `packages/execution-local/src/default-task-runner.ts` — per-entity task spawning for forAll.loadFields (Level 2)
- `packages/core/src/flow-controller.ts` — real semaphore implementation (Level 3)
- `packages/execution-local/src/in-memory-task-store.ts` — concurrent-safe claim (Level 1)

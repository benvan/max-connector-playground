# Source + Derivation: When and How to Use It

## The Problem It Solves

When designing a connector, you often face a choice between two entity models:

1. **Flat** — one paginated collection on the root. Efficient to sync (single cursor), but you lose relational structure.
2. **Hierarchical** — parent entity with child collections (e.g., Thread → Messages). Rich structure, but sync becomes m*n: one loader invocation per parent entity, each of which paginates children.

Source + Derivation eliminates this trade-off. You get the efficiency of a flat sync with the richness of multiple entity types.

## How It Works

A **Source** owns a single paginated API call. It returns raw data — whatever shape the API gives you.

A **Derivation** is a pure function that extracts one entity type from the source's output. Multiple derivations can share a single source. The execution engine runs all co-derivations on each page of source data automatically.

```
Source (paginated API call)
  ├── Derivation A → EntityType1[]
  ├── Derivation B → EntityType2[]
  └── Derivation C → EntityType3[]
```

One pagination pass. Multiple entity types populated. No additional sync steps needed for co-derivations.

## When to Reach for It

**Use Source + Derivation when:**

- A single API endpoint returns data that maps to more than one entity type. For example, a `messages.list` endpoint where each message also implies a parent thread, or an `issues.list` where each issue includes its author.
- The alternative would be a hierarchical model that requires `Step.forAll(Parent).loadCollection("children")` — this triggers one loader call per parent instance and is the m*n you want to avoid.
- You have a natural "flat stream" from the API but want to derive grouped/aggregated entities from it (e.g., deriving threads from messages, deriving teams from users).

**Don't use it when:**

- Each entity type has its own dedicated, efficient API endpoint. Just use separate collection loaders.
- The parent-child relationship requires a separate API call per parent anyway (e.g., the only way to get group members is `GET /groups/:id/members`). Source + Derivation doesn't help here — the API itself is m*n.
- There's only one entity type coming from the endpoint. A plain `Loader.collection()` is simpler.

## How to Use It

### 1. Define the Source

```typescript
const IssuesPageSource = Loader.paginatedSource({
  name: "github:repo:issues-page",
  context: GithubContext,
  parent: GithubRepo,
  async fetch(ref, page, ctx) {
    const result = await ctx.api.issues.list(ref.id, { cursor: page.cursor });
    return SourcePage.from(result, result.hasMore, result.cursor);
  },
});
```

The source returns raw API data wrapped in a `SourcePage`. It doesn't know or care which derivations consume it.

### 2. Define Derivations

Primary derivation (the entity you'd load anyway):

```typescript
const RepoIssuesLoader = Loader.deriveEntities(IssuesPageSource, {
  name: "github:repo:issues",
  target: GithubIssue,
  extract(data) {
    return data.issues.map(i =>
      EntityInput.create(GithubIssue.ref(i.id), {
        title: i.title,
        state: i.state,
        creator: GithubUser.ref(i.creator.id),
      })
    );
  },
});
```

Co-derivation (the "free" entity — no extra API call, no extra sync step):

```typescript
const IssueAuthorsLoader = Loader.deriveEntities(IssuesPageSource, {
  name: "github:repo:issue-authors",
  target: GithubUser,
  extract(data) {
    const seen = new Set();
    return data.issues
      .filter(i => !seen.has(i.creator.id) && seen.add(i.creator.id))
      .map(i =>
        EntityInput.create(GithubUser.ref(i.creator.id), {
          login: i.creator.login,
          name: i.creator.name,
        })
      );
  },
});
```

### 3. Wire Into Resolvers

```typescript
const RepoResolver = Resolver.for(GithubRepo, {
  name: RepoBasicLoader.field("name"),
  issues: RepoIssuesLoader.field(),
  issueAuthors: IssueAuthorsLoader.field(),
});
```

### 4. Sync Plan — Only Step for the Primary

```typescript
SyncPlan.create([
  Step.forRoot(rootRef).loadCollection("repos"),
  Step.forAll(GithubRepo).loadCollection("issues"),
  // No step for issueAuthors — co-derivation handles it automatically
]);
```

## Key Properties

- **Sources are stateless.** They don't reference or know about their derivations.
- **Derivations are pure functions.** `extract(data) → EntityInput[]` with no side effects.
- **Co-derivation discovery is automatic.** The ExecutionRegistry finds all derivations sharing a source and runs them together.
- **Upsert semantics.** If the same entity ref appears across multiple pages (e.g., a thread seen on page 1 and page 5), later stores update the existing record. This means derived entities like threads accumulate correctly across pagination.
- **Deduplication is the derivation's job.** If the same user appears in multiple issues on one page, the `extract` function should dedupe before returning.

## Design Heuristic

When specifying a connector's entity model, ask: "Does my sync plan have a `Step.forAll(X).loadCollection(Y)` where X could have thousands of instances?" If yes, consider whether X can instead be derived from the same API call that loads Y. If it can, use Source + Derivation to flatten the sync to a single paginated pass.

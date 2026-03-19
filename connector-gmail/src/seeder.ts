/**
 * GmailSeeder — Cold-start bootstrapper for the Gmail connector.
 *
 * Creates the root singleton entity and returns a plan to:
 * 1. Load labels (single collection, eagerly populated)
 * 2. Discover threads via threads.list (stubs only)
 * 3. Hydrate each thread via threads.get(format=full), which populates
 *    both thread fields and message entities via Source + Derivation
 */

import { Seeder, SyncPlan, Step, EntityInput } from "@max/core";
import { GmailRoot, GmailThread } from "./entities.js";
import { GmailContext } from "./context.js";

export const GmailSeeder = Seeder.create({
  context: GmailContext,

  async seed(env) {
    const profile = await env.ctx.api.getProfile();
    const email = profile.emailAddress ?? "";

    const rootRef = GmailRoot.ref("root");

    await env.engine.store(EntityInput.create(rootRef, { email }));

    return SyncPlan.create([
      // 1. Labels — small set, eagerly populated by collection loader
      Step.forRoot(rootRef).loadCollection("labels"),
      // 2. Discover threads — threads.list paginates, creates stubs
      Step.forRoot(rootRef).loadCollection("threads"),
      // 3. Hydrate threads + messages — threads.get(format=full) per thread
      //    Source + Derivation: thread fields + message entities from one API call
      //    Framework manages concurrency via Limit.concurrent("gmail:api", 25)
      Step.forAll(GmailThread).loadCollection("messages"),
    ]);
  },
});

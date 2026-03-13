/**
 * GmailSeeder — Cold-start bootstrapper for the Gmail connector.
 *
 * Creates the root singleton entity and returns a plan to load
 * labels and messages. Threads are populated automatically via
 * co-derivation from the messages source — no explicit step needed.
 */

import { Seeder, SyncPlan, Step, EntityInput } from "@max/core";
import { GmailRoot } from "./entities.js";
import { GmailContext } from "./context.js";

export const GmailSeeder = Seeder.create({
  context: GmailContext,

  async seed(ctx, engine) {
    const profile = await ctx.api.getProfile();
    const email = profile.emailAddress ?? "";

    const rootRef = GmailRoot.ref("root");

    await engine.store(EntityInput.create(rootRef, { email }));

    return SyncPlan.create([
      Step.forRoot(rootRef).loadCollection("labels"),
      Step.forRoot(rootRef).loadCollection("messages"),
      // threads collection populated automatically by co-derivation
    ]);
  },
});

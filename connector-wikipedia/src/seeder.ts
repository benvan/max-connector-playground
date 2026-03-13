/**
 * WikiSeeder - Cold-start bootstrapper for Wikipedia connector.
 *
 * Creates the root entity and returns a plan to crawl pages and links.
 */

import { Seeder, SyncPlan, Step, EntityInput } from "@max/core";
import { WikiRoot } from "./entities.js";
import { WikiContext } from "./context.js";

export const WikiSeeder = Seeder.create({
  context: WikiContext,

  async seed(ctx, engine) {
    const rootRef = WikiRoot.ref("root");
    await engine.store(
      EntityInput.create(rootRef, {
        seedPage: ctx.api.seedPage,
      }),
    );

    return SyncPlan.create([
      Step.forRoot(rootRef).loadCollection("pages"),
      Step.forRoot(rootRef).loadCollection("links"),
    ]);
  },
});

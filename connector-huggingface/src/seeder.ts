/**
 * HfSeeder — Cold-start bootstrapper for the HuggingFace connector.
 *
 * Creates the root entity and returns a plan to:
 * 1. Discover models and authors (paginated, across pipeline tags)
 * 2. Load detailed metadata for each model (parameterCount, architecture, etc.)
 */

import { Seeder, SyncPlan, Step, EntityInput } from "@max/core";
import { HfRoot, HfModel } from "./entities.js";
import { HfContext } from "./context.js";

export const HfSeeder = Seeder.create({
  context: HfContext,

  async seed(env) {
    const rootRef = HfRoot.ref("root");
    await env.engine.store(EntityInput.create(rootRef, {}));

    return SyncPlan.create([
      // 1. Discover models and authors from the HF Hub API
      Step.concurrent([
        Step.forRoot(rootRef).loadCollection("models"),
        Step.forRoot(rootRef).loadCollection("authors"),
      ]),
      // 2. Load detailed metadata for all discovered models
      Step.forAll(HfModel).loadFields(
        "parameterCount",
        "architecture",
        "license",
        "gated",
        "baseModel",
      ),
    ]);
  },
});

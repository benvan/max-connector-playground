/**
 * @max/connector-huggingface — HuggingFace Hub model metadata connector.
 *
 * Syncs text-generation and text-to-image models with >1k downloads,
 * including detailed metadata (parameter counts, architecture, lineage).
 */

import { Context } from "@max/core";
import { ConnectorDef, ConnectorModule, Installation } from "@max/connector";
import { HfSchema } from "./schema.js";
import { HfSeeder } from "./seeder.js";
import { HfRootResolver } from "./resolvers/root-resolver.js";
import { HfModelResolver } from "./resolvers/model-resolver.js";
import { HfAuthorResolver } from "./resolvers/author-resolver.js";
import { HfOnboarding } from "./onboarding.js";
import { HfContext } from "./context.js";
import { HfClient } from "./hf-client.js";
import { HfOperations } from "./operations.js";
import type { HfConfig } from "./config.js";

// ============================================================================
// ConnectorDef
// ============================================================================

const HfDef = ConnectorDef.create<HfConfig>({
  name: "huggingface",
  displayName: "HuggingFace",
  description:
    "Model metadata from the HuggingFace Hub — text generation and image generation models",
  icon: "",
  version: "0.1.0",
  scopes: [],
  schema: HfSchema,
  onboarding: HfOnboarding,
  seeder: HfSeeder,
  resolvers: [HfRootResolver, HfModelResolver, HfAuthorResolver],
  operations: [...HfOperations],
});

// ============================================================================
// ConnectorModule (default export)
// ============================================================================

const HfConnector = ConnectorModule.create<HfConfig>({
  def: HfDef,
  initialise(_config, _platform) {
    const api = new HfClient();
    const ctx = Context.build(HfContext, { api });

    return Installation.create({
      context: ctx,
      async start() {
        await api.start();
      },
      async stop() {},
      async health() {
        const result = await api.health();
        return result.ok
          ? { status: "healthy" }
          : { status: "unhealthy", reason: result.error ?? "Unknown error" };
      },
    });
  },
});

export default HfConnector;

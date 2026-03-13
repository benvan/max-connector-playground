/**
 * @max/connector-wikipedia - Wikipedia link graph connector.
 *
 * Fetches a Wikipedia seed page and all its internal links (one hop).
 * Stores pages and the link graph between them.
 */

export { WikiRoot, WikiPage, WikiLink } from "./entities.js";
export { WikiContext } from "./context.js";
export { WikiClient } from "./wiki-client.js";
export { WikiRootResolver, RootBasicLoader, RootPagesLoader, RootLinksLoader } from "./resolvers/root-resolver.js";
export { WikiPageResolver, PageBasicLoader } from "./resolvers/page-resolver.js";
export { WikiLinkResolver, LinkBasicLoader } from "./resolvers/link-resolver.js";
export { WikiSeeder } from "./seeder.js";
export { WikiSchema } from "./schema.js";
export { WikiOnboarding } from "./onboarding.js";
export type { WikiConfig } from "./config.js";

// ============================================================================
// ConnectorModule (default export)
// ============================================================================

import { Context } from "@max/core";
import { ConnectorDef, ConnectorModule, Installation } from "@max/connector";
import { WikiSchema } from "./schema.js";
import { WikiSeeder } from "./seeder.js";
import { WikiRootResolver } from "./resolvers/root-resolver.js";
import { WikiPageResolver } from "./resolvers/page-resolver.js";
import { WikiLinkResolver } from "./resolvers/link-resolver.js";
import { WikiOnboarding } from "./onboarding.js";
import { WikiContext } from "./context.js";
import { WikiClient } from "./wiki-client.js";
import type { WikiConfig } from "./config.js";

const WikiDef = ConnectorDef.create<WikiConfig>({
  name: "wikipedia",
  displayName: "Wikipedia",
  description: "Wikipedia connector - syncs a page and all its outgoing links",
  icon: "",
  version: "0.1.0",
  scopes: [],
  schema: WikiSchema,
  onboarding: WikiOnboarding,
  seeder: WikiSeeder,
  resolvers: [
    WikiRootResolver,
    WikiPageResolver,
    WikiLinkResolver,
  ],
});

const WikiConnector = ConnectorModule.create<WikiConfig>({
  def: WikiDef,
  initialise(config) {
    const api = new WikiClient(config.pageTitle);
    const ctx = Context.build(WikiContext, { api });

    return Installation.create({
      context: ctx,
      async start() {
        // No credentials to resolve - Wikipedia API is public
      },
      async stop() {
        // Nothing to clean up
      },
      async health() {
        const result = await api.health();
        return result.ok
          ? { status: "healthy" }
          : { status: "unhealthy", reason: result.error ?? "Unknown error" };
      },
    });
  },
});

export default WikiConnector;

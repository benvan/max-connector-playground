/**
 * @max/connector-gmail — Gmail connector.
 *
 * Syncs labels, threads, and messages from the authenticated Gmail account.
 * Uses OAuth 2.0 for auth and the Gmail REST API v1 for data.
 *
 * Sync strategy: threads.list discovers threads, then threads.get(format=full)
 * hydrates each thread's fields AND messages in a single API call via
 * Source + Derivation. One call per thread, both entity types populated.
 *
 * Each message body contains only its unique content — quoted replies
 * are stripped to avoid duplicating conversation history.
 */

import { Context } from "@max/core";
import { ConnectorDef, ConnectorModule, Installation } from "@max/connector";
import { GmailSchema } from "./schema.js";
import { GmailSeeder } from "./seeder.js";
import { GmailRootResolver } from "./resolvers/root-resolver.js";
import { GmailLabelResolver } from "./resolvers/label-resolver.js";
import { GmailMessageResolver } from "./resolvers/message-resolver.js";
import { GmailThreadResolver } from "./resolvers/thread-resolver.js";
import { GmailOnboarding } from "./onboarding.js";
import { GmailContext } from "./context.js";
import { GmailClient } from "./gmail-client.js";
import {
  GmailClientSecret,
  GmailAccessToken,
  GmailRefreshToken,
} from "./credentials.js";
import { GmailOperations } from "./operations.js";
import type { GmailConfig } from "./config.js";

// ============================================================================
// ConnectorDef
// ============================================================================

const GmailDef = ConnectorDef.create<GmailConfig>({
  name: "gmail",
  displayName: "Gmail",
  description: "Gmail connector — syncs labels, messages, and threads",
  icon: "",
  version: "0.1.0",
  scopes: [],
  schema: GmailSchema,
  onboarding: GmailOnboarding,
  seeder: GmailSeeder,
  resolvers: [
    GmailRootResolver,
    GmailLabelResolver,
    GmailMessageResolver,
    GmailThreadResolver,
  ],
  operations: [...GmailOperations],
});

// ============================================================================
// ConnectorModule (default export)
// ============================================================================

const GmailConnector = ConnectorModule.create<GmailConfig>({
  def: GmailDef,
  initialise(config, platform) {
    const accessTokenHandle = platform.credentials.get(GmailAccessToken);
    const refreshTokenHandle = platform.credentials.get(GmailRefreshToken);
    const clientSecretHandle = platform.credentials.get(GmailClientSecret);

    const api = new GmailClient(
      accessTokenHandle,
      refreshTokenHandle,
      config.clientId,
      clientSecretHandle,
    );

    const ctx = Context.build(GmailContext, { api });

    return Installation.create({
      context: ctx,
      async start() {
        await api.start();
        platform.credentials.startRefreshSchedulers();
      },
      async stop() {
        platform.credentials.stopRefreshSchedulers();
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

export default GmailConnector;

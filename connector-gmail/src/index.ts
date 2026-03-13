/**
 * @max/connector-gmail — Gmail connector.
 *
 * Syncs labels, messages, and threads from the authenticated Gmail account.
 * Uses OAuth 2.0 for auth and the Gmail REST API v1 for data.
 *
 * Messages and threads are derived from a single paginated source on
 * messages.list, avoiding the m*n cost of a hierarchical graph walk.
 * Threads are a co-derivation — populated automatically with no extra
 * API calls or sync steps.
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
});

// ============================================================================
// ConnectorModule (default export)
// ============================================================================

const GmailConnector = ConnectorModule.create<GmailConfig>({
  def: GmailDef,
  initialise(config, credentials) {
    const accessTokenHandle = credentials.get(GmailAccessToken);
    const refreshTokenHandle = credentials.get(GmailRefreshToken);
    const clientSecretHandle = credentials.get(GmailClientSecret);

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
        credentials.startRefreshSchedulers();
      },
      async stop() {
        credentials.stopRefreshSchedulers();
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

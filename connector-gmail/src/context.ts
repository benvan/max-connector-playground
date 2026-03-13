/**
 * Gmail connector context — dependency injection for loaders.
 */

import { Context } from "@max/core";
import type { GmailClient } from "./gmail-client.js";

export class GmailContext extends Context {
  api = Context.instance<GmailClient>();
}

/**
 * WikiContext — dependency injection for Wikipedia connector resolvers.
 */

import { Context } from "@max/core";
import type { WikiClient } from "./wiki-client.js";

export class WikiContext extends Context {
  api = Context.instance<WikiClient>();
}

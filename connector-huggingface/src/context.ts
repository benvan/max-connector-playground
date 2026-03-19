/**
 * HfContext — Context definition for HuggingFace connector.
 */

import { Context } from "@max/core";
import type { HfClient } from "./hf-client.js";

export class HfContext extends Context {
  api = Context.instance<HfClient>();
}

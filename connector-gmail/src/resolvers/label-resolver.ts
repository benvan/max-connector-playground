/**
 * GmailLabel Resolver — autoload fallback for label fields.
 *
 * Labels are populated by the collection loader in root-resolver.ts.
 * This loader acts as a fallback for direct entity loads.
 */

import { Loader, Resolver, EntityInput, type LoaderName } from "@max/core";
import { GmailLabel } from "../entities.js";
import { GmailContext } from "../context.js";

export const LabelBasicLoader = Loader.entity({
  name: "gmail:label:basic" as LoaderName,
  context: GmailContext,
  entity: GmailLabel,
  strategy: "autoload",

  async load(ref, _ctx) {
    return EntityInput.create(ref, {});
  },
});

export const GmailLabelResolver = Resolver.for(GmailLabel, {
  labelId: LabelBasicLoader.field("labelId"),
  name: LabelBasicLoader.field("name"),
  type: LabelBasicLoader.field("type"),
});

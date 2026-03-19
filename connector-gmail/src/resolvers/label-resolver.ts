/**
 * GmailLabel Resolver — hydrates label fields from the Gmail API.
 *
 * Labels are eagerly populated by the collection loader in root-resolver.ts,
 * but this entity loader provides a real fallback: if the framework needs
 * to load a label by ref, it fetches from the API.
 */

import { Loader, Resolver, EntityInput, type LoaderName } from "@max/core";
import { GmailLabel } from "../entities.js";
import { GmailContext } from "../context.js";
import { GetLabel } from "../operations.js";

export const LabelContentLoader = Loader.entity({
  name: "gmail:label:content" as LoaderName,
  context: GmailContext,
  entity: GmailLabel,
  strategy: "autoload",

  async load(ref, env) {
    const label = await env.ops.execute(GetLabel, { id: ref.id });
    return EntityInput.create(ref, {
      labelId: label.id,
      name: label.name,
      type: label.type,
    });
  },
});

export const GmailLabelResolver = Resolver.for(GmailLabel, {
  labelId: LabelContentLoader.field("labelId"),
  name: LabelContentLoader.field("name"),
  type: LabelContentLoader.field("type"),
});

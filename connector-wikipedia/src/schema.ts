import { Schema } from "@max/core";
import { WikiPage, WikiLink, WikiRoot } from "./entities.js";

export const WikiSchema = Schema.create({
  namespace: "wikipedia",
  entities: [WikiPage, WikiLink, WikiRoot],
  roots: [WikiRoot],
});

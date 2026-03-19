/**
 * HuggingFace connector schema.
 */

import { Schema } from "@max/core";
import { HfModel, HfAuthor, HfRoot } from "./entities.js";

export { HfModel, HfAuthor, HfRoot };

export const HfSchema = Schema.create({
  namespace: "huggingface",
  entities: [HfModel, HfAuthor, HfRoot],
  roots: [HfRoot],
});

/**
 * Gmail connector schema.
 */

import { Schema } from "@max/core";
import {
  GmailLabel,
  GmailThread,
  GmailMessage,
  GmailRoot,
} from "./entities.js";

export {
  GmailLabel,
  GmailThread,
  GmailMessage,
  GmailRoot,
};

export const GmailSchema = Schema.create({
  namespace: "gmail",
  entities: [
    GmailLabel,
    GmailThread,
    GmailMessage,
    GmailRoot,
  ],
  roots: [GmailRoot],
});

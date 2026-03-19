/**
 * Gmail entity definitions.
 *
 * Ordered leaf-first to avoid forward references in const declarations.
 *
 * Hierarchy: GmailRoot → GmailThread → GmailMessage
 * Threads own messages via a collection. This mirrors Gmail's natural
 * structure and allows threads.get to populate both entities in one call
 * via Source + Derivation.
 */

import {
  EntityDef,
  Field,
  type ScalarField,
  type RefField,
  type CollectionField,
} from "@max/core";

// ============================================================================
// GmailLabel (leaf)
// ============================================================================

export interface GmailLabel extends EntityDef<{
  labelId: ScalarField<"string">;
  name: ScalarField<"string">;
  type: ScalarField<"string">;
}> {}

export const GmailLabel: GmailLabel = EntityDef.create("GmailLabel", {
  labelId: Field.string(),
  name: Field.string(),
  type: Field.string(),
});

// ============================================================================
// GmailMessage (leaf — refs GmailThread, defined before GmailThread because
// GmailThread has a collection of GmailMessage)
// ============================================================================

export interface GmailMessage extends EntityDef<{
  messageId: ScalarField<"string">;
  threadId: ScalarField<"string">;
  from: ScalarField<"string">;
  to: ScalarField<"string">;
  cc: ScalarField<"string">;
  bcc: ScalarField<"string">;
  subject: ScalarField<"string">;
  snippet: ScalarField<"string">;
  body: ScalarField<"string">;
  date: ScalarField<"string">;
  labelIds: ScalarField<"string">;
}> {}

export const GmailMessage: GmailMessage = EntityDef.create("GmailMessage", {
  messageId: Field.string(),
  threadId: Field.string(),
  from: Field.string(),
  to: Field.string(),
  cc: Field.string(),
  bcc: Field.string(),
  subject: Field.string(),
  snippet: Field.string(),
  body: Field.string(),
  date: Field.string(),
  labelIds: Field.string(),
});

// ============================================================================
// GmailThread (has messages collection)
// ============================================================================

export interface GmailThread extends EntityDef<{
  threadId: ScalarField<"string">;
  subject: ScalarField<"string">;
  snippet: ScalarField<"string">;
  messageCount: ScalarField<"number">;
  lastMessageDate: ScalarField<"string">;
  messages: CollectionField<GmailMessage>;
}> {}

export const GmailThread: GmailThread = EntityDef.create("GmailThread", {
  threadId: Field.string(),
  subject: Field.string(),
  snippet: Field.string(),
  messageCount: Field.number(),
  lastMessageDate: Field.string(),
  messages: Field.collection(GmailMessage),
});

// ============================================================================
// GmailRoot (root singleton)
// ============================================================================

export interface GmailRoot extends EntityDef<{
  email: ScalarField<"string">;
  labels: CollectionField<GmailLabel>;
  threads: CollectionField<GmailThread>;
}> {}

export const GmailRoot: GmailRoot = EntityDef.create("GmailRoot", {
  email: Field.string(),
  labels: Field.collection(GmailLabel),
  threads: Field.collection(GmailThread),
});

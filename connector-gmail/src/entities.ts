/**
 * Gmail entity definitions.
 *
 * Ordered leaf-first to avoid forward references in const declarations.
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
// GmailThread (derived entity — populated by co-derivation from messages source)
// ============================================================================

export interface GmailThread extends EntityDef<{
  threadId: ScalarField<"string">;
  subject: ScalarField<"string">;
  snippet: ScalarField<"string">;
  messageCount: ScalarField<"number">;
  lastMessageDate: ScalarField<"string">;
}> {}

export const GmailThread: GmailThread = EntityDef.create("GmailThread", {
  threadId: Field.string(),
  subject: Field.string(),
  snippet: Field.string(),
  messageCount: Field.number(),
  lastMessageDate: Field.string(),
});

// ============================================================================
// GmailMessage (refs GmailThread)
// ============================================================================

export interface GmailMessage extends EntityDef<{
  thread: RefField<GmailThread>;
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
  thread: Field.ref(GmailThread),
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
// GmailRoot (root singleton — all collections)
// ============================================================================

export interface GmailRoot extends EntityDef<{
  email: ScalarField<"string">;
  labels: CollectionField<GmailLabel>;
  messages: CollectionField<GmailMessage>;
  threads: CollectionField<GmailThread>;
}> {}

export const GmailRoot: GmailRoot = EntityDef.create("GmailRoot", {
  email: Field.string(),
  labels: Field.collection(GmailLabel),
  messages: Field.collection(GmailMessage),
  threads: Field.collection(GmailThread),
});

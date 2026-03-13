/**
 * Gmail connector config.
 *
 * projectId and clientId are collected during onboarding.
 * clientSecret is stored as a credential in the credential store.
 */

export interface GmailConfig {
  projectId: string;
  clientId: string;
}

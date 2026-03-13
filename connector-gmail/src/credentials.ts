/**
 * Gmail credential definitions.
 *
 * Three credentials stored securely in the credential store:
 * - Client secret (OAuth client credential — NOT in plain config)
 * - Access token (short-lived, refreshed automatically)
 * - Refresh token (long-lived, used to obtain new access tokens)
 */

import { Credential } from "@max/connector";

export const GmailClientSecret = Credential.string("gmail_client_secret");
export const GmailAccessToken = Credential.string("gmail_access_token");
export const GmailRefreshToken = Credential.string("gmail_refresh_token");

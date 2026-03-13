/**
 * Error definitions for the Gmail connector boundary.
 */

import { MaxError, ErrFacet, InvariantViolated } from "@max/core";

// ============================================================================
// Gmail Boundary
// ============================================================================

export const Gmail = MaxError.boundary("gmail");

// ============================================================================
// Error Definitions
// ============================================================================

/** Client accessed before start() was called - lifecycle violation. */
export const ErrNotStarted = Gmail.define("not_started", {
  facets: [InvariantViolated],
  message: () => "GmailClient not started - call start() first",
});

/** HTTP-level error from the Gmail API (non-2xx response). */
export const ErrApiError = Gmail.define("api_error", {
  customProps: ErrFacet.props<{ status: number; statusText: string }>(),
  facets: [],
  message: (d) => `Gmail API error: ${d.status} ${d.statusText}`,
});

/** OAuth token exchange failed. */
export const ErrOAuthFailed = Gmail.define("oauth_failed", {
  customProps: ErrFacet.props<{ reason: string }>(),
  facets: [],
  message: (d) => `OAuth token exchange failed: ${d.reason}`,
});

/** Validation call failed. */
export const ErrValidationFailed = Gmail.define("validation_failed", {
  customProps: ErrFacet.props<{ status: number; statusText: string }>(),
  facets: [],
  message: (d) => `Gmail API returned ${d.status}: ${d.statusText}`,
});

/** Token refresh failed. */
export const ErrTokenRefreshFailed = Gmail.define("token_refresh_failed", {
  customProps: ErrFacet.props<{ reason: string }>(),
  facets: [],
  message: (d) => `Token refresh failed: ${d.reason}`,
});

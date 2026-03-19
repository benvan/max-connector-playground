/**
 * Error definitions for the HuggingFace connector boundary.
 */

import { MaxError, ErrFacet } from "@max/core";

export const HuggingFace = MaxError.boundary("huggingface");

/** HTTP-level error from the HuggingFace API. */
export const ErrHfApiError = HuggingFace.define("api_error", {
  customProps: ErrFacet.props<{ status: number; statusText: string }>(),
  facets: [],
  message: (d) => `HuggingFace API error: ${d.status} ${d.statusText}`,
});

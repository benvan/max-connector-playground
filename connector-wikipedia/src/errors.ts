/**
 * ConnectorWikipedia boundary - domain-owned errors for @max/connector-wikipedia.
 */

import { MaxError, ErrFacet, NotAvailable } from "@max/core";

const ConnectorWikipedia = MaxError.boundary("connector-wikipedia");

export const ErrPageNotFound = ConnectorWikipedia.define("page_not_found", {
  customProps: ErrFacet.props<{ title: string }>(),
  facets: [NotAvailable],
  message: (d) => `Wikipedia page not found: "${d.title}"`,
});

export const ErrWikiApiError = ConnectorWikipedia.define("api_error", {
  customProps: ErrFacet.props<{ status: number; statusText: string }>(),
  facets: [],
  message: (d) => `Wikipedia API error: ${d.status} ${d.statusText}`,
});

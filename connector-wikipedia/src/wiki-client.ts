/**
 * WikiClient - Wikipedia API wrapper.
 *
 * Fetches a seed page and all its internal links (one hop).
 *
 * Uses two Wikipedia APIs:
 * - REST API (/api/rest_v1/page/summary/) for page summaries
 * - MediaWiki API (/w/api.php?action=query&prop=links) for internal links
 *
 * No authentication needed - Wikipedia's API is public.
 * The crawl result is cached so multiple loaders can share it.
 */

import { ErrPageNotFound, ErrWikiApiError } from "./errors.js";

const WIKI_API = "https://en.wikipedia.org/w/api.php";
const WIKI_REST = "https://en.wikipedia.org/api/rest_v1";
const USER_AGENT = "MaxCLI-WikipediaConnector/0.1.0 (https://github.com/anthropics/max)";
const CONCURRENCY = 10;

// ============================================================================
// Types
// ============================================================================

export interface CrawlPage {
  title: string;
  url: string;
  extract: string;
  depth: number;
}

export interface CrawlLink {
  source: string;
  target: string;
}

export interface CrawlResult {
  pages: CrawlPage[];
  links: CrawlLink[];
}

interface SummaryResponse {
  title: string;
  extract?: string;
  content_urls?: { desktop?: { page?: string } };
}

interface LinksQueryResponse {
  query?: {
    pages?: Array<{
      links?: Array<{ ns: number; title: string }>;
    }>;
  };
  continue?: { plcontinue: string };
}

// ============================================================================
// Client
// ============================================================================

export class WikiClient {
  private crawlCache: CrawlResult | null = null;
  private crawlPromise: Promise<CrawlResult> | null = null;

  constructor(readonly seedPage: string) {}

  /** Fetch a page's summary (title, URL, intro extract). */
  async getPageSummary(title: string): Promise<{ title: string; url: string; extract: string }> {
    const encoded = encodeURIComponent(title.replace(/ /g, "_"));
    const url = `${WIKI_REST}/page/summary/${encoded}`;
    const resp = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      redirect: "follow",
    });

    if (resp.status === 404) {
      throw ErrPageNotFound.create({ title });
    }
    if (!resp.ok) {
      throw ErrWikiApiError.create({ status: resp.status, statusText: resp.statusText });
    }

    const data = (await resp.json()) as SummaryResponse;
    return {
      title: data.title,
      url: data.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encoded}`,
      extract: data.extract ?? "",
    };
  }

  /**
   * Fetch all internal (namespace 0) links from a page.
   * Handles MediaWiki API continuation for pages with many links.
   */
  async getPageLinks(title: string): Promise<string[]> {
    const links: string[] = [];
    let plcontinue: string | undefined;

    do {
      const params = new URLSearchParams({
        action: "query",
        titles: title,
        prop: "links",
        pllimit: "500",
        plnamespace: "0",
        format: "json",
        formatversion: "2",
      });
      if (plcontinue) {
        params.set("plcontinue", plcontinue);
      }

      const resp = await fetch(`${WIKI_API}?${params}`, {
        headers: { "User-Agent": USER_AGENT },
      });

      if (!resp.ok) {
        throw ErrWikiApiError.create({ status: resp.status, statusText: resp.statusText });
      }

      const data = (await resp.json()) as LinksQueryResponse;
      const pages = data.query?.pages ?? [];
      for (const page of pages) {
        if (page.links) {
          for (const link of page.links) {
            links.push(link.title);
          }
        }
      }

      plcontinue = data.continue?.plcontinue;
    } while (plcontinue);

    return links;
  }

  /**
   * Fetch the seed page and all its outgoing links (one hop).
   * Linked pages get summaries fetched in parallel batches.
   * Result is cached - safe to call from multiple loaders.
   */
  async crawl(): Promise<CrawlResult> {
    if (this.crawlCache) return this.crawlCache;
    if (this.crawlPromise) return this.crawlPromise;

    this.crawlPromise = this.doCrawl();
    try {
      this.crawlCache = await this.crawlPromise;
      return this.crawlCache;
    } finally {
      this.crawlPromise = null;
    }
  }

  async health(): Promise<{ ok: boolean; error?: string }> {
    try {
      await this.getPageSummary(this.seedPage);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  }

  // --------------------------------------------------------------------------
  // Crawl internals
  // --------------------------------------------------------------------------

  private async doCrawl(): Promise<CrawlResult> {
    // 1. Fetch seed page summary + links in parallel
    const [seedSummary, linkTitles] = await Promise.all([
      this.getPageSummary(this.seedPage),
      this.getPageLinks(this.seedPage),
    ]);

    const pages: CrawlPage[] = [
      { title: seedSummary.title, url: seedSummary.url, extract: seedSummary.extract, depth: 0 },
    ];
    const links: CrawlLink[] = linkTitles.map((target) => ({
      source: seedSummary.title,
      target,
    }));

    // 2. Fetch summaries for all linked pages in batches
    const unique = [...new Set(linkTitles)];
    for (let i = 0; i < unique.length; i += CONCURRENCY) {
      const batch = unique.slice(i, i + CONCURRENCY);
      const results = await Promise.allSettled(
        batch.map((title) => this.getPageSummary(title)),
      );

      for (let j = 0; j < results.length; j++) {
        const result = results[j];
        if (result.status === "fulfilled") {
          pages.push({
            title: result.value.title,
            url: result.value.url,
            extract: result.value.extract,
            depth: 1,
          });
        } else {
          // Page doesn't exist or API error - create a stub
          const title = batch[j];
          const encoded = encodeURIComponent(title.replace(/ /g, "_"));
          pages.push({
            title,
            url: `https://en.wikipedia.org/wiki/${encoded}`,
            extract: "",
            depth: 1,
          });
        }
      }
    }

    return { pages, links };
  }
}

/**
 * HfClient — REST wrapper for the HuggingFace Hub API.
 *
 * All endpoints are public (no auth required). The client provides
 * typed methods for listing and fetching model details.
 *
 * Lifecycle: start() is a no-op since no credentials are needed.
 */

import { ErrHfApiError } from "./errors.js";

const HF_API = "https://huggingface.co/api";

// ============================================================================
// Response types
// ============================================================================

export interface HfModelListItem {
  _id: string;
  id: string;
  modelId: string;
  likes: number;
  private: boolean;
  downloads: number;
  tags: string[];
  pipeline_tag: string;
  library_name: string;
  createdAt: string;
}

export interface HfModelDetail {
  id: string;
  author?: string;
  likes: number;
  downloads: number;
  tags: string[];
  pipeline_tag?: string;
  library_name?: string;
  private: boolean;
  gated: string | boolean;
  createdAt: string;
  cardData?: {
    license?: string | string[];
    base_model?: string | string[];
    language?: string | string[];
  };
  config?: {
    architectures?: string[];
    model_type?: string;
  };
  safetensors?: {
    parameters?: Record<string, number>;
    total?: number;
  };
}

export interface HfListResult {
  models: HfModelListItem[];
  nextUrl: string | null;
}

// ============================================================================
// Client
// ============================================================================

export class HfClient {
  async start(): Promise<void> {
    // No credentials to resolve — public API
  }

  /**
   * List models filtered by pipeline tag, sorted by downloads descending.
   * Returns the models and the URL for the next page (from Link header).
   */
  async listModels(
    pipelineTag: string,
    limit: number = 100,
    nextUrl?: string,
  ): Promise<HfListResult> {
    const url =
      nextUrl ??
      `${HF_API}/models?pipeline_tag=${encodeURIComponent(pipelineTag)}&sort=downloads&direction=-1&limit=${limit}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw ErrHfApiError.create({
        status: response.status,
        statusText: response.statusText,
      });
    }

    const models = (await response.json()) as HfModelListItem[];
    const linkHeader = response.headers.get("Link");
    const nextLink = linkHeader ? parseLinkNext(linkHeader) : null;

    return { models, nextUrl: nextLink };
  }

  /**
   * Fetch detailed metadata for a single model.
   */
  async getModel(modelId: string): Promise<HfModelDetail> {
    const response = await fetch(`${HF_API}/models/${modelId}`);
    if (!response.ok) {
      throw ErrHfApiError.create({
        status: response.status,
        statusText: response.statusText,
      });
    }
    return response.json() as Promise<HfModelDetail>;
  }

  async health(): Promise<{ ok: boolean; error?: string }> {
    try {
      const response = await fetch(`${HF_API}/models?limit=1`);
      if (!response.ok) {
        return { ok: false, error: `HTTP ${response.status}` };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  }
}

/** Parse the `rel="next"` URL from a Link header. */
function parseLinkNext(header: string): string | null {
  const match = header.match(/<([^>]+)>;\s*rel="next"/);
  return match?.[1] ?? null;
}

/**
 * Wikipedia onboarding flow - page input + validation.
 *
 * No credentials needed - Wikipedia's API is public.
 * Accepts either a page title or a full Wikipedia URL.
 */

import { OnboardingFlow, InputStep, CustomStep } from "@max/connector";
import { ErrPageNotFound } from "./errors.js";
import type { WikiConfig } from "./config.js";

const USER_AGENT = "MaxCLI-WikipediaConnector/0.1.0";

/**
 * Parse a Wikipedia page identifier from either:
 * - "Turing machine" (plain title)
 * - "https://en.wikipedia.org/wiki/Turing_machine"
 */
function parsePageTitle(input: string): string {
  const trimmed = input.trim();

  // Try URL format
  try {
    const url = new URL(trimmed);
    if (url.hostname.endsWith("wikipedia.org")) {
      const match = url.pathname.match(/^\/wiki\/(.+)/);
      if (match) return decodeURIComponent(match[1]).replace(/_/g, " ");
    }
  } catch {
    // Not a URL, treat as title
  }

  return trimmed;
}

export const WikiOnboarding = OnboardingFlow.create<WikiConfig>([
  InputStep.create({
    label: "Wikipedia page",
    description: 'Enter a Wikipedia page title or URL (e.g. "Turing machine" or "https://en.wikipedia.org/wiki/Turing_machine")',
    fields: {
      page: { label: "Wikipedia page", type: "string", required: true },
    },
  }),

  CustomStep.create({
    label: "Validate Wikipedia page",
    async execute(accumulated) {
      const raw = accumulated.page as string;
      const title = parsePageTitle(raw);

      const encoded = encodeURIComponent(title.replace(/ /g, "_"));
      const resp = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`,
        { headers: { "User-Agent": USER_AGENT }, redirect: "follow" },
      );

      if (!resp.ok) {
        throw ErrPageNotFound.create({ title });
      }

      const data = (await resp.json()) as { title: string };
      return { pageTitle: data.title };
    },
  }),
]);

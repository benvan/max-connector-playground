/**
 * HuggingFace onboarding flow — validation only.
 *
 * The HuggingFace Hub API is public, so no credentials or configuration
 * are needed. The flow just validates API connectivity.
 */

import { OnboardingFlow, ValidationStep } from "@max/connector";
import type { HfConfig } from "./config.js";

export const HfOnboarding = OnboardingFlow.create<HfConfig>([
  ValidationStep.create({
    label: "Verify HuggingFace Hub connectivity",
    async validate() {
      const response = await fetch(
        "https://huggingface.co/api/models?limit=1",
      );
      if (!response.ok) {
        throw new Error(
          `HuggingFace Hub API returned ${response.status}`,
        );
      }
    },
  }),
]);

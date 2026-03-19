/**
 * HuggingFace operations — typed API call tokens.
 *
 * Two operations: paginated model listing and individual model detail.
 * Both share a throttle limit: anonymous HF API allows 500 req / 5 min
 * (~1.67 rps), so we stay under that with rate: 1 and concurrent: 3.
 */

import { Operation, Limit } from "@max/core";
import { HfContext } from "./context.js";
import type { HfListResult, HfModelDetail } from "./hf-client.js";

// Anonymous: 500 req / 5 min. Rate of 1 rps gives headroom.
const HfApi = Limit.throttle("hf:api", { concurrent: 3, rate: 1 });

// ============================================================================
// Operations
// ============================================================================

export const ListModels = Operation.define({
  name: "hf:model:list",
  context: HfContext,
  limit: HfApi,
  async handle(
    input: { pipelineTag: string; limit?: number; nextUrl?: string },
    env,
  ): Promise<HfListResult> {
    return env.ctx.api.listModels(
      input.pipelineTag,
      input.limit ?? 100,
      input.nextUrl,
    );
  },
});

export const GetModelDetail = Operation.define({
  name: "hf:model:detail",
  context: HfContext,
  limit: HfApi,
  async handle(input: { id: string }, env): Promise<HfModelDetail> {
    return env.ctx.api.getModel(input.id);
  },
});

// ============================================================================
// All operations (for ConnectorDef registration)
// ============================================================================

export const HfOperations = [ListModels, GetModelDetail] as const;

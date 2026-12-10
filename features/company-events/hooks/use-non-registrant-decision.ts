'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { apiPost } from '@/lib/api-client';

import type { NonRegistrantOutcome } from '../schemas/company-event.schema';
import { companyEventKeys } from './query-keys';

const DecisionResultSchema = z.looseObject({
  outcome: z.enum(['moved_to_next', 'ended']),
  applied: z.number(),
  skipped: z.number(),
  size_total: z.number(),
  size_freed: z.number(),
});

export interface NonRegistrantDecisionInput {
  eventId: string;
  outcome: NonRegistrantOutcome;
  /** Chosen rows; leave out to act on everyone waiting (optionally one plot size). */
  allocationIds?: string[];
  size?: number;
  /** With `all`: the count the admin typed, checked against who is waiting now. */
  confirmCount?: number;
  reason?: string;
}

/**
 * `POST /admin/company-events/:id/allocations/non-registrants`: move invited buyers who never
 * registered to the next allocation (place cancelled here, eligible again) or end their allocation
 * here. Nothing is emailed either way.
 */
export function useNonRegistrantDecision() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, outcome, allocationIds, size, confirmCount, reason }: NonRegistrantDecisionInput) =>
      apiPost(
        `/admin/company-events/${eventId}/allocations/non-registrants`,
        {
          outcome,
          ...(allocationIds?.length ? { allocation_ids: allocationIds } : { all: true, size, confirm_count: confirmCount }),
          reason: reason?.trim() || undefined,
        },
        DecisionResultSchema
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: companyEventKeys.all }),
  });
}

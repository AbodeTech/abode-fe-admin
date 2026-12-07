'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { apiPatch } from '@/lib/api-client';

import { CompanyEventSchema } from '../schemas/company-event.schema';
import { companyEventKeys } from './query-keys';

export interface SetRegistrationPausedInput {
  eventId: string;
  paused: boolean;
}

/**
 * `PATCH /admin/company-events/:id` with `{ registration_paused }`. While paused, the
 * public page and invited buyers' links both show "Registration is currently closed due
 * to capacity reached", and the invite chasers stop. Register-on-behalf still works.
 * The backend refuses edits to a closed event (`EVENT_CLOSED`).
 */
export const useSetRegistrationPaused = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, paused }: SetRegistrationPausedInput) =>
      apiPatch(`/admin/company-events/${eventId}`, { registration_paused: paused }, CompanyEventSchema),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: companyEventKeys.all });
    },
  });
};

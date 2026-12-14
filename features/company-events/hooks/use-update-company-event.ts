'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { apiPatch } from '@/lib/api-client';

import { CompanyEventSchema } from '../schemas/company-event.schema';
import { companyEventKeys } from './query-keys';

export interface CompanyEventUpdate {
  title?: string;
  asset_id?: string;
  date?: string;
  time?: string;
  available_size?: number;
  size_unit?: 'sqm' | 'plots';
  open_registration?: boolean;
  pickup_locations?: { id?: string; name: string; seat_limit?: number }[];
}

export function useUpdateCompanyEvent(eventId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (update: CompanyEventUpdate) =>
      apiPatch(`/admin/company-events/${eventId}`, update, CompanyEventSchema),
    onSuccess: (event) => {
      queryClient.setQueryData(companyEventKeys.detail(eventId), event);
      void queryClient.invalidateQueries({ queryKey: companyEventKeys.all });
    },
  });
}

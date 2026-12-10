'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { apiPatch, apiPost } from '@/lib/api-client';

import { companyEventKeys } from './query-keys';

const RegisterResultSchema = z.looseObject({ registered: z.boolean(), pass_sent: z.boolean(), waitlisted: z.boolean() });
const PickupResultSchema = z.looseObject({ updated: z.boolean(), pass_sent: z.boolean().optional() });
const ResendResultSchema = z.looseObject({ sent: z.boolean(), email: z.string() });
const RegisterAnyoneResultSchema = z.looseObject({
  registered: z.boolean(),
  already_registered: z.boolean().optional(),
  waitlisted: z.boolean().optional(),
  via_invitation: z.boolean().optional(),
  pass_sent: z.boolean().optional(),
});
const RemindResultSchema = z.looseObject({ total: z.number(), sent: z.number(), skipped_recent: z.number(), failed: z.number() });

export function useRegisterAttendeeOnBehalf() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, registrationId, ...body }: {
      eventId: string;
      registrationId: string;
      pickup_location_id?: string;
      category?: 'associate_pro' | 'associate' | 'client';
      name?: string;
      phone?: string;
      email?: string;
    }) => apiPost(`/admin/company-events/${eventId}/registrations/${registrationId}/register`, body, RegisterResultSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: companyEventKeys.all }),
  });
}

/**
 * An admin fills in the registration form for anybody — works while registration is paused or
 * invitation-only. Someone already invited is registered on their invitation. They get the QR pass
 * by email and the trip reminders.
 */
export function useRegisterAnyone() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, ...body }: {
      eventId: string;
      full_name: string;
      email: string;
      phone: string;
      category: 'associate_pro' | 'associate' | 'client';
      preferred_pickup_location_id?: string;
      representative_name?: string;
      representative_email?: string;
    }) => apiPost(`/admin/company-events/${eventId}/registrations`, body, RegisterAnyoneResultSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: companyEventKeys.all }),
  });
}

export function useChangeAttendeePickup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, registrationId, pickup_location_id, notify }: {
      eventId: string;
      registrationId: string;
      pickup_location_id: string;
      notify: boolean;
    }) => apiPatch(`/admin/company-events/${eventId}/registrations/${registrationId}/pickup`, { pickup_location_id, notify }, PickupResultSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: companyEventKeys.all }),
  });
}

/** Emails the invitation again, with a fresh form link, to someone who has not registered. */
export function useResendEventInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, registrationId }: { eventId: string; registrationId: string }) =>
      apiPost(`/admin/company-events/${eventId}/registrations/${registrationId}/resend-invite`, {}, ResendResultSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: companyEventKeys.all }),
  });
}

/** Emails the invitation again to everyone in the batch who has not registered (skips anyone reminded in the last day). */
export function useRemindUnregistered() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId }: { eventId: string }) =>
      apiPost(`/admin/company-events/${eventId}/remind-unregistered`, {}, RemindResultSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: companyEventKeys.all }),
  });
}

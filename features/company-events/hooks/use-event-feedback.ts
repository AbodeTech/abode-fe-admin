'use client';

import axios from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient, apiGet, apiGetPaged, apiPost } from '@/lib/api-client';
import { isMockApiEnabled } from '@/lib/mocks/config';

import {
  EmailFeedbackReportResultSchema,
  EventFeedbackInsightsSchema,
  EventFeedbackRowSchema,
  EventFeedbackSummarySchema,
  SendEventFeedbackResultSchema,
  type FeedbackRespondent,
} from '../schemas/event-feedback.schema';
import { companyEventKeys } from './query-keys';

export const DEFAULT_EVENT_FEEDBACK_LIMIT = 20;

/** `GET /admin/company-events/:id/feedback/summary` (view_company_events). */
export const useEventFeedbackSummary = (eventId: string | undefined) =>
  useQuery({
    queryKey: companyEventKeys.feedbackSummary(eventId ?? ''),
    queryFn: () => apiGet(`/admin/company-events/${eventId}/feedback/summary`, EventFeedbackSummarySchema),
    enabled: !!eventId,
  });

/**
 * `GET /admin/company-events/:id/feedback/insights` (view_company_events): what stands out, the
 * comparison with past allocations, turnout, pickups, group differences, follow-ups and themes.
 * Lives under the feedback key, so sending the form refetches it.
 */
export const useEventFeedbackInsights = (eventId: string | undefined) =>
  useQuery({
    queryKey: companyEventKeys.feedbackInsights(eventId ?? ''),
    queryFn: () => apiGet(`/admin/company-events/${eventId}/feedback/insights`, EventFeedbackInsightsSchema),
    enabled: !!eventId,
  });

export interface EventFeedbackListFilters {
  page?: number;
  limit?: number;
  respondent?: FeedbackRespondent;
  search?: string;
  [key: string]: unknown;
}

/** `GET /admin/company-events/:id/feedback` — paginated responses, same envelope as the registrations list. */
export const useEventFeedback = (eventId: string | undefined, filters: EventFeedbackListFilters = {}) => {
  const { page = 1, limit = DEFAULT_EVENT_FEEDBACK_LIMIT, respondent, search } = filters;
  return useQuery({
    queryKey: companyEventKeys.feedbackList(eventId ?? '', filters),
    queryFn: () =>
      apiGetPaged(`/admin/company-events/${eventId}/feedback`, EventFeedbackRowSchema, {
        params: { page, limit, respondent: respondent || undefined, search: search || undefined },
      }),
    enabled: !!eventId,
  });
};

/** With `responseType: 'blob'` a JSON error body arrives as a Blob. */
const readBlobError = async (error: unknown): Promise<Error> => {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error ? error : new Error('Failed to export feedback.');
  }
  const data: unknown = error.response?.data;
  if (data instanceof Blob) {
    try {
      const body = JSON.parse(await data.text()) as { message?: unknown };
      if (typeof body.message === 'string') return new Error(body.message);
    } catch {
      // Not JSON: fall through to the axios message.
    }
  }
  return new Error(error.message);
};

/** `GET /admin/company-events/:id/feedback/export` — the backend's CSV, saved as a file. */
export const useEventFeedbackExport = () =>
  useMutation({
    mutationFn: async ({ eventId }: { eventId: string }) => {
      if (isMockApiEnabled()) {
        throw new Error('Export is unavailable in mock mode — point the app at a real backend.');
      }
      let response;
      try {
        response = await apiClient.get(`/admin/company-events/${eventId}/feedback/export`, { responseType: 'blob' });
      } catch (error) {
        throw await readBlobError(error);
      }
      const disposition = String(response.headers['content-disposition'] ?? '');
      const filename = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? `event-feedback_${eventId}.csv`;
      const url = URL.createObjectURL(response.data as Blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
      return { filename };
    },
  });

/**
 * `POST /admin/company-events/:id/feedback/send` (manage_company_events). Emails the form to every
 * checked-in attendee who hasn't had it yet. Also sent automatically at 7pm Lagos on the event day.
 */
export const useSendEventFeedback = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId }: { eventId: string }) =>
      apiPost(`/admin/company-events/${eventId}/feedback/send`, {}, SendEventFeedbackResultSchema),
    onSuccess: (_result, { eventId }) =>
      queryClient.invalidateQueries({ queryKey: companyEventKeys.feedback(eventId) }),
  });
};

/**
 * `POST /admin/company-events/:id/feedback/report` (manage_company_events). Emails the feedback
 * report PDF now. Also sent automatically every Monday 07:00 for weekend events.
 */
export const useEmailEventFeedbackReport = () =>
  useMutation({
    mutationFn: ({ eventId }: { eventId: string }) =>
      apiPost(`/admin/company-events/${eventId}/feedback/report`, {}, EmailFeedbackReportResultSchema),
  });

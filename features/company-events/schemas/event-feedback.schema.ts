import { z } from 'zod';

import { ATTENDING_AS_LABELS } from './company-event.schema';

/**
 * The post-allocation feedback form. Values and wording mirror the backend's
 * `event-feedback.questions.ts`, so rows can be labelled before the summary loads.
 */
export const FEEDBACK_RESPONDENT_OPTIONS = [
  { value: 'customer_allottee', label: 'Customer Allottee' },
  { value: 'associate_or_guest', label: 'Associate Pro / Representative / Guest' },
] as const;
export type FeedbackRespondent = (typeof FEEDBACK_RESPONDENT_OPTIONS)[number]['value'];

export const FEEDBACK_ATTENDED_BEFORE_OPTIONS = [
  { value: 'first_time', label: 'No, this was my very first allocation event with Abode or any other company' },
  { value: 'not_first', label: "Yes, this wasn't my first time" },
  { value: 'other', label: 'Other:' },
] as const;

export const FEEDBACK_ORGANISATION_OPTIONS = [
  { value: 'very_organized', label: 'Very organized' },
  { value: 'organized', label: 'Organized' },
  { value: 'very_disorganized', label: 'Very disorganized' },
] as const;

export const FEEDBACK_SATISFACTION_OPTIONS = [
  { value: 'very_satisfied', label: 'Very satisfied' },
  { value: 'satisfied', label: 'Satisfied' },
  { value: 'not_satisfied', label: 'Not satisfied' },
  { value: 'pending', label: 'Still pending (not yet allocated)' },
] as const;

export const FEEDBACK_RECOMMEND_OPTIONS = [
  { value: 'very_likely', label: 'Very likely' },
  { value: 'likely', label: 'Likely' },
  { value: 'unlikely', label: 'Unlikely' },
  { value: 'dont_know', label: "I don't know" },
] as const;

export const FEEDBACK_SECTIONS = [
  { value: 'food_drinks', label: 'Food and Drinks' },
  { value: 'transportation', label: 'Transportation' },
  { value: 'site', label: 'The Site (Landed Property)' },
  { value: 'information_session', label: 'Information session' },
  { value: 'allocation_session', label: 'Allocation session' },
  { value: 'hospitality', label: 'Hospitality' },
] as const;

export const FEEDBACK_RATINGS = [
  { value: 'excellent', label: 'Excellent' },
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
  { value: 'poor', label: 'Poor' },
] as const;
export type FeedbackRating = (typeof FEEDBACK_RATINGS)[number]['value'];

/** The single-choice questions, in form order. */
export const FEEDBACK_CHOICE_QUESTIONS = [
  { key: 'respondent', title: 'Which best describes you?', options: FEEDBACK_RESPONDENT_OPTIONS },
  {
    key: 'attended_before',
    title: 'Attended a land allocation event before?',
    options: FEEDBACK_ATTENDED_BEFORE_OPTIONS,
  },
  { key: 'organisation', title: 'How did the allocation process feel overall?', options: FEEDBACK_ORGANISATION_OPTIONS },
  { key: 'satisfaction', title: 'How satisfied with the way the allocation was handled?', options: FEEDBACK_SATISFACTION_OPTIONS },
  { key: 'recommend', title: 'Would attend or recommend our next allocation event?', options: FEEDBACK_RECOMMEND_OPTIONS },
] as const;
export type FeedbackChoiceKey = (typeof FEEDBACK_CHOICE_QUESTIONS)[number]['key'];

export const FEEDBACK_TEXT_QUESTIONS = [
  { key: 'favourite_part', title: 'What was your favourite part of the day?' },
  { key: 'improve', title: 'What would you like us to improve for the next allocation?' },
  { key: 'suggestions', title: 'Do you have any suggestions or feedback for us?' },
] as const;

export function feedbackLabel(options: readonly { value: string; label: string }[], value: string | null | undefined): string {
  if (!value) return '—';
  return options.find((o) => o.value === value)?.label ?? value;
}

/** The registrant's role: the saved `role` (landowner/caretaker/attendee) or an `attending_as` value. */
export function feedbackRoleLabel(role: string | null | undefined): string {
  if (!role) return '—';
  if (role in ATTENDING_AS_LABELS) return ATTENDING_AS_LABELS[role as keyof typeof ATTENDING_AS_LABELS];
  if (role === 'landowner') return 'Getting land';
  if (role === 'caretaker') return 'Caretaker';
  if (role === 'attendee') return 'Attendee';
  return role;
}

const ChoiceCountSchema = z.object({ value: z.string(), label: z.string(), count: z.number() });
export type FeedbackChoiceCount = z.infer<typeof ChoiceCountSchema>;
const choiceList = z.array(ChoiceCountSchema).optional().default([]);

/** `GET /admin/company-events/:id/feedback/summary` */
export const EventFeedbackSummarySchema = z.object({
  sent: z.number(),
  responses: z.number(),
  /** 0..1 */
  response_rate: z.number(),
  last_sent_at: z.string().nullable().optional().default(null),
  questions: z.object({
    respondent: choiceList,
    attended_before: choiceList,
    organisation: choiceList,
    satisfaction: choiceList,
    recommend: choiceList,
  }),
  sections: z
    .array(
      z.object({
        key: z.string(),
        label: z.string(),
        counts: z.object({ excellent: z.number(), good: z.number(), fair: z.number(), poor: z.number() }),
        /** 4 = excellent .. 1 = poor; null with no ratings. */
        average: z.number().nullable(),
      })
    )
    .optional()
    .default([]),
  attended_before_other: z.array(z.string()).optional().default([]),
});
export type EventFeedbackSummary = z.infer<typeof EventFeedbackSummarySchema>;

const nullableText = z.string().nullable().optional();

/** One row of `GET /admin/company-events/:id/feedback`. */
export const EventFeedbackRowSchema = z.object({
  _id: z.string(),
  submitted_at: z.string().nullable().optional(),
  full_name: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  role: nullableText,
  respondent: nullableText,
  attended_before: nullableText,
  attended_before_other: nullableText,
  organisation: nullableText,
  satisfaction: nullableText,
  sections: z.record(z.string(), z.string().nullable()).nullable().optional(),
  recommend: nullableText,
  favourite_part: nullableText,
  improve: nullableText,
  suggestions: nullableText,
});
export type EventFeedbackRow = z.infer<typeof EventFeedbackRowSchema>;

export const SendEventFeedbackResultSchema = z.looseObject({ sent: z.number() });
export const EmailFeedbackReportResultSchema = z.looseObject({ sent: z.array(z.string()) });

/* -------------------- insights -------------------- */

const MetricKindSchema = z.enum(['share', 'rating']);
const ThemeSchema = z.object({ name: z.string(), count: z.number(), quotes: z.array(z.string()).optional().default([]) });
export type FeedbackTheme = z.infer<typeof ThemeSchema>;

/** `GET /admin/company-events/:id/feedback/insights`. Shares are 0..1; ratings are out of 4. */
export const EventFeedbackInsightsSchema = z.object({
  headline: z.array(z.string()).optional().default([]),
  low_response: z.boolean().optional().default(false),
  comparison: z
    .object({
      rows: z.array(
        z.object({
          label: z.string(),
          kind: MetricKindSchema,
          current: z.number().nullable(),
          last: z.number().nullable(),
          average: z.number().nullable(),
        })
      ),
      last: z.looseObject({ title: z.string(), date: z.string() }).nullable(),
      past_count: z.number(),
    })
    .optional()
    .default({ rows: [], last: null, past_count: 0 }),
  turnout: z
    .array(
      z.object({
        role: z.string(),
        registered: z.number(),
        checked_in: z.number(),
        no_show: z.number(),
        show_rate: z.number().nullable(),
        never_registered: z.number(),
      })
    )
    .optional()
    .default([]),
  pickups: z
    .array(
      z.object({
        name: z.string(),
        registered: z.number(),
        checked_in: z.number(),
        no_show_rate: z.number().nullable(),
        transport_average: z.number().nullable(),
        transport_poor: z.number(),
        transport_rated: z.number(),
      })
    )
    .optional()
    .default([]),
  differences: z
    .array(
      z.object({
        split: z.string(),
        measure: z.string(),
        kind: MetricKindSchema,
        a: z.object({ label: z.string(), value: z.number(), n: z.number() }),
        b: z.object({ label: z.string(), value: z.number(), n: z.number() }),
      })
    )
    .optional()
    .default([]),
  follow_ups: z
    .array(
      z.object({
        name: z.string(),
        email: z.string(),
        phone: z.string().nullable(),
        role: z.string().nullable(),
        respondent: z.string(),
        reasons: z.array(z.string()),
        comment: z.string().nullable(),
      })
    )
    .optional()
    .default([]),
  themes: z
    .object({
      liked: z.array(ThemeSchema).optional().default([]),
      improve: z.array(ThemeSchema).optional().default([]),
      summary: z.string().nullable().optional().default(null),
      source: z.enum(['ai', 'keywords']),
    })
    .optional()
    .default({ liked: [], improve: [], summary: null, source: 'keywords' }),
});
export type EventFeedbackInsights = z.infer<typeof EventFeedbackInsightsSchema>;

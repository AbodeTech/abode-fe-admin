import { z } from 'zod';

const DailyEmailTypeSchema = z.looseObject({
  emailType: z.string(),
  requested: z.number(),
  waiting: z.number(),
  sent: z.number(),
  delivered: z.number(),
  failed: z.number(),
  failureCategories: z.record(z.string(), z.number()).optional(),
});

const DailyQueueSchema = z.looseObject({
  waiting: z.number(),
  active: z.number(),
  delayed: z.number(),
  failed: z.number(),
});

const DailyRouteSchema = z.looseObject({
  method: z.string(),
  route: z.string(),
  requests: z.number(),
  errors: z.number(),
  serverErrors: z.number(),
  averageResponseMs: z.number(),
  slowestResponseMs: z.number(),
});

export const MonitoringDailySummarySchema = z.looseObject({
  day: z.string(),
  timezone: z.string(),
  generatedAt: z.string(),
  status: z.looseObject({
    ready: z.boolean(),
    dependencies: z.record(z.string(), z.boolean()),
  }),
  http: z.looseObject({
    requests: z.number(),
    errors: z.number(),
    serverErrors: z.number(),
    successPercent: z.number().nullable(),
    averageResponseMs: z.number(),
    slowestResponseMs: z.number(),
    statusCodes: z.record(z.string(), z.number()),
    busiestRoutes: z.array(DailyRouteSchema),
    slowestRoutes: z.array(DailyRouteSchema),
    failingRoutes: z.array(DailyRouteSchema),
  }),
  email: z.looseObject({
    requested: z.number(),
    waiting: z.number(),
    sent: z.number(),
    delivered: z.number(),
    failed: z.number(),
    byType: z.array(DailyEmailTypeSchema),
  }),
  queues: z.record(z.string(), DailyQueueSchema.nullable()),
  trend: z.array(z.looseObject({
    day: z.string(),
    requests: z.number(),
    errors: z.number(),
    serverErrors: z.number(),
    averageResponseMs: z.number(),
    emailsRequested: z.number(),
    emailsSent: z.number(),
    emailsDelivered: z.number(),
    emailsFailed: z.number(),
  })),
});

const FortnightEmailSchema = z.looseObject({
  requested: z.number().optional(),
  waiting: z.number().optional(),
  sent: z.number().optional(),
  delivered: z.number().optional(),
  failed: z.number().optional(),
  failureCategories: z.record(z.string(), z.number()).optional(),
});

const FortnightRouteSchema = z.looseObject({
  route: z.string(),
  requests: z.number(),
  errors: z.number(),
  averageResponseMs: z.number(),
  slowestResponseMs: z.number(),
});

export const MonitoringFortnightReportSchema = z.looseObject({
  generatedAt: z.string(),
  periodStart: z.string(),
  periodEnd: z.string(),
  source: z.enum(['saved', 'live']).optional(),
  availability: z.looseObject({
    source: z.string(),
    downtimeMinutes: z.number().nullable(),
    httpSuccessPercent: z.number().nullable(),
    note: z.string(),
  }),
  http: z.looseObject({
    requests: z.number(),
    errors: z.number(),
    serverErrors: z.number(),
    averageResponseMs: z.number(),
    slowestRoutes: z.array(FortnightRouteSchema),
    changeFromPreviousPeriod: z.looseObject({
      requestsPercent: z.number().nullable(),
      errorsPercent: z.number().nullable(),
      serverErrorsPercent: z.number().nullable(),
    }),
  }),
  email: z.record(z.string(), FortnightEmailSchema),
  emailChangeFromPreviousPeriod: z.record(
    z.string(),
    z.record(z.string(), z.number().nullable()),
  ),
  queues: z.array(z.string()),
  criticalJourneys: z.string(),
});

export type MonitoringDailySummary = z.infer<typeof MonitoringDailySummarySchema>;
export type MonitoringFortnightReport = z.infer<typeof MonitoringFortnightReportSchema>;

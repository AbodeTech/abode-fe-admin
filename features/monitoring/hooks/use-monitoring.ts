'use client';

import { useQuery } from '@tanstack/react-query';

import { apiGet } from '@/lib/api-client';

import {
  MonitoringDailySummarySchema,
  MonitoringFortnightReportSchema,
} from '../schemas/monitoring.schema';
import { monitoringKeys } from './query-keys';

/** GET /admin/monitoring/daily?date=YYYY-MM-DD */
export function useMonitoringDaily(date: string, enabled = true, trendDays = 14) {
  return useQuery({
    queryKey: monitoringKeys.daily(`${date}:${trendDays}`),
    queryFn: () =>
      apiGet('/admin/monitoring/daily', MonitoringDailySummarySchema, {
        params: { date, days: trendDays },
      }),
    enabled: enabled && Boolean(date),
    staleTime: 60_000,
  });
}

/** GET /admin/monitoring/reports/fortnight?period_end=YYYY-MM-DD */
export function useMonitoringFortnight(endDate: string, enabled = true) {
  return useQuery({
    queryKey: monitoringKeys.fortnight(endDate),
    queryFn: () =>
      apiGet('/admin/monitoring/reports/fortnight', MonitoringFortnightReportSchema, {
        params: { period_end: endDate },
      }),
    enabled: enabled && Boolean(endDate),
    staleTime: 60_000,
  });
}

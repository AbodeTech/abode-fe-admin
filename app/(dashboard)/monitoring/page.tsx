'use client';

import { useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Clock3, MailCheck, RefreshCw } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useHasPermission } from '@/hooks/use-admin-permission';
import { useMonitoringDaily, useMonitoringFortnight } from '@/features/monitoring/hooks/use-monitoring';
import type { MonitoringFortnightReport } from '@/features/monitoring/schemas/monitoring.schema';

function lagosToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function lagosYesterday(): string {
  const date = new Date(`${lagosToday()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function formatNumber(value?: number | null): string {
  return value == null ? '—' : new Intl.NumberFormat('en-NG').format(value);
}

function formatPercent(value?: number | null): string {
  return value == null ? '—' : `${value.toFixed(2)}%`;
}

function formatChange(value?: number | null): string {
  if (value == null) return 'No previous-period comparison';
  const direction = value > 0 ? '+' : '';
  return `${direction}${value.toFixed(2)}% vs previous period`;
}

function reportEmailRows(summary?: MonitoringFortnightReport) {
  return Object.entries(summary?.email ?? {}).sort(([a], [b]) => a.localeCompare(b));
}

function totalEmailCount(summary: MonitoringFortnightReport | undefined, key: 'sent' | 'delivered' | 'failed') {
  const values = Object.values(summary?.email ?? {});
  return values.length ? values.reduce((total, item) => total + (item[key] ?? 0), 0) : null;
}

type EmailSummaryRow = {
  name: string;
  requested?: number;
  sent?: number;
  delivered?: number;
  failed?: number;
};

function emailCategorySummary(rows: EmailSummaryRow[], keyword: string): string | null {
  const normalizedKeyword = keyword.toLowerCase();
  const matching = rows.filter((item) => item.name.toLowerCase().includes(normalizedKeyword));
  if (!matching.length) return null;

  const totals = matching.reduce(
    (sum, item) => {
      sum.requested += item.requested ?? 0;
      sum.sent += item.sent ?? 0;
      sum.delivered += item.delivered ?? 0;
      sum.failed += item.failed ?? 0;
      return sum;
    },
    { requested: 0, sent: 0, delivered: 0, failed: 0 },
  );
  return `Requested ${formatNumber(totals.requested)} · sent ${formatNumber(totals.sent)} · delivered ${formatNumber(totals.delivered)} · failed ${formatNumber(totals.failed)}`;
}

function summarizeSignal(value: unknown): string {
  if (value == null) return 'Not reported in this summary';
  if (typeof value === 'number') return `${formatNumber(value)} recorded`;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.length ? `${formatNumber(value.length)} categories recorded` : 'No records';
  if (typeof value === 'object') {
    const counts = value as Record<string, unknown>;
    const summaryKeys = ['total', 'requested', 'processed', 'sent', 'delivered', 'failed', 'waiting', 'active', 'delayed', 'errors'];
    const summary = summaryKeys
      .filter((key) => typeof counts[key] === 'number')
      .map((key) => `${key}: ${formatNumber(counts[key] as number)}`);
    return summary.length ? summary.join(' · ') : 'Summary data recorded';
  }
  return 'Not reported in this summary';
}

function MetricCard({
  title,
  value,
  detail,
  icon: Icon,
}: {
  title: string;
  value: string;
  detail: string;
  icon: typeof Activity;
}) {
  return (
    <Card className="rounded-xl border-slate-200 shadow-sm">
      <CardContent className="flex items-start justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
        </div>
        <span className="rounded-lg bg-teal-50 p-2.5 text-teal-700">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </CardContent>
    </Card>
  );
}

function CoverageCard({ title, value }: { title: string; value: unknown }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-2 text-sm text-muted-foreground">{summarizeSignal(value)}</p>
    </div>
  );
}

function QueryError({ title, message }: { title: string; message?: string }) {
  return (
    <Alert variant="destructive">
      <AlertTriangle className="size-4" />
        <AlertDescription>
          <p className="font-semibold">{title}</p>
          <p>{message || 'The monitoring summary could not be loaded.'}</p>
        </AlertDescription>
    </Alert>
  );
}

function DailyLoading() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <Skeleton key={index} className="h-32 rounded-xl" />
      ))}
    </div>
  );
}

function MonitoringContent() {
  const canView = useHasPermission('view_monitoring');
  const [date, setDate] = useState(lagosToday);
  const [periodEndDate, setPeriodEndDate] = useState(lagosYesterday);
  const dailyQuery = useMonitoringDaily(date, canView);
  const fortnightQuery = useMonitoringFortnight(periodEndDate, canView);
  const daily = dailyQuery.data;
  const report = fortnightQuery.data;
  const dailyEmail = daily?.email.byType ?? [];
  const reportEmail = reportEmailRows(report);
  const slowRoutes = report?.http?.slowestRoutes ?? [];

  if (!canView) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-8">
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertDescription>
            <p className="font-semibold">Monitoring access required</p>
            <p>Your admin role needs the view_monitoring permission to open this page.</p>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1600px] space-y-6 px-3 py-5 sm:px-5 lg:px-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="size-5 text-teal-700" aria-hidden="true" />
            <h1 className="text-2xl font-semibold tracking-tight">System monitoring</h1>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            API health signals, response speed, email delivery, and background work summaries.
          </p>
        </div>
        <Button
          variant="outline"
          className="gap-2 self-start"
          onClick={() => {
            void dailyQuery.refetch();
            void fortnightQuery.refetch();
          }}
          disabled={dailyQuery.isFetching || fortnightQuery.isFetching}
        >
          <RefreshCw className={`size-4 ${dailyQuery.isFetching || fortnightQuery.isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </header>

      <section className="space-y-3" aria-labelledby="daily-summary-heading">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="daily-summary-heading" className="text-lg font-semibold">Daily summary</h2>
            <p className="text-sm text-muted-foreground">All dates use the Lagos calendar day.</p>
          </div>
          <label className="grid gap-1 text-sm font-medium">
            Summary date
            <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="w-full sm:w-48" />
          </label>
        </div>

        {dailyQuery.error ? <QueryError title="Daily summary unavailable" message={dailyQuery.error.message} /> : null}
        {dailyQuery.isLoading ? (
          <DailyLoading />
        ) : daily ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard title="API requests" value={formatNumber(daily.http?.requests)} detail={date} icon={Activity} />
              <MetricCard title="Error responses" value={formatNumber(daily.http?.errors)} detail={`${formatNumber(daily.http?.serverErrors)} server errors`} icon={AlertTriangle} />
              <MetricCard title="Average response" value={daily.http?.averageResponseMs == null ? '—' : `${formatNumber(daily.http.averageResponseMs)} ms`} detail="Across recorded requests" icon={Clock3} />
              <MetricCard title="Request success rate" value={formatPercent(daily.http.successPercent)} detail="Request-based; not uptime" icon={CheckCircle2} />
            </div>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,1fr)]">
              <Card className="rounded-xl border-slate-200 shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">14-day traffic and errors</CardTitle>
                  <p className="text-sm text-muted-foreground">Requests and server errors per Lagos calendar day.</p>
                </CardHeader>
                <CardContent>
                  <div className="h-[280px] w-full" aria-label="Chart of requests and server errors over the last 14 days">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={daily.trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="day"
                          tickFormatter={(value: string) => value.slice(5)}
                          tick={{ fontSize: 11 }}
                          minTickGap={16}
                        />
                        <YAxis yAxisId="requests" tick={{ fontSize: 11 }} width={48} />
                        <YAxis yAxisId="errors" orientation="right" tick={{ fontSize: 11 }} width={42} />
                        <Tooltip labelFormatter={(value) => `Date: ${value}`} />
                        <Legend />
                        <Bar yAxisId="requests" dataKey="requests" name="Requests" fill="#0f766e" radius={[3, 3, 0, 0]} />
                        <Line yAxisId="errors" dataKey="serverErrors" name="Server errors" stroke="#d97706" strokeWidth={2} dot={false} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-xl border-slate-200 shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Service readiness and queues</CardTitle>
                  <p className="text-sm text-muted-foreground">Current dependency checks and background job counts.</p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className={`flex items-center gap-2 rounded-lg p-3 text-sm font-medium ${daily.status.ready ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>
                    {daily.status.ready ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}
                    API {daily.status.ready ? 'ready' : 'not ready'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(daily.status.dependencies).map(([name, ready]) => (
                      <span key={name} className={`rounded-full px-2.5 py-1 text-xs ${ready ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>
                        {name}: {ready ? 'connected' : 'unavailable'}
                      </span>
                    ))}
                  </div>
                  <div className="space-y-3">
                    {Object.entries(daily.queues).map(([name, queue]) => (
                      <div key={name} className="rounded-lg border border-slate-100 p-3">
                        <p className="mb-2 text-sm font-medium capitalize">{name} queue</p>
                        {queue ? (
                          <div className="grid grid-cols-4 gap-2 text-center">
                            {(['waiting', 'active', 'delayed', 'failed'] as const).map((state) => (
                              <div key={state}>
                                <p className="text-lg font-semibold tabular-nums">{formatNumber(queue[state])}</p>
                                <p className="text-[11px] capitalize text-muted-foreground">{state}</p>
                              </div>
                            ))}
                          </div>
                        ) : <p className="text-sm text-muted-foreground">Queue data unavailable.</p>}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
            <Card className="rounded-xl border-slate-200 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Email activity</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {dailyEmail.length ? (
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="pb-3 font-medium">Email type</th>
                        <th className="pb-3 text-right font-medium">Requested</th>
                        <th className="pb-3 text-right font-medium">Waiting</th>
                        <th className="pb-3 text-right font-medium">Sent</th>
                        <th className="pb-3 text-right font-medium">Delivered</th>
                        <th className="pb-3 text-right font-medium">Failed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dailyEmail.map((stats) => (
                        <tr key={stats.emailType} className="border-t border-slate-100">
                          <td className="py-3 font-medium">{stats.emailType}</td>
                          <td className="py-3 text-right tabular-nums">{formatNumber(stats.requested)}</td>
                          <td className="py-3 text-right tabular-nums">{formatNumber(stats.waiting)}</td>
                          <td className="py-3 text-right tabular-nums">{formatNumber(stats.sent)}</td>
                          <td className="py-3 text-right tabular-nums">{formatNumber(stats.delivered)}</td>
                          <td className="py-3 text-right tabular-nums">{formatNumber(stats.failed)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="py-4 text-sm text-muted-foreground">No email activity was recorded for this date.</p>
                )}
              </CardContent>
            </Card>
            <div className="grid gap-3 sm:grid-cols-3">
              <CoverageCard title="Receipt emails" value={emailCategorySummary(dailyEmail.map(({ emailType, ...stats }) => ({ name: emailType, ...stats })), 'receipt')} />
              <CoverageCard title="Document emails" value={emailCategorySummary(dailyEmail.map(({ emailType, ...stats }) => ({ name: emailType, ...stats })), 'document')} />
              <CoverageCard title="Background work" value={daily.queues} />
            </div>
          </>
        ) : (
          <Card className="rounded-xl border-slate-200 shadow-sm">
            <CardContent className="py-8 text-center text-sm text-muted-foreground">No daily summary is available for this date.</CardContent>
          </Card>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="fortnight-report-heading">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="fortnight-report-heading" className="text-lg font-semibold">Two-week report</h2>
            <p className="text-sm text-muted-foreground">
              {report?.periodStart && report.periodEnd
                ? `${report.periodStart} to ${report.periodEnd}`
                : 'Period ending on the selected date'}
            </p>
          </div>
          <label className="grid gap-1 text-sm font-medium">
            Period end date
            <Input type="date" value={periodEndDate} onChange={(event) => setPeriodEndDate(event.target.value)} className="w-full sm:w-48" />
          </label>
        </div>

        {fortnightQuery.error ? <QueryError title="Two-week report unavailable" message={fortnightQuery.error.message} /> : null}
        {fortnightQuery.isLoading ? (
          <DailyLoading />
        ) : report ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard title="API requests" value={formatNumber(report.http?.requests)} detail={formatChange(report.http?.changeFromPreviousPeriod?.requestsPercent)} icon={Activity} />
              <MetricCard title="Error responses" value={formatNumber(report.http?.errors)} detail={formatChange(report.http?.changeFromPreviousPeriod?.errorsPercent)} icon={AlertTriangle} />
              <MetricCard title="Emails sent" value={formatNumber(totalEmailCount(report, 'sent'))} detail={`${formatNumber(totalEmailCount(report, 'delivered'))} delivered`} icon={MailCheck} />
              <MetricCard title="Request success rate" value={formatPercent(report.availability?.httpSuccessPercent)} detail={report.availability?.downtimeMinutes == null ? 'External uptime not measured' : `${formatNumber(report.availability.downtimeMinutes)} minutes downtime`} icon={CheckCircle2} />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Card className="min-w-0 rounded-xl border-slate-200 shadow-sm">
                <CardHeader className="pb-3"><CardTitle className="text-base">Slowest API routes</CardTitle></CardHeader>
                <CardContent className="min-w-0 overflow-x-auto">
                  {slowRoutes.length ? (
                    <table className="w-full table-fixed text-sm">
                      <thead className="text-left text-xs text-muted-foreground">
                        <tr>
                          <th className="w-[52%] pb-3 pr-2 font-medium">Route</th>
                          <th className="w-[14%] pb-3 px-1 text-right font-medium">Requests</th>
                          <th className="w-[12%] pb-3 px-1 text-right font-medium">Errors</th>
                          <th className="w-[22%] pb-3 pl-1 text-right font-medium">Average</th>
                        </tr>
                      </thead>
                      <tbody>
                        {slowRoutes.map((route) => (
                          <tr key={route.route} className="border-t border-slate-100">
                            <td className="break-all py-3 pr-2 font-mono text-xs" title={route.route}>{route.route}</td>
                            <td className="whitespace-nowrap px-1 py-3 text-right tabular-nums">{formatNumber(route.requests)}</td>
                            <td className="whitespace-nowrap px-1 py-3 text-right tabular-nums">{formatNumber(route.errors)}</td>
                            <td className="whitespace-nowrap pl-1 py-3 text-right tabular-nums">{route.averageResponseMs == null ? '—' : `${formatNumber(route.averageResponseMs)} ms`}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : <p className="py-4 text-sm text-muted-foreground">No route latency data was recorded.</p>}
                </CardContent>
              </Card>

              <Card className="min-w-0 rounded-xl border-slate-200 shadow-sm">
                <CardHeader className="pb-3"><CardTitle className="text-base">Email delivery by type</CardTitle></CardHeader>
                <CardContent className="min-w-0 overflow-x-auto">
                  {reportEmail.length ? (
                    <table className="w-full table-fixed text-sm">
                      <thead className="text-left text-xs text-muted-foreground">
                        <tr>
                          <th className="w-[52%] pb-3 pr-2 font-medium">Email type</th>
                          <th className="w-[16%] pb-3 px-1 text-right font-medium">Sent</th>
                          <th className="w-[18%] pb-3 px-1 text-right font-medium">Delivered</th>
                          <th className="w-[14%] pb-3 pl-1 text-right font-medium">Failed</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportEmail.map(([type, stats]) => (
                          <tr key={type} className="border-t border-slate-100">
                            <td className="break-words py-3 pr-2 font-medium">{type}</td>
                            <td className="whitespace-nowrap px-1 py-3 text-right tabular-nums">{formatNumber(stats.sent)}</td>
                            <td className="whitespace-nowrap px-1 py-3 text-right tabular-nums">{formatNumber(stats.delivered)}</td>
                            <td className="whitespace-nowrap pl-1 py-3 text-right tabular-nums">{formatNumber(stats.failed)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : <p className="py-4 text-sm text-muted-foreground">No email delivery data was recorded.</p>}
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <CoverageCard title="Receipt emails" value={emailCategorySummary(reportEmail.map(([name, stats]) => ({ name, ...stats })), 'receipt')} />
              <CoverageCard title="Document emails" value={emailCategorySummary(reportEmail.map(([name, stats]) => ({ name, ...stats })), 'document')} />
              <CoverageCard
                title="Background work"
                value={report.queues.length ? `Queues tracked: ${report.queues.join(', ')}; historical job counts are not included in this report.` : null}
              />
            </div>

            <Alert>
              <AlertTriangle className="size-4" />
              <AlertDescription className="space-y-1">
                <p className="font-semibold">Coverage and interpretation</p>
                <p>{report.availability?.note || 'Request success rate is not uptime. Use the external readiness probe for uptime and outage history.'}</p>
                <p>{typeof report.criticalJourneys === 'string' ? report.criticalJourneys : 'Critical journey reconciliation is not reported by this summary.'}</p>
                <p>“Delivered” means the email provider reported acceptance by the recipient mail server; it does not confirm inbox placement.</p>
              </AlertDescription>
            </Alert>
          </>
        ) : (
          <Card className="rounded-xl border-slate-200 shadow-sm">
            <CardContent className="py-8 text-center text-sm text-muted-foreground">No two-week report is available for the selected period yet.</CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}

export default function MonitoringPage() {
  return <MonitoringContent />;
}

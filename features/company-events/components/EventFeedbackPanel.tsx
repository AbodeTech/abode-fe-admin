"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Download, Loader2, Mail, Send } from "lucide-react";
import { toast } from "sonner";

import {
  AdminDesktopTableWrap,
  AdminMobileCard,
  AdminMobileField,
  AdminMobileStack,
} from "@/components/shared/admin-responsive-table";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Pagination } from "@/components/shared/Pagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import {
  FEEDBACK_ATTENDED_BEFORE_OPTIONS,
  FEEDBACK_CHOICE_QUESTIONS,
  FEEDBACK_ORGANISATION_OPTIONS,
  FEEDBACK_RATINGS,
  FEEDBACK_RECOMMEND_OPTIONS,
  FEEDBACK_RESPONDENT_OPTIONS,
  FEEDBACK_SATISFACTION_OPTIONS,
  FEEDBACK_SECTIONS,
  FEEDBACK_TEXT_QUESTIONS,
  feedbackLabel,
  feedbackRoleLabel,
  type EventFeedbackRow,
  type EventFeedbackSummary,
  type FeedbackChoiceCount,
  type FeedbackRating,
  type FeedbackRespondent,
} from "../schemas/event-feedback.schema";
import {
  DEFAULT_EVENT_FEEDBACK_LIMIT,
  useEmailEventFeedbackReport,
  useEventFeedback,
  useEventFeedbackExport,
  useEventFeedbackSummary,
  useSendEventFeedback,
} from "../hooks/use-event-feedback";
import { EventFeedbackInsights } from "./EventFeedbackInsights";

const formatNumber = (value?: number | null) => new Intl.NumberFormat("en-NG").format(value ?? 0);
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const formatDateTime = (value?: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

const BLUE = "#2a78d6";
const RATING_COLORS: Record<FeedbackRating, string> = {
  excellent: "#059669",
  good: "#2a78d6",
  fair: "#f59e0b",
  poor: "#dc2626",
};

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** One horizontal bar per answer, with its count and share of everyone who answered. */
function ChoiceBars({ rows }: { rows: FeedbackChoiceCount[] }) {
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  if (!rows.length || total === 0) return <p className="text-sm text-muted-foreground">No answers yet.</p>;
  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.value} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 text-slate-700">{row.label}</span>
            <span className="shrink-0 tabular-nums text-slate-900">
              {formatNumber(row.count)} <span className="text-xs text-slate-500">({pct(row.count, total)}%)</span>
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full" style={{ width: `${(row.count / total) * 100}%`, background: BLUE }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function SectionRatings({ sections }: { sections: EventFeedbackSummary["sections"] }) {
  if (!sections.length) return <p className="text-sm text-muted-foreground">No ratings yet.</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        {FEEDBACK_RATINGS.map((r) => (
          <span key={r.value} className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: RATING_COLORS[r.value] }} />
            {r.label}
          </span>
        ))}
      </div>
      {sections.map((section) => {
        const total = FEEDBACK_RATINGS.reduce((sum, r) => sum + section.counts[r.value], 0);
        return (
          <div key={section.key} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium text-slate-800">{section.label}</span>
              <span className="shrink-0 text-xs text-slate-500">
                {section.average != null ? (
                  <>
                    Average <span className="font-semibold tabular-nums text-slate-900">{section.average.toFixed(1)}</span> / 4
                  </>
                ) : (
                  "No ratings"
                )}
                {total > 0 ? ` · ${formatNumber(total)} rated` : ""}
              </span>
            </div>
            <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100">
              {FEEDBACK_RATINGS.filter((r) => section.counts[r.value] > 0).map((r) => (
                <div
                  key={r.value}
                  title={`${r.label}: ${formatNumber(section.counts[r.value])} (${pct(section.counts[r.value], total)}%)`}
                  className="h-full first:rounded-l-full last:rounded-r-full"
                  style={{ width: `${(section.counts[r.value] / Math.max(total, 1)) * 100}%`, background: RATING_COLORS[r.value] }}
                />
              ))}
            </div>
            <p className="text-xs tabular-nums text-slate-500">
              {FEEDBACK_RATINGS.map((r) => `${r.label} ${formatNumber(section.counts[r.value])}`).join(" · ")}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function ResponseDetailDialog({ row, onOpenChange }: { row: EventFeedbackRow | null; onOpenChange: (open: boolean) => void }) {
  const choice = (label: string, value: string) => (
    <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-[14rem_1fr] sm:gap-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm text-slate-900">{value}</dd>
    </div>
  );
  return (
    <Dialog open={row != null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        {row && (
          <>
            <DialogHeader>
              <DialogTitle>{row.full_name || "Anonymous"}</DialogTitle>
              <DialogDescription>
                {[row.email, feedbackRoleLabel(row.role), `Submitted ${formatDateTime(row.submitted_at)}`]
                  .filter((part) => part && part !== "—")
                  .join(" · ")}
              </DialogDescription>
            </DialogHeader>
            <dl className="space-y-3">
              {choice("Which best describes you?", feedbackLabel(FEEDBACK_RESPONDENT_OPTIONS, row.respondent))}
              {choice(
                "Attended an allocation before?",
                row.attended_before === "other" && row.attended_before_other
                  ? `Other: ${row.attended_before_other}`
                  : feedbackLabel(FEEDBACK_ATTENDED_BEFORE_OPTIONS, row.attended_before)
              )}
              {choice("Process overall", feedbackLabel(FEEDBACK_ORGANISATION_OPTIONS, row.organisation))}
              {choice("Satisfaction", feedbackLabel(FEEDBACK_SATISFACTION_OPTIONS, row.satisfaction))}
              {choice("Attend or recommend next?", feedbackLabel(FEEDBACK_RECOMMEND_OPTIONS, row.recommend))}
            </dl>
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Ratings</p>
              <dl className="space-y-2">
                {FEEDBACK_SECTIONS.map((s) => choice(s.label, feedbackLabel(FEEDBACK_RATINGS, row.sections?.[s.value])))}
              </dl>
            </div>
            <div className="space-y-3 border-t border-slate-100 pt-3">
              {FEEDBACK_TEXT_QUESTIONS.map((q) => (
                <div key={q.key}>
                  <p className="text-sm font-medium text-slate-800">{q.title}</p>
                  <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-700">
                    {row[q.key]?.trim() || <span className="text-muted-foreground">No answer</span>}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function FeedbackResponsesTable({
  rows,
  isLoading,
  emptyMessage,
  onOpen,
}: {
  rows?: EventFeedbackRow[];
  isLoading: boolean;
  emptyMessage: string;
  onOpen: (row: EventFeedbackRow) => void;
}) {
  if (isLoading) {
    return (
      <Card className="min-w-0 border-none shadow-sm">
        <CardContent className="space-y-3 p-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-10 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }
  const safeRows = rows ?? [];
  const head = "px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground";
  return (
    <Card className="min-w-0 border-none shadow-sm">
      <CardContent className="min-w-0 space-y-3 p-3 sm:p-4">
        <AdminMobileStack>
          {safeRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>
          ) : (
            safeRows.map((row) => (
              <AdminMobileCard key={row._id} title={row.full_name || "Anonymous"} subtitle={row.email ?? undefined}>
                <AdminMobileField label="Role" value={feedbackRoleLabel(row.role)} />
                <AdminMobileField label="Respondent" value={feedbackLabel(FEEDBACK_RESPONDENT_OPTIONS, row.respondent)} />
                <AdminMobileField label="Recommend" value={feedbackLabel(FEEDBACK_RECOMMEND_OPTIONS, row.recommend)} />
                <AdminMobileField label="Submitted" value={formatDateTime(row.submitted_at)} />
                <Button variant="outline" size="sm" onClick={() => onOpen(row)}>
                  View answers
                </Button>
              </AdminMobileCard>
            ))
          )}
        </AdminMobileStack>

        <AdminDesktopTableWrap>
          <Table className="w-full table-auto text-sm">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className={`min-w-44 ${head}`}>Name</TableHead>
                <TableHead className={`min-w-28 ${head}`}>Role</TableHead>
                <TableHead className={`min-w-44 ${head}`}>Respondent</TableHead>
                <TableHead className={`min-w-40 ${head}`}>Submitted</TableHead>
                <TableHead className={`min-w-28 ${head}`}>Recommend</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {safeRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="whitespace-normal px-4 py-12 text-center text-sm text-muted-foreground">
                    {emptyMessage}
                  </TableCell>
                </TableRow>
              ) : (
                safeRows.map((row) => (
                  <TableRow key={row._id} className="cursor-pointer" onClick={() => onOpen(row)}>
                    <TableCell className="align-top whitespace-normal px-4 py-4">
                      <span className="block font-medium">{row.full_name || "Anonymous"}</span>
                      {row.email ? <span className="block text-xs text-muted-foreground">{row.email}</span> : null}
                    </TableCell>
                    <TableCell className="align-top px-4 py-4">{feedbackRoleLabel(row.role)}</TableCell>
                    <TableCell className="align-top whitespace-normal px-4 py-4">
                      {feedbackLabel(FEEDBACK_RESPONDENT_OPTIONS, row.respondent)}
                    </TableCell>
                    <TableCell className="align-top whitespace-normal px-4 py-4">{formatDateTime(row.submitted_at)}</TableCell>
                    <TableCell className="align-top px-4 py-4">{feedbackLabel(FEEDBACK_RECOMMEND_OPTIONS, row.recommend)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </AdminDesktopTableWrap>
      </CardContent>
    </Card>
  );
}

/**
 * The Feedback tab of an allocation event: how many forms went out and came back, a bar per
 * single-choice question, ratings per section, and the responses. Filters live in the URL as
 * `fb_page`, `fb_respondent` and `fb_search`.
 */
export function EventFeedbackPanel({ eventId, canManage }: { eventId: string; canManage: boolean }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const fbPage = Number(searchParams.get("fb_page")) || 1;
  const fbSearchParam = searchParams.get("fb_search") || "";
  const fbRespondentValue = searchParams.get("fb_respondent");
  const fbRespondent: FeedbackRespondent | null =
    FEEDBACK_RESPONDENT_OPTIONS.find((o) => o.value === fbRespondentValue)?.value ?? null;
  const [searchTerm, setSearchTerm] = useState(fbSearchParam);
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [openRow, setOpenRow] = useState<EventFeedbackRow | null>(null);

  const { data: summary, isLoading: summaryLoading } = useEventFeedbackSummary(eventId);
  const { data: list, isLoading: listLoading } = useEventFeedback(eventId, {
    page: fbPage,
    limit: DEFAULT_EVENT_FEEDBACK_LIMIT,
    respondent: fbRespondent ?? undefined,
    search: fbSearchParam || undefined,
  });
  const sendForm = useSendEventFeedback();
  const emailReport = useEmailEventFeedbackReport();
  const exportCsv = useEventFeedbackExport();

  const updateParams = useCallback(
    (next: Record<string, string | number | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(next).forEach(([key, value]) => {
        if (value === null || value === "") params.delete(key);
        else params.set(key, String(value));
      });
      const query = params.toString();
      router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchTerm !== fbSearchParam) updateParams({ fb_search: searchTerm || null, fb_page: null });
    }, 400);
    return () => clearTimeout(timer);
  }, [searchTerm, fbSearchParam, updateParams]);

  const handleSend = () =>
    sendForm.mutate(
      { eventId },
      {
        onSuccess: ({ sent }) => {
          setConfirmSendOpen(false);
          if (sent > 0) toast.success(`Feedback form sent to ${formatNumber(sent)} ${sent === 1 ? "person" : "people"}`);
          else toast.info("No one new to send to: every checked-in attendee already has the form");
        },
        onError: (error) => {
          setConfirmSendOpen(false);
          toast.error(error.message || "Failed to send the feedback form");
        },
      }
    );

  const handleReport = () =>
    emailReport.mutate(
      { eventId },
      {
        onSuccess: ({ sent }) => {
          if (sent.length) toast.success(`Report emailed to ${sent.join(", ")}`);
          else toast.info("The report wasn't sent: there are no recipients");
        },
        onError: (error) => toast.error(error.message || "Failed to email the report"),
      }
    );

  const handleExport = () =>
    exportCsv.mutate(
      { eventId },
      {
        onSuccess: () => toast.success("Export ready"),
        onError: (error) => toast.error(error.message || "Failed to export"),
      }
    );

  const responses = summary?.responses ?? 0;
  const filtered = Boolean(fbSearchParam || fbRespondent);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Feedback</h2>
          <p className="text-sm text-muted-foreground">
            The form goes to checked-in attendees automatically at 7pm Lagos time on the event day. The report is
            emailed every Monday at 07:00 after a weekend event.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManage && (
            <Button size="sm" onClick={() => setConfirmSendOpen(true)} disabled={sendForm.isPending}>
              {sendForm.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Send feedback form
            </Button>
          )}
          {canManage && (
            <Button variant="outline" size="sm" onClick={handleReport} disabled={emailReport.isPending}>
              {emailReport.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
              Email report now
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleExport} disabled={exportCsv.isPending || responses === 0}>
            {exportCsv.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Export CSV
          </Button>
        </div>
      </div>

      <EventFeedbackInsights eventId={eventId} responses={summaryLoading ? undefined : summary?.responses ?? 0} />

      {summaryLoading ? (
        <Skeleton className="h-28 w-full rounded-2xl" />
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Figure label="Forms sent" value={formatNumber(summary?.sent)} />
          <Figure label="Responses" value={formatNumber(summary?.responses)} />
          <Figure
            label="Response rate"
            value={summary && summary.sent > 0 ? `${Math.round(summary.response_rate * 100)}%` : "—"}
          />
          <Figure label="Last sent" value={summary?.last_sent_at ? new Date(summary.last_sent_at).toLocaleDateString() : "—"} hint={summary?.last_sent_at ? new Date(summary.last_sent_at).toLocaleTimeString() : "Not sent yet"} />
        </div>
      )}

      {!summaryLoading && responses === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No responses yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {summary && summary.sent > 0
              ? `The form has gone to ${formatNumber(summary.sent)} ${summary.sent === 1 ? "person" : "people"}. Answers show here as they come in.`
              : "Once checked-in attendees get the form and answer it, their answers show here."}
          </p>
        </div>
      ) : summary ? (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {FEEDBACK_CHOICE_QUESTIONS.map((q) => (
              <Section key={q.key} title={q.title}>
                <ChoiceBars rows={summary.questions[q.key]} />
                {q.key === "attended_before" && summary.attended_before_other.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">&ldquo;Other&rdquo; answers</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
                      {summary.attended_before_other.map((text, idx) => (
                        <li key={idx}>{text}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </Section>
            ))}
          </div>

          <Section title="How each part of the day was rated" hint="Average out of 4: Excellent 4, Good 3, Fair 2, Poor 1.">
            <SectionRatings sections={summary.sections} />
          </Section>
        </>
      ) : null}

      {(responses > 0 || filtered) && (
        <div className="space-y-4">
          <div>
            <h3 className="text-base font-semibold">Responses</h3>
            <p className="text-sm text-muted-foreground">
              {formatNumber(list?.meta.total)} match these filters. Click a row to see the full answers.
            </p>
          </div>
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="min-w-0 space-y-2">
              <Label className="text-sm text-muted-foreground">Search</Label>
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Name or email"
                className="h-10 sm:h-9"
              />
            </div>
            <div className="min-w-0 space-y-2">
              <Label className="text-sm text-muted-foreground">Respondent</Label>
              <Select
                value={fbRespondent ?? "all"}
                onValueChange={(value) => updateParams({ fb_respondent: value === "all" ? null : value, fb_page: null })}
              >
                <SelectTrigger className="h-10 w-full min-w-0 sm:h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Everyone</SelectItem>
                  {FEEDBACK_RESPONDENT_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </section>

          <FeedbackResponsesTable
            rows={list?.items}
            isLoading={listLoading}
            emptyMessage={filtered ? "No responses match these filters." : "No responses yet."}
            onOpen={setOpenRow}
          />

          <Pagination
            count={list?.meta.total ?? 0}
            currentIdx={fbPage}
            limit={DEFAULT_EVENT_FEEDBACK_LIMIT}
            pageParam="fb_page"
          />
        </div>
      )}

      <ResponseDetailDialog row={openRow} onOpenChange={(open) => !open && setOpenRow(null)} />

      <ConfirmDialog
        open={confirmSendOpen}
        onOpenChange={setConfirmSendOpen}
        title="Send the feedback form?"
        description="It only goes to people who checked in at this event and haven't had the form yet. Anyone already sent it is skipped."
        confirmLabel="Send form"
        onConfirm={handleSend}
        destructive={false}
      />
    </div>
  );
}

"use client";

import { AlertTriangle, Copy } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import {
  FEEDBACK_RESPONDENT_OPTIONS,
  feedbackLabel,
  feedbackRoleLabel,
  type EventFeedbackInsights as Insights,
  type FeedbackTheme,
} from "../schemas/event-feedback.schema";
import { useEventFeedbackInsights } from "../hooks/use-event-feedback";

type Kind = "share" | "rating";

const formatNumber = (value?: number | null) => new Intl.NumberFormat("en-NG").format(value ?? 0);
const formatPct = (value: number | null) => (value == null ? "—" : `${Math.round(value * 100)}%`);
const formatMetric = (kind: Kind, value: number | null) =>
  value == null ? "—" : kind === "share" ? formatPct(value) : value.toFixed(1);
const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
};

const TURNOUT_LABELS: Record<string, string> = {
  landowner: "Landowners",
  caretaker: "Caretakers",
  attendee: "Attendees",
  unknown: "Not recorded",
};

/** The change from `base` to `current`: "+6 pts" for shares, "-0.4" for ratings. Higher is always better. */
function Change({ kind, current, base }: { kind: Kind; current: number | null; base: number | null }) {
  if (current == null || base == null) return null;
  const raw = kind === "share" ? Math.round((current - base) * 100) : Math.round((current - base) * 10) / 10;
  const text = kind === "share" ? `${raw > 0 ? "+" : ""}${raw} pts` : `${raw > 0 ? "+" : ""}${raw.toFixed(1)}`;
  return (
    <span
      className={cn(
        "ml-1.5 text-xs tabular-nums",
        raw > 0 ? "text-emerald-700" : raw < 0 ? "text-red-600" : "text-slate-500"
      )}
    >
      {text}
    </span>
  );
}

function Block({ title, note, action, children }: { title: string; note?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {note && <p className="mt-0.5 text-xs text-slate-500">{note}</p>}
        </div>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

const th = "pb-2 pr-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500";
const td = "py-2 pr-3 align-top tabular-nums";

function StandsOut({ insights }: { insights: Insights }) {
  return (
    <Block title="What stands out">
      {insights.headline.length ? (
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-800">
          {insights.headline.map((line, idx) => (
            <li key={idx}>{line}</li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing to report yet.</p>
      )}
      {insights.low_response && (
        <div className="mt-3 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>Few people answered, so these results may not speak for everyone who came.</p>
        </div>
      )}
      {insights.themes.summary && <p className="mt-3 text-sm text-muted-foreground">{insights.themes.summary}</p>}
    </Block>
  );
}

function Comparison({ comparison }: { comparison: Insights["comparison"] }) {
  if (comparison.past_count === 0 || !comparison.rows.length) {
    return (
      <Block title="Compared with past allocations">
        <p className="text-sm text-muted-foreground">This is the first allocation with feedback; nothing to compare yet.</p>
      </Block>
    );
  }
  const last = comparison.last;
  return (
    <Block title="Compared with past allocations">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr>
              <th className={th}>Measure</th>
              <th className={th}>This allocation</th>
              <th className={th}>{last ? `Last (${last.title}, ${formatDate(last.date)})` : "Last"}</th>
              <th className={th}>Average of last {formatNumber(comparison.past_count)}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {comparison.rows.map((row) => (
              <tr key={row.label}>
                <td className="py-2 pr-3 align-top text-slate-700">{row.label}</td>
                <td className={cn(td, "font-medium text-slate-900")}>{formatMetric(row.kind, row.current)}</td>
                <td className={td}>
                  {formatMetric(row.kind, row.last)}
                  <Change kind={row.kind} current={row.current} base={row.last} />
                </td>
                <td className={td}>
                  {formatMetric(row.kind, row.average)}
                  <Change kind={row.kind} current={row.current} base={row.average} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">Changes are this allocation against each column.</p>
    </Block>
  );
}

function Turnout({ rows }: { rows: Insights["turnout"] }) {
  return (
    <Block title="Turnout">
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No registrations to count.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr>
                <th className={th}>Group</th>
                <th className={th}>Invited, never registered</th>
                <th className={th}>Registered</th>
                <th className={th}>Checked in</th>
                <th className={th}>Did not come</th>
                <th className={th}>Show rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.role}>
                  <td className="py-2 pr-3 align-top text-slate-700">{TURNOUT_LABELS[row.role] ?? row.role}</td>
                  <td className={td}>
                    {row.role === "landowner" || row.role === "caretaker" ? formatNumber(row.never_registered) : "—"}
                  </td>
                  <td className={td}>{formatNumber(row.registered)}</td>
                  <td className={td}>{formatNumber(row.checked_in)}</td>
                  <td className={td}>{formatNumber(row.no_show)}</td>
                  <td className={td}>{formatPct(row.show_rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Block>
  );
}

function Pickups({ rows }: { rows: Insights["pickups"] }) {
  return (
    <Block title="Transport by pickup point" note="Red: transport rated 2.5 or lower by at least 3 people.">
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No pickup points on this event.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr>
                <th className={th}>Pickup</th>
                <th className={th}>Registered</th>
                <th className={th}>Checked in</th>
                <th className={th}>Did not come</th>
                <th className={th}>Transport rating</th>
                <th className={th}>Rated Poor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                const flagged = row.transport_average != null && row.transport_average <= 2.5 && row.transport_rated >= 3;
                return (
                  <tr key={row.name} className={cn(flagged && "bg-red-50 text-red-900")}>
                    <td className="py-2 pl-1 pr-3 align-top">{row.name}</td>
                    <td className={td}>{formatNumber(row.registered)}</td>
                    <td className={td}>{formatNumber(row.checked_in)}</td>
                    <td className={td}>{formatPct(row.no_show_rate)}</td>
                    <td className={td}>
                      {row.transport_average != null ? row.transport_average.toFixed(1) : "—"}
                      <span className="ml-1 text-xs opacity-70">({formatNumber(row.transport_rated)} rated)</span>
                    </td>
                    <td className={td}>{formatNumber(row.transport_poor)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Block>
  );
}

function Differences({ rows }: { rows: Insights["differences"] }) {
  if (!rows.length) return null;
  return (
    <Block title="Where groups differ">
      <ul className="space-y-1.5 text-sm text-slate-800">
        {rows.map((d, idx) => (
          <li key={idx}>
            <span className="text-slate-500">
              {d.split} · {d.measure}:
            </span>{" "}
            {d.a.label} <span className="font-medium tabular-nums">{formatMetric(d.kind, d.a.value)}</span> ({formatNumber(d.a.n)})
            {" vs "}
            {d.b.label} <span className="font-medium tabular-nums">{formatMetric(d.kind, d.b.value)}</span> ({formatNumber(d.b.n)})
          </li>
        ))}
      </ul>
    </Block>
  );
}

function ThemeList({ title, themes }: { title: string; themes: FeedbackTheme[] }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</p>
      {themes.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Nothing yet.</p>
      ) : (
        <ul className="mt-2 space-y-3">
          {themes.map((theme) => (
            <li key={theme.name}>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-slate-900">{theme.name}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs tabular-nums text-slate-700">
                  {formatNumber(theme.count)}
                </span>
              </div>
              {theme.quotes.slice(0, 2).map((quote, idx) => (
                <p key={idx} className="mt-1 text-sm italic text-slate-600">
                  &ldquo;{quote}&rdquo;
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Themes({ themes }: { themes: Insights["themes"] }) {
  return (
    <Block
      title="Themes"
      note={
        themes.source === "ai"
          ? "Grouped by AI; quotes checked against real answers"
          : "Grouped by keywords; some comments may be missed"
      }
    >
      <div className="grid gap-6 md:grid-cols-2">
        <ThemeList title="What they liked" themes={themes.liked} />
        <ThemeList title="What they want improved" themes={themes.improve} />
      </div>
    </Block>
  );
}

function FollowUps({ rows }: { rows: Insights["follow_ups"] }) {
  const who = (row: Insights["follow_ups"][number]) =>
    row.role ? feedbackRoleLabel(row.role) : feedbackLabel(FEEDBACK_RESPONDENT_OPTIONS, row.respondent);

  const copyList = async () => {
    const text = rows
      .map((row) => [row.name, row.email, row.phone ?? "", row.reasons.join("; ")].join(", "))
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Copied ${formatNumber(rows.length)} ${rows.length === 1 ? "person" : "people"}`);
    } catch {
      toast.error("Couldn't copy — copy it manually instead");
    }
  };

  return (
    <Block
      title={`Follow up (${formatNumber(rows.length)})`}
      action={
        rows.length > 0 ? (
          <Button variant="outline" size="sm" onClick={copyList}>
            <Copy className="h-4 w-4" />
            Copy list
          </Button>
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No one needs a call.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr>
                <th className={th}>Name</th>
                <th className={th}>Contact</th>
                <th className={th}>Why</th>
                <th className={th}>What they said</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, idx) => (
                <tr key={`${row.email}-${idx}`}>
                  <td className="py-2 pr-3 align-top">
                    <span className="block font-medium text-slate-900">{row.name}</span>
                    <span className="block text-xs text-slate-500">{who(row)}</span>
                  </td>
                  <td className="py-2 pr-3 align-top">
                    <span className="block break-all">{row.email}</span>
                    <span className="block text-slate-500">{row.phone || "—"}</span>
                  </td>
                  <td className="py-2 pr-3 align-top">
                    {row.reasons.map((reason, i) => (
                      <span key={i} className="block">
                        {reason}
                      </span>
                    ))}
                  </td>
                  <td className="py-2 pr-3 align-top whitespace-pre-wrap text-slate-700">
                    {row.comment || <span className="text-muted-foreground">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Block>
  );
}

/**
 * The findings at the top of the Feedback tab. With no responses only the headline shows: it
 * already says there is nothing to analyse.
 */
export function EventFeedbackInsights({ eventId, responses }: { eventId: string; responses: number | undefined }) {
  const { data: insights, isLoading } = useEventFeedbackInsights(eventId);

  // `responses` is undefined while the summary loads.
  if (isLoading || responses === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  }
  if (!insights) return null;
  if (responses === 0) return <StandsOut insights={insights} />;

  return (
    <div className="space-y-4">
      <StandsOut insights={insights} />
      <Comparison comparison={insights.comparison} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Turnout rows={insights.turnout} />
        <Pickups rows={insights.pickups} />
      </div>
      <Differences rows={insights.differences} />
      <Themes themes={insights.themes} />
      <FollowUps rows={insights.follow_ups} />
    </div>
  );
}

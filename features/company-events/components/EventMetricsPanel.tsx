"use client";

import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

import { useRemindUnregistered } from "../hooks/use-attendee-actions";
import { useEventAnalytics } from "../hooks/use-event-analytics";
import type { EventAnalytics } from "../schemas/company-event.schema";

const formatNumber = (value?: number | null) => new Intl.NumberFormat("en-NG").format(value ?? 0);
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

const BLUE = "#2a78d6";
const AMBER = "#f59e0b";
const SLATE = "#94a3b8";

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

function Swatch({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} />;
}

/** One horizontal bar split into parts, with a 2px gap between them. */
function StackedBar({ parts, total }: { parts: { key: string; value: number; color: string; label: string }[]; total: number }) {
  return (
    <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100">
      {parts
        .filter((p) => p.value > 0)
        .map((p) => (
          <div
            key={p.key}
            title={`${p.label}: ${formatNumber(p.value)}`}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${(p.value / Math.max(total, 1)) * 100}%`, background: p.color }}
          />
        ))}
    </div>
  );
}

const BAND_LABELS: Record<string, string> = {
  paid: "Fully paid",
  "75_99": "75–99% paid",
  "50_74": "50–74% paid",
  under_50: "Under 50% paid",
  none: "Not started",
};

interface EventMetricsPanelProps {
  eventId: string;
  /** Reminders go out only while the event is published. */
  eventStatus: string;
  availableSize: number | null;
  reservedSize: number;
  sizeUnit: string | null;
  /** `meta.total` from the eligible-clients query: paid-up buyers not yet invited. */
  eligibleRemainingCount: number;
}

/**
 * The land questions for an allocation day: how much land was budgeted, invited and registered;
 * the same by plot size; how far the dev levy is paid; who rides which bus; who has been confirmed;
 * and who is sending a representative. Every figure counts the whole event.
 */
export function EventMetricsPanel({
  eventId,
  eventStatus,
  availableSize,
  reservedSize,
  sizeUnit,
  eligibleRemainingCount,
}: EventMetricsPanelProps) {
  const { data: analytics, isLoading } = useEventAnalytics(eventId);
  const remind = useRemindUnregistered();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const unit = sizeUnit || "sqm";

  if (isLoading) return <Skeleton className="h-64 w-full rounded-2xl" />;
  if (!analytics) return null;

  const s = analytics.summary;
  const waiting = analytics.land?.not_registered.count ?? s?.invited_not_registered ?? 0;

  const sendReminders = () =>
    remind.mutate(
      { eventId },
      {
        onSuccess: (r) => {
          setConfirmOpen(false);
          const parts = [`${formatNumber(r.sent)} reminded`];
          if (r.skipped_recent) parts.push(`${formatNumber(r.skipped_recent)} skipped (reminded in the last 24 hours)`);
          if (r.failed) parts.push(`${formatNumber(r.failed)} could not be sent`);
          toast.success(parts.join(" · "));
        },
        onError: (error) => toast.error(error.message || "Failed to send reminders"),
      }
    );

  return (
    <div className="space-y-6">
      <RegistrationsSection analytics={analytics} />
      <LandSection
        analytics={analytics}
        unit={unit}
        availableSize={availableSize}
        reservedSize={reservedSize}
        eligibleRemainingCount={eligibleRemainingCount}
        remindButton={
          <Button
            size="sm"
            onClick={() => setConfirmOpen(true)}
            disabled={waiting === 0 || eventStatus !== "published" || remind.isPending}
          >
            {remind.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Remind all who haven&apos;t registered ({formatNumber(waiting)})
          </Button>
        }
      />
      <BySizeSection analytics={analytics} unit={unit} />
      <DevLevySection analytics={analytics} unit={unit} />
      <BusesSection analytics={analytics} unit={unit} />
      <StepsSection analytics={analytics} unit={unit} />
      <RepresentativesSection analytics={analytics} unit={unit} />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Remind ${formatNumber(waiting)} ${waiting === 1 ? "buyer" : "buyers"}?`}
        description="Each invited buyer who hasn't registered gets the invitation email again, with a fresh form link. Anyone reminded in the last 24 hours is skipped."
        confirmLabel="Send reminders"
        onConfirm={sendReminders}
        destructive={false}
      />
    </div>
  );
}

function LandSection({
  analytics,
  unit,
  availableSize,
  reservedSize,
  eligibleRemainingCount,
  remindButton,
}: {
  analytics: EventAnalytics;
  unit: string;
  availableSize: number | null;
  reservedSize: number;
  eligibleRemainingCount: number;
  remindButton: React.ReactNode;
}) {
  const land = analytics.land;
  if (!land) {
    return (
      <Section title="Land">
        <p className="text-sm text-slate-700">
          {formatNumber(reservedSize)} {unit} reserved{availableSize != null ? ` of ${formatNumber(availableSize)} ${unit}` : ""}
        </p>
      </Section>
    );
  }
  const budget = land.budget ?? land.invited.size;
  const parts = [
    { key: "registered", value: land.registered.size, color: BLUE, label: "Registered" },
    { key: "waiting", value: land.not_registered.size, color: AMBER, label: "Not registered" },
    { key: "ended", value: land.ended.size, color: SLATE, label: "Ended here" },
    { key: "free", value: land.not_invited ?? 0, color: "#e2e8f0", label: "Not invited" },
  ];

  return (
    <Section title="Land" hint={`Sizes in ${unit}. Invited counts everyone still holding a place on this event.`}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure label="Budgeted" value={land.budget != null ? formatNumber(land.budget) : "—"} hint={land.budget != null ? unit : "No capacity set"} />
        <Figure
          label="Invited"
          value={formatNumber(land.invited.size)}
          hint={`${formatNumber(land.invited.count)} buyers${land.budget ? ` · ${pct(land.invited.size, land.budget)}% of budget` : ""}`}
        />
        <Figure
          label="Registered"
          value={formatNumber(land.registered.size)}
          hint={`${formatNumber(land.registered.count)} buyers · ${pct(land.registered.size, land.invited.size)}% of invited`}
        />
        <Figure
          label="Not registered"
          value={formatNumber(land.not_registered.size)}
          hint={`${formatNumber(land.not_registered.count)} buyers still holding land`}
        />
      </div>

      <div className="mt-5 space-y-2">
        <StackedBar parts={parts} total={budget} />
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          {parts
            .filter((p) => p.value > 0)
            .map((p) => (
              <span key={p.key} className="flex items-center gap-1.5">
                <Swatch color={p.color} />
                {p.label} {formatNumber(p.value)}
              </span>
            ))}
        </div>
      </div>

      {(land.moved_to_next.count > 0 || land.ended.count > 0) && (
        <p className="mt-3 text-sm text-slate-600">
          {land.moved_to_next.count > 0 &&
            `${formatNumber(land.moved_to_next.count)} moved to the next allocation (${formatNumber(land.moved_to_next.size)} ${unit} freed). `}
          {land.ended.count > 0 &&
            `${formatNumber(land.ended.count)} ended here (${formatNumber(land.ended.size)} ${unit} kept for them).`}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className="text-sm text-slate-600">
          {formatNumber(eligibleRemainingCount)} more paid-up {eligibleRemainingCount === 1 ? "buyer" : "buyers"} could still be invited.
        </p>
        {remindButton}
      </div>
    </Section>
  );
}

function BySizeSection({ analytics, unit }: { analytics: EventAnalytics; unit: string }) {
  const rows = analytics.by_size ?? [];
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => r.invited), 1);
  const showEnded = rows.some((r) => r.ended > 0);
  return (
    <Section title="By plot size" hint="How many of each plot size we invited, and how many registered.">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="pb-2 font-medium">Plot</th>
              <th className="pb-2 font-medium">Invited</th>
              <th className="w-[30%] pb-2 font-medium" aria-label="Chart" />
              <th className="pb-2 text-right font-medium">Registered</th>
              <th className="pb-2 text-right font-medium">Not registered</th>
              {showEnded && <th className="pb-2 text-right font-medium">Ended</th>}
              <th className="pb-2 text-right font-medium">Dev levy paid</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.size}>
                <td className="py-2.5 font-medium text-slate-900">
                  {formatNumber(r.size)} {unit}
                </td>
                <td className="py-2.5 tabular-nums text-slate-700">
                  {formatNumber(r.invited)} <span className="text-xs text-slate-500">· {formatNumber(r.invited_size)} {unit}</span>
                </td>
                <td className="py-2.5 pr-4">
                  <div style={{ width: `${(r.invited / max) * 100}%` }}>
                    <StackedBar
                      total={r.invited}
                      parts={[
                        { key: "reg", value: r.registered, color: BLUE, label: "Registered" },
                        { key: "wait", value: r.not_registered, color: AMBER, label: "Not registered" },
                        { key: "end", value: r.ended, color: SLATE, label: "Ended" },
                      ]}
                    />
                  </div>
                </td>
                <td className="py-2.5 text-right tabular-nums text-slate-900">{formatNumber(r.registered)}</td>
                <td className="py-2.5 text-right tabular-nums text-slate-700">{formatNumber(r.not_registered)}</td>
                {showEnded && <td className="py-2.5 text-right tabular-nums text-slate-700">{formatNumber(r.ended)}</td>}
                <td className="py-2.5 text-right tabular-nums text-slate-700">
                  {formatNumber(r.dev_levy_paid)} <span className="text-xs text-slate-500">of {formatNumber(r.invited)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        <span className="flex items-center gap-1.5"><Swatch color={BLUE} />Registered</span>
        <span className="flex items-center gap-1.5"><Swatch color={AMBER} />Not registered</span>
        {showEnded && <span className="flex items-center gap-1.5"><Swatch color={SLATE} />Ended here</span>}
      </div>
    </Section>
  );
}

function DevLevySection({ analytics, unit }: { analytics: EventAnalytics; unit: string }) {
  const levy = analytics.dev_levy;
  if (!levy || !levy.bands.length) return null;
  const total = levy.bands.reduce((t, b) => t + b.buyers, 0);
  return (
    <Section
      title="Development levy"
      hint={
        levy.partial_avg_pct != null
          ? `Buyers who have started but not finished have paid ${levy.partial_avg_pct}% on average.`
          : "How far each invited buyer has paid their development levy."
      }
    >
      <ul className="divide-y divide-slate-100">
        {levy.bands.map((b) => (
          <li key={b.band} className="grid grid-cols-[9rem_1fr_auto] items-center gap-4 py-2.5 text-sm">
            <span className="text-slate-700">{BAND_LABELS[b.band] ?? b.band}</span>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full" style={{ width: `${pct(b.buyers, total)}%`, background: BLUE }} />
            </div>
            <span className="text-right tabular-nums">
              <span className="font-semibold text-slate-900">{formatNumber(b.buyers)}</span>
              <span className="text-xs text-slate-500">
                {" "}· {formatNumber(b.registered)} registered · {formatNumber(b.size)} {unit}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function BusesSection({ analytics, unit }: { analytics: EventAnalytics; unit: string }) {
  const s = analytics.summary;
  const buses = analytics.buses ?? [];
  return (
    <Section title="Buses" hint="Registered buyers and the visitors coming with them, by pickup point.">
      <div className="mb-4">
        <Figure
          label="Expected on the day"
          value={formatNumber(s?.expected)}
          hint={`${formatNumber(s?.invited_registered)} registered buyers + ${formatNumber(s?.visitors)} visitors`}
        />
      </div>
      {buses.length === 0 ? (
        <p className="text-sm text-slate-500">This event has no pickup points.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="pb-2 font-medium">Pickup point</th>
                <th className="pb-2 text-right font-medium">Buyers</th>
                <th className="pb-2 text-right font-medium">Their land</th>
                <th className="pb-2 text-right font-medium">Visitors</th>
                <th className="pb-2 text-right font-medium">On the bus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...buses]
                .sort((a, b) => b.total - a.total)
                .map((b) => {
                  const over = b.seat_limit != null && b.total > b.seat_limit;
                  return (
                    <tr key={b.id}>
                      <td className="py-2.5 text-slate-900">{b.name}</td>
                      <td className="py-2.5 text-right tabular-nums">{formatNumber(b.buyers)}</td>
                      <td className="py-2.5 text-right tabular-nums text-slate-600">
                        {formatNumber(b.buyers_size)} {unit}
                      </td>
                      <td className="py-2.5 text-right tabular-nums">{formatNumber(b.visitors)}</td>
                      <td className={`py-2.5 text-right font-semibold tabular-nums ${over ? "text-amber-600" : "text-slate-900"}`}>
                        {formatNumber(b.total)}
                        {b.seat_limit != null && <span className="font-normal text-slate-500"> / {formatNumber(b.seat_limit)} seats</span>}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

/**
 * The registration story in one place, in order: how many we invited, how many registered in
 * total, how many of those came from the invitations and how many through the public link, then
 * who the public registrants are (caretaker first, then Associate Pro, then guest).
 */
function RegistrationsSection({ analytics }: { analytics: EventAnalytics }) {
  const land = analytics.land;
  const v = analytics.visitors;
  const publicCount = v?.total ?? analytics.summary?.visitors ?? 0;
  const movedOn = land?.moved_to_next.count ?? 0;
  const invited = land ? land.invited.count + movedOn : null;
  const fromInvite = land?.registered.count ?? null;
  const totalRegistered = (fromInvite ?? 0) + publicCount;
  const caretakers = analytics.summary?.caretakers;

  const groups = v
    ? [
        { key: "caretaker", label: "Caretakers", value: v.caretakers.count, color: BLUE, hint: "Realtor of a buyer getting land here" },
        { key: "pro", label: "Associate Pro", value: v.associate_pro, color: "#7c5cd6", hint: "Chose Associate Pro on the form" },
        { key: "guest", label: "Guests", value: v.guests, color: SLATE, hint: "Everyone else" },
      ]
    : [];

  return (
    <Section title="Registrations" hint="Who we invited, who registered, and who came through the public link.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure
          label="1. Invited"
          value={invited != null ? formatNumber(invited) : "—"}
          hint={
            invited == null
              ? "No invitations"
              : `Invitations, one per plot${movedOn ? ` · ${formatNumber(movedOn)} since moved to the next allocation` : ""}`
          }
        />
        <Figure label="2. Total registered" value={formatNumber(totalRegistered)} hint="From the invitations and the public link" />
        <Figure
          label="3. From the invitations"
          value={fromInvite != null ? formatNumber(fromInvite) : "—"}
          hint={
            fromInvite != null && invited
              ? `${pct(fromInvite, invited)}% of invited · ${pct(fromInvite, totalRegistered)}% of registered · getting land`
              : "Getting land"
          }
        />
        <Figure
          label="4. Public"
          value={formatNumber(publicCount)}
          hint={`${pct(publicCount, totalRegistered)}% of registered · caretakers and the public link, not getting land`}
        />
      </div>

      {caretakers && caretakers.invited > 0 && (
        <div className="mt-6 border-t border-slate-100 pt-4">
          <h4 className="text-sm font-semibold text-slate-900">Caretaker invitations</h4>
          <p className="mt-0.5 text-xs text-slate-500">
            Each buyer&apos;s referrer gets one personal link to come along. Registered caretakers are also counted in Public.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Figure label="Invited" value={formatNumber(caretakers.invited)} hint="Personal caretaker links sent" />
            <Figure
              label="Registered"
              value={formatNumber(caretakers.registered)}
              hint={`${pct(caretakers.registered, caretakers.invited)}% of invited caretakers`}
            />
            <Figure
              label="Not registered"
              value={formatNumber(caretakers.not_registered)}
              hint={`${pct(caretakers.not_registered, caretakers.invited)}% · no reminders are sent to caretakers`}
            />
            <Figure
              label="Checked in"
              value={formatNumber(caretakers.checked_in)}
              hint={`${pct(caretakers.checked_in, caretakers.registered)}% of registered caretakers`}
            />
          </div>
        </div>
      )}

      {v && (
        <div className="mt-6 border-t border-slate-100 pt-4">
          <h4 className="text-sm font-semibold text-slate-900">5. Public, broken down</h4>
          <p className="mt-0.5 text-xs text-slate-500">
            Each person counts once, in this order: a caretaker (the realtor of a buyer getting land) first, even if
            they are also an Associate Pro; then Associate Pro; then guest.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {groups.map((g) => (
              <Figure key={g.key} label={g.label} value={formatNumber(g.value)} hint={`${pct(g.value, publicCount)}% of public · ${g.hint}`} />
            ))}
          </div>
          <div className="mt-4 space-y-2">
            <StackedBar total={publicCount} parts={groups.map((g) => ({ key: g.key, value: g.value, color: g.color, label: g.label }))} />
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
              {groups.map((g) => (
                <span key={g.key} className="flex items-center gap-1.5">
                  <Swatch color={g.color} />
                  {g.label} {formatNumber(g.value)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
      {v && v.caretakers.items.length > 0 && (
        <div className="mt-5 overflow-x-auto border-t border-slate-100 pt-4">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="pb-2 font-medium">Caretaker</th>
                <th className="pb-2 text-right font-medium">Their invited buyers</th>
                <th className="pb-2 text-right font-medium">Of those, registered</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {v.caretakers.items.map((a, i) => (
                <tr key={`${a.email ?? a.name}-${i}`}>
                  <td className="py-2.5">
                    <span className="block text-slate-900">{a.name || "—"}</span>
                    {a.email && <span className="block text-xs text-slate-500">{a.email}</span>}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-slate-900">{formatNumber(a.buyers)}</td>
                  <td className="py-2.5 text-right tabular-nums text-slate-700">{formatNumber(a.buyers_registered)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {v.caretakers.count > v.caretakers.items.length && (
            <p className="mt-2 text-xs text-slate-500">
              Showing {formatNumber(v.caretakers.items.length)} of {formatNumber(v.caretakers.count)}.
            </p>
          )}
        </div>
      )}
    </Section>
  );
}

function StepsSection({ analytics, unit }: { analytics: EventAnalytics; unit: string }) {
  const steps = analytics.steps;
  const s = analytics.summary;
  if (!steps) return null;
  const list = [
    { label: "Invited", v: steps.invited },
    { label: "Registered", v: steps.registered },
    { label: "Checked in", v: steps.checked_in },
    { label: "Confirmed for allocation", v: steps.confirmed },
  ];
  return (
    <Section title="Who is confirmed for allocation" hint="Each step counts buyers who reached it, with the land they hold.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {list.map((step, i) => (
          <Figure
            key={step.label}
            label={step.label}
            value={formatNumber(step.v.count)}
            hint={`${formatNumber(step.v.size)} ${unit}${i > 0 ? ` · ${pct(step.v.count, list[i - 1].v.count)}% of previous` : ""}`}
          />
        ))}
      </div>
      <p className="mt-3 text-sm text-slate-600">
        {s?.no_show == null
          ? "No-shows are counted after the event."
          : `${formatNumber(s.no_show)} registered but never checked in.`}
      </p>
    </Section>
  );
}

function RepresentativesSection({ analytics, unit }: { analytics: EventAnalytics; unit: string }) {
  const reps = analytics.representatives;
  if (!reps) return null;
  return (
    <Section title="Representatives" hint="Registered buyers sending someone in their place.">
      {reps.count === 0 ? (
        <p className="text-sm text-slate-500">No buyer has named a representative.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="pb-2 font-medium">Buyer</th>
                <th className="pb-2 font-medium">Representative</th>
                <th className="pb-2 font-medium">Pickup</th>
                <th className="pb-2 text-right font-medium">Plot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reps.items.map((r, i) => (
                <tr key={`${r.buyer}-${i}`}>
                  <td className="py-2.5 text-slate-900">{r.buyer}</td>
                  <td className="py-2.5">
                    <span className="block text-slate-900">{r.representative}</span>
                    {r.email && <span className="block text-xs text-slate-500">{r.email}</span>}
                  </td>
                  <td className="py-2.5 text-slate-700">{r.pickup ?? "—"}</td>
                  <td className="py-2.5 text-right tabular-nums text-slate-700">
                    {formatNumber(r.size)} {unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {reps.count > reps.items.length && (
            <p className="mt-2 text-xs text-slate-500">Showing {formatNumber(reps.items.length)} of {formatNumber(reps.count)}.</p>
          )}
        </div>
      )}
    </Section>
  );
}

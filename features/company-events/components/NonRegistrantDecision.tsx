"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { useNonRegistrantDecision } from "../hooks/use-non-registrant-decision";
import type { CompanyEvent, NonRegistrantOutcome } from "../schemas/company-event.schema";

const formatNumber = (value?: number | null) => new Intl.NumberFormat("en-NG").format(value ?? 0);

/** Today's date in Lagos as YYYY-MM-DD. */
function lagosToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(now);
}

/**
 * Registration is over once the event is closed, registration is paused, or the event day has
 * come (Lagos). Matches the server's rule; only then can buyers who didn't register be decided on.
 */
export function registrationIsOver(event: Pick<CompanyEvent, "status" | "registration_paused" | "date">): boolean {
  if (event.status === "closed" || event.registration_paused) return true;
  return lagosToday() >= String(event.date).slice(0, 10);
}

/** Who a decision applies to: rows picked by hand, or everyone still waiting (optionally one plot size). */
export type DecisionTarget =
  | { kind: "selected"; allocationIds: string[]; count: number; size: number }
  | { kind: "all"; count: number; size: number; plotSize?: number };

const COPY: Record<NonRegistrantOutcome, { verb: string; title: string; effect: string; button: string }> = {
  moved_to_next: {
    verb: "Move",
    title: "Move to the next allocation",
    effect:
      "Their place here is cancelled and their land is freed on this event. They show up again as eligible, so they can be invited to the next allocation. No email is sent.",
    button: "Move",
  },
  ended: {
    verb: "End",
    title: "End their allocation here",
    effect:
      "Their land stays prepared for them on this event and they won't be offered another allocation. Their form link stops working and no reminders go out. No email is sent.",
    button: "End allocation",
  },
};

interface DecisionDialogProps {
  eventId: string;
  outcome: NonRegistrantOutcome | null;
  target: DecisionTarget | null;
  sizeUnit: string;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}

/** Confirms a move or end. Acting on everyone waiting asks the admin to type the count first. */
export function NonRegistrantDecisionDialog({ eventId, outcome, target, sizeUnit, onOpenChange, onDone }: DecisionDialogProps) {
  const decide = useNonRegistrantDecision();
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const open = Boolean(outcome && target);

  const close = (next: boolean) => {
    if (!next) {
      setReason("");
      setTyped("");
    }
    onOpenChange(next);
  };

  if (!outcome || !target) return null;
  const copy = COPY[outcome];
  const people = `${formatNumber(target.count)} ${target.count === 1 ? "buyer" : "buyers"}`;
  const scope =
    target.kind === "all"
      ? target.plotSize != null
        ? `everyone with a ${formatNumber(target.plotSize)} ${sizeUnit} plot who didn't register`
        : "everyone who didn't register"
      : "the buyers you selected";
  const needsCount = target.kind === "all";
  const countOk = !needsCount || Number(typed.replace(/\D/g, "")) === target.count;

  const submit = () =>
    decide.mutate(
      {
        eventId,
        outcome,
        reason,
        ...(target.kind === "selected"
          ? { allocationIds: target.allocationIds }
          : { size: target.plotSize, confirmCount: target.count }),
      },
      {
        onSuccess: (r) => {
          const done = outcome === "moved_to_next" ? "moved to the next allocation" : "ended here";
          const parts = [`${formatNumber(r.applied)} ${done}`];
          if (r.size_freed) parts.push(`${formatNumber(r.size_freed)} ${sizeUnit} freed`);
          if (r.skipped) parts.push(`${formatNumber(r.skipped)} skipped (registered or already decided)`);
          toast.success(parts.join(" · "));
          close(false);
          onDone?.();
        },
        onError: (error) => toast.error(error.message || "Couldn't save the decision"),
      }
    );

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {copy.title}: {people}
          </DialogTitle>
          <DialogDescription>
            Applies to {scope}: {people}, {formatNumber(target.size)} {sizeUnit}.
          </DialogDescription>
        </DialogHeader>

        <p className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 text-sm text-slate-700">{copy.effect}</p>

        <div className="space-y-2">
          <Label htmlFor="decision-reason" className="text-sm text-muted-foreground">
            Reason (optional, kept in the history)
          </Label>
          <Textarea
            id="decision-reason"
            rows={2}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={outcome === "ended" ? "e.g. Land was prepared; no further allocation" : "e.g. Didn't register before the deadline"}
          />
        </div>

        {needsCount && (
          <div className="space-y-2">
            <Label htmlFor="decision-count" className="text-sm text-muted-foreground">
              Type <span className="font-semibold text-slate-900">{target.count}</span> to confirm
            </Label>
            <Input id="decision-count" inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)} disabled={decide.isPending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!countOk || decide.isPending}>
            {decide.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {copy.button} {people}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface BannerProps {
  waiting: { count: number; size: number };
  bySize: { size: number; not_registered: number; not_registered_size: number }[];
  sizeUnit: string;
  /** The plot size the table is narrowed to, if any. */
  activeSize: number | null;
  onSizeChange: (size: number | null) => void;
  onDecideAll: (outcome: NonRegistrantOutcome, plotSize?: number) => void;
}

/**
 * Shown once registration is over and invited buyers who never registered are still holding land.
 * Each one needs a decision: move them to the next allocation, or end it here.
 */
export function NonRegistrantBanner({ waiting, bySize, sizeUnit, activeSize, onSizeChange, onDecideAll }: BannerProps) {
  if (waiting.count === 0) return null;
  const tiles = bySize.filter((s) => s.not_registered > 0);
  const scoped = activeSize != null ? tiles.find((t) => t.size === activeSize) : null;
  const label = scoped
    ? `${formatNumber(scoped.not_registered)} with ${formatNumber(scoped.size)} ${sizeUnit}`
    : formatNumber(waiting.count);

  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h3 className="text-sm font-semibold text-slate-900">
            {formatNumber(waiting.count)} invited {waiting.count === 1 ? "buyer" : "buyers"} didn&apos;t register
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Registration is over. They still hold {formatNumber(waiting.size)} {sizeUnit} here and can&apos;t be invited
            anywhere else until you decide: move them to the next allocation, or end it here.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => onDecideAll("ended", scoped?.size)}>
            End all ({label})
          </Button>
          <Button size="sm" onClick={() => onDecideAll("moved_to_next", scoped?.size)}>
            Move all ({label})
          </Button>
        </div>
      </div>

      {tiles.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-2">
          <SizeTile
            active={activeSize == null}
            title="All sizes"
            count={waiting.count}
            size={waiting.size}
            unit={sizeUnit}
            onClick={() => onSizeChange(null)}
          />
          {tiles.map((t) => (
            <SizeTile
              key={t.size}
              active={activeSize === t.size}
              title={`${formatNumber(t.size)} ${sizeUnit}`}
              count={t.not_registered}
              size={t.not_registered_size}
              unit={sizeUnit}
              onClick={() => onSizeChange(activeSize === t.size ? null : t.size)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function SizeTile({
  active,
  title,
  count,
  size,
  unit,
  onClick,
}: {
  active: boolean;
  title: string;
  count: number;
  size: number;
  unit: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-w-28 rounded-xl border px-3 py-2 text-left transition-colors ${
        active ? "border-neutral-900 bg-white" : "border-slate-200/80 bg-white/70 hover:bg-white"
      }`}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</p>
      <p className="text-lg font-semibold tabular-nums text-slate-900">{formatNumber(count)}</p>
      <p className="text-xs text-slate-500">
        {formatNumber(size)} {unit}
      </p>
    </button>
  );
}

interface SelectionBarProps {
  count: number;
  size: number;
  sizeUnit: string;
  /** Everyone who matches beyond this page, offered once the whole page is ticked. */
  allMatching?: { count: number; size: number } | null;
  onSelectAllMatching?: () => void;
  allMatchingSelected?: boolean;
  onMove: () => void;
  onEnd: () => void;
  onClear: () => void;
}

/** Sits above the table while rows are ticked. */
export function DecisionSelectionBar({
  count,
  size,
  sizeUnit,
  allMatching,
  onSelectAllMatching,
  allMatchingSelected,
  onMove,
  onEnd,
  onClear,
}: SelectionBarProps) {
  if (count === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
      <div className="text-sm text-slate-700">
        <span className="font-semibold text-slate-900">{formatNumber(count)} selected</span> · {formatNumber(size)} {sizeUnit}
        {allMatching && !allMatchingSelected && allMatching.count > count && (
          <button type="button" className="ml-2 font-medium text-[#2a78d6] hover:underline" onClick={onSelectAllMatching}>
            Select all {formatNumber(allMatching.count)} who didn&apos;t register
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" onClick={onClear}>
          Clear
        </Button>
        <Button size="sm" variant="outline" onClick={onEnd}>
          End here
        </Button>
        <Button size="sm" onClick={onMove}>
          Move to next allocation
        </Button>
      </div>
    </div>
  );
}

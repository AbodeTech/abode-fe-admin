"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

import type { Layout, LayoutVisibility } from "../../schemas/estate-layout.schema";
import { useDiscardLayoutDraft, usePublishLayout } from "../../hooks/use-estate-layouts";
import { VISIBILITY_LABELS, blockingChecks, layoutErrorMessage } from "../../lib/layout-plan";

const VISIBILITY_HINTS: Record<LayoutVisibility, string> = {
  counts: "Customers see the plan's outlines and how many plots are left per size, not which ones.",
  plots: "Customers also see which plots are free and which are taken. Owners' names are never shown.",
};

/**
 * Step 4 · Publish (boards C1, E5). Blocking checks are listed with a link back
 * to Match plots; "Publish anyway" is the contract's `publish_anyway` and is
 * only offered while something blocks. Publishing asks once more.
 */
export function PublishStep({
  assetId,
  layout,
  publishedVersion,
  canManage,
  onReviewPlots,
  onReviewBeacons,
}: {
  assetId: string;
  layout: Layout;
  /** The version customers see now, if any. */
  publishedVersion: number | null;
  canManage: boolean;
  onReviewPlots: () => void;
  onReviewBeacons: () => void;
}) {
  const router = useRouter();
  const [visibility, setVisibility] = useState<LayoutVisibility>(layout.visibility ?? "counts");
  const [publishAnyway, setPublishAnyway] = useState(false);
  const [confirm, setConfirm] = useState<"publish" | "discard" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const publish = usePublishLayout(assetId);
  const discard = useDiscardLayoutDraft(assetId);

  const blocked = blockingChecks(layout);
  const warnings = layout.checks.filter((c) => c.status === "warning");
  const noScale = layout.beacons.length < 3 || layout.scale == null;
  const mustTick = blocked.length > 0 || noScale;
  const canPublish = canManage && (!mustTick || publishAnyway);

  const doPublish = () => {
    setError(null);
    publish.mutate(
      { layoutId: layout._id, visibility, ...(publishAnyway ? { publish_anyway: true } : {}) },
      {
        onSuccess: (live) => {
          setConfirm(null);
          toast.success(`Layout plan version ${live.version} is live`);
          router.push(`/assets/${assetId}/blocks`);
        },
        onError: (err) => {
          setConfirm(null);
          setError(layoutErrorMessage(err));
        },
      }
    );
  };

  const doDiscard = () =>
    discard.mutate(layout._id, {
      onSuccess: () => {
        toast.success("Draft discarded");
        router.push(`/assets/${assetId}/blocks`);
      },
      onError: (err) => {
        setConfirm(null);
        setError(layoutErrorMessage(err));
      },
    });

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section className="space-y-5 rounded-lg border p-4">
        <div>
          <h2 className="text-sm font-semibold">Publish version {layout.version}</h2>
          <p className="text-xs text-muted-foreground">Customers with an allocated plot see it on their estate map.</p>
        </div>

        {mustTick ? (
          <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm">
            <p className="font-semibold text-rose-800">Can&apos;t publish yet</p>
            <p className="mb-2 text-xs text-rose-700">Fix these first, or publish anyway.</p>
            <ul className="space-y-1.5 text-xs">
              {blocked.map((c) => (
                <li key={c.key} className="flex items-start gap-2 text-rose-800">
                  <X className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="flex-1">{c.summary}</span>
                  <button type="button" className="font-medium underline underline-offset-2" onClick={c.key === "beacons" ? onReviewBeacons : onReviewPlots}>
                    Review
                  </button>
                </li>
              ))}
              {noScale && !blocked.some((c) => c.key === "beacons") ? (
                <li className="flex items-start gap-2 text-rose-800">
                  <X className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="flex-1">No beacons yet: plot areas and directions can&apos;t be worked out.</span>
                  <button type="button" className="font-medium underline underline-offset-2" onClick={onReviewBeacons}>
                    Add beacons
                  </button>
                </li>
              ) : null}
              {warnings.map((c) => (
                <li key={c.key} className="flex items-start gap-2 text-amber-800">
                  <span className="mt-0.5 w-3.5 shrink-0 text-center font-bold">!</span>
                  <span className="flex-1">
                    {c.summary} · warning only
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ul className="space-y-1.5 text-sm">
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 text-emerald-600" aria-hidden />
              Every blocking check passes
            </li>
            {warnings.map((c) => (
              <li key={c.key} className="flex items-start gap-2 text-amber-800">
                <span className="w-4 text-center font-bold">!</span>
                {c.summary}
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-2">
          <Label className="text-sm font-semibold">What customers see</Label>
          <RadioGroup
            value={visibility}
            onValueChange={(v) => setVisibility(v as LayoutVisibility)}
            className="gap-2"
            disabled={!canManage}
          >
            {(["counts", "plots"] as const).map((v) => (
              <Label
                key={v}
                className={cn("flex cursor-pointer items-start gap-3 rounded-md border p-3 font-normal", visibility === v && "border-foreground")}
              >
                <RadioGroupItem value={v} className="mt-0.5" />
                <span>
                  <span className="block text-sm font-medium">
                    {VISIBILITY_LABELS[v]}
                    {v === "counts" ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(default)</span> : null}
                  </span>
                  <span className="block text-xs text-muted-foreground">{VISIBILITY_HINTS[v]}</span>
                </span>
              </Label>
            ))}
          </RadioGroup>
        </div>

        {mustTick && canManage ? (
          <Label className="flex items-start gap-2.5 rounded-md border border-dashed p-3 font-normal">
            <Checkbox checked={publishAnyway} onCheckedChange={(v) => setPublishAnyway(v === true)} className="mt-0.5" />
            <span className="text-sm">
              Publish anyway
              <span className="block text-xs text-muted-foreground">
                Customers whose plot isn&apos;t on the plan won&apos;t see it on their map.
                {noScale ? " Without beacons, plot sizes and directions aren't shown." : ""}
              </span>
            </span>
          </Label>
        ) : null}

        {error ? (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
            {error}
          </p>
        ) : null}

        {canManage ? (
          <div className="flex flex-wrap justify-between gap-2 border-t pt-4">
            <Button variant="ghost" className="text-rose-600 hover:text-rose-700" onClick={() => setConfirm("discard")}>
              Discard draft
            </Button>
            <Button disabled={!canPublish || publish.isPending} onClick={() => setConfirm("publish")}>
              Publish to customers
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Staff who manage assets can publish.</p>
        )}
      </section>

      <aside className="h-fit space-y-2 rounded-lg border p-4 text-xs text-muted-foreground">
        <p className="text-sm font-semibold text-foreground">Once published</p>
        <p>Customers with an allocated plot on the plan see it on their estate map, with directions.</p>
        <p>A plot that isn&apos;t on the plan is flagged “Not on plan” in Plot inventory.</p>
        <p>
          A new upload becomes version {layout.version + 1}; customers keep version {layout.version} until it&apos;s
          published.
        </p>
        {publishedVersion ? <p>Version {publishedVersion}, live now, is archived.</p> : null}
      </aside>

      <AlertDialog open={confirm === "publish"} onOpenChange={(o) => !o && !publish.isPending && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish layout plan version {layout.version}?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <ul className="space-y-1">
                  {layout.checks.map((c) => (
                    <li key={c.key} className="flex items-start gap-2">
                      {c.status === "ok" ? (
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
                      ) : c.status === "warning" ? (
                        <span className="w-4 shrink-0 text-center font-bold text-amber-600">!</span>
                      ) : (
                        <X className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden />
                      )}
                      <span>
                        {c.title}
                        {c.status === "blocking" ? " · published anyway" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
                <p>
                  Customers with an allocated plot will see it on their estate map. They&apos;ll see:{" "}
                  {VISIBILITY_LABELS[visibility].toLowerCase()}.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={publish.isPending}>Cancel</AlertDialogCancel>
            <Button onClick={doPublish} disabled={publish.isPending}>
              {publish.isPending ? "Publishing…" : "Publish"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirm === "discard"} onOpenChange={(o) => !o && !discard.isPending && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard draft version {layout.version}?</AlertDialogTitle>
            <AlertDialogDescription>
              The uploaded plan, the beacons and every label set by hand are dropped.
              {publishedVersion ? ` Version ${publishedVersion} stays live.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={discard.isPending}>Cancel</AlertDialogCancel>
            <Button className="bg-rose-600 hover:bg-rose-700" onClick={doDiscard} disabled={discard.isPending}>
              {discard.isPending ? "Discarding…" : "Discard draft"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

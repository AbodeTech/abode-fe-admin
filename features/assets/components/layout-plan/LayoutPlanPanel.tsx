"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, History, Map as MapIcon, Upload } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useHasPermission } from "@/hooks/use-admin-permission";

import type { Layout, LayoutSummary, LayoutVisibility } from "../../schemas/estate-layout.schema";
import { useAssetDetail } from "../../hooks/use-asset-detail";
import {
  useDiscardLayoutDraft,
  useEstateLayouts,
  useUpdateLayoutVisibility,
} from "../../hooks/use-estate-layouts";
import { VISIBILITY_LABELS, blockingChecks, formatLayoutDate, layoutErrorMessage } from "../../lib/layout-plan";
import { DetailPanel } from "../detail/DetailPanel";
import { LayoutUploadDialog } from "./LayoutUploadDialog";

/**
 * Layout plan panel on Blocks & Plots (boards A1, Main, C2, E8).
 *
 *  - nothing yet   → "No layout plan yet" + upload
 *  - a draft       → its match counts, what blocks publishing, "Review draft"
 *  - published     → version, date, visibility, "Upload new version"
 *
 * A draft and a published version can exist together (a new version under
 * review); the draft is shown first with the E8 note that customers still see
 * the published one.
 */
export function LayoutPlanPanel({ assetId }: { assetId: string }) {
  const { data: asset } = useAssetDetail(assetId);
  const { data, isLoading, error } = useEstateLayouts(assetId);
  const canManage = useHasPermission("manage_assets");
  const [uploadOpen, setUploadOpen] = useState(false);

  const draft = data?.draft ?? null;
  const published = data?.published ?? null;
  const history = data?.history ?? [];
  const nextVersion = Math.max(draft?.version ?? 0, published?.version ?? 0, ...history.map((h) => h.version ?? 0)) + 1;

  const action = (
    <>
      {history.length > 0 ? <VersionHistory history={history} /> : null}
      {draft ? (
        <Button asChild size="sm">
          <Link href={`/assets/${assetId}/blocks/layout-plan`}>Review draft</Link>
        </Button>
      ) : null}
    </>
  );

  return (
    <DetailPanel
      title="Layout plan"
      description={
        published || draft
          ? "The surveyed plan this register is checked against. Customers see the plan only after it's published."
          : "The surveyed plan this register is checked against."
      }
      action={action}
    >
      {error ? (
        <p className="text-sm text-rose-600">Couldn&apos;t load the layout plan: {error.message}</p>
      ) : isLoading || !data ? (
        <div className="space-y-2">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : !draft && !published ? (
        <EmptyState
          canManage={canManage}
          hasDocument={Boolean(asset?.documents?.estate_layout)}
          onUpload={() => setUploadOpen(true)}
        />
      ) : (
        <div className="space-y-4">
          {draft ? <DraftSummary assetId={assetId} draft={draft} published={published} canManage={canManage} /> : null}
          {published ? (
            <PublishedSummary
              assetId={assetId}
              layout={published}
              canManage={canManage}
              compact={Boolean(draft)}
              onUpload={() => setUploadOpen(true)}
            />
          ) : null}
        </div>
      )}

      {canManage ? (
        <LayoutUploadDialog
          assetId={assetId}
          estateName={asset?.name ?? "This estate"}
          nextVersion={nextVersion}
          documentsUrl={asset?.documents?.estate_layout ?? null}
          open={uploadOpen}
          onOpenChange={setUploadOpen}
        />
      ) : null}
    </DetailPanel>
  );
}

function EmptyState({ canManage, hasDocument, onUpload }: { canManage: boolean; hasDocument: boolean; onUpload: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-md border border-dashed px-4 py-8 text-center">
      <MapIcon className="h-6 w-6 text-muted-foreground" aria-hidden />
      <p className="text-sm font-semibold">No layout plan yet</p>
      <p className="max-w-md text-xs text-muted-foreground">
        Upload the surveyed layout to check plots against it and show customers their plot on a map.
      </p>
      {canManage ? (
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Button size="sm" onClick={onUpload}>
            <Upload className="mr-1.5 h-3.5 w-3.5" />
            Upload layout plan
          </Button>
          {hasDocument ? (
            <Button size="sm" variant="outline" onClick={onUpload}>
              Use the plan in estate documents
            </Button>
          ) : null}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Staff who manage assets can upload it.</p>
      )}
    </div>
  );
}

function DraftSummary({
  assetId,
  draft,
  published,
  canManage,
}: {
  assetId: string;
  draft: Layout;
  published: Layout | null;
  canManage: boolean;
}) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const discard = useDiscardLayoutDraft(assetId);
  const blocked = blockingChecks(draft);
  const m = draft.match;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Version {draft.version} · Draft</p>
          <p className="text-xs text-muted-foreground">
            {draft.source.file_name} · uploaded {formatLayoutDate(draft.createdAt)}
          </p>
        </div>
        {canManage ? (
          <Button size="sm" variant="ghost" className="text-rose-600 hover:text-rose-700" onClick={() => setConfirmDiscard(true)}>
            Discard draft
          </Button>
        ) : null}
      </div>

      {published ? (
        <p className="rounded-md bg-muted/60 px-3 py-2 text-xs">
          Version {draft.version} · Draft. Customers still see Version {published.version} until Version {draft.version} is
          published.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Figure value={m.match} label="plots match the plan" />
        <Figure value={m.size_differs} label="size differs" />
        <Figure
          value={m.not_on_plan}
          label={m.not_on_plan_allocated > 0 ? `not on the plan · ${m.not_on_plan_allocated} allocated` : "not on the plan"}
          tone={m.not_on_plan_allocated > 0 ? "bad" : undefined}
        />
        <Figure value={m.no_record} label="on plan, no plot record" />
        <Figure value={m.no_label} label="shapes with no label" />
      </div>

      {blocked.length > 0 ? (
        <div className="flex gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <p>Can&apos;t publish yet: {blocked.map((c) => c.summary).join(" ")}</p>
        </div>
      ) : null}

      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard draft version {draft.version}?</AlertDialogTitle>
            <AlertDialogDescription>
              The uploaded plan and every label set by hand are dropped. {published ? `Version ${published.version} stays live.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-rose-600 hover:bg-rose-700"
              onClick={() =>
                discard.mutate(draft._id, {
                  onSuccess: () => toast.success("Draft discarded"),
                  onError: (err) => toast.error(layoutErrorMessage(err)),
                })
              }
            >
              Discard draft
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function PublishedSummary({
  assetId,
  layout,
  canManage,
  compact,
  onUpload,
}: {
  assetId: string;
  layout: Layout;
  canManage: boolean;
  /** A draft is shown above: keep this to one line. */
  compact: boolean;
  onUpload: () => void;
}) {
  const setVisibility = useUpdateLayoutVisibility(assetId);
  const notOnPlan = layout.match.not_on_plan;

  return (
    <div className={compact ? "border-t pt-3" : "space-y-3"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="flex items-center gap-2 text-sm font-semibold">
            Version {layout.version}
            <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50" variant="outline">
              Live
            </Badge>
          </p>
          <p className="text-xs text-muted-foreground">
            Published {formatLayoutDate(layout.published_at)}{layout.published_by_name ? ` by ${layout.published_by_name}` : ""} · {layout.source.file_name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage ? (
            <Select
              value={layout.visibility}
              disabled={setVisibility.isPending}
              onValueChange={(value) =>
                setVisibility.mutate(
                  { layoutId: layout._id, visibility: value as LayoutVisibility },
                  {
                    onSuccess: () => toast.success("Customer view updated"),
                    onError: (err) => toast.error(layoutErrorMessage(err)),
                  }
                )
              }
            >
              <SelectTrigger className="h-8 w-56 text-xs" aria-label="What customers see">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="counts">{VISIBILITY_LABELS.counts}</SelectItem>
                <SelectItem value="plots">{VISIBILITY_LABELS.plots}</SelectItem>
              </SelectContent>
            </Select>
          ) : (
            <span className="text-xs text-muted-foreground">Customers: {VISIBILITY_LABELS[layout.visibility]}</span>
          )}
          {canManage && !compact ? (
            <Button size="sm" variant="outline" onClick={onUpload}>
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              Upload new version
            </Button>
          ) : null}
        </div>
      </div>

      {!compact ? (
        <p className="text-sm">
          {notOnPlan === 0
            ? "All plots are on the plan. Customers can see their plot."
            : `${notOnPlan} plot${notOnPlan === 1 ? " isn't" : "s aren't"} on the plan${
                layout.match.not_on_plan_allocated > 0 ? ` (${layout.match.not_on_plan_allocated} allocated)` : ""
              }. Those customers won't see their plot on the map.`}
        </p>
      ) : null}
    </div>
  );
}

function Figure({ value, label, tone }: { value: number; label: string; tone?: "bad" }) {
  return (
    <div className="rounded-md border px-3 py-2">
      <p className={tone === "bad" ? "text-lg font-semibold tabular-nums text-rose-600" : "text-lg font-semibold tabular-nums"}>
        {value.toLocaleString()}
      </p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  );
}

function VersionHistory({ history }: { history: LayoutSummary[] }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost">
          <History className="mr-1.5 h-3.5 w-3.5" />
          Version history
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <ul className="divide-y text-xs">
          {history.map((h) => (
            <li key={h._id} className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0">
                <span className="block font-medium">Version {h.version ?? "—"}</span>
                <span className="block truncate text-muted-foreground">{h.source?.file_name ?? h.file_name ?? ""}</span>
              </span>
              <span className="shrink-0 text-right text-muted-foreground">
                <span className="block capitalize">{h.status ?? ""}</span>
                <span className="block">{formatLayoutDate(h.published_at ?? h.createdAt)}{h.published_by_name ? ` · ${h.published_by_name}` : ""}</span>
              </span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

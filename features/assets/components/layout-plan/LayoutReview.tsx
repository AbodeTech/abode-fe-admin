"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Upload } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useHasPermission } from "@/hooks/use-admin-permission";
import { cn } from "@/lib/utils";

import type { Layout } from "../../schemas/estate-layout.schema";
import { useAssetDetail } from "../../hooks/use-asset-detail";
import { useEstateLayouts } from "../../hooks/use-estate-layouts";
import { blockingChecks } from "../../lib/layout-plan";
import { BeaconsStep, CheckBadge } from "./BeaconsStep";
import { LayoutUploadDialog } from "./LayoutUploadDialog";
import { MatchStep, type MatchFilter } from "./MatchStep";
import { PublishStep } from "./PublishStep";

const STEPS = ["1. Plan & beacons", "2. Match plots", "3. Checks", "4. Publish"] as const;

/**
 * Review a layout plan draft, in the board's four steps. Steps are free to
 * move between — nothing is saved by moving; each fix saves on its own and
 * the backend rematches.
 */
export function LayoutReview({ assetId }: { assetId: string }) {
  const { data: asset } = useAssetDetail(assetId);
  const { data, isLoading, error } = useEstateLayouts(assetId);
  const canManage = useHasPermission("manage_assets");
  const [step, setStep] = useState(1);
  const [matchFilter, setMatchFilter] = useState<MatchFilter>("all");
  const [uploadOpen, setUploadOpen] = useState(false);

  const draft = data?.draft ?? null;
  const published = data?.published ?? null;

  const back = (
    <Link
      href={`/assets/${assetId}/blocks`}
      className="inline-flex items-center text-sm text-muted-foreground transition-colors hover:text-primary"
    >
      <ArrowLeft className="mr-2 h-4 w-4" />
      Back to Blocks &amp; Plots
    </Link>
  );

  if (error) {
    return (
      <div className="space-y-3">
        {back}
        <p className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          Couldn&apos;t load the layout plan: {error.message}
        </p>
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-3">
        {back}
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-[480px] w-full" />
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="space-y-3">
        {back}
        <div className="rounded-lg border border-dashed p-8 text-center text-sm">
          <p className="font-semibold">No draft to review</p>
          <p className="text-muted-foreground">
            {published
              ? `Version ${published.version} is live. Upload a new version from Blocks & Plots to review it here.`
              : "Upload a layout plan from Blocks & Plots first."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {back}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-bold tracking-tight">Layout plan · Version {draft.version}</h2>
            <p className="truncate text-sm text-muted-foreground">
              {asset?.name ? `${asset.name} · ` : ""}
              {draft.source.file_name}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">
              Draft · not visible to customers
            </Badge>
            {canManage ? (
              <Button size="sm" variant="outline" onClick={() => setUploadOpen(true)}>
                <Upload className="mr-1.5 h-3.5 w-3.5" />
                Replace file
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <nav className="-mb-px flex gap-1 overflow-x-auto border-b" aria-label="Review steps">
        {STEPS.map((label, i) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(i + 1)}
            aria-current={step === i + 1 ? "step" : undefined}
            className={cn(
              "min-h-10 shrink-0 border-b-2 px-3 py-2 text-sm transition-colors",
              step === i + 1 ? "border-foreground font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </button>
        ))}
      </nav>

      {draft.warnings.length > 0 ? (
        <ul className="space-y-1 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {draft.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}

      {/* key: the beacon form seeds itself from the layout, so a new draft resets it. */}
      {step === 1 ? (
        <BeaconsStep key={draft._id} assetId={assetId} layout={draft} canManage={canManage} onUpload={() => setUploadOpen(true)} />
      ) : step === 2 ? (
        <MatchStep
          assetId={assetId}
          layout={draft}
          canManage={canManage}
          filter={matchFilter}
          onFilter={setMatchFilter}
          onUpload={() => setUploadOpen(true)}
        />
      ) : step === 3 ? (
        <ChecksStep layout={draft} />
      ) : (
        <PublishStep
          assetId={assetId}
          layout={draft}
          publishedVersion={published?.version ?? null}
          canManage={canManage}
          onReviewPlots={() => {
            setMatchFilter("not_on_plan");
            setStep(2);
          }}
          onReviewBeacons={() => setStep(1)}
        />
      )}

      <div className="flex justify-between border-t pt-4">
        <Button variant="outline" disabled={step === 1} onClick={() => setStep((s) => Math.max(1, s - 1))}>
          Back
        </Button>
        {step < 4 ? <Button onClick={() => setStep((s) => s + 1)}>Continue</Button> : null}
      </div>

      {canManage ? (
        <LayoutUploadDialog
          assetId={assetId}
          estateName={asset?.name ?? "This estate"}
          nextVersion={draft.version}
          documentsUrl={asset?.documents?.estate_layout ?? null}
          open={uploadOpen}
          onOpenChange={setUploadOpen}
        />
      ) : null}
    </div>
  );
}

/** Step 3 · Checks — rendered straight from `checks`. */
function ChecksStep({ layout }: { layout: Layout }) {
  const blocked = blockingChecks(layout);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {blocked.length === 0
          ? "Nothing blocks publishing."
          : `${blocked.length} check${blocked.length === 1 ? " is" : "s are"} blocked: ${blocked.map((c) => c.title.toLowerCase()).join(", ")}.`}
      </p>
      {layout.checks.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No checks were returned.</p>
      ) : (
        layout.checks.map((check) => (
          <section key={check.key} className="overflow-hidden rounded-lg border">
            <header className="flex items-start justify-between gap-3 border-b px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold">{check.title}</h3>
                <p className="text-xs text-muted-foreground">{check.summary}</p>
              </div>
              <CheckBadge status={check.status} />
            </header>
            {check.rows.length > 0 ? (
              <table className="w-full text-xs">
                <thead className="bg-muted/40 text-left text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium" />
                    <th className="px-4 py-2 text-right font-medium">Plan</th>
                    <th className="px-4 py-2 text-right font-medium">Estate</th>
                    <th className="px-4 py-2 text-right font-medium">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {check.rows.map((row, i) => (
                    <tr key={`${row.label}-${i}`} className="border-t">
                      <td className="px-4 py-2 font-medium">{row.label}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{fmt(row.plan)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{fmt(row.system)}</td>
                      <td className="px-4 py-2 text-right">
                        <span
                          className={cn(
                            "font-medium",
                            row.status === "ok" ? "text-emerald-700" : row.status === "warning" ? "text-amber-700" : "text-rose-700"
                          )}
                        >
                          {row.status === "ok" ? "OK" : row.status === "warning" ? "Warning" : "Blocked"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </section>
        ))
      )}
    </div>
  );
}

function fmt(v: number | string | null) {
  if (v == null) return "—";
  return typeof v === "number" ? v.toLocaleString() : v;
}

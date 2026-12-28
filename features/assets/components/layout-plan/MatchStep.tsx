"use client";

import { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

import { SHAPE_MATCHES, type Layout, type LayoutShape, type ShapeMatch } from "../../schemas/estate-layout.schema";
import { useAssetBlocks } from "../../hooks/use-blocks";
import { useSetLayoutShapesBlock } from "../../hooks/use-estate-layouts";
import { MATCH_COLORS, MATCH_LABELS, labelsRead, layoutErrorMessage, shapeColor, shapeName } from "../../lib/layout-plan";
import { LayoutPlanViewer } from "./LayoutPlanViewer";
import { MatchLegend } from "./MatchLegend";
import { ShapeSheet } from "./ShapeSheet";

export type MatchFilter = "all" | ShapeMatch | "no_block" | "ignored" | "not_on_plan";

/** A number was read but the block letter couldn't be placed. */
const hasNoBlock = (s: LayoutShape) => !s.ignored && s.plot_number != null && !s.block_label;

const PAGE = 60;

/**
 * Step 2 · Match plots. The plan against the plot register: every shape by
 * match result, plus the plot records with no shape at all ("not on plan",
 * allocated ones first — those block publishing). Clicking a shape on the plan
 * or in the list opens the sheet to label it.
 */
export function MatchStep({
  assetId,
  layout,
  canManage,
  filter,
  onFilter,
  onUpload,
}: {
  assetId: string;
  layout: Layout;
  canManage: boolean;
  filter: MatchFilter;
  onFilter: (filter: MatchFilter) => void;
  onUpload: () => void;
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkBlock, setBulkBlock] = useState("");
  const { data: blocks = [] } = useAssetBlocks(assetId);
  const setBlock = useSetLayoutShapesBlock(assetId);

  const togglePick = (key: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const addPicks = (keys: string[]) => setPicked((prev) => new Set([...prev, ...keys]));

  const applyBlock = () => {
    const label = bulkBlock.trim().toUpperCase();
    if (!label || picked.size === 0) return;
    setBlock.mutate(
      { layoutId: layout._id, keys: [...picked], block_label: label },
      {
        onSuccess: () => {
          toast.success(`Block ${label} set on ${picked.size} shape${picked.size === 1 ? "" : "s"}`);
          setPicked(new Set());
          setBulkBlock("");
        },
        onError: (err) => toast.error(layoutErrorMessage(err)),
      }
    );
  };

  const selected = layout.shapes.find((s) => s.key === selectedKey) ?? null;
  const { read, total } = labelsRead(layout);

  const counts = useMemo(() => {
    const c: Record<MatchFilter, number> = {
      all: layout.shapes.length,
      match: 0,
      size_differs: 0,
      no_record: 0,
      no_label: 0,
      no_block: 0,
      ignored: 0,
      not_on_plan: layout.not_on_plan.length,
    };
    for (const s of layout.shapes) {
      if (s.ignored) c.ignored += 1;
      else c[s.match] += 1;
      if (hasNoBlock(s)) c.no_block += 1;
    }
    return c;
  }, [layout]);

  const passes = (s: LayoutShape) =>
    filter === "all"
      ? true
      : filter === "ignored"
        ? s.ignored
        : filter === "no_block"
          ? hasNoBlock(s)
          : filter === "not_on_plan"
            ? false
            : !s.ignored && s.match === filter;

  const rows = useMemo(
    () =>
      layout.shapes
        .filter(passes)
        .sort((a, b) => (a.block_label ?? "~").localeCompare(b.block_label ?? "~") || (a.plot_number ?? 1e9) - (b.plot_number ?? 1e9)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout.shapes, filter]
  );

  const notOnPlan = useMemo(
    () =>
      [...layout.not_on_plan].sort(
        (a, b) =>
          Number(b.status === "allocated") - Number(a.status === "allocated") ||
          a.block_label.localeCompare(b.block_label) ||
          a.plot_number - b.plot_number
      ),
    [layout.not_on_plan]
  );

  const chips: { key: MatchFilter; label: string; color?: string }[] = [
    { key: "all", label: "All shapes" },
    ...SHAPE_MATCHES.map((m) => ({ key: m as MatchFilter, label: MATCH_LABELS[m], color: MATCH_COLORS[m] })),
    { key: "no_block", label: "No block letter" },
    { key: "not_on_plan", label: "Not on plan" },
    { key: "ignored", label: "Not a plot" },
  ];

  return (
    <div className="space-y-4">
      {!layout.text_found ? (
        <div className="flex flex-wrap items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Most labels couldn&apos;t be read</p>
            <p className="text-xs">
              Only {read} of {total} plot labels could be read: this is a photo or scan, so the text on it isn&apos;t
              readable. Click each shape and set its block and plot number by hand. The surveyor&apos;s PDF or DXF file is
              better: it&apos;s read in full with exact sizes.
            </p>
          </div>
          {canManage ? (
            <Button size="sm" variant="outline" className="bg-white" onClick={onUpload}>
              Upload a clearer copy
            </Button>
          ) : null}
        </div>
      ) : null}

      {counts.no_block > 0 && canManage ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
          <p className="min-w-0 flex-1 text-xs">
            <span className="font-semibold">{counts.no_block} shapes have a plot number but no block letter.</span> Shift-drag a
            box round a block on the plan (or shift-click shapes) to select them, then type the block letter once.
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              onFilter("no_block");
              setPicked(new Set(layout.shapes.filter(hasNoBlock).map((s) => s.key)));
            }}
          >
            Select all with no block
          </Button>
        </div>
      ) : null}

      {picked.size > 0 && canManage ? (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-foreground bg-background p-2.5 shadow-sm">
          <span className="text-sm font-medium">
            {picked.size} shape{picked.size === 1 ? "" : "s"} selected
          </span>
          <Input
            className="h-8 w-24"
            placeholder="Block"
            aria-label="Block letter for the selected shapes"
            list="layout-bulk-block-labels"
            value={bulkBlock}
            onChange={(e) => setBulkBlock(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && applyBlock()}
          />
          <datalist id="layout-bulk-block-labels">
            {blocks.map((b) => (
              <option key={b._id} value={b.label} />
            ))}
          </datalist>
          <Button size="sm" disabled={!bulkBlock.trim() || setBlock.isPending} onClick={applyBlock}>
            {setBlock.isPending ? "Saving…" : "Set block"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>
            Clear selection
          </Button>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-lg border">
          <header className="border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Plan against the plot register</h2>
            <p className="text-[11px] text-muted-foreground">
              Click a shape to label it or mark it not a plot.{canManage ? " Shift-click or shift-drag to select several." : ""}
            </p>
          </header>
          <LayoutPlanViewer
            layout={layout}
            className="h-[600px] rounded-none"
            selectedKey={selectedKey}
            isDimmed={filter === "all" || filter === "not_on_plan" ? undefined : (s) => !passes(s)}
            onShapeClick={(s) => setSelectedKey(s.key)}
            selectedKeys={picked}
            onShapeShiftClick={canManage ? (s) => togglePick(s.key) : undefined}
            onBoxSelect={
              canManage
                ? (keys) => {
                    // In the "No block letter" view a box only picks shapes still missing their block.
                    const byKey = new Map(layout.shapes.map((s) => [s.key, s]));
                    addPicks(filter === "no_block" ? keys.filter((k) => { const s = byKey.get(k); return s ? hasNoBlock(s) : false; }) : keys);
                  }
                : undefined
            }
          />
          <MatchLegend />
        </section>

        <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border">
          <header className="border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Review items</h2>
            <p className="text-[11px] text-muted-foreground">
              {layout.match.match.toLocaleString()} match · {layout.match.size_differs.toLocaleString()} size differs ·{" "}
              {layout.match.not_on_plan.toLocaleString()} not on plan
              {layout.match.not_on_plan_allocated > 0 ? ` · ${layout.match.not_on_plan_allocated} allocated` : ""}
            </p>
          </header>
          <div className="flex flex-wrap gap-1.5 border-b px-4 py-2.5">
            {chips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => {
                  onFilter(chip.key);
                  setLimit(PAGE);
                }}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs",
                  filter === chip.key ? "border-foreground bg-foreground text-background" : "hover:bg-muted"
                )}
              >
                {chip.color ? <span className="h-2 w-2 rounded-full" style={{ background: chip.color }} aria-hidden /> : null}
                {chip.label}
                <span className="tabular-nums opacity-70">{counts[chip.key].toLocaleString()}</span>
              </button>
            ))}
          </div>

          <div className="max-h-[560px] flex-1 overflow-y-auto">
            {filter === "not_on_plan" ? (
              notOnPlan.length === 0 ? (
                <p className="p-8 text-center text-sm text-muted-foreground">Every plot record is on the plan.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-muted/60 text-left text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-medium">Plot</th>
                      <th className="px-4 py-2 font-medium">Size</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {notOnPlan.map((p) => (
                      <tr key={p.plot_id} className="border-t">
                        <td className="px-4 py-2 font-medium">
                          {p.block_label}-{p.plot_number}
                        </td>
                        <td className="px-4 py-2 tabular-nums">{p.size.toLocaleString()} sqm</td>
                        <td className="px-4 py-2">
                          {p.status === "allocated" ? (
                            <span className="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700">Allocated · blocks publishing</span>
                          ) : (
                            "Available"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : rows.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">Nothing here.</p>
            ) : (
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted/60 text-left text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">Shape</th>
                    <th className="px-4 py-2 font-medium">What&apos;s different</th>
                    <th className="px-4 py-2 text-right font-medium">Fix</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, limit).map((s) => (
                    <tr
                      key={s.key}
                      className={cn(
                        "cursor-pointer border-t hover:bg-muted/40",
                        (s.key === selectedKey || picked.has(s.key)) && "bg-muted/60"
                      )}
                      onClick={(e) => (e.shiftKey && canManage ? togglePick(s.key) : setSelectedKey(s.key))}
                    >
                      <td className="px-4 py-2 font-medium">
                        <span className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: shapeColor(s) }} aria-hidden />
                          {shapeName(s)}
                          {s.label_source === "manual" ? <span className="text-[10px] font-normal text-muted-foreground">by hand</span> : null}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-muted-foreground">{difference(s)}</td>
                      <td className="px-4 py-2 text-right">
                        <span className="font-medium underline-offset-2 hover:underline">
                          {canManage ? (s.match === "no_label" ? "Label" : "Edit") : "View"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {filter !== "not_on_plan" && rows.length > limit ? (
              <div className="border-t p-2 text-center">
                <Button size="sm" variant="ghost" onClick={() => setLimit((l) => l + PAGE * 2)}>
                  Show more ({(rows.length - limit).toLocaleString()} left)
                </Button>
              </div>
            ) : null}
          </div>
        </section>
      </div>

      <ShapeSheet
        assetId={assetId}
        layoutId={layout._id}
        shape={selected}
        blockLabels={blocks.map((b) => b.label)}
        canManage={canManage}
        onClose={() => setSelectedKey(null)}
      />
    </div>
  );
}

function difference(s: LayoutShape): string {
  if (s.ignored) return "Marked not a plot";
  const area = s.area_sqm != null ? `≈ ${Math.round(s.area_sqm).toLocaleString()} sqm` : null;
  switch (s.match) {
    case "match":
      return `Register ${s.plot_size?.toLocaleString() ?? "—"} sqm${area ? ` · plan ${area}` : ""}`;
    case "size_differs":
      return `Register ${s.plot_size?.toLocaleString() ?? "—"} sqm · plan ${area ?? "—"}`;
    case "no_record":
      return s.block_label
        ? `On the plan with no plot record${area ? ` · ${area}` : ""}`
        : `No block letter: set the block to match it${area ? ` · ${area}` : ""}`;
    case "no_label":
      return `No label could be read${area ? ` · ${area}` : ""}`;
  }
}

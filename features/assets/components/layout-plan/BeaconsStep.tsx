"use client";

import { useState } from "react";
import { AlertTriangle, Crosshair, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

import type { Layout } from "../../schemas/estate-layout.schema";
import { useUpdateLayoutBeacons } from "../../hooks/use-estate-layouts";
import { labelsRead, layoutErrorMessage } from "../../lib/layout-plan";
import { LayoutPlanViewer } from "./LayoutPlanViewer";
import { MatchLegend } from "./MatchLegend";

type Row = { label: string; x: number | null; y: number | null; easting: string; northing: string };

const emptyRow = (): Row => ({ label: "", x: null, y: null, easting: "", northing: "" });

function rowsFrom(layout: Layout): Row[] {
  const rows: Row[] = layout.beacons.map((b) => ({
    label: b.label,
    x: b.x,
    y: b.y,
    easting: String(b.easting),
    northing: String(b.northing),
  }));
  while (rows.length < 3) rows.push(emptyRow());
  return rows;
}

/**
 * Step 1 · Plan & beacons. The beacons place the plan on the land: they give
 * every shape its area in sqm and its lat/lng. When the plan had no beacon
 * table (fewer than 3 read), staff click each beacon on the plan and type its
 * easting and northing from the survey plan (board E2).
 */
export function BeaconsStep({
  assetId,
  layout,
  canManage,
  onUpload,
}: {
  assetId: string;
  layout: Layout;
  canManage: boolean;
  onUpload: () => void;
}) {
  const needsBeacons = layout.beacons.length < 2;
  const [editing, setEditing] = useState(needsBeacons && canManage);
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(layout));
  const [zone, setZone] = useState<31 | 32>(layout.utm_zone ?? 31);
  const [picking, setPicking] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const save = useUpdateLayoutBeacons(assetId);

  const { read, total } = labelsRead(layout);
  const beaconCheck = layout.checks.find((c) => c.key === "beacons");
  const fitBad = layout.scale != null && layout.scale.fit_error_m >= 2;

  const startEditing = () => {
    setRows(rowsFrom(layout));
    setZone(layout.utm_zone ?? 31);
    setFormError(null);
    setEditing(true);
  };

  const update = (index: number, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  const submit = () => {
    const problems: string[] = [];
    const beacons = rows.map((r, i) => {
      const easting = Number(r.easting);
      const northing = Number(r.northing);
      if (r.x == null || r.y == null) problems.push(`Place beacon ${i + 1} on the plan.`);
      if (!r.easting.trim() || !Number.isFinite(easting)) problems.push(`Beacon ${i + 1} needs an easting.`);
      if (!r.northing.trim() || !Number.isFinite(northing)) problems.push(`Beacon ${i + 1} needs a northing.`);
      return { label: r.label.trim() || `Beacon ${i + 1}`, x: r.x ?? 0, y: r.y ?? 0, easting, northing };
    });
    if (rows.length < 3) problems.unshift("At least 3 beacons are needed.");
    if (problems.length > 0) {
      setFormError(problems[0]);
      return;
    }
    setFormError(null);
    save.mutate(
      { layoutId: layout._id, utm_zone: zone, beacons },
      {
        onSuccess: () => {
          toast.success("Beacons saved. Areas and matches were recalculated.");
          setEditing(false);
          setPicking(null);
        },
        onError: (err) => setFormError(layoutErrorMessage(err)),
      }
    );
  };

  const viewerPoints = editing
    ? rows.flatMap((r, i) => (r.x != null && r.y != null ? [{ label: r.label || `Beacon ${i + 1}`, x: r.x, y: r.y }] : []))
    : layout.beacons.map((b) => ({ label: b.label, x: b.x, y: b.y }));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
      <section className="overflow-hidden rounded-lg border">
        <header className="border-b px-4 py-3">
          <h2 className="text-sm font-semibold">The plan as read</h2>
          <p className="text-[11px] text-muted-foreground">Scroll to zoom, drag to move.</p>
        </header>
        <LayoutPlanViewer
          layout={layout}
          className="h-[560px] rounded-none"
          points={viewerPoints}
          pickMode={picking !== null}
          onPick={(p) => {
            if (picking === null) return;
            update(picking, { x: p.x, y: p.y });
            setPicking(null);
          }}
        />
        <MatchLegend />
      </section>

      <div className="space-y-4">
        <section className="overflow-hidden rounded-lg border">
          <header className="flex items-start justify-between gap-2 border-b px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold">{needsBeacons && !editing ? "Beacons needed" : "Placement on the land"}</h2>
              <p className="text-[11px] text-muted-foreground">
                {needsBeacons
                  ? "The plan can't be placed on the land without them."
                  : layout.beacons_source === "read"
                    ? "Read from the plan's beacon table. Correct anything it misread."
                    : "Entered by staff."}
              </p>
            </div>
            {!editing && canManage && !needsBeacons ? (
              <Button size="sm" variant="outline" onClick={startEditing}>
                Edit
              </Button>
            ) : null}
          </header>

          <div className="space-y-3 p-4">
            {needsBeacons && !editing ? (
              <>
                <p className="text-sm">
                  We couldn&apos;t find a beacon table on this plan. Type the 3 corner beacons from the survey plan, or upload
                  the surveyor&apos;s CAD file.
                </p>
                {canManage ? (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={startEditing}>
                      Enter beacons
                    </Button>
                    <Button size="sm" variant="outline" onClick={onUpload}>
                      Upload CAD file
                    </Button>
                  </div>
                ) : null}
              </>
            ) : editing ? (
              <BeaconForm
                rows={rows}
                zone={zone}
                picking={picking}
                onZone={setZone}
                onPick={(i) => setPicking((cur) => (cur === i ? null : i))}
                onChange={update}
                onAdd={() => setRows((prev) => [...prev, emptyRow()])}
                onRemove={(i) => setRows((prev) => (prev.length > 3 ? prev.filter((_, j) => j !== i) : prev))}
              />
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="pb-1.5 font-medium">Beacon</th>
                    <th className="pb-1.5 text-right font-medium">Easting</th>
                    <th className="pb-1.5 text-right font-medium">Northing</th>
                  </tr>
                </thead>
                <tbody>
                  {layout.beacons.map((b, i) => (
                    <tr key={`${b.label}-${i}`} className="border-t">
                      <td className="py-1.5 font-medium">{b.label}</td>
                      <td className="py-1.5 text-right tabular-nums">{b.easting.toLocaleString()}</td>
                      <td className="py-1.5 text-right tabular-nums">{b.northing.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {formError ? <p className="text-xs font-medium text-rose-600">{formError}</p> : null}

            {editing ? (
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={save.isPending}
                  onClick={() => {
                    setEditing(false);
                    setPicking(null);
                    setFormError(null);
                  }}
                >
                  Cancel
                </Button>
                <Button size="sm" disabled={save.isPending} onClick={submit}>
                  {save.isPending ? "Saving…" : "Save beacons"}
                </Button>
              </div>
            ) : null}
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 border-t px-4 py-3 text-xs">
            <dt className="text-muted-foreground">Coordinate system</dt>
            <dd className="text-right">{layout.utm_zone ? `UTM Zone ${layout.utm_zone}N` : "—"}</dd>
            <dt className="text-muted-foreground">Plot shapes</dt>
            <dd className="text-right tabular-nums">{total.toLocaleString()} traced</dd>
            <dt className="text-muted-foreground">Labels read</dt>
            <dd className="text-right tabular-nums">
              {read.toLocaleString()} of {total.toLocaleString()}
            </dd>
            <dt className="text-muted-foreground">Fit error</dt>
            <dd className={cn("text-right tabular-nums", fitBad && "font-medium text-rose-600")}>
              {layout.scale ? `${layout.scale.fit_error_m.toFixed(2)} m` : "No scale yet"}
            </dd>
          </dl>
        </section>

        {fitBad ? (
          <div className="flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <div>
              <p className="font-semibold">Beacons don&apos;t agree</p>
              <p className="text-xs">
                The plan&apos;s sides measured from the beacons are {layout.scale!.fit_error_m.toFixed(1)} m out (should be
                under 2 m). A beacon is probably misread: check each easting and northing against the survey plan.
              </p>
            </div>
          </div>
        ) : null}

        {beaconCheck ? (
          <div className="rounded-lg border p-3 text-xs">
            <div className="mb-1 flex items-center justify-between gap-2">
              <p className="font-semibold">{beaconCheck.title}</p>
              <CheckBadge status={beaconCheck.status} />
            </div>
            <p className="text-muted-foreground">{beaconCheck.summary}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function BeaconForm({
  rows,
  zone,
  picking,
  onZone,
  onPick,
  onChange,
  onAdd,
  onRemove,
}: {
  rows: Row[];
  zone: 31 | 32;
  picking: number | null;
  onZone: (zone: 31 | 32) => void;
  onPick: (index: number) => void;
  onChange: (index: number, patch: Partial<Row>) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        For each beacon: click “Place”, click its spot on the plan, then type its easting and northing from the survey plan.
      </p>
      {rows.map((row, i) => (
        <div key={i} className="space-y-1.5 rounded-md border p-2.5">
          <div className="flex items-center gap-2">
            <Input
              className="h-8 flex-1 text-xs"
              placeholder="e.g. SC/OG 1234"
              aria-label={`Beacon ${i + 1} label`}
              value={row.label}
              onChange={(e) => onChange(i, { label: e.target.value })}
            />
            <Button
              type="button"
              size="sm"
              variant={picking === i ? "default" : row.x != null ? "outline" : "secondary"}
              className="h-8 text-xs"
              onClick={() => onPick(i)}
            >
              <Crosshair className="mr-1 h-3.5 w-3.5" />
              {picking === i ? "Click the plan…" : row.x != null ? "Placed" : "Place"}
            </Button>
            {rows.length > 3 ? (
              <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label="Remove beacon" onClick={() => onRemove(i)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              className="h-8 text-xs"
              inputMode="decimal"
              placeholder="Easting"
              aria-label={`Beacon ${i + 1} easting`}
              value={row.easting}
              onChange={(e) => onChange(i, { easting: e.target.value })}
            />
            <Input
              className="h-8 text-xs"
              inputMode="decimal"
              placeholder="Northing"
              aria-label={`Beacon ${i + 1} northing`}
              value={row.northing}
              onChange={(e) => onChange(i, { northing: e.target.value })}
            />
          </div>
        </div>
      ))}
      <div className="flex items-center justify-between gap-2">
        <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" onClick={onAdd}>
          <Plus className="mr-1 h-3.5 w-3.5" />
          Add beacon
        </Button>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">UTM zone</Label>
          <Select value={String(zone)} onValueChange={(v) => onZone(Number(v) as 31 | 32)}>
            <SelectTrigger className="h-8 w-40 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="31">Zone 31N (Lagos, Ogun)</SelectItem>
              <SelectItem value="32">Zone 32N</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}

export function CheckBadge({ status }: { status: "ok" | "warning" | "blocking" }) {
  const map = {
    ok: { label: "Passed", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
    warning: { label: "Warning", className: "border-amber-200 bg-amber-50 text-amber-700" },
    blocking: { label: "Blocked", className: "border-rose-200 bg-rose-50 text-rose-700" },
  }[status];
  return (
    <Badge variant="outline" className={cn("shrink-0", map.className)}>
      {map.label}
    </Badge>
  );
}

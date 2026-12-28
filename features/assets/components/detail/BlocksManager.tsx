"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Layers, Loader2, Lock, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import {
  blockStats,
  expandPlotRanges,
  isAllocated,
  manageAllocationHref,
  plotName,
  PLOT_STATUS_LABELS,
  type Block,
  type Plot,
  type PlotRange,
} from "../../schemas/block-plot.schema";
import {
  useAssetBlocks,
  useCreateBlock,
  useDeleteBlock,
  useUpdateBlock,
} from "../../hooks/use-blocks";
import {
  useBlockPlots,
  useCreatePlots,
  useDeletePlot,
  useUpdatePlot,
} from "../../hooks/use-plots";
import { DetailPanel } from "./DetailPanel";
import { NumberInput } from "./NumberInput";
import { usePlotSummary } from "../../hooks/use-plot-summary";
import { useEstateLayouts } from "../../hooks/use-estate-layouts";
import { formatSqmExact } from "@/lib/utils/format";
import type { PlotSummary } from "../../schemas/plot-inventory.schema";

/* ============================================================
 * Block inventory — the land this asset is actually made of.
 *
 * Blocks group plots; plots are what the allocation screen hands to a buyer.
 * Each block is a card showing its plot counts; clicking a card opens that
 * block's plot editor (which block is open is owned by the parent, so the
 * plot table's "Manage plots" opens the same one).
 *
 * Both destructive paths are gated on the same rule the BE enforces: anything
 * allocated is frozen. An allocated plot cannot be resized, renumbered or
 * deleted, and a block holding one cannot be deleted. v1 had a "resize anyway"
 * override; abode-be-v2 has no such escape hatch, so the checkbox is gone
 * rather than kept as a button that always fails.
 * ============================================================ */

export function BlocksManager({
  assetId,
  managingBlockId,
  onManageBlock,
}: {
  assetId: string;
  /** The block whose plot editor is open, or `null`. */
  managingBlockId: string | null;
  onManageBlock: (blockId: string | null) => void;
}) {
  const { data: blocks = [], isLoading, isError, error } = useAssetBlocks(assetId);
  const { data: plotSummary } = usePlotSummary(assetId, { allocation: "allocated" });
  const createBlock = useCreateBlock(assetId);
  const deleteBlock = useDeleteBlock(assetId);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const managingBlock = blocks.find((block) => block._id === managingBlockId) ?? null;
  const [deletingBlock, setDeletingBlock] = useState<Block | null>(null);

  const handleCreateBlock = (label: string, description: string) => {
    const trimmed = label.trim().toUpperCase();
    if (blocks.some((block) => block.label.toUpperCase() === trimmed)) {
      toast.error(`Block "${trimmed}" already exists`);
      return;
    }
    createBlock.mutate(
      { label: trimmed, description: description.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(`Block "${trimmed}" created`);
          setIsCreateOpen(false);
        },
        onError: (err: Error) => toast.error(err.message),
      }
    );
  };

  const handleDeleteBlock = (block: Block) => {
    deleteBlock.mutate(block._id, {
      onSuccess: () => {
        toast.success(`Block "${block.label}" deleted`);
        setDeletingBlock(null);
        onManageBlock(null);
      },
      onError: (err: Error) => toast.error(err.message),
    });
  };

  return (
    <DetailPanel
      title="Block inventory"
      description="Each block and its physical plots. Select a block to add, resize or remove its plots."
      action={
        <Button variant="outline" size="sm" onClick={() => setIsCreateOpen(true)} disabled={isLoading}>
          Add block
        </Button>
      }
    >
      {isLoading ? (
        <div className="py-10 text-center">
          <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-muted-foreground/60" />
          <p className="text-sm text-muted-foreground">Loading block inventory…</p>
        </div>
      ) : isError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 py-8 text-center">
          <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-rose-500" />
          <p className="text-sm text-rose-700">{error?.message ?? "Could not load blocks."}</p>
        </div>
      ) : blocks.length === 0 ? (
        <div className="py-10 text-center">
          <Layers className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">No blocks yet.</p>
          <Button variant="link" size="sm" className="mt-2" onClick={() => setIsCreateOpen(true)}>
            Add your first block
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {blocks.map((block) => (
            <BlockCard
              key={block._id}
              block={block}
              survey={plotSummary?.block_summaries.find((summary) => summary.block === block.label)}
              onManage={() => onManageBlock(block._id)}
            />
          ))}
        </div>
      )}

      <CreateBlockDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onSubmit={handleCreateBlock}
        isSubmitting={createBlock.isPending}
      />

      <ManageBlockPlotsDialog
        assetId={assetId}
        block={managingBlock}
        onClose={() => onManageBlock(null)}
        onDeleteBlock={setDeletingBlock}
      />

      <AlertDialog
        open={!!deletingBlock}
        onOpenChange={(open) => !open && setDeletingBlock(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete block &quot;{deletingBlock?.label}&quot;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The block and its plots are soft-deleted. The backend refuses this
              if any plot in the block is already allocated.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteBlock.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deletingBlock && handleDeleteBlock(deletingBlock)}
              disabled={deleteBlock.isPending}
              className="bg-rose-600 hover:bg-rose-700"
            >
              {deleteBlock.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DetailPanel>
  );
}

function BlockStat({ label, value, good = false }: { label: string; value: React.ReactNode; good?: boolean }) {
  return (
    <div className="rounded-md bg-muted p-2">
      <span className="block text-[9px] uppercase text-muted-foreground">{label}</span>
      <b className={cn("text-xs font-semibold tabular-nums", good && "text-emerald-600")}>{value}</b>
    </div>
  );
}

/**
 * One block, as the design draws it: name, a status pill, and three counts.
 * The counts come from that block's own plot list
 * (GET /admin/blocks/:block_id/plots). The whole card is the button that
 * opens the block's plot editor.
 */
function BlockCard({ block, survey, onManage }: {
  block: Block;
  survey?: PlotSummary["block_summaries"][number];
  onManage: () => void;
}) {
  const { data: plots = [], isLoading } = useBlockPlots({ blockId: block._id });
  const stats = useMemo(() => blockStats(plots), [plots]);

  const status = isLoading
    ? null
    : stats.total === 0
      ? { label: "No plots yet", className: "bg-muted text-muted-foreground" }
      : stats.available > 0
        ? { label: "Plots available", className: "bg-emerald-500/10 text-emerald-600" }
        : { label: "Fully allocated", className: "bg-amber-500/10 text-amber-600" };

  return (
    <button
      type="button"
      onClick={onManage}
      aria-label={`Manage plots in Block ${block.label}`}
      className="rounded-[10px] border p-3.5 text-left transition-colors hover:bg-muted/40"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <strong className="truncate text-[13px] font-semibold">Block {block.label}</strong>
        {status ? (
          <span className={cn("shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold", status.className)}>
            {status.label}
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <BlockStat label="Plots" value={isLoading ? "…" : stats.total} />
        <BlockStat label="Available" value={isLoading ? "…" : stats.available} good={stats.available > 0} />
        <BlockStat label="Allocated" value={isLoading ? "…" : stats.allocated} />
      </div>
      <div className="mt-3 space-y-1 border-t pt-2.5 text-[11px] text-muted-foreground">
        <span className="block text-[9px] font-semibold uppercase tracking-wider">Verified survey work</span>
        <div className="flex justify-between gap-2">
          <span>Parcelled</span>
          <strong className="font-medium text-foreground tabular-nums">
            {survey ? `${survey.parcelled} of ${survey.plots} plots` : "—"}
          </strong>
        </div>
        <div className="flex justify-between gap-2">
          <span>Cleared</span>
          <strong className="font-medium text-foreground tabular-nums">
            {survey ? `${formatSqmExact(survey.cleared_sqm)} of ${formatSqmExact(survey.sqm)}` : "—"}
          </strong>
        </div>
      </div>
    </button>
  );
}

function CreateBlockDialog({
  open,
  onOpenChange,
  onSubmit,
  isSubmitting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (label: string, description: string) => void;
  isSubmitting?: boolean;
}) {
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const label = String(formData.get("label") || "").trim();
    if (!label) {
      toast.error("Block label is required");
      return;
    }
    onSubmit(label, String(formData.get("description") || ""));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add new block</DialogTitle>
          <DialogDescription>
            A block groups plots. Add plots to it after creation.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4" key={open ? "open" : "closed"}>
          <div className="space-y-2">
            <Label htmlFor="label">Block label</Label>
            <Input id="label" name="label" placeholder="e.g., A, B, C" maxLength={5} autoFocus required />
            <p className="text-xs text-muted-foreground">
              Short identifier. Uppercased, and unique within this asset.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Description (optional)</Label>
            <Textarea
              id="description"
              name="description"
              placeholder="e.g., West-side blocks adjacent to road"
              rows={2}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Creating…" : "Create block"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ManageBlockPlotsDialog({
  assetId,
  block,
  onClose,
  onDeleteBlock,
}: {
  assetId: string;
  block: Block | null;
  onClose: () => void;
  /** Asks the parent to confirm deleting this block. */
  onDeleteBlock: (block: Block) => void;
}) {
  const blockId = block?._id ?? "";
  const ids = { blockId, assetId };

  const { data: plots = [], isLoading } = useBlockPlots({ blockId, enabled: !!blockId });
  const createPlots = useCreatePlots(ids);
  const updatePlot = useUpdatePlot(ids);
  const deletePlot = useDeletePlot(ids);

  const updateBlock = useUpdateBlock(assetId);

  // Board E7: once a layout plan is published, plots added here that aren't on
  // it are flagged "Not on plan". The published shapes say which numbers are.
  const { data: layouts } = useEstateLayouts(assetId);
  const published = layouts?.published ?? null;
  const planNumbers = useMemo(() => {
    if (!published || !block) return null;
    return new Set(
      published.shapes
        .filter((s) => !s.ignored && s.plot_number != null && s.block_label === block.label)
        .map((s) => s.plot_number as number)
    );
  }, [published, block]);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [editingPlot, setEditingPlot] = useState<Plot | null>(null);
  const [deletingPlot, setDeletingPlot] = useState<Plot | null>(null);

  if (!block) return null;

  const stats = blockStats(plots);

  const handleCreatePlots = (ranges: PlotRange[]) => {
    const expansion = expandPlotRanges(ranges, new Set(plots.map((plot) => plot.plot_number)));
    if (!expansion.ok) {
      toast.error(expansion.error);
      return;
    }
    createPlots.mutate(expansion.plots, {
      onSuccess: () => {
        const count = expansion.plots.length;
        toast.success(`Created ${count} plot${count === 1 ? "" : "s"}`);
        setIsAddOpen(false);
      },
      onError: (err: Error) => toast.error(err.message),
    });
  };

  const handleUpdateBlock = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const label = String(formData.get("label") ?? block.label).trim().toUpperCase();
    const description = String(formData.get("description") ?? "").trim();
    if (!label) {
      toast.error("Block label is required");
      return;
    }

    const changes: { label?: string; description?: string } = {};
    if (label !== block.label) changes.label = label;
    if (description !== (block.description ?? "")) changes.description = description;
    if (Object.keys(changes).length === 0) {
      setIsEditingDetails(false);
      return;
    }

    updateBlock.mutate(
      { blockId: block._id, ...changes },
      {
        onSuccess: () => {
          toast.success("Block details saved");
          setIsEditingDetails(false);
        },
        onError: (err: Error) => toast.error(err.message),
      }
    );
  };

  const handleUpdatePlot = (plot: Plot, changes: { plot_number?: number; size?: number }) => {
    updatePlot.mutate(
      { plotId: plot._id, ...changes },
      {
        onSuccess: () => {
          toast.success(`Plot ${plotName(plot)} updated`);
          setEditingPlot(null);
        },
        onError: (err: Error) => toast.error(err.message),
      }
    );
  };

  const handleDeletePlot = (plot: Plot) => {
    deletePlot.mutate(plot._id, {
      onSuccess: () => {
        toast.success(`Plot ${plotName(plot)} deleted`);
        setDeletingPlot(null);
      },
      onError: (err: Error) => toast.error(err.message),
    });
  };

  return (
    <Dialog open={!!block} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span>Block {block.label}</span>
            <Badge variant="secondary" className="text-xs">
              {stats.total} plots · {stats.totalSqm.toLocaleString()} sqm
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {block.description || "Add plots and edit their sizes."}{" "}
            {!isEditingDetails ? (
              <button
                type="button"
                className="underline underline-offset-4 hover:text-foreground"
                onClick={() => setIsEditingDetails(true)}
              >
                Edit details
              </button>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        {isEditingDetails ? (
          <form onSubmit={handleUpdateBlock} className="space-y-3 rounded-md border bg-muted/40 p-3">
            <div className="grid gap-3 sm:grid-cols-[110px_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor="edit-block-label">Label</Label>
                {/* Plots carry a copy of their block's label, and the backend does not
                    rewrite those copies on a rename — so a block with plots keeps its label. */}
                <Input
                  id="edit-block-label"
                  name="label"
                  defaultValue={block.label}
                  maxLength={5}
                  disabled={plots.length > 0 || isLoading}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-block-description">Description</Label>
                <Input id="edit-block-description" name="description" defaultValue={block.description ?? ""} />
              </div>
            </div>
            {plots.length > 0 ? (
              <p className="text-[11px] text-muted-foreground">
                The label can only be changed while the block has no plots: existing plots would keep the old one.
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={updateBlock.isPending}
                onClick={() => setIsEditingDetails(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={updateBlock.isPending}>
                {updateBlock.isPending ? "Saving…" : "Save details"}
              </Button>
            </div>
          </form>
        ) : null}

        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Plot numbers are unique within this block. Sizes are in sqm.
          </p>
          <Button size="sm" onClick={() => setIsAddOpen(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add plots
          </Button>
        </div>

        <div className="max-h-[400px] overflow-y-auto rounded-md border">
          {isLoading ? (
            <div className="py-12 text-center">
              <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-muted-foreground" />
              <p className="text-xs text-muted-foreground">Loading plots…</p>
            </div>
          ) : plots.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-muted-foreground">
                No plots in this block. Click &quot;Add plots&quot; to seed.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Plot</TableHead>
                  <TableHead>Size (sqm)</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[110px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {plots.map((plot) => {
                  const frozen = isAllocated(plot);
                  return (
                    <TableRow key={plot._id}>
                      <TableCell className="font-semibold">{plotName(plot)}</TableCell>
                      <TableCell className="tabular-nums">{plot.size}</TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className={cn(
                            frozen
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          )}
                        >
                          {PLOT_STATUS_LABELS[plot.status]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {frozen ? (
                          <div className="flex flex-col items-start gap-0.5">
                            <span
                              className="inline-flex items-center gap-1 text-xs text-muted-foreground"
                              title="Allocated plots cannot be edited or deleted — deallocate or reassign the holder first"
                            >
                              <Lock className="h-3 w-3" />
                              Locked
                            </span>
                            {manageAllocationHref(plot, assetId) && plot.holder ? (
                              <Link
                                href={manageAllocationHref(plot, assetId) as string}
                                className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                                title="Open this customer's allocation to deallocate or reassign"
                              >
                                Held by {plot.holder.name}
                              </Link>
                            ) : null}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2"
                              onClick={() => setEditingPlot(plot)}
                              title="Edit plot"
                            >
                              <Pencil className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                              onClick={() => setDeletingPlot(plot)}
                              title="Delete plot"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>

        <DialogFooter className="sm:justify-between">
          {/* The backend refuses to delete a block that holds an allocated plot. */}
          <Button
            variant="ghost"
            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            onClick={() => onDeleteBlock(block)}
            disabled={isLoading || stats.allocated > 0}
            title={stats.allocated > 0 ? "Cannot delete — this block has allocated plots" : undefined}
          >
            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
            Delete block
          </Button>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>

        <AddPlotsDialog
          open={isAddOpen}
          onOpenChange={setIsAddOpen}
          onSubmit={handleCreatePlots}
          isSubmitting={createPlots.isPending}
          existingPlotNumbers={new Set(plots.map((plot) => plot.plot_number))}
          blockLabel={block.label}
          planNumbers={planNumbers}
        />

        <EditPlotDialog
          plot={editingPlot}
          onClose={() => setEditingPlot(null)}
          onSubmit={handleUpdatePlot}
          isSubmitting={updatePlot.isPending}
        />

        <AlertDialog
          open={!!deletingPlot}
          onOpenChange={(open) => !open && setDeletingPlot(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Delete plot {deletingPlot ? plotName(deletingPlot) : ""}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                The plot is soft-deleted and its number becomes free to reuse in
                this block.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deletePlot.isPending}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deletingPlot && handleDeletePlot(deletingPlot)}
                disabled={deletePlot.isPending}
                className="bg-rose-600 hover:bg-rose-700"
              >
                {deletePlot.isPending ? "Deleting…" : "Delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}

type DraftRange = { id: string; from: string; to: string; size: string };

const EMPTY_RANGE: DraftRange = { id: "r1", from: "", to: "", size: "" };

function AddPlotsDialog({
  open,
  onOpenChange,
  onSubmit,
  isSubmitting,
  existingPlotNumbers,
  blockLabel,
  planNumbers = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (ranges: PlotRange[]) => void;
  isSubmitting?: boolean;
  existingPlotNumbers: ReadonlySet<number>;
  blockLabel?: string;
  /** Plot numbers of this block on the published layout plan; null when no plan is published. */
  planNumbers?: ReadonlySet<number> | null;
}) {
  const [ranges, setRanges] = useState<DraftRange[]>([EMPTY_RANGE]);

  const addRange = () =>
    setRanges((prev) => [...prev, { id: `r${Date.now()}`, from: "", to: "", size: "" }]);

  const removeRange = (id: string) =>
    setRanges((prev) => (prev.length > 1 ? prev.filter((range) => range.id !== id) : prev));

  const updateRange = (id: string, patch: Partial<DraftRange>) =>
    setRanges((prev) => prev.map((range) => (range.id === id ? { ...range, ...patch } : range)));

  const { parsed, preview, error } = useMemo(() => {
    const complete = ranges.filter((range) => range.from && range.to && range.size);
    if (complete.length !== ranges.length) {
      return { parsed: null, preview: null, error: null };
    }

    const asNumbers: PlotRange[] = complete.map((range) => ({
      from: Number(range.from),
      to: Number(range.to),
      size: Number(range.size),
    }));

    const expansion = expandPlotRanges(asNumbers, existingPlotNumbers);
    if (!expansion.ok) return { parsed: null, preview: null, error: expansion.error };

    const offPlan = planNumbers
      ? expansion.plots.map((p) => p.plot_number).filter((n) => !planNumbers.has(n))
      : [];

    return {
      parsed: asNumbers,
      preview: { count: expansion.plots.length, totalSqm: expansion.totalSqm, offPlan },
      error: null,
    };
  }, [ranges, existingPlotNumbers, planNumbers]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (parsed) onSubmit(parsed);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setRanges([EMPTY_RANGE]);
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add plots</DialogTitle>
          <DialogDescription>
            Each range creates plots numbered from–to, all at the same size.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          {ranges.map((range, index) => (
            <div key={range.id} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
              <div className="space-y-1">
                {index === 0 && <Label className="text-xs">From</Label>}
                <NumberInput
                  field={{
                    value: range.from === "" ? undefined : Number(range.from),
                    onChange: (v) => updateRange(range.id, { from: v === undefined ? "" : String(v) }),
                    onBlur: () => {},
                    name: `range-${range.id}-from`,
                    ref: () => {},
                  }}
                  min={1}
                  placeholder="1"
                />
              </div>
              <div className="space-y-1">
                {index === 0 && <Label className="text-xs">To</Label>}
                <NumberInput
                  field={{
                    value: range.to === "" ? undefined : Number(range.to),
                    onChange: (v) => updateRange(range.id, { to: v === undefined ? "" : String(v) }),
                    onBlur: () => {},
                    name: `range-${range.id}-to`,
                    ref: () => {},
                  }}
                  min={1}
                  placeholder="10"
                />
              </div>
              <div className="space-y-1">
                {index === 0 && <Label className="text-xs">Size (sqm)</Label>}
                <NumberInput
                  field={{
                    value: range.size === "" ? undefined : Number(range.size),
                    onChange: (v) => updateRange(range.id, { size: v === undefined ? "" : String(v) }),
                    onBlur: () => {},
                    name: `range-${range.id}-size`,
                    ref: () => {},
                  }}
                  min={1}
                  placeholder="500"
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-muted-foreground"
                onClick={() => removeRange(range.id)}
                disabled={ranges.length === 1}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addRange}
            className="h-8 text-xs"
          >
            <Plus className="mr-1 h-3 w-3" />
            Add another range
          </Button>

          {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}
          {preview ? (
            <div className="flex justify-between rounded-md bg-muted/40 p-2 text-xs">
              <span className="text-muted-foreground">Will create:</span>
              <span className="font-semibold tabular-nums">
                {preview.count} plots · {preview.totalSqm.toLocaleString()} sqm total
              </span>
            </div>
          ) : null}

          {preview && preview.offPlan.length > 0 ? (
            <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <p>
                {describePlotNumbers(blockLabel, preview.offPlan)} {preview.offPlan.length === 1 ? "isn't" : "aren't"} on the
                layout plan. {preview.offPlan.length === 1 ? "It'll" : "They'll"} be marked “Not on plan” until a new plan
                version includes {preview.offPlan.length === 1 ? "it" : "them"}.
              </p>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!parsed || isSubmitting}>
              {isSubmitting
                ? "Creating…"
                : preview && preview.offPlan.length > 0
                  ? "Add anyway"
                  : `Create ${preview?.count ?? ""} plots`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** "K-6 to K-10", or "K-3, K-7" when the numbers aren't a run. */
function describePlotNumbers(blockLabel: string | undefined, numbers: number[]): string {
  const name = (n: number) => (blockLabel ? `${blockLabel}-${n}` : `Plot ${n}`);
  const sorted = [...numbers].sort((a, b) => a - b);
  const isRun = sorted.every((n, i) => i === 0 || n === sorted[i - 1] + 1);
  if (sorted.length === 1) return name(sorted[0]);
  if (isRun) return `${name(sorted[0])} to ${name(sorted[sorted.length - 1])}`;
  if (sorted.length <= 4) return sorted.map(name).join(", ");
  return `${sorted.slice(0, 3).map(name).join(", ")} and ${sorted.length - 3} more`;
}

function EditPlotDialog({
  plot,
  onClose,
  onSubmit,
  isSubmitting,
}: {
  plot: Plot | null;
  onClose: () => void;
  onSubmit: (plot: Plot, changes: { plot_number?: number; size?: number }) => void;
  isSubmitting?: boolean;
}) {
  const [size, setSize] = useState("");
  const [plotNumber, setPlotNumber] = useState("");

  if (!plot) return null;

  const nextSize = size === "" ? plot.size : Number(size);
  const nextNumber = plotNumber === "" ? plot.plot_number : Number(plotNumber);
  const valid =
    Number.isInteger(nextSize) && nextSize > 0 && Number.isInteger(nextNumber) && nextNumber > 0;
  const changed = nextSize !== plot.size || nextNumber !== plot.plot_number;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || !changed) return;
    onSubmit(plot, {
      ...(nextSize !== plot.size ? { size: nextSize } : {}),
      ...(nextNumber !== plot.plot_number ? { plot_number: nextNumber } : {}),
    });
  };

  return (
    <Dialog
      open={!!plot}
      onOpenChange={(open) => {
        if (!open) {
          setSize("");
          setPlotNumber("");
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit plot {plotName(plot)}</DialogTitle>
          <DialogDescription>
            Currently {plot.size} sqm. Renumbering is allowed while the plot is
            unallocated, as long as the new number is free in this block.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="plot-size">Size (sqm)</Label>
            <NumberInput
              id="plot-size"
              field={{
                value: size === "" ? plot.size : Number(size),
                onChange: (v) => setSize(v === undefined ? "" : String(v)),
                onBlur: () => {},
                name: "plot-size",
                ref: () => {},
              }}
              min={1}
              autoFocus
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="plot-number">Plot number</Label>
            <NumberInput
              id="plot-number"
              field={{
                value: plotNumber === "" ? plot.plot_number : Number(plotNumber),
                onChange: (v) => setPlotNumber(v === undefined ? "" : String(v)),
                onBlur: () => {},
                name: "plot-number",
                ref: () => {},
              }}
              min={1}
              required
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={!valid || !changed || isSubmitting}>
              {isSubmitting ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import type { LayoutShape } from "../../schemas/estate-layout.schema";
import { useUpdateLayoutShape } from "../../hooks/use-estate-layouts";
import {
  MATCH_COLORS,
  MATCH_LABELS,
  layoutErrorMessage,
  shapeName,
} from "../../lib/layout-plan";

/**
 * Fixing one shape (board B5, cut to what the contract supports): set its
 * block and plot number by hand — for a photo, or a label the reader got
 * wrong — or mark it "not a plot" (a gatehouse, a park). The backend rematches
 * and returns the whole layout.
 */
type Props = {
  assetId: string;
  layoutId: string;
  shape: LayoutShape | null;
  /** The estate's blocks, offered as suggestions. */
  blockLabels: string[];
  canManage: boolean;
  onClose: () => void;
};

export function ShapeSheet(props: Props) {
  const { shape, onClose } = props;
  return (
    <Sheet open={shape !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-md">
        {/* Keyed by shape, so the form starts from the clicked shape's label. */}
        {shape ? (
          <ShapeSheetBody key={shape.key} {...props} shape={shape} />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function ShapeSheetBody({
  assetId,
  layoutId,
  shape,
  blockLabels,
  canManage,
  onClose,
}: Props & { shape: LayoutShape }) {
  const save = useUpdateLayoutShape(assetId);
  const [kind, setKind] = useState<"plot" | "ignored">(
    shape.ignored ? "ignored" : "plot",
  );
  const [block, setBlock] = useState(shape.block_label ?? "");
  const [number, setNumber] = useState(
    shape.plot_number != null ? String(shape.plot_number) : "",
  );
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    let body: {
      block_label?: string | null;
      plot_number?: number | null;
      ignored?: boolean;
    };
    if (kind === "ignored") {
      body = { ignored: true };
    } else {
      const n = Number(number);
      if (!number.trim() || !Number.isInteger(n) || n < 1) {
        setError("Type the plot number as it's written on the plan.");
        return;
      }
      body = {
        block_label: block.trim() || null,
        plot_number: n,
        ignored: false,
      };
    }
    setError(null);
    save.mutate(
      { layoutId, shapeKey: shape.key, ...body },
      {
        onSuccess: () => {
          toast.success(
            kind === "ignored" ? "Marked as not a plot" : "Label saved",
          );
          onClose();
        },
        onError: (err) => setError(layoutErrorMessage(err)),
      },
    );
  };

  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle className="flex items-center gap-2">
          {shape.ignored ? "Not a plot" : shapeName(shape)}
          <Badge variant="outline" className="gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: MATCH_COLORS[shape.match] }}
              aria-hidden
            />
            {MATCH_LABELS[shape.match]}
          </Badge>
        </SheetTitle>
        <SheetDescription>
          {shape.label_source === "manual"
            ? "Label set by hand."
            : shape.label_source === "read"
              ? "Label read from the plan."
              : "No label could be read."}
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="pb-1.5 font-medium" />
              <th className="pb-1.5 font-medium">Register</th>
              <th className="pb-1.5 font-medium">Plan</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t">
              <td className="py-1.5 text-muted-foreground">Size</td>
              <td className="py-1.5 tabular-nums">
                {shape.plot_size != null
                  ? `${shape.plot_size.toLocaleString()} sqm`
                  : "No plot record"}
              </td>
              <td className="py-1.5 tabular-nums">
                {shape.area_sqm != null
                  ? `≈ ${Math.round(shape.area_sqm).toLocaleString()} sqm`
                  : "No scale yet"}
              </td>
            </tr>
            <tr className="border-t">
              <td className="py-1.5 text-muted-foreground">Status</td>
              <td className="py-1.5 capitalize">{shape.plot_status ?? "—"}</td>
              <td className="py-1.5" />
            </tr>
          </tbody>
        </table>

        {canManage ? (
          <RadioGroup
            value={kind}
            onValueChange={(v) => setKind(v as "plot" | "ignored")}
            className="gap-3"
          >
            <div className="rounded-md border p-3">
              <Label className="flex items-center gap-2 text-sm font-medium">
                <RadioGroupItem value="plot" />
                It&apos;s a plot
              </Label>
              {kind === "plot" ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="shape-block" className="text-xs">
                      Block
                    </Label>
                    <Input
                      id="shape-block"
                      list="layout-block-labels"
                      value={block}
                      onChange={(e) => setBlock(e.target.value.toUpperCase())}
                      placeholder="A"
                    />
                    <datalist id="layout-block-labels">
                      {blockLabels.map((b) => (
                        <option key={b} value={b} />
                      ))}
                    </datalist>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="shape-number" className="text-xs">
                      Plot number
                    </Label>
                    <Input
                      id="shape-number"
                      inputMode="numeric"
                      value={number}
                      onChange={(e) =>
                        setNumber(e.target.value.replace(/[^0-9]/g, ""))
                      }
                      placeholder="12"
                    />
                  </div>
                </div>
              ) : null}
            </div>
            <div className="rounded-md border p-3">
              <Label className="flex items-center gap-2 text-sm font-medium">
                <RadioGroupItem value="ignored" />
                Not a plot
              </Label>
              <p className="mt-1 pl-6 text-xs text-muted-foreground">
                A road, park, gatehouse or other shape. It&apos;s left out of
                the match and isn&apos;t shown as a plot.
              </p>
            </div>
          </RadioGroup>
        ) : (
          <p className="text-xs text-muted-foreground">
            Staff who manage assets can change labels.
          </p>
        )}

        <p className="text-xs text-muted-foreground">
          This only changes the draft plan. Plot records in the register are not
          edited.
        </p>
        {error ? (
          <p className="text-xs font-medium text-rose-600">{error}</p>
        ) : null}
      </div>

      {canManage ? (
        <SheetFooter className="flex-row justify-end gap-2 border-t">
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </SheetFooter>
      ) : null}
    </>
  );
}

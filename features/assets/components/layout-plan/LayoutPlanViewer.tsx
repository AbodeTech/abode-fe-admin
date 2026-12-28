"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { Layout, LayoutShape } from "../../schemas/estate-layout.schema";
import { shapeColor } from "../../lib/layout-plan";

type ViewerLayout = Pick<Layout, "width" | "height" | "shapes" | "outline" | "block_labels">;

export type ViewerPoint = { label: string; x: number; y: number };

const MIN_SCALE = 1;
const MAX_SCALE = 40;

/**
 * The traced plan as SVG: every shape filled by its match result, with zoom
 * (wheel or buttons) and pan (drag). Plan coordinates are the backend's, y
 * growing downwards, so the viewBox is the plan's own width × height.
 *
 * In pick mode a click reports a plan point instead of selecting a shape —
 * that is how staff place beacons on a plan with no beacon table.
 */
export function LayoutPlanViewer({
  layout,
  isDimmed,
  selectedKey,
  onShapeClick,
  selectedKeys,
  onShapeShiftClick,
  onBoxSelect,
  pickMode = false,
  onPick,
  points = [],
  className,
}: {
  layout: ViewerLayout;
  /** Shapes this returns true for are drawn faded (the list's filter). */
  isDimmed?: (shape: LayoutShape) => boolean;
  selectedKey?: string | null;
  onShapeClick?: (shape: LayoutShape) => void;
  /** Shapes picked for a bulk change, outlined. */
  selectedKeys?: ReadonlySet<string>;
  /** Shift-click on a shape. */
  onShapeShiftClick?: (shape: LayoutShape) => void;
  /** Shift-drag a box: the shapes whose centre falls inside it. */
  onBoxSelect?: (keys: string[]) => void;
  pickMode?: boolean;
  onPick?: (point: { x: number; y: number }) => void;
  /** Beacon markers. */
  points?: ViewerPoint[];
  className?: string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ scale: 1, tx: 0, ty: 0 });
  const drag = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const boxStart = useRef<{ x: number; y: number } | null>(null);
  const [box, setBox] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  const { width, height } = layout;

  // A size for labels and markers in plan units: about a third of a typical plot's side.
  const unit = useMemo(() => {
    const sides = layout.shapes
      .slice(0, 400)
      .map((s) => {
        const xs = s.polygon.map((p) => p[0]);
        const ys = s.polygon.map((p) => p[1]);
        return Math.sqrt((Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)));
      })
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);
    const median = sides[Math.floor(sides.length / 2)];
    return median ? median / 3 : Math.max(width, height) / 80;
  }, [layout.shapes, width, height]);

  /** Client pixel → viewBox coordinates (before our zoom/pan transform). */
  const toViewBox = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: pt.x, y: pt.y };
  }, []);

  const zoomAt = useCallback((factor: number, center?: { x: number; y: number }) => {
    setView((v) => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
      if (scale === MIN_SCALE) return { scale, tx: 0, ty: 0 };
      const c = center ?? { x: width / 2, y: height / 2 };
      const k = scale / v.scale;
      return { scale, tx: c.x - (c.x - v.tx) * k, ty: c.y - (c.y - v.ty) * k };
    });
  }, [width, height]);

  // Wheel zoom needs a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const c = toViewBox(event.clientX, event.clientY) ?? undefined;
      zoomAt(event.deltaY < 0 ? 1.2 : 1 / 1.2, c);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [toViewBox, zoomAt]);

  const toPlan = (p: { x: number; y: number }) => ({ x: (p.x - view.tx) / view.scale, y: (p.y - view.ty) / view.scale });

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const p = toViewBox(event.clientX, event.clientY);
    if (!p) return;
    if (event.shiftKey && onBoxSelect && !pickMode) {
      const q = toPlan(p);
      boxStart.current = q;
      suppressClick.current = false;
      // Keep getting moves and the release even if the pointer leaves the plan.
      event.currentTarget.setPointerCapture?.(event.pointerId);
      return;
    }
    drag.current = { x: p.x, y: p.y, tx: view.tx, ty: view.ty, moved: false };
    suppressClick.current = false;
  };

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (boxStart.current && event.buttons !== 0) {
      const p = toViewBox(event.clientX, event.clientY);
      if (!p) return;
      const q = toPlan(p);
      const s0 = boxStart.current;
      setBox({ x1: Math.min(s0.x, q.x), y1: Math.min(s0.y, q.y), x2: Math.max(s0.x, q.x), y2: Math.max(s0.y, q.y) });
      return;
    }
    const d = drag.current;
    if (!d || event.buttons === 0) return;
    const p = toViewBox(event.clientX, event.clientY);
    if (!p) return;
    const dx = p.x - d.x;
    const dy = p.y - d.y;
    if (!d.moved && Math.hypot(dx, dy) < Math.max(width, height) / 200) return;
    if (!d.moved) {
      d.moved = true;
      (event.target as Element).setPointerCapture?.(event.pointerId);
    }
    setView((v) => (v.scale === MIN_SCALE ? v : { ...v, tx: d.tx + dx, ty: d.ty + dy }));
  };

  const onPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (boxStart.current) {
      boxStart.current = null;
      const b = box;
      setBox(null);
      // A tiny box is a shift-click: the shape's own click handler takes it.
      if (b && (b.x2 - b.x1) * view.scale > Math.max(width, height) / 100) {
        suppressClick.current = true;
        onBoxSelect?.(
          layout.shapes
            .filter((s) => s.center[0] >= b.x1 && s.center[0] <= b.x2 && s.center[1] >= b.y1 && s.center[1] <= b.y2)
            .map((s) => s.key)
        );
      }
      return;
    }
    const d = drag.current;
    drag.current = null;
    if (d?.moved) {
      suppressClick.current = true;
      return;
    }
    if (pickMode && onPick) {
      const p = toViewBox(event.clientX, event.clientY);
      if (!p) return;
      onPick({ x: round((p.x - view.tx) / view.scale), y: round((p.y - view.ty) / view.scale) });
      suppressClick.current = true;
    }
  };

  const showNumbers = layout.shapes.length <= 250 || view.scale >= 2.5;
  const stroke = Math.max(width, height) / 1500;

  return (
    <div className={cn("relative overflow-hidden rounded-md bg-[#2c3a26]", className)}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className={cn("block h-full w-full touch-none select-none", pickMode ? "cursor-crosshair" : view.scale > 1 ? "cursor-grab" : "cursor-default")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          boxStart.current = null;
          drag.current = null;
          setBox(null);
        }}
        role="img"
        aria-label="Layout plan, every traced plot coloured by match result"
      >
        <g transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}>
          {layout.outline && layout.outline.length > 2 ? (
            <polygon
              points={layout.outline.map((p) => p.join(",")).join(" ")}
              fill="#3a4a33"
              stroke="#e5e5e5"
              strokeWidth={stroke * 2}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
          {layout.shapes.map((shape) => {
            const dim = isDimmed?.(shape) ?? false;
            const selected = shape.key === selectedKey || (selectedKeys?.has(shape.key) ?? false);
            return (
              <polygon
                key={shape.key}
                points={shape.polygon.map((p) => p.join(",")).join(" ")}
                fill={shapeColor(shape)}
                fillOpacity={dim ? 0.15 : shape.ignored ? 0.35 : 0.8}
                stroke={selected ? "#ffffff" : "#1f2a1b"}
                strokeWidth={selected ? 3 : 1}
                vectorEffect="non-scaling-stroke"
                className={cn(!pickMode && onShapeClick && "cursor-pointer hover:fill-opacity-100")}
                onClick={(event) => {
                  if (pickMode || suppressClick.current) return;
                  event.stopPropagation();
                  if (event.shiftKey && onShapeShiftClick) onShapeShiftClick(shape);
                  else onShapeClick?.(shape);
                }}
              >
                <title>
                  {shape.plot_number != null
                    ? `${shape.block_label ?? ""}${shape.block_label ? "-" : ""}${shape.plot_number}`
                    : "No label"}
                  {shape.area_sqm != null ? ` · ≈ ${Math.round(shape.area_sqm)} sqm` : ""}
                </title>
              </polygon>
            );
          })}
          {showNumbers
            ? layout.shapes.map((shape) =>
                shape.plot_number != null ? (
                  <text
                    key={`t-${shape.key}`}
                    x={shape.center[0]}
                    y={shape.center[1]}
                    fontSize={unit / Math.sqrt(view.scale)}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#0a0a0a"
                    pointerEvents="none"
                  >
                    {shape.plot_number}
                  </text>
                ) : null
              )
            : null}
          {layout.block_labels.map((b) => (
            <text
              key={`b-${b.label}-${b.x}-${b.y}`}
              x={b.x}
              y={b.y}
              fontSize={unit * 2.2}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#ffffff"
              stroke="#1f2a1b"
              strokeWidth={unit / 6}
              paintOrder="stroke"
              pointerEvents="none"
            >
              {b.label}
            </text>
          ))}
          {box ? (
            <rect
              x={box.x1}
              y={box.y1}
              width={box.x2 - box.x1}
              height={box.y2 - box.y1}
              fill="#ffffff"
              fillOpacity={0.12}
              stroke="#ffffff"
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          ) : null}
          {points.map((p, i) => (
            <g key={`p-${i}`} pointerEvents="none">
              <circle cx={p.x} cy={p.y} r={unit / view.scale} fill="#ef4444" stroke="#fff" strokeWidth={2} vectorEffect="non-scaling-stroke" />
              <text
                x={p.x + (unit * 1.4) / view.scale}
                y={p.y}
                fontSize={(unit * 1.4) / view.scale}
                fontWeight={600}
                fill="#ffffff"
                stroke="#1f2a1b"
                strokeWidth={unit / 8 / view.scale}
                paintOrder="stroke"
                dominantBaseline="central"
              >
                {p.label || `Beacon ${i + 1}`}
              </text>
            </g>
          ))}
        </g>
      </svg>

      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <Button type="button" size="icon" variant="secondary" className="h-8 w-8" aria-label="Zoom in" onClick={() => zoomAt(1.5)}>
          <Plus className="h-4 w-4" />
        </Button>
        <Button type="button" size="icon" variant="secondary" className="h-8 w-8" aria-label="Zoom out" onClick={() => zoomAt(1 / 1.5)}>
          <Minus className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="secondary"
          className="h-8 w-8"
          aria-label="Fit plan"
          onClick={() => setView({ scale: 1, tx: 0, ty: 0 })}
        >
          <Maximize2 className="h-4 w-4" />
        </Button>
      </div>
      {pickMode ? (
        <div className="pointer-events-none absolute left-2 top-2 rounded bg-black/70 px-2 py-1 text-xs text-white">
          Click the beacon&apos;s position on the plan
        </div>
      ) : null}
    </div>
  );
}

function round(n: number) {
  return Math.round(n * 100) / 100;
}

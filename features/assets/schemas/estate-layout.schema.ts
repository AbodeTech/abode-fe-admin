import { z } from 'zod';

/* ============================================================
 * Estate layout map — the surveyor's plan, read into plot shapes and
 * matched to the estate's blocks and plots.
 *
 * Mirrors abode-be-v2 docs/domain/estate-layout-map.md ("Layout (admin
 * shape)"). The published layout never changes plot records; it links each
 * traced shape to a plot by block label + plot number.
 *
 *   GET    /admin/assets/:asset_id/layouts             → LayoutsResponse
 *   POST   /admin/assets/:asset_id/layouts             → Layout
 *   GET    /admin/assets/:asset_id/layouts/plot-flags  → PlotFlags
 *   PATCH  /admin/layouts/:layout_id/beacons           → Layout
 *   PATCH  /admin/layouts/:layout_id/shapes/:key       → Layout
 *   POST   /admin/layouts/:layout_id/publish           → Layout
 *   PATCH  /admin/layouts/:layout_id/visibility        → Layout
 *   DELETE /admin/layouts/:layout_id                   → { ok: true }
 * ============================================================ */

export const LAYOUT_FILE_KINDS = ['pdf', 'dxf', 'image'] as const;
export type LayoutFileKind = (typeof LAYOUT_FILE_KINDS)[number];

export const SHAPE_MATCHES = ['match', 'size_differs', 'no_record', 'no_label'] as const;
export type ShapeMatch = (typeof SHAPE_MATCHES)[number];

export const LAYOUT_VISIBILITIES = ['counts', 'plots'] as const;
export const LayoutVisibilitySchema = z.enum(LAYOUT_VISIBILITIES);
export type LayoutVisibility = z.infer<typeof LayoutVisibilitySchema>;

const PointSchema = z.tuple([z.number(), z.number()]);
export type PlanPoint = z.infer<typeof PointSchema>;

const CheckStatusSchema = z.enum(['ok', 'warning', 'blocking']);
export type CheckStatus = z.infer<typeof CheckStatusSchema>;

export const LayoutShapeSchema = z.looseObject({
  key: z.string(),
  polygon: z.array(PointSchema),
  center: PointSchema,
  block_label: z.string().nullable(),
  plot_number: z.number().nullable(),
  label_source: z.enum(['read', 'manual']).nullable(),
  area_sqm: z.number().nullable(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  plot_id: z.string().nullable(),
  plot_size: z.number().nullable(),
  plot_status: z.enum(['available', 'allocated']).nullable(),
  match: z.enum(SHAPE_MATCHES),
  ignored: z.boolean(),
});
export type LayoutShape = z.infer<typeof LayoutShapeSchema>;

export const LayoutBeaconSchema = z.looseObject({
  label: z.string(),
  x: z.number(),
  y: z.number(),
  easting: z.number(),
  northing: z.number(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
});
export type LayoutBeacon = z.infer<typeof LayoutBeaconSchema>;

export const LayoutCheckSchema = z.looseObject({
  key: z.enum(['blocks', 'plots', 'land', 'sizes', 'beacons']),
  title: z.string(),
  status: CheckStatusSchema,
  summary: z.string(),
  rows: z.array(
    z.looseObject({
      label: z.string(),
      plan: z.union([z.number(), z.string()]).nullable(),
      system: z.union([z.number(), z.string()]).nullable(),
      status: CheckStatusSchema,
    })
  ),
});
export type LayoutCheck = z.infer<typeof LayoutCheckSchema>;

export const NotOnPlanPlotSchema = z.looseObject({
  plot_id: z.string(),
  block_label: z.string(),
  plot_number: z.number(),
  size: z.number(),
  status: z.enum(['available', 'allocated']),
});
export type NotOnPlanPlot = z.infer<typeof NotOnPlanPlotSchema>;

export const LayoutSchema = z.looseObject({
  _id: z.string(),
  asset_id: z.string(),
  version: z.number(),
  status: z.enum(['draft', 'published', 'archived']),
  source: z.looseObject({
    url: z.string(),
    file_name: z.string(),
    kind: z.enum(LAYOUT_FILE_KINDS),
    pages: z.number().nullable().optional(),
  }),
  width: z.number(),
  height: z.number(),
  text_found: z.boolean(),
  utm_zone: z.union([z.literal(31), z.literal(32)]).nullable(),
  beacons: z.array(LayoutBeaconSchema),
  beacons_source: z.enum(['read', 'manual']).nullable(),
  scale: z.looseObject({ sqm_per_unit2: z.number(), fit_error_m: z.number() }).nullable(),
  shapes: z.array(LayoutShapeSchema),
  block_labels: z.array(z.looseObject({ label: z.string(), x: z.number(), y: z.number() })).default([]),
  outline: z.array(PointSchema).nullable().default(null),
  match: z.looseObject({
    match: z.number(),
    size_differs: z.number(),
    no_record: z.number(),
    no_label: z.number(),
    not_on_plan: z.number(),
    not_on_plan_allocated: z.number(),
  }),
  not_on_plan: z.array(NotOnPlanPlotSchema).default([]),
  checks: z.array(LayoutCheckSchema).default([]),
  visibility: LayoutVisibilitySchema,
  warnings: z.array(z.string()).default([]),
  created_by: z.string().nullable().optional(),
  createdAt: z.string(),
  published_at: z.string().nullable(),
  published_by: z.string().nullable(),
  published_by_name: z.string().nullable().optional(),
  created_by_name: z.string().nullable().optional(),
});
export type Layout = z.infer<typeof LayoutSchema>;

/** An archived version, as `GET /admin/assets/:id/layouts` lists them (latest 20). */
export const LayoutSummarySchema = z.looseObject({
  _id: z.string(),
  version: z.number().optional(),
  status: z.string().optional(),
  file_name: z.string().optional(),
  source: z.looseObject({ file_name: z.string().optional() }).optional(),
  createdAt: z.string().optional(),
  published_at: z.string().nullable().optional(),
  published_by_name: z.string().nullable().optional(),
});
export type LayoutSummary = z.infer<typeof LayoutSummarySchema>;

export const LayoutsResponseSchema = z.object({
  draft: LayoutSchema.nullable(),
  published: LayoutSchema.nullable(),
  history: z.array(LayoutSummarySchema).default([]),
});
export type LayoutsResponse = z.infer<typeof LayoutsResponseSchema>;

export const PlotFlagsSchema = z.object({
  has_published: z.boolean(),
  not_on_plan: z.array(z.string()),
  on_plan: z.array(z.string()),
});
export type PlotFlags = z.infer<typeof PlotFlagsSchema>;

export const DeleteLayoutResultSchema = z.looseObject({ ok: z.boolean() });

/* -------------------- request bodies (exact DTO fields) -------------------- */

export type CreateLayoutBody = { file_url: string; file_name: string; file_kind?: LayoutFileKind };
export type BeaconInput = { label: string; x: number; y: number; easting: number; northing: number };
export type UpdateBeaconsBody = { utm_zone: 31 | 32; beacons: BeaconInput[] };
export type UpdateShapeBody = { block_label?: string | null; plot_number?: number | null; ignored?: boolean };
export type SetShapesBlockBody = { keys: string[]; block_label: string };
export type PublishLayoutBody = { visibility: LayoutVisibility; publish_anyway?: boolean };

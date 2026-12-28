import { MockHttpError, type MockRoutes } from '../router';
import { assetPlots, findActiveAsset } from './assets';

/* ============================================================
 * Estate layout plan — mirrors abode-be-v2 docs/domain/estate-layout-map.md.
 *
 *   GET    /admin/assets/:assetId/layouts(/plot-flags)
 *   POST   /admin/assets/:assetId/layouts
 *   PATCH  /admin/layouts/:layoutId/beacons | /shapes | /shapes/:key | /visibility
 *   POST   /admin/layouts/:layoutId/publish
 *   DELETE /admin/layouts/:layoutId
 *
 * 🚧 Provisional until the backend lands on staging. The "read" is faked: a
 * plan is drawn from the asset's own plot records, one column per block, with
 * deliberate differences so every review state shows — the first allocated
 * plot is left off (blocks publishing), one plot is drawn too big, one shape
 * has no record, one has no label. A photo upload (JPG/PNG) has no labels.
 * Drafts start without beacons so the "Beacons needed" flow shows.
 *
 * Seeded: Aviation City (…a1) has a draft. Other assets start empty.
 * ============================================================ */

type Shape = {
  key: string;
  polygon: [number, number][];
  center: [number, number];
  block_label: string | null;
  plot_number: number | null;
  label_source: 'read' | 'manual' | null;
  area_sqm: number | null;
  lat: number | null;
  lng: number | null;
  plot_id: string | null;
  plot_size: number | null;
  plot_status: 'available' | 'allocated' | null;
  match: 'match' | 'size_differs' | 'no_record' | 'no_label';
  ignored: boolean;
};

type Beacon = { label: string; x: number; y: number; easting: number; northing: number; lat: number; lng: number };
type Status = 'ok' | 'warning' | 'blocking';
type Check = {
  key: 'blocks' | 'plots' | 'land' | 'sizes' | 'beacons';
  title: string;
  status: Status;
  summary: string;
  rows: { label: string; plan: number | string | null; system: number | string | null; status: Status }[];
};

type Layout = {
  _id: string;
  asset_id: string;
  version: number;
  status: 'draft' | 'published' | 'archived';
  source: { url: string; file_name: string; kind: 'pdf' | 'dxf' | 'image'; pages: number };
  width: number;
  height: number;
  text_found: boolean;
  utm_zone: 31 | 32 | null;
  beacons: Beacon[];
  beacons_source: 'read' | 'manual' | null;
  scale: { sqm_per_unit2: number; fit_error_m: number } | null;
  shapes: Shape[];
  block_labels: { label: string; x: number; y: number }[];
  outline: [number, number][] | null;
  match: { match: number; size_differs: number; no_record: number; no_label: number; not_on_plan: number; not_on_plan_allocated: number };
  not_on_plan: { plot_id: string; block_label: string; plot_number: number; size: number; status: 'available' | 'allocated' }[];
  checks: Check[];
  visibility: 'counts' | 'plots';
  warnings: string[];
  created_by: string;
  createdAt: string;
  published_at: string | null;
  published_by: string | null;
};

type Store = { draft: Layout | null; published: Layout | null; archived: Layout[] };

const stores = new Map<string, Store>();
let seq = 0;

function storeFor(assetId: string): Store {
  let store = stores.get(assetId);
  if (!store) {
    store = { draft: null, published: null, archived: [] };
    stores.set(assetId, store);
    if (assetId === '665faaaa00000000000000a1') {
      store.draft = buildLayout(assetId, 1, { url: 'https://res.cloudinary.com/demo/raw/upload/aviation-city-layout.pdf', file_name: 'Aviation City Layout.pdf', kind: 'pdf' });
    }
  }
  return store;
}

function polygonArea(points: [number, number][]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

function rect(x: number, y: number, w: number, h: number): [number, number][] {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

/** Draws the plan from the asset's plot records. One plan unit is one metre. */
function buildLayout(assetId: string, version: number, source: { url: string; file_name: string; kind: 'pdf' | 'dxf' | 'image' }): Layout {
  const plots = assetPlots(assetId);
  const byBlock = new Map<string, typeof plots>();
  for (const p of plots) byBlock.set(p.block_label, [...(byBlock.get(p.block_label) ?? []), p]);

  const textFound = source.kind !== 'image';
  const shapes: Shape[] = [];
  const blockLabels: Layout['block_labels'] = [];
  const firstAllocated = plots.find((p) => p.status === 'allocated');
  let x = 40;
  let maxY = 0;
  let n = 0;

  const add = (polygon: [number, number][], block: string | null, number: number | null) => {
    n += 1;
    const xs = polygon.map((p) => p[0]);
    const ys = polygon.map((p) => p[1]);
    shapes.push({
      key: `s${n}`,
      polygon,
      center: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2],
      block_label: textFound ? block : null,
      plot_number: textFound ? number : null,
      label_source: textFound && number != null ? 'read' : null,
      area_sqm: null,
      lat: null,
      lng: null,
      plot_id: null,
      plot_size: null,
      plot_status: null,
      match: 'no_label',
      ignored: false,
    });
  };

  const sortedBlocks = [...byBlock.keys()].sort();
  for (const label of sortedBlocks) {
    const blockPlots = (byBlock.get(label) ?? []).sort((a, b) => a.plot_number - b.plot_number);
    // The last block's letter "wasn't found": its shapes come back with numbers but no block.
    const noLetter = sortedBlocks.length > 1 && label === sortedBlocks[sortedBlocks.length - 1];
    const side = Math.sqrt(blockPlots[0]?.size ?? 400);
    const w = side * 0.8;
    const h = (blockPlots[0]?.size ?? 400) / w;
    if (!noLetter) blockLabels.push({ label, x: x + w, y: 30 });
    let lastRow = 0;
    blockPlots.forEach((p, i) => {
      if (firstAllocated && p._id === firstAllocated._id) return;
      const col = i % 2;
      const row = Math.floor(i / 2);
      lastRow = row;
      // The third plot of the first block is drawn ~30% too big.
      const grow = label === sortedBlocks[0] && p.plot_number === 3 ? 1.3 : 1;
      add(rect(x + col * w, 60 + row * h, w, h * grow), noLetter ? null : label, p.plot_number);
    });
    // One extra labelled shape with no plot record, then one with no label.
    const extraY = 60 + (lastRow + 1) * h + 10;
    if (label === sortedBlocks[sortedBlocks.length - 1]) {
      add(rect(x, extraY, w, h), label, (blockPlots[blockPlots.length - 1]?.plot_number ?? 0) + 1);
      add(rect(x + w, extraY, w, h), null, null);
    }
    maxY = Math.max(maxY, extraY + h);
    x += w * 2 + 30;
  }

  const width = Math.max(x + 10, 200);
  const height = Math.max(maxY + 40, 200);
  const layout: Layout = {
    _id: `layout-${++seq}`,
    asset_id: assetId,
    version,
    status: 'draft',
    source: { ...source, pages: 1 },
    width,
    height,
    text_found: textFound,
    utm_zone: null,
    beacons: [],
    beacons_source: null,
    scale: null,
    shapes,
    block_labels: blockLabels,
    outline: rect(20, 20, width - 30, height - 30),
    match: { match: 0, size_differs: 0, no_record: 0, no_label: 0, not_on_plan: 0, not_on_plan_allocated: 0 },
    not_on_plan: [],
    checks: [],
    visibility: 'counts',
    warnings: [],
    created_by: 'mock-admin',
    createdAt: new Date().toISOString(),
    published_at: null,
    published_by: null,
  };
  return rematch(layout);
}

/** The contract's match rules and checks, against the live plot records. */
function rematch(layout: Layout): Layout {
  const plots = assetPlots(layout.asset_id);
  const key = (b: string | null, num: number | null) => `${b ?? ''}#${num ?? ''}`;
  const byKey = new Map(plots.map((p) => [key(p.block_label, p.plot_number), p]));
  const linked = new Set<string>();

  for (const s of layout.shapes) {
    s.area_sqm = layout.scale ? Math.round(polygonArea(s.polygon) * layout.scale.sqm_per_unit2) : null;
    s.lat = layout.scale ? 7.1 + s.center[1] / -111_000 : null;
    s.lng = layout.scale ? 3.35 + s.center[0] / 111_000 : null;
    const plot = s.plot_number != null && !s.ignored ? byKey.get(key(s.block_label, s.plot_number)) : undefined;
    s.plot_id = plot?._id ?? null;
    s.plot_size = plot?.size ?? null;
    s.plot_status = plot?.status ?? null;
    if (plot) linked.add(plot._id);
    if (s.plot_number == null) s.match = 'no_label';
    else if (!plot) s.match = 'no_record';
    else if (s.area_sqm != null && Math.abs(s.area_sqm - plot.size) / plot.size > 0.1) s.match = 'size_differs';
    else s.match = 'match';
  }

  const live = layout.shapes.filter((s) => !s.ignored);
  layout.not_on_plan = plots
    .filter((p) => !linked.has(p._id))
    .map((p) => ({ plot_id: p._id, block_label: p.block_label, plot_number: p.plot_number, size: p.size, status: p.status }));
  layout.match = {
    match: live.filter((s) => s.match === 'match').length,
    size_differs: live.filter((s) => s.match === 'size_differs').length,
    no_record: live.filter((s) => s.match === 'no_record').length,
    no_label: live.filter((s) => s.match === 'no_label').length,
    not_on_plan: layout.not_on_plan.length,
    not_on_plan_allocated: layout.not_on_plan.filter((p) => p.status === 'allocated').length,
  };

  const blocksSystem = [...new Set(plots.map((p) => p.block_label))].sort();
  const blocksPlan = new Set(live.map((s) => s.block_label).filter(Boolean) as string[]);
  const asset = findActiveAsset(layout.asset_id);
  const traced = live.reduce((sum, s) => sum + (s.area_sqm ?? 0), 0);
  const totalLand = asset?.total_land_sqm ?? null;
  const sizes = [...new Set(plots.map((p) => p.size))].sort((a, b) => a - b);
  const m = layout.match;

  layout.checks = [
    {
      key: 'blocks',
      title: 'Block inventory',
      status: blocksSystem.every((b) => blocksPlan.has(b)) ? 'ok' : 'warning',
      summary: `${blocksPlan.size} blocks on the plan, ${blocksSystem.length} in the system.`,
      rows: blocksSystem.map((b) => {
        const planCount = live.filter((s) => s.block_label === b).length;
        const systemCount = plots.filter((p) => p.block_label === b).length;
        return { label: `Block ${b}`, plan: planCount, system: systemCount, status: planCount === systemCount ? 'ok' : 'warning' };
      }),
    },
    {
      key: 'plots',
      title: 'Plot inventory',
      status: m.not_on_plan_allocated > 0 ? 'blocking' : m.not_on_plan + m.no_record + m.no_label + m.size_differs > 0 ? 'warning' : 'ok',
      summary:
        m.not_on_plan_allocated > 0
          ? `${m.not_on_plan_allocated} allocated plot${m.not_on_plan_allocated === 1 ? " isn't" : "s aren't"} on the plan.`
          : `${m.match} of ${plots.length} plots match the plan.`,
      rows: [
        { label: 'Match', plan: m.match, system: null, status: 'ok' },
        { label: 'Size differs', plan: m.size_differs, system: null, status: m.size_differs ? 'warning' : 'ok' },
        { label: 'No plot record', plan: m.no_record, system: null, status: m.no_record ? 'warning' : 'ok' },
        { label: 'No label', plan: m.no_label, system: null, status: m.no_label ? 'warning' : 'ok' },
        { label: 'Not on plan', plan: null, system: m.not_on_plan, status: m.not_on_plan_allocated ? 'blocking' : m.not_on_plan ? 'warning' : 'ok' },
      ],
    },
    {
      key: 'land',
      title: 'Land account',
      status: layout.scale && totalLand && traced > totalLand ? 'warning' : 'ok',
      summary: layout.scale
        ? `Traced plots cover ${traced.toLocaleString()} sqm${totalLand ? ` of ${totalLand.toLocaleString()} sqm total land` : ''}.`
        : 'Needs beacons to measure.',
      rows: [{ label: 'Plot area', plan: layout.scale ? traced : null, system: totalLand, status: 'ok' }],
    },
    {
      key: 'sizes',
      title: 'Sqm sizes',
      status: 'ok',
      summary: layout.scale ? 'Traced shapes per size against plot records per size.' : 'Needs beacons to measure.',
      rows: sizes.map((size) => ({
        label: `${size} sqm`,
        plan: layout.scale ? live.filter((s) => s.area_sqm != null && Math.abs(s.area_sqm - size) / size <= 0.1).length : null,
        system: plots.filter((p) => p.size === size).length,
        status: 'ok' as Status,
      })),
    },
    {
      key: 'beacons',
      title: 'Beacons',
      status: layout.beacons.length < 3 ? 'blocking' : layout.scale && layout.scale.fit_error_m >= 2 ? 'warning' : 'ok',
      summary:
        layout.beacons.length < 3
          ? 'No beacons yet: at least 3 are needed to place the plan on the land.'
          : `${layout.beacons.length} beacons · fit error ${layout.scale?.fit_error_m.toFixed(2)} m.`,
      rows: layout.beacons.map((b) => ({ label: b.label, plan: `${b.x}, ${b.y}`, system: `${b.easting}, ${b.northing}`, status: 'ok' as Status })),
    },
  ];
  return layout;
}

function findLayout(layoutId: string): { store: Store; layout: Layout } {
  for (const store of stores.values()) {
    for (const layout of [store.draft, store.published, ...store.archived]) {
      if (layout && layout._id === layoutId) return { store, layout };
    }
  }
  throw new MockHttpError(404, 'Layout not found', 'LAYOUT_NOT_FOUND');
}

function requireDraft(layoutId: string) {
  const found = findLayout(layoutId);
  if (found.layout.status !== 'draft') throw new MockHttpError(400, 'Only a draft can be changed', 'LAYOUT_NOT_DRAFT');
  return found;
}

function summary(l: Layout) {
  return { _id: l._id, version: l.version, status: l.status, file_name: l.source.file_name, createdAt: l.createdAt, published_at: l.published_at };
}

export const estateLayoutRoutes: MockRoutes = {
  'GET /admin/assets/:assetId/layouts': ({ params }) => {
    if (!findActiveAsset(params.assetId)) throw new MockHttpError(404, 'Asset not found', 'ASSET_NOT_FOUND');
    const store = storeFor(params.assetId);
    if (store.draft) rematch(store.draft);
    if (store.published) rematch(store.published);
    return { draft: store.draft, published: store.published, history: store.archived.map(summary) };
  },

  'GET /admin/assets/:assetId/layouts/plot-flags': ({ params }) => {
    const store = storeFor(params.assetId);
    if (!store.published) return { has_published: false, not_on_plan: [], on_plan: [] };
    const layout = rematch(store.published);
    const on = layout.shapes.flatMap((s) => (s.plot_id && !s.ignored ? [s.plot_id] : []));
    return { has_published: true, not_on_plan: layout.not_on_plan.map((p) => p.plot_id), on_plan: on };
  },

  'POST /admin/assets/:assetId/layouts': ({ params, body }) => {
    const { file_url, file_name, file_kind } = (body ?? {}) as { file_url?: string; file_name?: string; file_kind?: 'pdf' | 'dxf' | 'image' };
    if (!file_url?.startsWith('https://res.cloudinary.com/')) {
      throw new MockHttpError(400, 'The file must be uploaded to Cloudinary', 'LAYOUT_FILE_URL_NOT_ALLOWED');
    }
    const name = file_name ?? 'layout';
    if (/flyer|contract/i.test(name)) throw new MockHttpError(400, 'Nothing plot-like was found', 'LAYOUT_NO_SHAPES');
    const kind = file_kind ?? (/\.dxf$/i.test(name) ? 'dxf' : /\.(png|jpe?g)$/i.test(name) ? 'image' : /\.pdf$/i.test(name) ? 'pdf' : null);
    if (!kind) throw new MockHttpError(400, 'Not a PDF, DXF, JPG or PNG', 'LAYOUT_FILE_UNREADABLE');
    const store = storeFor(params.assetId);
    const version = store.draft?.version ?? Math.max(store.published?.version ?? 0, ...store.archived.map((a) => a.version)) + 1;
    store.draft = buildLayout(params.assetId, version, { url: file_url, file_name: name, kind });
    return store.draft;
  },

  'PATCH /admin/layouts/:layoutId/beacons': ({ params, body }) => {
    const { layout } = requireDraft(params.layoutId);
    const { utm_zone, beacons } = (body ?? {}) as { utm_zone: 31 | 32; beacons: Omit<Beacon, 'lat' | 'lng'>[] };
    if (!Array.isArray(beacons) || beacons.length < 3) throw new MockHttpError(400, 'At least 3 beacons are needed', 'LAYOUT_BEACONS_INVALID');
    layout.utm_zone = utm_zone;
    layout.beacons = beacons.map((b) => ({ ...b, lat: 7.1 - b.y / 111_000, lng: 3.35 + b.x / 111_000 }));
    layout.beacons_source = 'manual';
    layout.scale = { sqm_per_unit2: 1, fit_error_m: 0.42 };
    return rematch(layout);
  },

  'PATCH /admin/layouts/:layoutId/shapes/:key': ({ params, body }) => {
    const { layout } = requireDraft(params.layoutId);
    const shape = layout.shapes.find((s) => s.key === params.key);
    if (!shape) throw new MockHttpError(404, 'Shape not found', 'LAYOUT_SHAPE_NOT_FOUND');
    const patch = (body ?? {}) as { block_label?: string | null; plot_number?: number | null; ignored?: boolean };
    if (patch.block_label !== undefined) shape.block_label = patch.block_label;
    if (patch.plot_number !== undefined) shape.plot_number = patch.plot_number;
    if (patch.block_label !== undefined || patch.plot_number !== undefined) shape.label_source = 'manual';
    if (patch.ignored !== undefined) shape.ignored = patch.ignored;
    return rematch(layout);
  },

  'PATCH /admin/layouts/:layoutId/shapes': ({ params, body }) => {
    const { layout } = requireDraft(params.layoutId);
    const { keys, block_label } = (body ?? {}) as { keys?: string[]; block_label?: string };
    if (!Array.isArray(keys) || keys.length === 0 || !block_label?.trim()) {
      throw new MockHttpError(400, 'keys and block_label are required', 'LAYOUT_SHAPES_INVALID');
    }
    const wanted = new Set(keys);
    for (const s of layout.shapes) {
      if (!wanted.has(s.key)) continue;
      s.block_label = block_label.trim();
      s.label_source = 'manual';
    }
    return rematch(layout);
  },

  'POST /admin/layouts/:layoutId/publish': ({ params, body }) => {
    const { store, layout } = requireDraft(params.layoutId);
    const { visibility, publish_anyway } = (body ?? {}) as { visibility: 'counts' | 'plots'; publish_anyway?: boolean };
    rematch(layout);
    if (!publish_anyway && layout.match.not_on_plan_allocated > 0) {
      throw new MockHttpError(409, 'Allocated plots are not on the plan', 'LAYOUT_BLOCKED');
    }
    if (!publish_anyway && layout.beacons.length < 3) throw new MockHttpError(400, 'Beacons are missing', 'LAYOUT_NO_SCALE');
    if (store.published) store.archived.unshift({ ...store.published, status: 'archived' });
    layout.status = 'published';
    layout.visibility = visibility;
    layout.published_at = new Date().toISOString();
    layout.published_by = 'mock-admin';
    store.published = layout;
    store.draft = null;
    return layout;
  },

  'PATCH /admin/layouts/:layoutId/visibility': ({ params, body }) => {
    const { layout } = findLayout(params.layoutId);
    if (layout.status !== 'published') throw new MockHttpError(400, 'Only the published layout', 'LAYOUT_NOT_PUBLISHED');
    layout.visibility = ((body ?? {}) as { visibility: 'counts' | 'plots' }).visibility;
    return layout;
  },

  'DELETE /admin/layouts/:layoutId': ({ params }) => {
    const { store } = requireDraft(params.layoutId);
    store.draft = null;
    return { ok: true };
  },
};

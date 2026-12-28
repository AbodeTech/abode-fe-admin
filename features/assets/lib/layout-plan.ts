import { ApiClientError } from '@/lib/api-client';

import type { Layout, LayoutFileKind, LayoutShape, LayoutVisibility, ShapeMatch } from '../schemas/estate-layout.schema';

/* ============================================================
 * Layout plan — wording, colours and file rules shared by the panel on
 * Blocks & Plots and the review page. Wording follows the approved boards.
 * ============================================================ */

export const LAYOUT_MAX_BYTES = 25 * 1024 * 1024;

/** What the backend can read. DWG isn't in the contract, so it isn't offered. */
export const LAYOUT_ACCEPT: Record<string, string[]> = {
  'application/pdf': ['.pdf'],
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'application/dxf': ['.dxf'],
  'image/vnd.dxf': ['.dxf'],
  'application/octet-stream': ['.dxf'],
};

export const LAYOUT_FILE_TYPES_TEXT = 'PDF, DXF, PNG or JPG';

/** E1 wording. */
export const BAD_FILE_MESSAGE = `This file can't be used. Upload a ${LAYOUT_FILE_TYPES_TEXT} under 25 MB.`;

export function layoutFileKind(fileName: string): LayoutFileKind | null {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'dxf') return 'dxf';
  if (ext === 'png' || ext === 'jpg' || ext === 'jpeg') return 'image';
  return null;
}

/** Client-side E1 check, before anything is uploaded. */
export function checkLayoutFile(file: File): string | null {
  if (!layoutFileKind(file.name) || file.size > LAYOUT_MAX_BYTES) return BAD_FILE_MESSAGE;
  return null;
}

export function fileNameFromUrl(url: string): string {
  try {
    const last = new URL(url).pathname.split('/').pop() ?? '';
    return decodeURIComponent(last) || 'Estate layout';
  } catch {
    return 'Estate layout';
  }
}

export const VISIBILITY_LABELS: Record<LayoutVisibility, string> = {
  counts: 'Show how many are left',
  plots: 'Show which plots are free',
};

export const MATCH_LABELS: Record<ShapeMatch, string> = {
  match: 'Matches',
  size_differs: 'Size differs',
  no_record: 'No plot record',
  no_label: 'No label',
};

/** The review board's legend colours. */
export const MATCH_COLORS: Record<ShapeMatch, string> = {
  match: '#4FC9D8',
  size_differs: '#F7D21E',
  no_record: '#F08A2C',
  no_label: '#DB4C95',
};
export const IGNORED_COLOR = '#8A8F87';

export function shapeColor(shape: Pick<LayoutShape, 'match' | 'ignored'>): string {
  return shape.ignored ? IGNORED_COLOR : MATCH_COLORS[shape.match];
}

export function shapeName(shape: Pick<LayoutShape, 'block_label' | 'plot_number'>): string {
  if (shape.plot_number == null) return 'No label';
  return shape.block_label ? `${shape.block_label}-${shape.plot_number}` : `Plot ${shape.plot_number}`;
}

export function labelsRead(layout: Pick<Layout, 'shapes'>): { read: number; total: number } {
  const shapes = layout.shapes.filter((s) => !s.ignored);
  return { read: shapes.filter((s) => s.plot_number != null).length, total: shapes.length };
}

export function blockingChecks(layout: Pick<Layout, 'checks'>) {
  return layout.checks.filter((c) => c.status === 'blocking');
}

export function formatLayoutDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Turns a layout API failure into what the boards say. The contract's codes
 * arrive on `ApiClientError.code`; anything else falls back to the server's
 * own message.
 */
export function layoutErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.statusCode === 403) return "You don't have permission to change the layout plan.";
    switch (error.code) {
      case 'LAYOUT_FILE_UNREADABLE':
        return `${BAD_FILE_MESSAGE} It may be encrypted or damaged.`;
      case 'LAYOUT_FILE_TOO_LARGE':
        return BAD_FILE_MESSAGE;
      case 'LAYOUT_FILE_URL_NOT_ALLOWED':
        return "This file can't be used from that link. Upload the file here instead.";
      case 'LAYOUT_NO_SHAPES':
        return "No plots were found in this file. Check it's the surveyed layout plan, not a flyer or a contract.";
      case 'LAYOUT_BLOCKED':
        return "Can't publish yet: allocated plots aren't on the plan. Fix them in Match plots, or tick “Publish anyway”.";
      case 'LAYOUT_NO_SCALE':
        return "Beacons needed: the plan can't be placed on the land without them. Add 3 beacons, or tick “Publish anyway”.";
    }
    return error.message;
  }
  return error instanceof Error ? error.message : 'Something went wrong';
}

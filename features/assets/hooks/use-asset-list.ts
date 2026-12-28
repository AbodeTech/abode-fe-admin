'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { apiDelete, apiGetPaged } from '@/lib/api-client';
import { exportToCsv, type CsvColumn } from '@/lib/utils/export-csv';

import { AssetSchema, OFFER_TYPE_LABELS, VISIBILITY_LABELS, type Asset } from '../schemas/asset.schema';
import { assetKeys, type AssetListFilters } from './query-keys';

export const DEFAULT_ASSET_LIMIT = 20;

type AssetFilters = Omit<AssetListFilters, 'page' | 'limit'>;

function fetchAssetPage(filters: AssetFilters, page: number, limit: number) {
  return apiGetPaged('/admin/assets', AssetSchema, {
    params: {
      page,
      limit,
      search: filters.search || undefined,
      visibility: filters.visibility,
      offer_type: filters.offer_type,
      include_deleted: filters.include_deleted || undefined,
    },
  });
}

/**
 * GET /admin/assets — one row per asset, carrying a per-offer summary.
 *
 * There is no flex list and no full-ownership list: an asset can have both
 * offers, so offer type is a filter facet rather than a separate query.
 *
 * Sorted `createdAt: -1` server-side with no sort parameter (⛔ ticket 16).
 * Soft-deleted assets are excluded unless `include_deleted` is set.
 */
export const useAssetList = (filters?: AssetListFilters) => {
  const { page = 1, limit = DEFAULT_ASSET_LIMIT, ...rest } = filters ?? {};

  return useQuery({
    queryKey: assetKeys.list({ page, limit, ...rest }),
    queryFn: () => fetchAssetPage(rest, page, limit),
  });
};

function csvText(value = '') {
  const text = value.replace(/\r\n?/g, '\n');
  return /^\s*[=+@-]/.test(text) ? "'" + text : text;
}

const columns: CsvColumn<Asset>[] = [
  { header: 'Asset', accessor: (row) => csvText(row.name) },
  { header: 'Location', accessor: (row) => csvText(row.asset_location ?? '') },
  {
    header: 'Offers',
    accessor: (row) => row.offers.map((offer) =>
      `${OFFER_TYPE_LABELS[offer.offer_type]} (${offer.is_active ? 'active' : 'inactive'}, ${offer.size_count} sizes, ${offer.plan_count} plans)`
    ).join(' | '),
  },
  { header: 'SQM inventory active', accessor: (row) => row.sqm_inventory_active ? 'Yes' : 'No' },
  { header: 'Total land (sqm)', accessor: (row) => row.total_land_sqm },
  { header: 'Visibility', accessor: (row) => VISIBILITY_LABELS[row.visibility] },
  { header: 'Deleted', accessor: (row) => row.deleted_at ? 'Yes' : 'No' },
  { header: 'Created', accessor: (row) => csvText(row.createdAt) },
];

export const useAssetExport = () =>
  useMutation({
    mutationFn: async (filters: AssetFilters) => {
      const rows: Asset[] = [];
      const seen = new Set<string>();
      for (let page = 1; ; page++) {
        const { items, meta } = await fetchAssetPage(filters, page, DEFAULT_ASSET_LIMIT);
        for (const asset of items) {
          if (seen.has(asset._id)) throw new Error('Asset list changed. Please retry the download.');
          seen.add(asset._id);
          rows.push(asset);
        }
        if (meta.total == null) throw new Error('Could not verify the asset count.');
        if (rows.length === meta.total) break;
        if (!items.length || rows.length > meta.total) {
          throw new Error('Asset list changed. Please retry the download.');
        }
      }
      if (!rows.length) throw new Error('No assets match these filters.');
      exportToCsv(rows, columns, `assets-${new Date().toISOString().slice(0, 10)}.csv`);
      return rows.length;
    },
  });

/**
 * `.optional()` — confirmed live against staging: the real controller
 * returns `{success: true, message: 'Asset deleted successfully'}` with no
 * `data` key at all, so this envelope's `data` resolves to `undefined`, not
 * an object.
 */
const DeleteAssetResponseSchema = z.looseObject({}).optional();

/**
 * DELETE /admin/assets/:id — a **soft delete**. The BE sets `deleted_at`; the
 * asset drops out of the catalogue but remains queryable with
 * `include_deleted=true`, and any payment plan referencing it still resolves.
 */
export const useDeleteAsset = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (assetId: string) =>
      apiDelete(`/admin/assets/${assetId}`, DeleteAssetResponseSchema),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: assetKeys.lists() });
    },
  });
};

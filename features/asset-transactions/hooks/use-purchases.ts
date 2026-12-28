'use client';

import { useMutation, useQuery } from '@tanstack/react-query';

import { apiGetPaged } from '@/lib/api-client';

import { PurchaseSchema, type Purchase } from '../schemas/purchase.schema';
import { purchaseKeys, type PurchaseListFilters } from './query-keys';

/** Matches production pagination (10 rows per page). */
export const DEFAULT_PURCHASE_LIMIT = 10;

function fetchPurchases(filters: PurchaseListFilters, page: number, limit: number) {
  return apiGetPaged('/admin/transactions', PurchaseSchema, {
    params: { ...filters, search: filters.search || undefined, type: 'purchase', page, limit },
  });
}

/**
 * GET /admin/transactions?type=purchase — every asset purchase, flex and
 * full-ownership, newest first.
 *
 * All filtering is server-side (ticket 24d, landed 2026-08-13). Two notes on
 * the params:
 *
 * - `search` matches the **asset's** name or location **or** the payer. It is
 *   the only search in this app that crosses collections, so an empty result
 *   genuinely means neither side matched.
 * - `sales_type` and `asset_type` both narrow `purchase_details.transaction_kind`
 *   and the BE intersects them, so `dp` + `flex` correctly returns nothing —
 *   flex has no document payments.
 */
export const usePurchases = (filters?: PurchaseListFilters) => {
  const { page = 1, limit = DEFAULT_PURCHASE_LIMIT, ...rest } = filters ?? {};

  return useQuery({
    queryKey: purchaseKeys.list({ page, limit, ...rest }),
    queryFn: () => fetchPurchases(rest, page, limit),
  });
};

export const usePurchaseExport = () =>
  useMutation({
    mutationKey: [...purchaseKeys.lists(), 'export'],
    mutationFn: async (filters: PurchaseListFilters) => {
      const rows = new Map<string, Purchase>();
      let expected: number | undefined;
      for (let page = 1; ; page++) {
        const { items, meta } = await fetchPurchases(filters, page, 250);
        expected ??= meta.total;
        const previous = rows.size;
        for (const row of items) rows.set(row._id, row);
        if (expected == null || meta.total !== expected || rows.size > expected ||
            rows.size !== previous + items.length || (!items.length && rows.size < expected)) {
          throw new Error('Could not verify the full transaction list. Refresh and retry the download.');
        }
        if (rows.size === expected) return Array.from(rows.values());
      }
    },
  });

'use client';

import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client';
import { uploadTicketAttachment } from '@/lib/utils/upload';

import {
  DeleteLayoutResultSchema,
  LayoutSchema,
  LayoutsResponseSchema,
  PlotFlagsSchema,
  type CreateLayoutBody,
  type Layout,
  type LayoutsResponse,
  type LayoutVisibility,
  type PublishLayoutBody,
  type SetShapesBlockBody,
  type UpdateBeaconsBody,
  type UpdateShapeBody,
} from '../schemas/estate-layout.schema';
import { assetKeys } from './query-keys';

/**
 * Estate layout plan. See estate-layout.schema.ts for the routes.
 *
 * Reads need `view_allocations`; writes need `manage_assets`. Every write
 * that returns a Layout puts it straight into the cached `draft` (or
 * `published`) so the review page doesn't flash stale counts while the list
 * refetches.
 */
export const useEstateLayouts = (assetId: string) =>
  useQuery({
    queryKey: assetKeys.layouts(assetId),
    queryFn: () => apiGet(`/admin/assets/${assetId}/layouts`, LayoutsResponseSchema),
    enabled: !!assetId,
  });

export const useLayoutPlotFlags = (assetId: string) =>
  useQuery({
    queryKey: assetKeys.layoutPlotFlags(assetId),
    queryFn: () => apiGet(`/admin/assets/${assetId}/layouts/plot-flags`, PlotFlagsSchema),
    enabled: !!assetId,
    staleTime: 60_000,
  });

function useLayoutCache(assetId: string) {
  const queryClient = useQueryClient();

  const put = useCallback(
    (layout: Layout) => {
      queryClient.setQueryData<LayoutsResponse>(assetKeys.layouts(assetId), (prev) => {
        if (!prev) return prev;
        if (layout.status === 'draft') return { ...prev, draft: layout };
        if (layout.status === 'published') {
          const wasDraft = prev.draft?._id === layout._id;
          return { ...prev, published: layout, draft: wasDraft ? null : prev.draft };
        }
        return prev;
      });
    },
    [queryClient, assetId]
  );

  const invalidate = useCallback(() => {
    // layouts() is the prefix of layoutPlotFlags(), so this refetches both.
    queryClient.invalidateQueries({ queryKey: assetKeys.layouts(assetId) });
  }, [queryClient, assetId]);

  return { put, invalidate };
}

/**
 * Uploads the file to Cloudinary as its real resource type (DXF goes up as
 * `raw`, which the image endpoint would refuse), then asks the backend to read
 * it. The read is synchronous: the POST resolves with the matched draft.
 */
export const useCreateLayout = (assetId: string) => {
  const cache = useLayoutCache(assetId);
  return useMutation({
    mutationFn: (body: CreateLayoutBody) => apiPost(`/admin/assets/${assetId}/layouts`, body, LayoutSchema),
    onSuccess: (layout) => {
      cache.put(layout);
      cache.invalidate();
    },
  });
};

export function useLayoutFileUpload() {
  return useMutation({
    mutationFn: async (file: File): Promise<string> => {
      const result = await uploadTicketAttachment(file, 'assets/layouts');
      const url: string | undefined = result?.secure_url;
      if (!url) throw new Error('Upload succeeded but returned no URL');
      return url;
    },
  });
}

export const useUpdateLayoutBeacons = (assetId: string) => {
  const cache = useLayoutCache(assetId);
  return useMutation({
    mutationFn: ({ layoutId, ...body }: UpdateBeaconsBody & { layoutId: string }) =>
      apiPatch(`/admin/layouts/${layoutId}/beacons`, body, LayoutSchema),
    onSuccess: cache.put,
  });
};

export const useUpdateLayoutShape = (assetId: string) => {
  const cache = useLayoutCache(assetId);
  return useMutation({
    mutationFn: ({ layoutId, shapeKey, ...body }: UpdateShapeBody & { layoutId: string; shapeKey: string }) =>
      apiPatch(`/admin/layouts/${layoutId}/shapes/${encodeURIComponent(shapeKey)}`, body, LayoutSchema),
    onSuccess: cache.put,
  });
};

/** PATCH /admin/layouts/:id/shapes — one block letter for many shapes (a block whose letter wasn't read). */
export const useSetLayoutShapesBlock = (assetId: string) => {
  const cache = useLayoutCache(assetId);
  return useMutation({
    mutationFn: ({ layoutId, ...body }: SetShapesBlockBody & { layoutId: string }) =>
      apiPatch(`/admin/layouts/${layoutId}/shapes`, body, LayoutSchema),
    onSuccess: cache.put,
  });
};

export const usePublishLayout = (assetId: string) => {
  const queryClient = useQueryClient();
  const cache = useLayoutCache(assetId);
  return useMutation({
    mutationFn: ({ layoutId, ...body }: PublishLayoutBody & { layoutId: string }) =>
      apiPost(`/admin/layouts/${layoutId}/publish`, body, LayoutSchema),
    onSuccess: (layout) => {
      cache.put(layout);
      cache.invalidate();
      // The plot table's Layout column and the allocation warning read the flags.
      queryClient.invalidateQueries({ queryKey: assetKeys.plotInventory(assetId) });
    },
  });
};

export const useUpdateLayoutVisibility = (assetId: string) => {
  const cache = useLayoutCache(assetId);
  return useMutation({
    mutationFn: ({ layoutId, visibility }: { layoutId: string; visibility: LayoutVisibility }) =>
      apiPatch(`/admin/layouts/${layoutId}/visibility`, { visibility }, LayoutSchema),
    onSuccess: cache.put,
  });
};

export const useDiscardLayoutDraft = (assetId: string) => {
  const cache = useLayoutCache(assetId);
  return useMutation({
    mutationFn: (layoutId: string) => apiDelete(`/admin/layouts/${layoutId}`, DeleteLayoutResultSchema),
    onSuccess: cache.invalidate,
  });
};

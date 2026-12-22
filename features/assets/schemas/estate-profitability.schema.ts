import { z } from 'zod';

import { OfferTypeSchema } from './asset.schema';

/* ============================================================
 * Estate profitability — GET /admin/assets/:assetId/profitability, the real
 * abode-be-v2 calculation (confirmed field-for-field against
 * `profitability.service.ts`/`profitability.calculator.ts` on staging, PR
 * #82). This replaces the old client-side "accounting basis" toggle
 * (budget/committed/actual/forecast) entirely — the real model recognises
 * exactly one number: an APPROVED incurred/reversal/adjustment event. There
 * is no forecast-vs-actual view switch to reproduce.
 *
 * `ScopeResult` is the one shape reused at every granularity — the asset-wide
 * `summary`, and each row of `by_product`/`by_size` is that same shape plus
 * an identifying key.
 * ============================================================ */

export const ScopeResultSchema = z.object({
  revenue: z.number(),
  received: z.number(),
  direct_cost: z.number(),
  gross_profit: z.number(),
  allocated_opex: z.number(),
  net_profit: z.number(),
  /** null when revenue is 0 — never a fake 0%. */
  margin_pct: z.number().nullable(),
  units: z.number(),
  sqm: z.number(),
  cost_per_total_sqm: z.number().nullable(),
  cost_per_saleable_sqm: z.number().nullable(),
  /*
   * Profit on land sold (decision 2026-12-22). Land costs (acquisition,
   * development, documentation) are charged by the sqm sold; commission and
   * OPEX in full. Defaults keep older API responses parsing.
   */
  land_cost: z.number().default(0),
  cost_of_sale: z.number().default(0),
  land_cost_per_sqm: z.number().nullable().default(null),
  matched_land_cost: z.number().default(0),
  matched_direct_cost: z.number().default(0),
  gross_profit_on_sales: z.number().default(0),
  net_profit_on_sales: z.number().default(0),
  margin_on_sales_pct: z.number().nullable().default(null),
  cost_in_unsold_land: z.number().default(0),
  forecast: z
    .object({
      forecast: z.literal(true),
      unsold_sqm: z.number(),
      unsold_revenue: z.number(),
      total_revenue: z.number(),
      total_cost: z.number(),
      net_profit: z.number(),
      margin_pct: z.number().nullable(),
      warnings: z.array(z.string()).default([]),
    })
    .nullable()
    .default(null),
  complete: z.boolean(),
  warnings: z.array(z.string()).default([]),
});
export type ScopeResult = z.infer<typeof ScopeResultSchema>;
export type SoldOutForecast = NonNullable<ScopeResult["forecast"]>;

/** Whole-estate costs' share for roads and land given to no product. */
export const UnassignedLandCostSchema = z.object({
  amount: z.number(),
  roads_sqm: z.number(),
  idle_sqm: z.number(),
  roads_amount: z.number(),
  idle_amount: z.number(),
});
export type UnassignedLandCost = z.infer<typeof UnassignedLandCostSchema>;

export const ProfitabilityByProductRowSchema = ScopeResultSchema.extend({
  offer_type: OfferTypeSchema,
});
export type ProfitabilityByProductRow = z.infer<typeof ProfitabilityByProductRowSchema>;

export const ProfitabilityBySizeRowSchema = ScopeResultSchema.extend({
  offer_type: OfferTypeSchema,
  size_id: z.string().nullable(),
  size_sqm: z.number().nullable(),
});
export type ProfitabilityBySizeRow = z.infer<typeof ProfitabilityBySizeRowSchema>;

export const CommissionSummarySchema = z.object({
  settled_by_product: z.array(z.object({ offer_type: OfferTypeSchema, amount: z.number() })).default([]),
  settled_total: z.number(),
  awaiting_settlement: z.number(),
});
export type CommissionSummary = z.infer<typeof CommissionSummarySchema>;

/** GET /admin/assets/:assetId/profitability (?as_of=). */
export const EstateProfitabilitySchema = z.object({
  asset: z.object({ id: z.string(), name: z.string() }),
  total_land_sqm: z.number().nullable(),
  /** Land given to active products (not total minus roads). */
  saleable_sqm: z.number().nullable(),
  non_saleable_sqm: z.number().default(0),
  summary: ScopeResultSchema,
  unassigned_land_cost: UnassignedLandCostSchema.nullable().default(null),
  forecast_warnings: z.array(z.string()).default([]),
  by_product: z.array(ProfitabilityByProductRowSchema).default([]),
  by_size: z.array(ProfitabilityBySizeRowSchema).default([]),
  as_of: z.string(),
  commission: CommissionSummarySchema,
  complete: z.boolean(),
  warnings: z.array(z.string()).default([]),
});
export type EstateProfitability = z.infer<typeof EstateProfitabilitySchema>;

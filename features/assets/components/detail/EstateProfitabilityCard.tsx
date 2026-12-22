"use client";

import { Calculator } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatNaira, formatSqm } from "@/lib/utils/format";

import { useEstateProfitability } from "../../hooks/use-estate-profitability";

interface MetricProps {
  label: string;
  value: string;
  dot: string;
  hint?: string;
  valueClass?: string;
}

function Metric({ label, value, dot, hint, valueClass }: MetricProps) {
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <div className={cn("mt-1.5 size-2 shrink-0 rounded-full", dot)} />
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
        <p className={cn("mt-0.5 text-lg font-bold tabular-nums", valueClass)}>{value}</p>
        {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}

const profitClass = (value: number) => (value >= 0 ? "text-emerald-600" : "text-rose-600");

function formatMarginPercent(value: number | null): string {
  return value == null ? "—" : `${value.toFixed(1)}%`;
}

interface Props {
  assetId: string;
  onViewCalculation: () => void;
}

/**
 * The estate-level profitability calculation (decision 2026-12-22):
 * - headline: profit on land sold — land costs charged by the sqm sold;
 * - cash position to date: every cost so far against sales so far;
 * - an estimate if everything left sells at today's prices.
 */
export function EstateProfitabilityCard({ assetId, onViewCalculation }: Props) {
  const { data, isLoading } = useEstateProfitability(assetId);

  if (isLoading || !data) {
    return (
      <section className="rounded-xl border p-4 sm:p-6">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-4 h-24 w-full" />
      </section>
    );
  }

  const { summary } = data;
  const forecast = summary.forecast;
  const unassigned = data.unassigned_land_cost;

  return (
    <section className="rounded-xl border">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-6">
        <div>
          <h2 className="font-medium">Estate profitability</h2>
          <p className="text-xs text-muted-foreground">
            {data.asset.name} — reproduced from this estate&apos;s costs and revenue.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onViewCalculation}>
          <Calculator className="mr-1.5 h-3.5 w-3.5" />
          View calculation
        </Button>
      </div>

      <div className="px-4 pt-4 sm:px-6">
        <h3 className="text-sm font-medium">Profit on land sold</h3>
        <p className="text-xs text-muted-foreground">
          Land costs are charged by the sqm sold; commission and OPEX in full.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-x-4 gap-y-4 p-4 sm:grid-cols-3 sm:p-6">
        <Metric
          label="Profit on land sold"
          value={formatNaira(summary.net_profit_on_sales)}
          valueClass={profitClass(summary.net_profit_on_sales)}
          dot="bg-violet-500"
        />
        <Metric label="Margin on land sold" value={formatMarginPercent(summary.margin_on_sales_pct)} dot="bg-violet-500" />
        <Metric label="Revenue" value={formatNaira(summary.revenue)} dot="bg-emerald-500" />
        <Metric
          label="Land cost of what sold"
          value={formatNaira(summary.matched_land_cost)}
          hint={summary.land_cost_per_sqm != null ? `${formatNaira(summary.land_cost_per_sqm)} per sqm` : undefined}
          dot="bg-sky-500"
        />
        <Metric label="Commission & selling" value={formatNaira(summary.cost_of_sale)} dot="bg-sky-500" />
        <Metric label="Allocated OPEX" value={formatNaira(summary.allocated_opex)} dot="bg-amber-400" />
        <Metric
          label="Cost still in unsold land"
          value={formatNaira(summary.cost_in_unsold_land)}
          hint="Charged as that land sells"
          dot="bg-slate-400"
        />
        <Metric label="Cost per saleable sqm" value={formatNaira(summary.cost_per_saleable_sqm)} dot="bg-sky-500" />
        <Metric label="Cost per total sqm" value={formatNaira(summary.cost_per_total_sqm)} dot="bg-sky-500" />
      </div>

      <div className="border-t px-4 py-4 sm:px-6">
        <h3 className="text-sm font-medium">Cash position to date</h3>
        <p className="text-xs text-muted-foreground">
          Every cost recorded so far against sales so far. Partly sold estates look worse here than they are.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <Metric label="Received" value={formatNaira(summary.received)} dot="bg-emerald-500" />
          <Metric label="All direct cost" value={formatNaira(summary.direct_cost)} dot="bg-sky-500" />
          <Metric
            label="Net position"
            value={formatNaira(summary.net_profit)}
            valueClass={profitClass(summary.net_profit)}
            dot="bg-slate-400"
          />
          <Metric label="Margin" value={formatMarginPercent(summary.margin_pct)} dot="bg-slate-400" />
        </div>
        {unassigned && unassigned.amount > 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Includes {formatNaira(unassigned.amount)} of whole-estate costs kept with roads (
            {formatSqm(unassigned.roads_sqm)}, {formatNaira(unassigned.roads_amount)}) and land given to no product (
            {formatSqm(unassigned.idle_sqm)}, {formatNaira(unassigned.idle_amount)}). Products are not charged for it.
          </p>
        ) : null}
      </div>

      {forecast ? (
        <div className="border-t border-dashed bg-muted/20 px-4 py-4 sm:px-6">
          <h3 className="text-sm font-medium">Estimate if everything left sells at today&apos;s prices</h3>
          <p className="text-xs text-muted-foreground">
            An estimate, not a result: {formatSqm(forecast.unsold_sqm)} unsold, priced at today&apos;s prices, less
            every cost recorded.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            <Metric label="Unsold stock value" value={formatNaira(forecast.unsold_revenue)} dot="bg-emerald-300" />
            <Metric label="Total revenue" value={formatNaira(forecast.total_revenue)} dot="bg-emerald-300" />
            <Metric
              label="Estimated profit"
              value={formatNaira(forecast.net_profit)}
              valueClass={profitClass(forecast.net_profit)}
              dot="bg-violet-300"
            />
            <Metric label="Estimated margin" value={formatMarginPercent(forecast.margin_pct)} dot="bg-violet-300" />
          </div>
          {data.forecast_warnings.length > 0 ? (
            <ul className="mt-2 space-y-0.5 text-xs text-amber-700">
              {data.forecast_warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground sm:px-6">
        <span>
          Total land: {formatSqm(data.total_land_sqm)} · Given to products: {formatSqm(data.saleable_sqm)} · Roads
          &amp; services: {formatSqm(data.non_saleable_sqm)}
        </span>
        <span>{summary.units.toLocaleString()} unit(s) · {formatSqm(summary.sqm)}</span>
      </div>
      <div className="border-t px-4 py-2 text-xs text-muted-foreground sm:px-6">
        Figures as of {new Date(data.as_of).toLocaleString("en-NG")}
      </div>

      {data.warnings.length > 0 ? (
        <div className="space-y-1 border-t border-rose-200 bg-rose-500/5 px-4 py-3 text-xs text-rose-600 sm:px-6">
          {data.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
}

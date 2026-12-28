"use client";

import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { exportToCsv, type CsvColumn } from "@/lib/utils/export-csv";
import { Button } from "@/components/ui/button";
import {
  SALES_TYPE_LABELS,
  adminStatusForBadge,
  payerDisplayName,
  planDurationLabel,
  propertyNameDisplay,
  propertyOwnerLabel,
  purchaseAssetTypeLabel,
  referrerName,
  salesTypeOf,
  transactionMethodLabel,
  type Purchase,
} from "../schemas/purchase.schema";
import type { PurchaseListFilters } from "../hooks/query-keys";
import { usePurchaseExport } from "../hooks/use-purchases";

// Keep names and free text literal when the CSV is opened in a spreadsheet.
function csvText(value: string | null | undefined) {
  const text = (value ?? "").replace(/\r\n?/g, "\n");
  return /^\s*[=+@-]/.test(text) ? "'" + text : text;
}

const columns: CsvColumn<Purchase>[] = [
  { header: "Payer", accessor: (row) => csvText(payerDisplayName(row)) },
  { header: "Referrer", accessor: (row) => csvText(referrerName(row.user) || "No Referrer") },
  { header: "Property Owner", accessor: (row) => csvText(propertyOwnerLabel(row)) },
  { header: "Property Name", accessor: (row) => csvText(propertyNameDisplay(row)) },
  { header: "Plan Duration", accessor: planDurationLabel },
  { header: "Transaction Type", accessor: (row) => csvText(transactionMethodLabel(row)) },
  { header: "Amount (NGN)", accessor: (row) => row.amount },
  { header: "Date", accessor: (row) => csvText(row.createdAt) },
  { header: "Status", accessor: (row) => row.status },
  { header: "Review Status", accessor: (row) => csvText(adminStatusForBadge(row)) },
  { header: "Asset Type", accessor: purchaseAssetTypeLabel },
  {
    header: "Sales Type",
    accessor: (row) => {
      const type = salesTypeOf(row);
      return type ? SALES_TYPE_LABELS[type] : "";
    },
  },
  { header: "Transaction ID", accessor: (row) => csvText(row._id) },
];

export function PurchaseExport({ filters, total, searching }: {
  filters: PurchaseListFilters;
  total: number;
  searching: boolean;
}) {
  const download = usePurchaseExport();

  async function handleDownload() {
    try {
      const rows = await download.mutateAsync(filters);
      if (!rows.length) {
        toast.info("No transactions match these filters.");
        return;
      }
      exportToCsv(rows, columns, "asset-transactions.csv");
      toast.success(`Exported ${rows.length.toLocaleString()} asset transactions.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not download asset transactions.");
    }
  }

  return (
    <Button
      variant="outline"
      onClick={handleDownload}
      disabled={!total || searching || download.isPending}
    >
      {download.isPending ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
      {download.isPending ? "Preparing CSV…" : `Download CSV (${total.toLocaleString()})`}
    </Button>
  );
}

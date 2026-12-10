"use client";

import {
  AdminDesktopTableWrap,
  AdminMobileCard,
  AdminMobileField,
  AdminMobileStack,
} from "@/components/shared/admin-responsive-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import type { EventRegistrationRow, RegistrationCategory } from "../schemas/company-event.schema";

const CATEGORY_LABELS: Record<RegistrationCategory, string> = {
  associate_pro: "Associate Pro",
  associate: "Associate",
  client: "Client",
};

const formatNumber = (value: number) => new Intl.NumberFormat("en-NG").format(value);

/** Land reserved for this person; visitors have none. */
const formatSize = (row: EventRegistrationRow) =>
  row.size_reserved != null ? `${formatNumber(row.size_reserved)} ${row.size_unit || "sqm"}` : "—";

const formatNaira = (value: number) => `₦${formatNumber(value)}`;

/** Share of the development fee paid, 0–100 (whole number); null when there is no total to divide by. */
export const devFeePercent = (fee: EventRegistrationRow["dev_fee"]): number | null => {
  if (!fee) return null;
  if (fee.state === "paid") return 100;
  if (!fee.total) return null;
  // Floor so a part-paid fee never rounds up to 100%.
  return Math.min(99, Math.floor((fee.paid / fee.total) * 100));
};

/** Development fee on the plan as "paid of total" with the percentage; visitors and plans without a levy show a dash. */
function DevFeeCell({ row }: { row: EventRegistrationRow }) {
  const fee = row.dev_fee;
  if (!fee) return <span className="text-muted-foreground">—</span>;
  const pct = devFeePercent(fee);
  return (
    <span className="block">
      <span className="block tabular-nums">
        {formatNaira(fee.paid)} of {formatNaira(fee.total)}
      </span>
      {pct != null ? (
        <span className={`block text-xs tabular-nums ${fee.state === "paid" ? "text-emerald-700" : "text-muted-foreground"}`}>
          {pct}% paid
        </span>
      ) : null}
    </span>
  );
}

const devFeeText = (row: EventRegistrationRow) => {
  if (!row.dev_fee) return "—";
  const pct = devFeePercent(row.dev_fee);
  return `${formatNaira(row.dev_fee.paid)} of ${formatNaira(row.dev_fee.total)}${pct != null ? ` · ${pct}% paid` : ""}`;
};

const formatDateTime = (value?: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
};

/** The Abode referrer of the registrant, with their contact underneath. */
function ReferrerCell({ row }: { row: EventRegistrationRow }) {
  if (!row.referrer) return <span className="text-muted-foreground">—</span>;
  const contact = [row.referrer.email, row.referrer.phone].filter(Boolean).join(" · ");
  return (
    <span className="block">
      <span className="block font-medium">{row.referrer.name || "—"}</span>
      {contact ? <span className="block text-xs text-muted-foreground">{contact}</span> : null}
    </span>
  );
}

interface EventRegistrationsTableProps {
  rows?: EventRegistrationRow[] | null;
  isLoading?: boolean;
  onChangePickup?: (row: EventRegistrationRow) => void;
}

export function EventRegistrationsTable({ rows, isLoading, onChangePickup }: EventRegistrationsTableProps) {
  if (isLoading) {
    return (
      <Card className="min-w-0 border-none shadow-sm">
        <CardContent className="space-y-3 p-4">
          <Skeleton className="h-6 w-48" />
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-10 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }

  const safeRows = rows ?? [];

  return (
    <Card className="min-w-0 border-none shadow-sm">
      <CardContent className="min-w-0 space-y-3 p-3 sm:p-4">
        <AdminMobileStack>
          {safeRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No one has registered yet.</p>
          ) : (
            safeRows.map((row) => (
              <AdminMobileCard key={row.registration_id} title={row.name} subtitle={row.email}>
                <AdminMobileField label="Name on document" value={row.name_on_document || "—"} />
                <AdminMobileField label="Referred by" value={<ReferrerCell row={row} />} />
                <AdminMobileField label="Category" value={<Badge variant="secondary">{CATEGORY_LABELS[row.category]}</Badge>} />
                <AdminMobileField label="Attending as" value={row.getting_land ? 'Getting land' : 'Visitor'} />
                <AdminMobileField label="Size" value={formatSize(row)} />
                <AdminMobileField label="Development fee" value={devFeeText(row)} />
                <AdminMobileField label="Status" value={row.status ?? 'Registered'} />
                <AdminMobileField label="Pickup" value={row.pickup_location ?? "—"} />
                {row.representative ? (
                  <AdminMobileField
                    label="Representative"
                    value={`${row.representative.name} · ${row.representative.email}`}
                  />
                ) : null}
                <AdminMobileField label="Submitted" value={formatDateTime(row.submitted_at)} />
                {onChangePickup && row.status !== 'cancelled' && <Button variant="outline" size="sm" onClick={() => onChangePickup(row)}>Change pickup</Button>}
              </AdminMobileCard>
            ))
          )}
        </AdminMobileStack>

        <AdminDesktopTableWrap>
          <Table className="w-full table-auto text-sm">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="min-w-44 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Name
                </TableHead>
                <TableHead className="min-w-44 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Name on document
                </TableHead>
                <TableHead className="min-w-52 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Contact
                </TableHead>
                <TableHead className="min-w-44 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Referred by
                </TableHead>
                <TableHead className="min-w-28 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Category
                </TableHead>
                <TableHead className="min-w-28 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Attending as</TableHead>
                <TableHead className="min-w-24 whitespace-nowrap px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Size</TableHead>
                <TableHead className="min-w-44 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Development fee</TableHead>
                <TableHead className="min-w-28 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Status</TableHead>
                <TableHead className="min-w-40 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Pickup
                </TableHead>
                <TableHead className="min-w-40 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Submitted
                </TableHead>
                <TableHead className="min-w-28 px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {safeRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="whitespace-normal px-4 py-12 text-center text-sm text-muted-foreground">
                    No one has registered yet.
                  </TableCell>
                </TableRow>
              ) : (
                safeRows.map((row) => (
                  <TableRow key={row.registration_id}>
                    <TableCell className="min-w-0 align-top whitespace-normal px-4 py-4 leading-relaxed">
                      <span className="block wrap-break-word font-medium">{row.name}</span>
                    </TableCell>
                    <TableCell className="min-w-0 align-top whitespace-normal px-4 py-4 leading-relaxed wrap-break-word">
                      {row.name_on_document || <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="min-w-0 align-top whitespace-normal px-4 py-4 leading-relaxed wrap-break-word">
                      <span className="block">{row.email}</span>
                      <span className="block text-muted-foreground">{row.phone || "—"}</span>
                      {row.representative ? (
                        <span className="mt-1.5 block text-xs text-amber-700">
                          Representative: {row.representative.name} · {row.representative.email}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="min-w-0 align-top whitespace-normal px-4 py-4 leading-relaxed wrap-break-word">
                      <ReferrerCell row={row} />
                    </TableCell>
                    <TableCell className="align-top whitespace-nowrap px-4 py-4">
                      <Badge variant="secondary">{CATEGORY_LABELS[row.category]}</Badge>
                    </TableCell>
                    <TableCell className="align-top px-4 py-4">{row.getting_land ? 'Getting land' : 'Visitor'}</TableCell>
                    <TableCell className="align-top whitespace-nowrap px-4 py-4 tabular-nums">{formatSize(row)}</TableCell>
                    <TableCell className="align-top whitespace-nowrap px-4 py-4">
                      <DevFeeCell row={row} />
                    </TableCell>
                    <TableCell className="align-top px-4 py-4">{row.status ?? 'Registered'}</TableCell>
                    <TableCell className="min-w-0 align-top whitespace-normal px-4 py-4 leading-relaxed wrap-break-word">
                      {row.pickup_location ?? "—"}
                    </TableCell>
                    <TableCell className="min-w-0 align-top whitespace-normal px-4 py-4 leading-relaxed wrap-break-word">
                      {formatDateTime(row.submitted_at)}
                    </TableCell>
                    <TableCell className="align-top px-4 py-4">{onChangePickup && row.status !== 'cancelled' && <Button variant="outline" size="sm" onClick={() => onChangePickup(row)}>Change pickup</Button>}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </AdminDesktopTableWrap>
      </CardContent>
    </Card>
  );
}

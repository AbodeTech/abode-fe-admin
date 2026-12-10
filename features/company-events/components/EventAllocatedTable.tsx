"use client";

import { Loader2, MoreVertical } from "lucide-react";

import {
  AdminDesktopTableWrap,
  AdminMobileCard,
  AdminMobileField,
  AdminMobileStack,
} from "@/components/shared/admin-responsive-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import type { EventAllocation, EventAllocationStatus } from "../schemas/company-event.schema";

const formatNumber = (value?: number | null) => new Intl.NumberFormat("en-NG").format(value ?? 0);

const formatDate = (value?: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString();
};

const STATUS_LABELS: Record<EventAllocationStatus, string> = {
  invited: "Invited",
  allocated: "Added",
  email_sent: "Invite sent",
  registered: "Registered",
  checked_in: "Checked in",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
};

const STATUS_VARIANTS: Record<EventAllocationStatus, "secondary" | "outline" | "default"> = {
  invited: "secondary",
  allocated: "secondary",
  email_sent: "secondary",
  registered: "outline",
  checked_in: "outline",
  confirmed: "default",
  cancelled: "outline",
};

function StatusBadge({ row }: { row: EventAllocation }) {
  const { status, allocation_status: landStatus, outcome } = row;
  if (outcome === "moved_to_next") {
    return (
      <div className="space-y-1">
        <Badge variant="outline">Moved to next allocation</Badge>
        <span className="block text-xs text-muted-foreground">Didn&apos;t register · eligible again</span>
      </div>
    );
  }
  if (outcome === "ended") {
    return (
      <div className="space-y-1">
        <Badge variant="outline" className="border-slate-300 text-slate-700">Ended here</Badge>
        <span className="block text-xs text-muted-foreground">Didn&apos;t register · land stays theirs</span>
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <Badge variant={STATUS_VARIANTS[status]} className={status === "cancelled" ? "text-muted-foreground" : undefined}>{STATUS_LABELS[status]}</Badge>
      {landStatus === 'cancelled' && <span className="block text-xs text-muted-foreground">Land released</span>}
    </div>
  );
}

/** Share of the development levy paid on the plan. */
function devLevyLabel(row: EventAllocation): string {
  if (!row.dev_levy) return "—";
  if (row.dev_levy.state === "paid") return "Fully paid";
  if (row.dev_levy.state === "none") return "Not started";
  return `${row.dev_levy.paid_pct}% paid`;
}

/** An invited buyer who never registered and has no decision yet. */
export function awaitsDecision(row: EventAllocation): boolean {
  return (
    row.status === "invited" &&
    row.allocation_status !== "cancelled" &&
    !row.outcome &&
    Boolean(row.attendance_id)
  );
}

export interface AllocatedRowSelection {
  selected: Set<string>;
  onToggle: (row: EventAllocation) => void;
  onToggleAll: (checked: boolean) => void;
}

interface EventAllocatedTableProps {
  rows?: EventAllocation[] | null;
  isLoading?: boolean;
  sizeUnit?: string | null;
  onRemove: (row: EventAllocation) => void;
  onRegister?: (row: EventAllocation) => void;
  onChangePickup?: (row: EventAllocation) => void;
  onResendInvite?: (row: EventAllocation) => void;
  /** Shown only for buyers who never registered, once registration is over. */
  onMoveToNext?: (row: EventAllocation) => void;
  onEndHere?: (row: EventAllocation) => void;
  /** Tick boxes for choosing buyers to decide on together. */
  selection?: AllocatedRowSelection;
  removingId?: string | null;
  /** The row an action is running on, so its menu shows a spinner. */
  busyId?: string | null;
  /** Shown when there are no rows, e.g. when a search or filter matches nobody. */
  emptyMessage?: string;
  /**
   * manage_company_events: every row action (resend an invitation, register on behalf, change
   * pickup, remove) changes the event. Without it the list is read-only and has no Action column.
   */
  canManage: boolean;
}

/** One ⋮ menu per row, offering only what fits the attendee's stage. */
function RowActions({
  row,
  onRemove,
  onRegister,
  onChangePickup,
  onResendInvite,
  onMoveToNext,
  onEndHere,
  busy,
}: {
  row: EventAllocation;
  onRemove: (row: EventAllocation) => void;
  onRegister?: (row: EventAllocation) => void;
  onChangePickup?: (row: EventAllocation) => void;
  onResendInvite?: (row: EventAllocation) => void;
  onMoveToNext?: (row: EventAllocation) => void;
  onEndHere?: (row: EventAllocation) => void;
  busy: boolean;
}) {
  const active = row.allocation_status !== "cancelled" && row.status !== "cancelled";
  const invited = Boolean(row.attendance_id) && row.status === "invited";
  const registered = Boolean(row.attendance_id) && row.status !== "invited" && row.status !== "cancelled";
  const canResend = active && invited && Boolean(onResendInvite);
  const canRegister = active && invited && Boolean(onRegister);
  const canPickup = active && registered && Boolean(onChangePickup);
  const canDecide = active && awaitsDecision(row) && Boolean(onMoveToNext || onEndHere);

  if (!active) return <span className="text-xs text-muted-foreground">—</span>;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8" disabled={busy} aria-label={`Actions for ${row.name}`}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreVertical className="h-4 w-4" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {canResend && <DropdownMenuItem onClick={() => onResendInvite?.(row)}>Resend invitation</DropdownMenuItem>}
        {canRegister && <DropdownMenuItem onClick={() => onRegister?.(row)}>Register on behalf</DropdownMenuItem>}
        {canPickup && <DropdownMenuItem onClick={() => onChangePickup?.(row)}>Change pickup</DropdownMenuItem>}
        {canDecide && (
          <>
            {(canResend || canRegister || canPickup) && <DropdownMenuSeparator />}
            {onMoveToNext && <DropdownMenuItem onClick={() => onMoveToNext(row)}>Move to next allocation</DropdownMenuItem>}
            {onEndHere && <DropdownMenuItem onClick={() => onEndHere(row)}>End allocation here</DropdownMenuItem>}
          </>
        )}
        {(canResend || canRegister || canPickup || canDecide) && <DropdownMenuSeparator />}
        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onRemove(row)}>
          Remove
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function EventAllocatedTable({
  rows,
  isLoading,
  sizeUnit,
  onRemove,
  onRegister,
  onChangePickup,
  onResendInvite,
  onMoveToNext,
  onEndHere,
  removingId,
  busyId,
  emptyMessage = "No one has been invited yet.",
  canManage,
  selection: selectionProp,
}: EventAllocatedTableProps) {
  // Choosing buyers only feeds the Move/End decisions, which change the event: read-only viewers don't get tick boxes.
  const selection = canManage ? selectionProp : undefined;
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
  const unit = sizeUnit || "sqm";
  const selectable = safeRows.filter(awaitsDecision);
  const allOnPage = selectable.length > 0 && selectable.every((r) => selection?.selected.has(r.allocation_id));
  const someOnPage = selectable.some((r) => selection?.selected.has(r.allocation_id));
  // 7 data columns, plus the tick-box and Action columns when shown.
  const colSpan = 7 + (selection ? 1 : 0) + (canManage ? 1 : 0);
  const rowActions = (row: EventAllocation) => (
    <RowActions
      row={row}
      onRemove={onRemove}
      onRegister={onRegister}
      onChangePickup={onChangePickup}
      onResendInvite={onResendInvite}
      onMoveToNext={onMoveToNext}
      onEndHere={onEndHere}
      busy={removingId === row.allocation_id || busyId === row.allocation_id}
    />
  );

  return (
    <Card className="min-w-0 border-none shadow-sm">
      <CardContent className="min-w-0 space-y-3 p-3 sm:p-4">
        <AdminMobileStack>
          {safeRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>
          ) : (
            safeRows.map((row) => (
              <AdminMobileCard key={row.allocation_id} title={row.name} subtitle={row.email ?? undefined}>
                <AdminMobileField label="Name on document" value={row.name_on_document || "—"} />
                <AdminMobileField label="Attendance" value={<StatusBadge row={row} />} />
                <AdminMobileField label="Size reserved" value={`${formatNumber(row.size_reserved)} ${unit}`} />
                <AdminMobileField label="Dev levy" value={devLevyLabel(row)} />
                <AdminMobileField label="Pickup" value={row.pickup_location ?? "—"} />
                {row.representative ? (
                  <AdminMobileField
                    label="Representative"
                    value={`${row.representative.name} · ${row.representative.email}`}
                  />
                ) : null}
                <AdminMobileField label="Invited on" value={formatDate(row.created_at)} />
                {canManage && (
                <div className="flex items-center justify-between border-t border-border pt-2">
                  {selection && awaitsDecision(row) ? (
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Checkbox
                        checked={selection.selected.has(row.allocation_id)}
                        onCheckedChange={() => selection.onToggle(row)}
                        aria-label={`Select ${row.name}`}
                      />
                      Select
                    </label>
                  ) : <span />}
                  {rowActions(row)}
                </div>
                )}
              </AdminMobileCard>
            ))
          )}
        </AdminMobileStack>

        <AdminDesktopTableWrap>
          <Table className="w-full table-auto text-sm">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {selection && (
                  <TableHead className="w-10 px-4 py-3.5">
                    <Checkbox
                      checked={allOnPage ? true : someOnPage ? "indeterminate" : false}
                      disabled={selectable.length === 0}
                      onCheckedChange={(checked) => selection.onToggleAll(checked === true)}
                      aria-label="Select everyone on this page who didn't register"
                    />
                  </TableHead>
                )}
                <TableHead className="min-w-44 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Client Name
                </TableHead>
                <TableHead className="min-w-44 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Name on document
                </TableHead>
                <TableHead className="min-w-52 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Contact
                </TableHead>
                <TableHead className="min-w-28 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Attendance
                </TableHead>
                <TableHead className="min-w-24 whitespace-nowrap px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Size
                </TableHead>
                <TableHead className="min-w-28 whitespace-nowrap px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Dev levy
                </TableHead>
                <TableHead className="min-w-34 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Invited On
                </TableHead>
                {canManage && (
                <TableHead className="min-w-28 whitespace-normal px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Action
                </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {safeRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={colSpan} className="whitespace-normal px-4 py-12 text-center text-sm text-muted-foreground">
                    {emptyMessage}
                  </TableCell>
                </TableRow>
              ) : (
                safeRows.map((row) => (
                  <TableRow
                    key={row.allocation_id}
                    data-state={selection?.selected.has(row.allocation_id) ? "selected" : undefined}
                  >
                    {selection && (
                      <TableCell className="align-top px-4 py-4">
                        {awaitsDecision(row) ? (
                          <Checkbox
                            checked={selection.selected.has(row.allocation_id)}
                            onCheckedChange={() => selection.onToggle(row)}
                            aria-label={`Select ${row.name}`}
                          />
                        ) : null}
                      </TableCell>
                    )}
                    <TableCell className="min-w-0 align-top whitespace-normal px-4 py-4 leading-relaxed">
                      <span className="block wrap-break-word font-medium">{row.name}</span>
                    </TableCell>
                    <TableCell className="min-w-0 align-top whitespace-normal px-4 py-4 leading-relaxed wrap-break-word">
                      {row.name_on_document || "—"}
                    </TableCell>
                    <TableCell className="min-w-0 align-top whitespace-normal px-4 py-4 leading-relaxed wrap-break-word">
                      <span className="block">{row.email ?? "—"}</span>
                      <span className="block text-muted-foreground">{row.phone || "—"}</span>
                      {row.representative ? (
                        <span className="mt-1.5 block text-xs text-amber-700">
                          Representative: {row.representative.name} · {row.representative.email}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="align-top whitespace-nowrap px-4 py-4">
                      <StatusBadge row={row} />
                    </TableCell>
                    <TableCell className="align-top whitespace-nowrap px-4 py-4 tabular-nums leading-relaxed">
                      {formatNumber(row.size_reserved)} {unit}
                    </TableCell>
                    <TableCell className="align-top whitespace-nowrap px-4 py-4">{devLevyLabel(row)}</TableCell>
                    <TableCell className="min-w-0 align-top whitespace-normal px-4 py-4 leading-relaxed wrap-break-word">
                      {formatDate(row.created_at)}
                    </TableCell>
                    {canManage && (
                    <TableCell className="min-w-0 align-top whitespace-normal px-4 py-4">{rowActions(row)}</TableCell>
                    )}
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

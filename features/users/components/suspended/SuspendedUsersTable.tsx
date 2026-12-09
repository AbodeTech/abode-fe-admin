"use client";

import { useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import Link from "next/link";
import { format } from "date-fns";
import { graphql, useFragment as getFragmentData, FragmentType } from "@/lib/gql";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreVertical } from "lucide-react";
import { toast } from "sonner";
import { useUnsuspendUser } from "../../hooks/use-user-mutations";
import { getErrorMessage } from "../../utils/error-message";
import {
  AdminDesktopTableWrap,
  AdminMobileCard,
  AdminMobileField,
  AdminMobileStack,
} from "@/components/shared/admin-responsive-table"
import { ReasonActionModal } from "../modals/ReasonActionModal";

export const SuspendedUsersRowFragment = graphql(`
  fragment SuspendedUsersRow_user on UserAdmin {
    _id
    firstName
    lastName
    email
    phoneNumber
    createdAt
    referrer
    subscriptions
    is_suspended
    referral_status
    gender
    country
    Networth
    hasAsset
  }
`);

type SuspendedUserRow = FragmentType<typeof SuspendedUsersRowFragment>;

// `hasAsset` comes back as a string; normalize the common boolean-ish
// values to Yes/No and fall back to the raw value (or a dash when empty).
export function formatHasAsset(value?: string | null): string {
  if (value === null || value === undefined || value === "") return "—";
  const normalized = value.trim().toLowerCase();
  if (["true", "yes", "1"].includes(normalized)) return "Yes";
  if (["false", "no", "0"].includes(normalized)) return "No";
  return value;
}

interface SuspendedUsersTableProps {
  users: (SuspendedUserRow | null)[] | null | undefined;
}

export function SuspendedUsersTable({ users }: SuspendedUsersTableProps) {
  const usersRaw = users || [];
  const rows = usersRaw.map((user) => getFragmentData(SuspendedUsersRowFragment, user));
  const validRows = rows.filter((user): user is NonNullable<typeof user> => user !== null && user !== undefined);

  const unsuspendUser = useUnsuspendUser();
  const isPending = unsuspendUser.isPending;
  const [unsuspendTarget, setUnsuspendTarget] = useState<string | null>(null);

  return (
    <div className="w-full min-w-0 space-y-3">
      <AdminMobileStack>
        {validRows.map((user) => (
          <AdminMobileCard
            key={user._id}
            title={
              <Link href={`/users/${user._id}`} className="text-primary hover:underline">
                {[user.firstName, user.lastName].filter(Boolean).join(" ")}
              </Link>
            }
            subtitle={user.email}
          >
            <AdminMobileField label="Phone" value={user.phoneNumber || "—"} />
            <AdminMobileField
              label="Date joined"
              value={user.createdAt ? format(new Date(user.createdAt), "dd/MM/yyyy") : "-"}
            />
            <AdminMobileField label="Referrer" value={user.referrer || "No Referer"} />
            <AdminMobileField label="Products" value={user.subscriptions ?? 0} />
            <AdminMobileField label="Has asset" value={formatHasAsset(user.hasAsset)} />
            <AdminMobileField
              label="Networth"
              value={
                user.Networth !== undefined && user.Networth !== null ? `N${user.Networth.toLocaleString()}` : "-"
              }
            />
            <div className="border-t border-border pt-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="w-full" disabled={isPending}>
                    <MoreVertical className="mr-2 h-4 w-4" />
                    Actions
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>Actions</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setUnsuspendTarget(user._id)} disabled={isPending}>
                    Unsuspend User
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </AdminMobileCard>
        ))}
      </AdminMobileStack>

      <AdminDesktopTableWrap>
        <div className="min-w-0 overflow-x-auto">
          <Table className="min-w-[920px]">
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Date Joined</TableHead>
                <TableHead>Referrer</TableHead>
                <TableHead>Product Purchased</TableHead>
                <TableHead>Has Asset</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {validRows.map((user, idx) => (
                <TableRow
                  key={user._id}
                  className={`text-sm font-medium text-[#333333] ${idx % 2 === 1 ? "bg-[#F8F8F8]" : ""}`}
                >
                  <TableCell className="!py-3.5">
                    <Link href={`/users/${user._id}`} className="hover:underline">
                      {[user.firstName, user.lastName].filter(Boolean).join(" ")}
                    </Link>
                  </TableCell>
                  <TableCell className="!py-3.5 max-w-[200px] whitespace-normal wrap-break-word">{user.email}</TableCell>
                  <TableCell className="!py-3.5">{user.phoneNumber || "—"}</TableCell>
                  <TableCell className="!py-3.5">
                    {user.createdAt ? format(new Date(user.createdAt), "dd/MM/yyyy") : "-"}
                  </TableCell>
                  <TableCell className="!py-3.5">{user.referrer || "No Referer"}</TableCell>
                  <TableCell className="!py-3.5">{user.subscriptions ?? 0}</TableCell>
                  <TableCell className="!py-3.5">{formatHasAsset(user.hasAsset)}</TableCell>
                  <TableCell className="!py-3.5">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" disabled={isPending}>
                          <MoreVertical className="h-5 w-5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => setUnsuspendTarget(user._id)} disabled={isPending}>
                          Unsuspend User
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </AdminDesktopTableWrap>

      {unsuspendTarget && (
        <ReasonActionModal
          open={!!unsuspendTarget}
          onOpenChange={(open) => { if (!open) setUnsuspendTarget(null) }}
          title="Unsuspend user"
          description="This will unsuspend the user and allow them to access the platform again."
          confirmLabel="Unsuspend"
          successMessage="User unsuspended"
          onSubmit={(_userId, payload) =>
            unsuspendUser.mutateAsync({ userId: unsuspendTarget, payload })
          }
        />
      )}
    </div>
  );
}

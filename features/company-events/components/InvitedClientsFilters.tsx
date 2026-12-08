"use client";

import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type InvitedAttendanceFilter =
  | "all"
  | "not_registered"
  | "registered"
  | "checked_in"
  | "confirmed"
  | "moved_to_next"
  | "ended";

const attendanceFilters: { label: string; value: InvitedAttendanceFilter }[] = [
  { label: "All", value: "all" },
  { label: "Not registered", value: "not_registered" },
  { label: "Registered", value: "registered" },
  { label: "Checked in", value: "checked_in" },
  { label: "Confirmed", value: "confirmed" },
  { label: "Moved to next", value: "moved_to_next" },
  { label: "Ended here", value: "ended" },
];

/** Splits a tab into the list query's `status` / `decision` filters. */
export function invitedFilterToQuery(value: InvitedAttendanceFilter): {
  status?: "registered" | "checked_in" | "confirmed";
  decision?: "not_registered" | "moved_to_next" | "ended";
} {
  switch (value) {
    case "registered":
    case "checked_in":
    case "confirmed":
      return { status: value };
    case "not_registered":
    case "moved_to_next":
    case "ended":
      return { decision: value };
    default:
      return {};
  }
}

export function parseInvitedFilter(raw: string | null): InvitedAttendanceFilter {
  if (raw === "invited") return "not_registered"; // old links
  return attendanceFilters.some((f) => f.value === raw) ? (raw as InvitedAttendanceFilter) : "all";
}

interface InvitedClientsFiltersProps {
  search: string;
  attendance: InvitedAttendanceFilter;
  onSearchChange: (value: string) => void;
  onAttendanceChange: (value: InvitedAttendanceFilter) => void;
  /** Optional counts shown beside each tab label. */
  counts?: Partial<Record<InvitedAttendanceFilter, number>>;
}

/** Attendance tabs and search for the Invited clients table; both run on the server. */
export function InvitedClientsFilters({
  search,
  attendance,
  onSearchChange,
  onAttendanceChange,
  counts,
}: InvitedClientsFiltersProps) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <Tabs value={attendance} onValueChange={(value) => onAttendanceChange(value as InvitedAttendanceFilter)}>
        <div className="-mx-1 overflow-x-auto px-1">
          <TabsList className="w-max">
            {attendanceFilters.map((option) => (
              <TabsTrigger key={option.value} value={option.value} className="gap-1.5">
                {option.label}
                {counts?.[option.value] != null && (
                  <span className="text-xs tabular-nums text-muted-foreground">{counts[option.value]}</span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
      <Input
        className="min-w-0 md:max-w-md"
        placeholder="Search by client name, email, or phone"
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
      />
    </section>
  );
}

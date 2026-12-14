import { z } from 'zod';

/* ============================================================
 * Company Events.
 *
 * The backend module landed 2026-09-11 (abode-be-v2 staging, PR #67
 * "allocation-event") — these shapes are now confirmed directly against
 * `company-events-admin.controller.ts` / `.service.ts` / `dto/company-event.dto.ts`
 * / `schemas/company-event.schema.ts` on that branch, not speculative.
 *
 * The current `abode-be-v2` staging contract also supports open registration,
 * visitor attendance, attendee actions and offline confirmation sheets.
 * Land allocation and attendance remain separate states.
 * ============================================================ */

export const COMPANY_EVENT_TYPES = ['site_inspection', 'allocation'] as const;
export const CompanyEventTypeSchema = z.enum(COMPANY_EVENT_TYPES);
export type CompanyEventType = z.infer<typeof CompanyEventTypeSchema>;

export const COMPANY_EVENT_STATUSES = ['draft', 'published', 'closed'] as const;
export const CompanyEventStatusSchema = z.enum(COMPANY_EVENT_STATUSES);
export type CompanyEventStatus = z.infer<typeof CompanyEventStatusSchema>;

/**
 * Every event is created `draft`. Moving it on is real as of PR #70
 * (staging `ba31456`, "company-events-status-onboarding") —
 * `PATCH /:id/status` (and the `POST /:id/publish` / `POST /:id/close`
 * shortcuts, which are the same transition under the hood) enforce a legal
 * transition graph server-side: `draft → published | closed`,
 * `published → closed`, `closed → published` (the reopen path). See
 * `useUpdateEventStatus` in `use-update-event-status.ts`. `EVENT_CLOSED` is
 * the real error `saveAllocations` throws once an event is `closed`.
 */
export const PickupLocationSchema = z.object({
  id: z.string(),
  name: z.string(),
  seat_limit: z.number().nullable().optional(),
});
export type PickupLocation = z.infer<typeof PickupLocationSchema>;

/**
 * `GET /admin/company-events` / `GET /admin/company-events/:id`.
 * `asset_name` is NOT part of the real response (`toEventDto()` only sends
 * `asset_id`) — hooks join it in client-side from `useCompanyEventAssets()`
 * and widen the type to `CompanyEventWithAssetName` below, so every
 * consuming component still reads `.asset_name` unchanged.
 */
export const CompanyEventSchema = z.object({
  id: z.string(),
  slug: z.string().nullable().optional(),
  title: z.string(),
  type: CompanyEventTypeSchema,
  asset_id: z.string(),
  date: z.string(),
  time: z.string(),
  /** Full UTC instant — `date`+`time` resolved server-side against Africa/Lagos. */
  starts_at: z.string(),
  pickup_locations: z.array(PickupLocationSchema),
  /** Allocation events only. */
  available_size: z.number().nullable().optional(),
  /** Running total already committed to non-cancelled allocations. */
  reserved_size: z.number(),
  /** `available_size - reserved_size`, floored at 0; `null` when no capacity is set. */
  remaining_capacity: z.number().nullable(),
  size_unit: z.string().nullable().optional(),
  status: CompanyEventStatusSchema,
  open_registration: z.boolean().optional(),
  /** Admin paused all sign-ups (capacity reached). Public page and invite links show it as closed. */
  registration_paused: z.boolean().optional(),
  created_by: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CompanyEvent = z.infer<typeof CompanyEventSchema>;

/** What every hook actually returns — `asset_name` joined in client-side (see `CompanyEventSchema` doc). */
export type CompanyEventWithAssetName = CompanyEvent & { asset_name: string };

/**
 * Option row for the site/estate dropdown — a minimal slice of the real
 * `GET /admin/assets` response, duplicated rather than imported from
 * `features/assets/` per CLAUDE.md's no-cross-feature-import rule (mirrors
 * `AllocationAssetOptionSchema` in `features/allocation/`).
 */
export const CompanyEventAssetOptionSchema = z.object({
  _id: z.string(),
  name: z.string(),
});
export type CompanyEventAssetOption = z.infer<typeof CompanyEventAssetOptionSchema>;

/**
 * Eligibility is a two-tier status derived server-side from `PaymentPlan`:
 * `land_and_dev_levy` when land payment AND dev levy are both complete,
 * `land` when only land payment is complete. "Statutory fee" and "dev levy"
 * are the same thing (terminology settled in the plan doc).
 */
export const ELIGIBILITY_TIERS = ['land', 'land_and_dev_levy'] as const;
export const EligibilityTierSchema = z.enum(ELIGIBILITY_TIERS);
export type EligibilityTier = z.infer<typeof EligibilityTierSchema>;

/**
 * `GET /admin/company-events/:id/eligible-clients` — one row per eligible
 * payment plan, FCFS-ordered by `land_completed_at` ascending (server-side
 * sort — the real aggregation's `$sort: { land_payment_completed_date: 1 }`).
 * Already excludes anyone holding a non-cancelled `EventAllocation` for
 * *any* event at this event's asset (the repo's `eligiblePipeline()` does an
 * `$lookup` + `$match: { _alloc: { $size: 0 } }`) — decision #15's
 * allocate-once-per-location is enforced here, no separate filter needed.
 *
 * `size` is **per-unit** — the real commit size is `size * no_of_units`
 * (matches `saveAllocations()`'s `size_reserved = plan.size * plan.no_of_units`).
 */
export const EventEligibleClientSchema = z.object({
  payment_plan_id: z.string(),
  user_id: z.string(),
  name: z.string(),
  email: z.string(),
  phone: z.string().nullable().optional(),
  size: z.number(),
  no_of_units: z.number(),
  eligibility_tier: EligibilityTierSchema,
  land_completed_at: z.string().nullable().optional(),
  plan_status: z.string().nullable().optional(),
});
export type EventEligibleClient = z.infer<typeof EventEligibleClientSchema>;

export const EVENT_ALLOCATION_STATUSES = [
  'invited',
  'allocated',
  'email_sent',
  'registered',
  'checked_in',
  'confirmed',
  'cancelled',
] as const;
export const EventAllocationStatusSchema = z.enum(EVENT_ALLOCATION_STATUSES);
export type EventAllocationStatus = z.infer<typeof EventAllocationStatusSchema>;

export const INVITE_EMAIL_STATUSES = ['not_sent', 'queued', 'sent', 'failed'] as const;
export const InviteEmailStatusSchema = z.enum(INVITE_EMAIL_STATUSES);
export type InviteEmailStatus = z.infer<typeof InviteEmailStatusSchema>;

/** A registrant's self-reported role — set on `EventRegistration`, not on the allocation itself. */
export const REGISTRATION_CATEGORIES = ['associate_pro', 'associate', 'client'] as const;
export const RegistrationCategorySchema = z.enum(REGISTRATION_CATEGORIES);
export type RegistrationCategory = z.infer<typeof RegistrationCategorySchema>;

/**
 * `GET /admin/company-events/:id/allocations` — real as of PR #69. One row
 * per (non-deleted) allocation, contact resolved from the person's
 * registration form where they've submitted one, else their user record.
 * `category`/`pickup_location` come off the linked `EventRegistration` and
 * are `null` until that person registers.
 */
export const EventRepresentativeSchema = z.object({
  name: z.string(),
  email: z.string(),
});
export type EventRepresentative = z.infer<typeof EventRepresentativeSchema>;

/**
 * For an invited buyer who never registered: moved_to_next cancels the place here so the plan is
 * eligible for the next allocation; ended keeps the land theirs here with no further invite.
 */
export const NON_REGISTRANT_OUTCOMES = ['moved_to_next', 'ended'] as const;
export const NonRegistrantOutcomeSchema = z.enum(NON_REGISTRANT_OUTCOMES);
export type NonRegistrantOutcome = z.infer<typeof NonRegistrantOutcomeSchema>;

export const EventAllocationSchema = z.object({
  allocation_id: z.string(),
  attendance_id: z.string().nullable().optional(),
  user_id: z.string().nullable(),
  payment_plan_id: z.string().nullable(),
  name: z.string(),
  name_on_document: z.string().nullable().optional(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  category: RegistrationCategorySchema.nullable(),
  pickup_location: z.string().nullable(),
  status: EventAllocationStatusSchema,
  allocation_status: z.enum(['allocated', 'cancelled']).optional(),
  eligibility_tier: EligibilityTierSchema,
  size_reserved: z.number(),
  /** Someone attending in the buyer's place, named on the registration form. */
  representative: EventRepresentativeSchema.nullable().optional(),
  email_status: InviteEmailStatusSchema,
  invite_sent_at: z.string().nullable(),
  registered_at: z.string().nullable(),
  checked_in_at: z.string().nullable(),
  confirmed_at: z.string().nullable(),
  cancelled_at: z.string().nullable(),
  created_at: z.string(),
  /** What an admin decided for an invited buyer who never registered; null until decided. */
  outcome: NonRegistrantOutcomeSchema.nullable().optional(),
  outcome_at: z.string().nullable().optional(),
  outcome_reason: z.string().nullable().optional(),
  /** How much of the development levy on this plan is paid. */
  dev_levy: z
    .object({ state: z.enum(['paid', 'partial', 'none']), paid_pct: z.number() })
    .nullable()
    .optional(),
  /** Who referred this buyer on Abode; null when nobody did. */
  referrer: z
    .object({ name: z.string(), email: z.string().nullable(), phone: z.string().nullable() })
    .nullable()
    .optional(),
  /** The land plan behind the invitation. `size` is per plot; total = size × no_of_units. */
  plan: z
    .object({
      asset_type: z.string().nullable(),
      start_date: z.string().nullable(),
      size: z.number().nullable(),
      no_of_units: z.number().nullable(),
      status: z.string().nullable(),
    })
    .nullable()
    .optional(),
  /** Block and plot already given on the plan; empty until allocated on the ground. */
  plots: z.array(z.object({ block: z.string(), plot: z.string() })).optional(),
});
export type EventAllocation = z.infer<typeof EventAllocationSchema>;

export const SAVE_EVENT_ALLOCATION_FAILURE_REASONS = [
  'ALREADY_ALLOCATED',
  'NO_LONGER_ELIGIBLE',
  'CAPACITY_EXCEEDED',
] as const;
export const SaveEventAllocationFailureReasonSchema = z.enum(SAVE_EVENT_ALLOCATION_FAILURE_REASONS);
export type SaveEventAllocationFailureReason = z.infer<typeof SaveEventAllocationFailureReasonSchema>;

/**
 * Response body of `POST /admin/company-events/:id/allocations` — a
 * partial-success shape. The client's running-total/capacity check is a UX
 * convenience only; this response is the real, server-revalidated outcome,
 * since two admins can work the same event concurrently (decision #1) — the
 * real service re-validates plan status, land-payment completion, and
 * capacity inside one DB transaction per batch.
 */
export const SaveEventAllocationsResultSchema = z.object({
  succeeded: z.array(
    z.object({
      payment_plan_id: z.string(),
      event_allocation_id: z.string(),
      size_reserved: z.number(),
    })
  ),
  failed: z.array(
    z.object({
      payment_plan_id: z.string(),
      reason: SaveEventAllocationFailureReasonSchema,
    })
  ),
  /** Always a number on the real backend (saving requires capacity to already be set). */
  remaining_capacity: z.number().nullable(),
});
export type SaveEventAllocationsResult = z.infer<typeof SaveEventAllocationsResultSchema>;

/**
 * `DELETE /admin/company-events/:id/allocations/:allocationId` response.
 * `already_cancelled` is only present on the real backend's idempotent path
 * (`company-events.service.ts#deallocate` returns `{deallocated: true, freed}`
 * with the field omitted entirely on a normal first-time cancel, not even
 * `false`) — optional + defaulted here rather than fixed upstream, since its
 * absence unambiguously means "not already cancelled" either way.
 */
export const DeallocateResultSchema = z.object({
  deallocated: z.boolean(),
  /** True when the allocation was already cancelled — idempotent, not an error. */
  already_cancelled: z.boolean().optional().default(false),
  /** Size freed back to the event's capacity (0 when `already_cancelled`). */
  freed: z.number(),
});
export type DeallocateResult = z.infer<typeof DeallocateResultSchema>;

/**
 * `GET /admin/company-events/:id/registrations` — real as of PR #69. One row
 * per public form submission (`EventRegistration`), independent of the
 * allocation's own lifecycle status.
 */
export const EventRegistrationRowSchema = z.object({
  registration_id: z.string(),
  allocation_id: z.string().nullable(),
  getting_land: z.boolean().optional(),
  attending_as: z.enum(['getting_land', 'caretaker', 'associate_pro', 'guest']).optional(),
  status: EventAllocationStatusSchema.optional(),
  name: z.string(),
  phone: z.string(),
  email: z.string(),
  category: RegistrationCategorySchema,
  pickup_location: z.string().nullable(),
  pickup_location_id: z.string().nullable().optional(),
  waitlisted: z.boolean().optional(),
  /** Land reserved for this person at the event; null for visitors (no allocation). */
  size_reserved: z.number().nullable().optional(),
  size_unit: z.string().nullable().optional(),
  /** Name on the land documents (from the plan's asset questions); null for visitors or when unset. */
  name_on_document: z.string().nullable().optional(),
  /** Development fee (levy) on the plan: paid of total. Null for visitors or a plan without one. */
  dev_fee: z
    .object({
      paid: z.number(),
      total: z.number(),
      state: z.enum(["paid", "part_paid", "not_paid"]),
    })
    .nullable()
    .optional(),
  /** Someone attending in the registrant's place, named on the registration form. */
  representative: EventRepresentativeSchema.nullable().optional(),
  checked_in_at: z.string().nullable().optional(),
  confirmed_at: z.string().nullable().optional(),
  submitted_at: z.string().nullable(),
  /** Who referred this person on Abode; null when nobody did or they have no account. */
  referrer: z
    .object({ name: z.string(), email: z.string().nullable(), phone: z.string().nullable() })
    .nullable()
    .optional(),
});
export type EventRegistrationRow = z.infer<typeof EventRegistrationRowSchema>;

/**
 * `GET /admin/company-events/:id/analytics` — real as of PR #69. One-pass
 * funnel + mix analytics for an allocation event's dashboard
 * (`company-events.service.ts#getEventAnalytics`). `funnel`/`registration_split`/
 * `no_show`/`cancelled` are counted off live (non-cancelled, except `cancelled`
 * itself) allocations; `category_mix` and `pickup_load` come off the
 * registrations collection. Only 'allocation'-type events have this endpoint
 * (`NOT_AN_ALLOCATION_EVENT` otherwise).
 */
const CountSizeSchema = z.object({ count: z.number(), size: z.number() });

export const EventAnalyticsSchema = z.object({
  event_id: z.string(),
  title: z.string(),
  funnel: z.object({
    attending: z.number().optional(),
    registrants: z.number().optional(),
    allocated: z.number(),
    registered: z.number(),
    registered_allocated: z.number().optional(),
    registered_registrants: z.number().optional(),
    checked_in: z.number(),
    confirmed: z.number(),
  }),
  registration_split: z.object({
    registered: z.number(),
    not_registered: z.number(),
  }),
  /** Registered but never checked in — the boarding no-show/logistics risk. */
  no_show: z.number(),
  /** The plain answers the Analytics tab shows. `no_show` is null until the event date has passed. */
  summary: z
    .object({
      invited: z.number(),
      invited_registered: z.number(),
      invited_checked_in: z.number(),
      invited_not_registered: z.number(),
      visitors: z.number(),
      expected: z.number(),
      checked_in: z.number(),
      confirmed: z.number(),
      no_show: z.number().nullable(),
      /** Caretakers sent a personal invitation (0 for events before caretaker invitations). */
      caretakers: z
        .object({
          invited: z.number(),
          registered: z.number(),
          not_registered: z.number(),
          checked_in: z.number(),
        })
        .optional(),
    })
    .optional(),
  cancelled: z.number(),
  category_mix: z.array(
    z.object({
      category: RegistrationCategorySchema,
      count: z.number(),
    })
  ),
  pickup_load: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      seat_limit: z.number().nullable(),
      registered: z.number(),
    })
  ),
  capacity: z.object({
    available_size: z.number().nullable(),
    reserved_size: z.number(),
    remaining: z.number().nullable(),
    utilization_pct: z.number().nullable(),
    size_unit: z.string(),
  }),
  /** Land on this event: budget, invited, registered, still waiting, decided. Sizes in the event's unit. */
  land: z
    .object({
      budget: z.number().nullable(),
      invited: CountSizeSchema,
      registered: CountSizeSchema,
      not_registered: CountSizeSchema,
      ended: CountSizeSchema,
      moved_to_next: CountSizeSchema,
      not_invited: z.number().nullable(),
    })
    .optional(),
  by_size: z
    .array(
      z.object({
        size: z.number(),
        invited: z.number(),
        invited_size: z.number(),
        registered: z.number(),
        registered_size: z.number(),
        not_registered: z.number(),
        not_registered_size: z.number(),
        ended: z.number(),
        dev_levy_paid: z.number(),
      })
    )
    .optional(),
  dev_levy: z
    .object({
      bands: z.array(
        z.object({
          band: z.enum(['paid', '75_99', '50_74', 'under_50', 'none']),
          buyers: z.number(),
          registered: z.number(),
          not_registered: z.number(),
          size: z.number(),
        })
      ),
      partial_avg_pct: z.number().nullable(),
    })
    .optional(),
  buses: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        seat_limit: z.number().nullable(),
        buyers: z.number(),
        buyers_size: z.number(),
        visitors: z.number(),
        total: z.number(),
      })
    )
    .optional(),
  representatives: z
    .object({
      count: z.number(),
      items: z.array(
        z.object({
          buyer: z.string(),
          size: z.number(),
          representative: z.string(),
          email: z.string().nullable(),
          pickup: z.string().nullable(),
        })
      ),
    })
    .optional(),
  steps: z
    .object({
      invited: CountSizeSchema,
      registered: CountSizeSchema,
      checked_in: CountSizeSchema,
      confirmed: CountSizeSchema,
    })
    .optional(),
  /**
   * Who the visitors are, in order: caretakers (the realtor who brought one of the invited buyers
   * to Abode), else an Associate Pro (from the form), else a guest.
   */
  visitors: z
    .object({
      total: z.number(),
      caretakers: z.object({
        count: z.number(),
        items: z.array(
          z.object({
            name: z.string(),
            email: z.string().nullable(),
            buyers: z.number(),
            buyers_registered: z.number(),
          })
        ),
      }),
      associate_pro: z.number(),
      guests: z.number(),
    })
    .optional(),
});
export type EventAnalytics = z.infer<typeof EventAnalyticsSchema>;

/** Who a registrant is attending as: getting land, else (visitors) caretaker, Associate Pro or guest. */
export type AttendanceType = 'visitor' | 'getting_land' | 'caretaker' | 'associate_pro' | 'guest';
export const ATTENDING_AS_LABELS: Record<'getting_land' | 'caretaker' | 'associate_pro' | 'guest', string> = {
  getting_land: 'Getting land',
  caretaker: 'Caretaker',
  associate_pro: 'Associate Pro',
  guest: 'Guest',
};
/** The label for a row; falls back to Getting land / Visitor for an older API without attending_as. */
export const attendingAsLabel = (row: { attending_as?: keyof typeof ATTENDING_AS_LABELS; getting_land?: boolean }) =>
  row.attending_as ? ATTENDING_AS_LABELS[row.attending_as] : row.getting_land ? 'Getting land' : 'Visitor';

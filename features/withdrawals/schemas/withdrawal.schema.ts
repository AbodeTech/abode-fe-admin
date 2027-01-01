import { z } from 'zod';

/* ============================================================
 * Withdrawal queue — GET /admin/withdrawals and the three actions.
 *
 * A queue row is a wallet `Transaction` document with `type: 'withdrawal'`.
 * Two status fields coexist and mean different things:
 *
 *   `admin_status` — the REVIEW state. pending → approved / declined, with
 *                    `approved-retry-needed` when the payment rail refused
 *                    the transfer and `auto-approved` when no human was
 *                    involved. This is what the queue is worked by.
 *   `status`       — the MONEY state. pending → processing → completed /
 *                    failed / cancelled. Approval moves it to `processing`;
 *                    `completed` arrives later via the provider webhook.
 *
 * `user`, `bank_details_id` and `reviewed_by` accept a bare ObjectId or a
 * populated object (ticket 13). Names and bank details render when present;
 * otherwise the em-dash + copyable-id pattern.
 *
 * Amounts are decimal naira.
 * ============================================================ */

export const ADMIN_STATUSES = [
  'pending',
  'auto-approved',
  'approved',
  'approved-retry-needed',
  'declined',
  'failed',
] as const;
export const AdminStatusSchema = z.enum(ADMIN_STATUSES);
export type AdminStatus = z.infer<typeof AdminStatusSchema>;

export const ADMIN_STATUS_LABELS: Record<AdminStatus, string> = {
  pending: 'Pending review',
  'auto-approved': 'Auto-approved',
  approved: 'Approved',
  'approved-retry-needed': 'Retry needed',
  declined: 'Declined',
  failed: 'Failed',
};

export const TRANSACTION_STATUSES = [
  'pending',
  'processing',
  'completed',
  'failed',
  'cancelled',
] as const;
export const TransactionStatusSchema = z.enum(TRANSACTION_STATUSES);
export type TransactionStatus = z.infer<typeof TransactionStatusSchema>;

export const TRANSACTION_STATUS_LABELS: Record<TransactionStatus, string> = {
  pending: 'Pending',
  processing: 'Processing',
  completed: 'Paid out',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

export const PAYMENT_PROVIDERS = ['paystack', 'paga'] as const;
export const PaymentProviderSchema = z.enum(PAYMENT_PROVIDERS);
export type PaymentProvider = z.infer<typeof PaymentProviderSchema>;

export const PAYMENT_PROVIDER_LABELS: Record<PaymentProvider, string> = {
  paystack: 'Paystack',
  paga: 'Paga',
};

/** One failed attempt at a payment rail — why "Retry needed" is on the row. */
export const RailAttemptSchema = z.object({
  provider: PaymentProviderSchema,
  error: z.object({
    code: z.string(),
    message: z.string(),
    retryable: z.boolean(),
  }),
  attempted_at: z.string(),
});

export type RailAttempt = z.infer<typeof RailAttemptSchema>;

/* -------------------- references (ticket 13) -------------------- */

/**
 * Bare ObjectId or populated person. Accepting both keeps mocks / older
 * environments working while the live API returns names.
 */
/**
 * KYC states, verbatim from the BE's `KYC_STATES`. Only `approved` means the
 * TIN has actually been checked by someone.
 */
export const KYC_STATES = ['not_started', 'pending', 'approved', 'rejected'] as const;
export const KycStateSchema = z.enum(KYC_STATES);
export type KycState = z.infer<typeof KycStateSchema>;

export const KYC_STATE_LABELS: Record<KycState, string> = {
  not_started: 'Not submitted',
  pending: 'Awaiting review',
  approved: 'Verified',
  rejected: 'Rejected',
};

export const PersonRefSchema = z.union([
  z.string(),
  z.object({
    _id: z.string(),
    firstName: z.string().nullable().optional(),
    lastName: z.string().nullable().optional(),
    email: z.string().nullable().optional(),
    userName: z.string().nullable().optional(),
    phoneNumber: z.string().nullable().optional(),
    /**
     * Ticket 23 — the TIN lives on the Kyc document, reached through the user's
     * `kyc` ref. `looseObject` because the BE selects `tin.value tin.state`
     * today and the Kyc doc carries more artifacts (id_document, facial) that
     * a wider projection could start including.
     */
    kyc: z
      .union([
        z.string(),
        z.looseObject({
          tin: z
            .looseObject({
              value: z.string().nullable().optional(),
              state: KycStateSchema.nullable().optional(),
            })
            .nullable()
            .optional(),
        }),
      ])
      .nullable()
      .optional(),
  }),
]);
export type PersonRef = z.infer<typeof PersonRefSchema>;

export function personId(ref: PersonRef | null | undefined): string | null {
  if (!ref) return null;
  return typeof ref === 'string' ? ref : ref._id;
}

/**
 * Null when the ref is a bare id — the UI shows an em-dash for that.
 *
 * Order is **lastName firstName**, the platform convention for every full-name
 * display (see the standardisation on `fix/name-display-order`).
 */
export function personName(ref: PersonRef | null | undefined): string | null {
  if (!ref || typeof ref === 'string') return null;
  const full = [ref.lastName, ref.firstName].filter(Boolean).join(' ').trim();
  return full || ref.userName || ref.email || null;
}

/** First-name-first display for requester names in the withdrawal UI. */
export function personDisplayName(ref: PersonRef | null | undefined): string | null {
  if (!ref || typeof ref === 'string') return null;
  const full = [ref.firstName, ref.lastName].filter(Boolean).join(' ').trim();
  return full || ref.userName || ref.email || null;
}

export function personEmail(ref: PersonRef | null | undefined): string | null {
  if (!ref || typeof ref === 'string') return null;
  return ref.email ?? null;
}

/**
 * The requester's TIN, and whether anyone has checked it (ticket 23).
 *
 * Returned together on purpose. The number alone would present an unverified —
 * or outright rejected — TIN as fact on a screen where an admin is about to
 * release money against it, so the caller always has the state to hand.
 */
export function personTin(
  ref: PersonRef | null | undefined
): { value: string | null; state: KycState | null } | null {
  if (!ref || typeof ref === 'string') return null;
  const kyc = ref.kyc;
  if (!kyc || typeof kyc === 'string') return null;

  const tin = kyc.tin;
  if (!tin) return null;

  return { value: tin.value ?? null, state: tin.state ?? null };
}

/**
 * Destination bank account — bare id, or populated.
 * Field names: docs ask for snake_case; some BankDetails models use camelCase
 * (`bankName` / `accountNumber` / `name`). Accept both.
 */
export const BankDetailsRefSchema = z.union([
  z.string(),
  z.looseObject({
    _id: z.string(),
    bank_name: z.string().nullable().optional(),
    account_number: z.string().nullable().optional(),
    account_name: z.string().nullable().optional(),
    bankName: z.string().nullable().optional(),
    accountNumber: z.string().nullable().optional(),
    name: z.string().nullable().optional(),
  }),
]);
export type BankDetailsRef = z.infer<typeof BankDetailsRefSchema>;

export function bankDetailsId(ref: BankDetailsRef | null | undefined): string | null {
  if (!ref) return null;
  return typeof ref === 'string' ? ref : ref._id;
}

/* --- the three destination fields, one accessor each ---
 *
 * The queue renders them as separate columns, so each is read on its own rather
 * than through the combined label helpers below (which the review dialogs use,
 * where one line reads better than three).
 *
 * Each falls back across both spellings: the BE populates
 * `bank_name account_number account_name`, while some BankDetails models use
 * `bankName` / `accountNumber` / `name`. Returns null for a bare id.
 */

export function bankName(ref: BankDetailsRef | null | undefined): string | null {
  if (!ref || typeof ref === 'string') return null;
  return ref.bank_name ?? ref.bankName ?? null;
}

export function bankAccountNumber(ref: BankDetailsRef | null | undefined): string | null {
  if (!ref || typeof ref === 'string') return null;
  return ref.account_number ?? ref.accountNumber ?? null;
}

export function bankAccountName(ref: BankDetailsRef | null | undefined): string | null {
  if (!ref || typeof ref === 'string') return null;
  return ref.account_name ?? ref.name ?? null;
}

/** Primary label for the destination — account name, else bank + number. */
export function bankDetailsLabel(ref: BankDetailsRef | null | undefined): string | null {
  if (!ref || typeof ref === 'string') return null;
  const accountName = ref.account_name ?? ref.name ?? null;
  const bankName = ref.bank_name ?? ref.bankName ?? null;
  const accountNumber = ref.account_number ?? ref.accountNumber ?? null;
  if (accountName && bankName) return `${accountName} · ${bankName}`;
  if (accountName) return accountName;
  if (bankName && accountNumber) return `${bankName} · ${accountNumber}`;
  return bankName || accountNumber || null;
}

export function bankDetailsSubtitle(ref: BankDetailsRef | null | undefined): string | null {
  if (!ref || typeof ref === 'string') return null;
  const accountNumber = ref.account_number ?? ref.accountNumber ?? null;
  const bankName = ref.bank_name ?? ref.bankName ?? null;
  const accountName = ref.account_name ?? ref.name ?? null;
  // When the primary label already includes bank + name, show the number alone.
  if (accountName && bankName && accountNumber) return accountNumber;
  if (accountNumber && bankName && !accountName) return null;
  return accountNumber;
}

/**
 * The fields this screen reads, from the much larger Transaction document.
 * `z.looseObject` — the document carries commission/purchase fields this
 * screen never touches, and new ones appearing must not break the queue.
 */
export const WithdrawalSchema = z.looseObject({
  _id: z.string(),
  user: PersonRefSchema,
  /** Optional populated requester referrer, supplied for the withdrawal CSV. */
  referrer: PersonRefSchema.nullable().optional(),
  type: z.literal('withdrawal'),
  direction: z.string().optional(),

  amount: z.number(),
  fee_amount: z.number().nullable().optional(),
  total_debited: z.number().nullable().optional(),
  net_amount: z.number().nullable().optional(),

  status: TransactionStatusSchema,
  admin_status: AdminStatusSchema.nullable().optional(),

  payment_provider: PaymentProviderSchema.nullable().optional(),
  provider_transfer_reference: z.string().nullable().optional(),
  rail_attempts: z.array(RailAttemptSchema).default([]),

  bank_details_id: BankDetailsRefSchema.nullable().optional(),
  withdrawal_reason: z.string().nullable().optional(),

  decline_reason: z.string().nullable().optional(),
  reviewed_by: PersonRefSchema.nullable().optional(),
  reviewed_at: z.string().nullable().optional(),
  processing_type: z.enum(['auto', 'manual']).nullable().optional(),

  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export type Withdrawal = z.infer<typeof WithdrawalSchema>;

/**
 * What the actions are allowed to do, derived from the same states the
 * backend guards on — so a refused click never reaches the network.
 *
 *   approve  — pending only (a bound transaction refuses server-side too)
 *   decline  — pending or approved-retry-needed, and never once a provider
 *              reference exists (`TRANSACTION_ALREADY_BOUND`)
 *   retry    — approved-retry-needed only (`INVALID_STATE_FOR_RETRY`)
 */
export function withdrawalActions(row: Withdrawal): {
  canApprove: boolean;
  canDecline: boolean;
  canRetry: boolean;
} {
  const bound = Boolean(row.provider_transfer_reference);
  const adminStatus = row.admin_status ?? 'pending';

  return {
    canApprove: adminStatus === 'pending' && !bound,
    canDecline: (adminStatus === 'pending' || adminStatus === 'approved-retry-needed') && !bound,
    canRetry: adminStatus === 'approved-retry-needed' && !bound,
  };
}

/** Mirrors `DeclineWithdrawalDto` / `RetryWithdrawalDto` — 15–500 chars. */
export const WITHDRAWAL_REASON_MIN = 15;
export const WITHDRAWAL_REASON_MAX = 500;

export const withdrawalReasonSchema = z
  .string()
  .trim()
  .min(WITHDRAWAL_REASON_MIN, `Explain in at least ${WITHDRAWAL_REASON_MIN} characters`)
  .max(WITHDRAWAL_REASON_MAX, `Keep it under ${WITHDRAWAL_REASON_MAX} characters`);

/* ============================================================
 * Queue stats — GET /admin/withdrawals/stats
 * ============================================================ */

/**
 * The withdrawal queue's stat cards.
 *
 * DELIBERATELY GLOBAL: the endpoint ignores the table's filters entirely and
 * accepts only a date range, because the queue never offered filtered stats
 * and adding it now would surprise ops. So the cards do NOT describe the rows
 * underneath them — unlike the asset transaction stats, which are filter-aware.
 *
 * `auto_approved_count` / `auto_failed_count` isolate the automatic transfer
 * rail from what an admin actioned by hand: a withdrawal's `processing_type`
 * is stamped when the transfer is initiated and survives a later webhook
 * failure.
 */
export const WithdrawalStatsSchema = z.object({
  pending_review_count: z.number(),
  /** Naira value awaiting review — what an admin clearing the queue plans around. */
  pending_review_amount: z.number(),
  approved_count: z.number(),
  rejected_count: z.number(),
  auto_approved_count: z.number(),
  auto_failed_count: z.number(),
});

export type WithdrawalStats = z.infer<typeof WithdrawalStatsSchema>;

/** The only filter the stats endpoint accepts. Omitted means all-time. */
export type WithdrawalStatsFilters = {
  start_date?: string;
  end_date?: string;
};

/**
 * GET /admin/wallets/stats — the users' wallet balance KPI.
 *
 * Its own endpoint rather than a field on the queue stats: it is a live sum
 * over the wallets collection, not a transaction rollup, so it shares neither
 * their date range nor their cache key. That also means it does NOT move when
 * the queue's date filter does.
 */
export const WalletStatsSchema = z.object({
  users_wallet_balance: z.number(),
});

export type WalletStats = z.infer<typeof WalletStatsSchema>;

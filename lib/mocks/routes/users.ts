import { MockHttpError, type MockRoutes } from '../router';
import { requireMockPermission } from './auth';
import { PEOPLE, matchesPersonSearch } from './people';
import { paged } from './util';

/* ============================================================
 * Admin users — GET /admin/users, /:id (+ stats/kyc/bank/assets/transactions/
 * referrals/associate-pro/campaign-standings), /overview, /analytics.
 *
 * List rows match UserRowDto (snake_case, `id` not `_id`). The picker and
 * the users table share this route.
 * ============================================================ */

function toRow(person: (typeof PEOPLE)[number], index: number) {
  const referrerPerson = index > 0 ? PEOPLE[index - 1] : null;
  return {
    id: person._id,
    first_name: person.firstName,
    last_name: person.lastName,
    email: person.email,
    phone_number: person.phoneNumber,
    tier: person.referral_status === 'default' ? 'user' : person.referral_status,
    verified: Boolean(person.tin?.state === 'approved'),
    // Account and wallet suspension are independent on the BE, so vary them
    // separately — otherwise the two filters look identical in mock mode.
    is_suspended: index % 5 === 0,
    wallet_suspended: index % 4 === 0,
    created_at: '2025-01-15T10:00:00.000Z',
    networth: (index + 1) * 250000,
    subscriptions: index % 3,
    has_asset: index % 3 > 0,
    has_referral: Boolean(referrerPerson),
    how_you_heard: ['referral', 'social-media', 'billboard', 'other'][index % 4],
    referrer: referrerPerson
      ? {
          id: referrerPerson._id,
          first_name: referrerPerson.firstName,
          last_name: referrerPerson.lastName,
          email: referrerPerson.email,
        }
      : null,
  };
}

const ROWS = PEOPLE.map(toRow);
const pendingUsers = new Set<string>();

function lifetime(value: number) {
  return { value };
}

function period(value: number, delta_pct: number | null) {
  return { value, delta_pct };
}

function labelCounts(entries: Array<[string, number]>) {
  return entries.map(([label, count]) => ({ label, count }));
}

export const userRoutes: MockRoutes = {
  'POST /admin/users': ({ body }) => {
    requireMockPermission('create_user', 'You cannot register customers');
    const { firstName, lastName, email, phoneNumber, userName, referralCode, howYouHearAboutUs } =
      body as Record<string, string>;
    if (PEOPLE.some(p => p.email.toLowerCase() === email.toLowerCase() ||
      p.userName.toLowerCase() === userName.toLowerCase() || p.phoneNumber === phoneNumber)) {
      throw new MockHttpError(409, 'Email, phone number or username already taken');
    }
    const referrer = PEOPLE.find(p => p.userName.toLowerCase() === referralCode?.toLowerCase());
    if (referralCode && !referrer) throw new MockHttpError(400, 'Referrer not found', 'REFERRAL_USER_NOT_FOUND');
    const id = crypto.randomUUID().replaceAll('-', '').slice(0, 24);
    const person = { _id: id, firstName, lastName, email, userName, phoneNumber, referral_status: 'user' };
    PEOPLE.push(person);
    pendingUsers.add(id);
    ROWS.unshift({
      ...toRow(person, 0), created_at: new Date().toISOString(), networth: 0,
      is_suspended: false, wallet_suspended: false, how_you_heard: howYouHearAboutUs ?? '',
      has_referral: Boolean(referrer),
      referrer: referrer ? {
        id: referrer._id, first_name: referrer.firstName, last_name: referrer.lastName, email: referrer.email,
      } : null,
    });
    return {
      user: { id, firstName, lastName, email, userName, verified: false },
      invitationStatus: email.endsWith('+fail@example.com') ? 'failed' : 'queued',
    };
  },
  'POST /admin/users/:id/resend-activation': ({ params }) => {
    requireMockPermission('create_user', 'You cannot resend activation emails');
    if (!pendingUsers.has(params.id)) throw new MockHttpError(409, 'No pending staff invitation for this user');
    return { invitationStatus: 'queued' };
  },
  'GET /admin/users': ({ query }) => {
    const search = typeof query.search === 'string' ? query.search : '';
    let matched = ROWS.filter((row) => {
      const person = PEOPLE.find((p) => p._id === row.id);
      return person ? matchesPersonSearch(person, search) : true;
    });

    if (query.tier) matched = matched.filter((row) => row.tier === query.tier);
    if (query.has_asset === 'true' || query.has_asset === true) {
      matched = matched.filter((row) => row.has_asset);
    }
    if (query.has_asset === 'false' || query.has_asset === false) {
      matched = matched.filter((row) => !row.has_asset);
    }
    if (query.has_referral === 'true' || query.has_referral === true) {
      matched = matched.filter((row) => row.has_referral);
    }
    if (query.has_referral === 'false' || query.has_referral === false) {
      matched = matched.filter((row) => !row.has_referral);
    }
    if (query.is_suspended === 'true' || query.is_suspended === true) {
      matched = matched.filter((row) => row.is_suspended);
    }
    if (query.is_suspended === 'false' || query.is_suspended === false) {
      matched = matched.filter((row) => !row.is_suspended);
    }
    if (query.wallet_suspended === 'true' || query.wallet_suspended === true) {
      matched = matched.filter((row) => row.wallet_suspended);
    }
    if (query.wallet_suspended === 'false' || query.wallet_suspended === false) {
      matched = matched.filter((row) => !row.wallet_suspended);
    }
    if (query.how_you_hear_about_us) {
      matched = matched.filter((row) => row.how_you_heard === query.how_you_hear_about_us);
    }

    return paged(matched, query);
  },

  'GET /admin/users/:id': ({ params }) => {
    const index = PEOPLE.findIndex((person) => person._id === params.id);
    const person = index >= 0 ? PEOPLE[index] : PEOPLE[0];
    const referrer = index > 0 ? PEOPLE[index - 1] : null;
    const upline = index > 1 ? PEOPLE[index - 2] : null;
    return {
      id: person._id,
      first_name: person.firstName,
      last_name: person.lastName,
      user_name: person.userName,
      email: person.email,
      phone_number: person.phoneNumber,
      profile_pic: null,
      verified: person.tin?.state === 'approved',
      is_suspended: false,
      tier: person.referral_status === 'default' ? 'user' : person.referral_status,
      country: 'Nigeria',
      state: 'Lagos',
      lga: 'Eti-Osa',
      address: `${20 + Math.max(index, 0)} Admiralty Way, Lekki`,
      gender: index % 2 === 0 ? 'female' : 'male',
      education_level: 'Bachelors',
      experience_level: 'Mid',
      employment_status: 'Employed',
      occupation: 'Professional',
      date_of_birth: '1992-04-12T00:00:00.000Z',
      marital_status: index % 2 === 0 ? 'Married' : 'Single',
      acquisition_source: 'referral',
      tin_masked: person.tin ? `****${person.tin.value.slice(-4)}` : null,
      created_at: '2025-01-15T10:00:00.000Z',
      referrer_chain: [
        referrer && {
          level: 1,
          id: referrer._id,
          first_name: referrer.firstName,
          last_name: referrer.lastName,
          email: referrer.email,
          tier: referrer.referral_status,
        },
        upline && {
          level: 2,
          id: upline._id,
          first_name: upline.firstName,
          last_name: upline.lastName,
          email: upline.email,
          tier: upline.referral_status,
        },
      ].filter(Boolean),
    };
  },

  'GET /admin/users/:id/stats': ({ params }) => {
    const index = Math.max(PEOPLE.findIndex((person) => person._id === params.id), 0);
    return {
      subscriptions: 1 + (index % 3),
      networth: (index + 1) * 2_500_000,
      total_paid: (index + 1) * 800_000,
      total_payable: (index + 1) * 1_200_000,
      balance: (index + 1) * 400_000,
      total_units: 1 + (index % 2),
      next_payment: '2026-09-15T00:00:00.000Z',
      unsigned_contracts: index % 2,
      wallet: {
        balance: (index + 1) * 150_000,
        available_balance: (index + 1) * 140_000,
        currency: 'NGN',
        is_active: true,
      },
    };
  },

  'GET /admin/users/:id/kyc': ({ params }) => {
    const person = PEOPLE.find((row) => row._id === params.id) ?? PEOPLE[0];
    if (!person.tin) return null;
    return {
      id: `kyc-${person._id}`,
      id_document: { state: 'approved' },
      facial: { state: 'approved' },
      tin: {
        state: person.tin.state,
        value_masked: `****${person.tin.value.slice(-4)}`,
      },
      created_at: '2025-02-01T10:00:00.000Z',
      updated_at: '2025-02-02T10:00:00.000Z',
    };
  },

  'GET /admin/users/:id/bank-details': ({ params }) => {
    const person = PEOPLE.find((row) => row._id === params.id) ?? PEOPLE[0];
    return [
      {
        id: `bank-${person._id}`,
        bank_name: 'GTBank',
        bank_code: '058',
        account_name: `${person.firstName} ${person.lastName}`,
        account_number_masked: '****4412',
        recipient_code_masked: '****AB12CD',
        is_default: true,
        created_at: '2025-03-01T10:00:00.000Z',
      },
    ];
  },

  'GET /admin/users/:id/assets': ({ params, query }) => {
    const person = PEOPLE.find((row) => row._id === params.id) ?? PEOPLE[0];
    const rows = [
      {
        _id: `plan-flex-${person._id}`,
        updatedAt: '2026-08-20T10:00:00.000Z',
        status: 'active',
        asset_type: 'flex',
        unique_asset_id: `UA-F-${person._id.slice(-4)}`,
        size: 300,
        no_of_units: 1,
        amount_paid: 400_000,
        initial_payment: 25_000,
        balance: 200_000,
        month_subscription: 24,
        month_remaining: 8,
        default_amount: 0,
        next_date_of_payment: '2026-09-15T00:00:00.000Z',
        asset_price: 600_000,
        months_covered: 16,
        start_date: '2025-01-15T00:00:00.000Z',
        amount_payable: 25_000,
        land_price: 0,
        document_price: 0,
        asset: { name: 'Abode Flex Lekki', asset_type: 'flex' },
        acquisition: {
          name_of_property: `${person.firstName} ${person.lastName}`,
          address: 'Lekki',
          unique_asset_id: `UA-F-${person._id.slice(-4)}`,
        },
      },
      {
        _id: `plan-fo-${person._id}`,
        updatedAt: '2026-08-20T10:00:00.000Z',
        status: 'active',
        asset_type: 'full-ownership',
        unique_asset_id: `UA-O-${person._id.slice(-4)}`,
        size: 500,
        no_of_units: 1,
        amount_paid: 1_000_000,
        initial_payment: 250_000,
        balance: 2_000_000,
        month_subscription: 36,
        month_remaining: 24,
        default_amount: 0,
        next_date_of_payment: '2026-10-01T00:00:00.000Z',
        asset_price: 3_000_000,
        months_covered: 12,
        start_date: '2025-03-01T00:00:00.000Z',
        amount_payable: 83_333.33,
        land_price: 2_500_000,
        document_price: 500_000,
        payment_type_snapshot: 'all-inclusive',
        asset: { name: 'Abode Gardens', asset_type: 'full-ownership' },
        document_plan: { amount_paid: 100_000, balance: 400_000, document_fee_total: 500_000 },
        acquisition: {
          name_of_property: `${person.firstName} ${person.lastName}`,
          address: 'Sangotedo',
          unique_asset_id: `UA-O-${person._id.slice(-4)}`,
        },
      },
    ];
    return paged(rows, query, 20);
  },

  'GET /admin/users/:id/transactions': ({ params, query }) => {
    const person = PEOPLE.find((row) => row._id === params.id) ?? PEOPLE[0];
    const rows = [
      {
        _id: `tx-c-${person._id}`,
        type: 'commission',
        status: 'completed',
        amount: 42_750,
        net_commission: 42_750,
        gross_commission: 45_000,
        wht_deducted: 2_250,
        rate_applied: 0.15,
        commissionType: 'direct',
        source_user_name_denormalized: 'Ada Okafor',
        source_asset_name_denormalized: 'Abode Gardens',
        wallet_balance_after: 187_750,
        payment_method: 'system',
        description: 'Referral commission (direct)',
        createdAt: '2026-08-01T10:00:00.000Z',
      },
      {
        // Migrated from v1: same fields as v2, but the wallet balance lives
        // only in the description, whose "WHT" is the source payment, not tax.
        _id: `tx-c1-${person._id}`,
        type: 'commission',
        status: 'completed',
        amount: 30_000,
        net_commission: 30_000,
        gross_commission: 30_000,
        wht_deducted: 0,
        rate_applied: 0.15,
        commissionType: 'direct',
        source_user_name_denormalized: 'Chidi Eze',
        source_asset_name_denormalized: 'Abode Gardens',
        payment_method: 'system',
        description:
          'Commission: full-ownership by Chidi Eze with WHT: 200000 & Balance at Transaction: 145000',
        createdAt: '2025-11-03T10:00:00.000Z',
      },
      {
        _id: `tx-m-${person._id}`,
        type: 'marketplace_referral_commission',
        status: 'completed',
        amount: 12_000,
        payment_method: 'system',
        createdAt: '2026-08-10T10:00:00.000Z',
        description: 'Marketplace referral',
      },
      {
        _id: `tx-p-${person._id}`,
        type: 'payment',
        status: 'completed',
        amount: 200_000,
        createdAt: '2026-08-12T10:00:00.000Z',
        description: 'Plan installment',
        payment_method: 'paystack',
        paystack_reference: 'PSK_abc',
        created_via: 'user',
      },
      {
        _id: `tx-a-${person._id}`,
        type: 'payment',
        status: 'completed',
        amount: 150_000,
        createdAt: '2026-08-20T10:00:00.000Z',
        description: 'AP: Abode Gardens',
        payment_method: 'transfer',
        transfer_reference_no: 'TRF-20260820-001',
        transfer_receipt_url: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
        created_via: 'admin',
      },
    ];
    const category = String(query.category ?? 'all');
    const filtered =
      category === 'commission'
        ? rows.filter((row) =>
            ['commission', 'marketplace_referral_commission'].includes(row.type)
          )
        : category === 'other'
          ? rows.filter(
              (row) => !['commission', 'marketplace_referral_commission'].includes(row.type)
            )
          : rows;
    return paged(filtered, query, 20);
  },

  'GET /admin/users/:id/referrals': ({ params, query }) => {
    const index = PEOPLE.findIndex((person) => person._id === params.id);
    const referee = PEOPLE[(Math.max(index, 0) + 1) % PEOPLE.length];
    return paged(
      [
        {
          _id: `ref-${params.id}`,
          status: 'active',
          createdAt: '2025-06-01T10:00:00.000Z',
          commission_earned: 25_000,
          referee: {
            _id: referee._id,
            firstName: referee.firstName,
            lastName: referee.lastName,
            email: referee.email,
            phoneNumber: referee.phoneNumber,
            referral_status: referee.referral_status,
          },
        },
      ],
      query,
      20
    );
  },

  'GET /admin/users/:id/associate-pro': ({ params }) => {
    const index = PEOPLE.findIndex((person) => person._id === params.id);
    const upline = PEOPLE.slice(0, Math.max(index, 0))
      .reverse()
      .find((person) => person.referral_status === 'associate-pro');
    if (!upline) return { associate_pro: null, agency: null };
    return {
      associate_pro: {
        id: upline._id,
        first_name: upline.firstName,
        last_name: upline.lastName,
        email: upline.email,
        phone_number: upline.phoneNumber,
        level: 1,
      },
      agency: null,
    };
  },

  'GET /admin/users/:id/campaign-standings': () => [
    {
      campaign: { _id: 'camp-1', name: 'Q3 Sales Push', status: 'active' },
      buyer: { rewards: 2, total_sqm: 600 },
      referrer: { rewards: 5, total_sqm: 1500 },
      rank: 4,
      total_paid: 800_000,
      total_payable: 1_200_000,
    },
  ],

  'PATCH /admin/users/:id/profile': () => ({ message: 'User profile updated' }),
  'PATCH /admin/users/:id/email': () => ({ message: 'User email updated successfully' }),
  'POST /admin/users/:id/suspend': () => ({ message: 'User suspended' }),
  'POST /admin/users/:id/unsuspend': () => ({ message: 'User unsuspended' }),
  'POST /admin/users/:id/force-password-reset': () => ({ message: 'Password reset queued' }),
  'PATCH /admin/users/:id/kyc/tin': () => ({ message: 'TIN updated' }),
  'DELETE /admin/users/:id/kyc/tin': () => ({ message: 'TIN cleared' }),
  'POST /admin/users/:id/wallet/adjust': () => ({
    message: 'Wallet adjusted',
    transaction_id: 'mock-wallet-adjustment',
    new_balance: 250_000,
  }),
  'POST /admin/users/:id/wallet/suspend': () => ({ message: 'Wallet suspended' }),
  'POST /admin/users/:id/wallet/unsuspend': () => ({ message: 'Wallet unsuspended' }),
  'PATCH /admin/users/:id/tier': ({ params }) => ({
    message: 'Tier updated',
    user_id: params.id,
    referral_status: 'associate',
  }),
  'PATCH /admin/users/:id/referrer': ({ params }) => ({
    message: 'Referrer updated',
    user_id: params.id,
    new_referrer: PEOPLE[0]._id,
  }),
  'POST /admin/users/:id/referrals': () => ({
    message: 'Referral added',
    referral_id: 'mock-referral',
    referee_id: PEOPLE[1]._id,
  }),
  'DELETE /admin/users/:id/referrals/:referralId': () => ({ message: 'Referral removed' }),

  'POST /admin/users/:id/assets/flex': () => ({
    message: 'Payment plan created successfully',
    payment_plan_id: 'mock-created-flex-plan',
  }),
  'POST /admin/users/:id/assets/full-ownership': () => ({
    message: 'Payment plan created successfully',
    payment_plan_id: 'mock-created-fo-plan',
  }),
  'POST /admin/users/:id/assets/commercial': () => ({
    message: 'Payment plan created successfully',
    payment_plan_id: 'mock-created-commercial-plan',
  }),
  'POST /admin/users/:id/assets/developer-plot': () => ({
    message: 'Payment plan created successfully',
    payment_plan_id: 'mock-created-developer-plan',
  }),
  'DELETE /admin/users/:id/assets/:planId': () => ({ message: 'Payment plan deleted' }),
  'PATCH /admin/users/:id/assets/:planId/asset-question': () => ({
    message: 'Asset question updated',
  }),
  'POST /admin/users/:id/assets/:planId/balance/adjust': () => ({
    message: 'Plan balance adjusted',
    transaction_id: 'mock-plan-adjustment',
    new_amount_paid: 500_000,
    new_balance: 100_000,
    new_status: 'active',
  }),
  'PATCH /admin/users/:id/assets/:planId/next-payment-date': () => ({
    message: 'Next payment date updated',
  }),
  'PATCH /admin/users/:id/assets/:planId/spec': () => ({
    message: 'Payment plan specification updated',
  }),
  'POST /admin/users/:id/assets/:planId/suspend': () => ({ message: 'Plan suspended' }),
  'POST /admin/users/:id/assets/:planId/unsuspend': () => ({ message: 'Plan unsuspended' }),
  'POST /admin/users/:id/assets/:planId/close': () => ({ message: 'Plan closed' }),
  'POST /admin/users/:id/assets/:planId/close-and-relocate': () => ({
    message: 'Old plan closed and payment carried to replacement plan',
  }),
  'PATCH /admin/users/:id/assets/:planId/commission-config': () => ({
    message: 'Frozen commission configuration updated',
  }),
  'PATCH /admin/users/:id/assets/:planId/commission-recipients': () => ({
    message: 'Frozen commission recipients updated',
  }),
  'POST /admin/users/:id/assets/:planId/emails/contract': () => ({ message: 'Email queued for delivery' }),
  'POST /admin/users/:id/assets/:planId/emails/completion-certificate': () => ({ message: 'Email queued for delivery' }),
  'POST /admin/users/:id/assets/:planId/emails/flex-terms': () => ({ message: 'Email queued for delivery' }),
  'POST /admin/users/:id/assets/:planId/emails/signature-reminder': () => ({ message: 'Signature reminder queued for delivery' }),

  'GET /admin/users/overview': () => ({
    new_users: period(12, 8.5),
    new_associates: period(4, -2),
    new_associate_pros: period(2, 10),
    total_users: lifetime(128 + pendingUsers.size),
    total_associates: lifetime(40),
    total_associate_pros: lifetime(18),
    active_associates: lifetime(22),
    active_associate_pros: lifetime(14),
    suspended_users: lifetime(3),
    users_with_assets: lifetime(51),
    users_with_overdue_plans: lifetime(7),
    default_users: lifetime(5),
    founders: lifetime(2),
    premium_users: lifetime(6),
    overdueUsers: lifetime(7),
  }),

  'GET /admin/users/analytics': () => ({
    totals: {
      total_users: 128,
      referred: 80,
      not_referred: 48,
      referred_percentage: 62.5,
      not_referred_percentage: 37.5,
    },
    registration_trend: [
      { month: '2025-09', count: 8 },
      { month: '2025-10', count: 11 },
      { month: '2025-11', count: 9 },
      { month: '2025-12', count: 14 },
    ],
    acquisition: {
      sources: [
        { source: 'Social Media', count: 40 },
        { source: 'Referral', count: 50 },
        { source: 'Billboard', count: 20 },
        { source: 'Other', count: 18 },
      ],
    },
    demographics: {
      gender: labelCounts([
        ['Male', 70],
        ['Female', 52],
        ['Prefer not to say', 6],
      ]),
      age_buckets: labelCounts([
        ['18–25', 18],
        ['26–35', 54],
        ['36–45', 32],
        ['46–55', 16],
        ['55+', 8],
      ]),
      marital_status: labelCounts([
        ['Single', 60],
        ['Married', 58],
        ['Divorced', 10],
      ]),
      location: labelCounts([
        ['Lagos', 70],
        ['Abuja', 22],
        ['Port Harcourt', 14],
      ]),
      employment_status: labelCounts([
        ['Employed (Full-time)', 64],
        ['Self-employed', 40],
        ['Student', 12],
      ]),
      education_level: labelCounts([
        ['Bachelors', 72],
        ['Masters', 28],
        ['Secondary', 20],
      ]),
      experience_level: labelCounts([
        ['Mid', 50],
        ['Senior', 36],
        ['Entry', 24],
      ]),
      occupations: labelCounts([
        ['Engineer', 22],
        ['Trader', 18],
        ['Consultant', 14],
      ]),
    },
  }),
};

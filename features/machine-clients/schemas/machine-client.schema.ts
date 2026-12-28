import { z } from 'zod';

export const MACHINE_SCOPES = [
  { value: 'receipts.read', label: 'Read receipts', description: 'Read pending transfer receipts for payments and Associate Pro upgrades.' },
  { value: 'payment-decisions.submit', label: 'Submit payment decisions', description: 'Approve or decline payments as the acting admin.' },
] as const;

export const MachineScopeSchema = z.enum(['receipts.read', 'payment-decisions.submit']);
const ScopesSchema = z.array(MachineScopeSchema).min(1, 'Select at least one scope')
  .refine(values => new Set(values).size === values.length, 'Scopes must be unique');

export const MachineClientSchema = z.object({
  clientId: z.string(),
  name: z.string(),
  scopes: z.array(z.string()),
  isActive: z.boolean(),
  actingAdmin: z.object({ id: z.string(), email: z.string(), name: z.string().nullable() }).nullable(),
  lastUsedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type MachineClient = z.infer<typeof MachineClientSchema>;
export const MachineClientSecretSchema = z.object({
  client: MachineClientSchema,
  clientSecret: z.string(),
});
export type MachineClientSecret = z.infer<typeof MachineClientSecretSchema>;

const AdminIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Enter a valid 24-character admin ID');
export const MachineClientFormSchema = z.object({
  clientId: z.string().regex(/^[a-zA-Z0-9._-]{3,64}$/, 'Use 3–64 letters, numbers, dots, underscores or hyphens'),
  name: z.string().trim().min(2, 'Enter at least 2 characters').max(80, 'Use at most 80 characters'),
  scopes: ScopesSchema,
  actingAdminId: z.string().refine(value => value === '' || /^[a-fA-F0-9]{24}$/.test(value), 'Enter a valid 24-character admin ID'),
});
export type MachineClientForm = z.infer<typeof MachineClientFormSchema>;
export const CreateMachineClientSchema = MachineClientFormSchema.omit({ actingAdminId: true })
  .extend({ actingAdminId: AdminIdSchema.optional() });
export type CreateMachineClient = z.infer<typeof CreateMachineClientSchema>;
export const UpdateMachineClientSchema = z.object({
  name: MachineClientFormSchema.shape.name.optional(),
  scopes: ScopesSchema.optional(),
  actingAdminId: AdminIdSchema.nullable().optional(),
});
export type UpdateMachineClient = z.infer<typeof UpdateMachineClientSchema>;

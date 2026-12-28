import { z } from "zod";

export const RegisterUserSchema = z.strictObject({
  firstName: z.string().trim().min(1, "Enter a first name"),
  lastName: z.string().trim().min(1, "Enter a last name"),
  email: z.string().trim().pipe(z.email()),
  phoneNumber: z.string().trim().min(1, "Enter a phone number"),
  userName: z.string().trim().min(3, "Use at least three characters").regex(/^\S+$/, "Remove spaces"),
  referralCode: z.string().trim().optional(),
  howYouHearAboutUs: z.string().trim().max(200).optional(),
});

export const ActivationResultSchema = z.object({
  invitationStatus: z.enum(["queued", "failed"]),
});

export const RegisterUserResultSchema = ActivationResultSchema.extend({
  user: z.object({
    id: z.string().min(1),
    firstName: z.string(),
    lastName: z.string(),
    email: z.string(),
    userName: z.string(),
    verified: z.literal(false),
  }),
});

export type RegisterUserInput = z.infer<typeof RegisterUserSchema>;

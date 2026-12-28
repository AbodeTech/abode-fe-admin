import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiPost } from "@/lib/api-client";
import {
  ActivationResultSchema,
  RegisterUserResultSchema,
  type RegisterUserInput,
} from "../schemas/register-user.schema";
import { userKeys } from "./query-keys";

export function useRegisterUser() {
  const client = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: ({ firstName, lastName, email, phoneNumber, userName, referralCode, howYouHearAboutUs }: RegisterUserInput) =>
      apiPost("/admin/users", {
        firstName, lastName, email, phoneNumber, userName,
        ...(referralCode && { referralCode }),
        ...(howYouHearAboutUs && { howYouHearAboutUs }),
      }, RegisterUserResultSchema),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: userKeys.lists() });
      void client.invalidateQueries({ queryKey: userKeys.overview() });
    },
  });
}

export function useResendActivation() {
  return useMutation({
    retry: false,
    mutationFn: (id: string) =>
      apiPost(`/admin/users/${encodeURIComponent(id)}/resend-activation`, {}, ActivationResultSchema),
  });
}

'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { apiGet, apiPatch, apiPost } from '@/lib/api-client';
import {
  CreateMachineClientSchema, MachineClientSchema, MachineClientSecretSchema, UpdateMachineClientSchema,
  type CreateMachineClient, type MachineClientSecret, type UpdateMachineClient,
} from '../schemas/machine-client.schema';
import { machineClientKeys } from './query-keys';

const path = '/admin/machine-clients';
const clientPath = (id: string) => `${path}/${encodeURIComponent(id)}`;

export function useMachineClients(enabled: boolean) {
  return useQuery({
    queryKey: machineClientKeys.list(), enabled,
    queryFn: () => apiGet(path, z.array(MachineClientSchema)),
  });
}

export function useMachineClient(id: string | null) {
  return useQuery({
    queryKey: machineClientKeys.detail(id ?? ''), enabled: !!id,
    queryFn: () => apiGet(clientPath(id!), MachineClientSchema),
  });
}

// The admins endpoint requires view_admin, independently of machine-client access.
const AdminOptionSchema = z.object({
  _id: z.string(), email: z.string(),
  firstName: z.string().nullable().optional(), lastName: z.string().nullable().optional(),
});
export function useMachineClientAdmins(enabled: boolean) {
  return useQuery({
    queryKey: machineClientKeys.admins(), enabled, retry: false,
    queryFn: () => apiGet('/admin/admins', z.array(AdminOptionSchema)),
  });
}

export function useMachineClientActions() {
  const queryClient = useQueryClient();
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: machineClientKeys.all }); };
  // Keep the one-time secret out of the React Query mutation cache.
  const create = useMutation({
    retry: false,
    mutationFn: async ({ body, reveal }: { body: CreateMachineClient; reveal: (value: MachineClientSecret) => void }) => {
      const result = await apiPost(path, CreateMachineClientSchema.parse(body), MachineClientSecretSchema);
      reveal(result);
      return result.client;
    },
    onSuccess: refresh,
  });
  const update = useMutation({
    retry: false,
    mutationFn: ({ id, body }: { id: string; body: UpdateMachineClient }) =>
      apiPatch(clientPath(id), UpdateMachineClientSchema.parse(body), MachineClientSchema),
    onSuccess: refresh,
  });
  const rotate = useMutation({
    retry: false,
    mutationFn: async ({ id, reveal }: { id: string; reveal: (value: MachineClientSecret) => void }) => {
      const result = await apiPost(`${clientPath(id)}/rotate-secret`, undefined, MachineClientSecretSchema);
      reveal(result);
      return result.client;
    },
    onSuccess: refresh,
  });
  const setActive = useMutation({
    retry: false,
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      apiPost(`${clientPath(id)}/${active ? 'activate' : 'deactivate'}`, undefined, MachineClientSchema),
    onSuccess: refresh,
  });
  return { create, update, rotate, setActive };
}

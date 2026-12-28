import { MockHttpError, type MockRoutes } from '../router';
import { requireSession } from './auth';
import {
  CreateMachineClientSchema, UpdateMachineClientSchema, type MachineClient,
} from '@/features/machine-clients/schemas/machine-client.schema';

const actingAdmins = [
  { id: '665f1c0a9b2e4d0012a3b456', name: 'Ada Okafor', email: 'ada@abode.ng' },
  { id: '665faaaa000000000000ad01', name: 'Nadia Balogun', email: 'nadia@abode.ng' },
];
const now = () => new Date().toISOString();
const clients = new Map<string, MachineClient>([
  ['abode-finance-staging', {
    clientId: 'abode-finance-staging', name: 'Abode Finance',
    scopes: ['receipts.read', 'payment-decisions.submit'], isActive: true,
    actingAdmin: actingAdmins[0], lastUsedAt: now(), createdAt: now(), updatedAt: now(),
  }],
]);

function authorize(manage = false) {
  const actor = requireSession();
  const superAdmin = [actor.role, ...(actor.additional_roles ?? [])].some(role => role.is_super_admin);
  const allowed = manage ? ['manage_machine_clients'] : ['view_machine_clients', 'manage_machine_clients'];
  if (!superAdmin && !allowed.some(key => actor.permissions.includes(key))) throw new MockHttpError(403, 'Permission denied');
}
function requireClient(id: string) {
  const client = clients.get(id);
  if (!client) throw new MockHttpError(404, 'Machine client not found', 'MACHINE_CLIENT_NOT_FOUND');
  return client;
}
function actingAdmin(id: string) {
  const admin = actingAdmins.find(a => a.id === id);
  if (!admin) throw new MockHttpError(404, 'Admin not found', 'ACTING_ADMIN_NOT_FOUND');
  return admin;
}
function secret() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('');
}

export const machineClientRoutes: MockRoutes = {
  'GET /admin/machine-clients': () => { authorize(); return [...clients.values()]; },
  'GET /admin/machine-clients/:id': ({ params }) => { authorize(); return requireClient(params.id); },
  'POST /admin/machine-clients': ({ body }) => {
    authorize(true);
    const input = CreateMachineClientSchema.parse(body);
    if (clients.has(input.clientId)) throw new MockHttpError(409, 'Client ID already exists', 'MACHINE_CLIENT_EXISTS');
    const client: MachineClient = {
      clientId: input.clientId, name: input.name, scopes: input.scopes, isActive: true,
      actingAdmin: input.actingAdminId ? actingAdmin(input.actingAdminId) : null,
      lastUsedAt: null, createdAt: now(), updatedAt: now(),
    };
    clients.set(client.clientId, client);
    return { client, clientSecret: secret() };
  },
  'PATCH /admin/machine-clients/:id': ({ params, body }) => {
    authorize(true);
    const before = requireClient(params.id);
    const input = UpdateMachineClientSchema.parse(body);
    const client: MachineClient = {
      ...before, ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.scopes !== undefined ? { scopes: input.scopes } : {}),
      ...(input.actingAdminId !== undefined ? { actingAdmin: input.actingAdminId ? actingAdmin(input.actingAdminId) : null } : {}),
      updatedAt: now(),
    };
    clients.set(params.id, client);
    return client;
  },
  'POST /admin/machine-clients/:id/rotate-secret': ({ params }) => {
    authorize(true);
    const client = { ...requireClient(params.id), updatedAt: now() };
    clients.set(params.id, client);
    return { client, clientSecret: secret() };
  },
  'POST /admin/machine-clients/:id/deactivate': ({ params }) => {
    authorize(true);
    const client = { ...requireClient(params.id), isActive: false, updatedAt: now() };
    clients.set(params.id, client);
    return client;
  },
  'POST /admin/machine-clients/:id/activate': ({ params }) => {
    authorize(true);
    const client = { ...requireClient(params.id), isActive: true, updatedAt: now() };
    clients.set(params.id, client);
    return client;
  },
};

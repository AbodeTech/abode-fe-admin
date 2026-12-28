'use client';

import { useState } from 'react';
import { Bot, Plus, Search, ShieldCheck, KeyRound, AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCan } from '@/hooks/use-access';
import { useMachineClients } from '../hooks/use-machine-clients';
import type { MachineClient, MachineClientSecret } from '../schemas/machine-client.schema';
import { MachineClientFormDialog } from './MachineClientForm';
import {
  ClientActionDialog, ClientWarnings, formatClientDate, MachineClientDetail, SecretDialog, type ClientAction,
} from './MachineClientDialogs';

type Modal =
  | { kind: 'detail'; id: string }
  | { kind: 'form'; client: MachineClient | null }
  | { kind: 'action'; client: MachineClient; action: ClientAction }
  | { kind: 'secret'; result: MachineClientSecret };

export function MachineClients() {
  const canView = useCan(['view_machine_clients', 'manage_machine_clients']);
  const canManage = useCan('manage_machine_clients');
  const query = useMachineClients(canView);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [modal, setModal] = useState<Modal | null>(null);
  const clients = query.data ?? [];
  const filtered = clients.filter(client =>
    (status === 'all' || client.isActive === (status === 'active')) &&
    `${client.name} ${client.clientId} ${client.actingAdmin?.email ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  const reveal = (result: MachineClientSecret) => setModal({ kind: 'secret', result });
  const closeKind = (kind: Modal['kind']) => setModal(current => current?.kind === kind ? null : current);

  if (!canView) return <p className="p-6 text-sm text-muted-foreground">You need permission to view machine clients.</p>;

  return <main className="space-y-6 p-4 md:p-6">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-primary/10 p-3 text-primary"><Bot className="size-6" /></div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Machine Clients</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage service access to Abodeflex, scopes and acting admins.</p>
        </div>
      </div>
      {canManage && <Button onClick={() => setModal({ kind: 'form', client: null })}><Plus className="size-4" /> Register client</Button>}
    </header>

    {query.isLoading ? <p className="text-sm text-muted-foreground">Loading machine clients…</p> :
      query.isError ? <div role="alert" className="space-y-3 rounded-xl border p-5">
        <p className="text-sm text-destructive">{query.error.message}</p>
        <Button variant="outline" onClick={() => { void query.refetch(); }}>Retry</Button>
      </div> : <>
        <section aria-label="Client summary" className="grid gap-3 sm:grid-cols-3">
          {[
            { label: 'Total clients', value: clients.length, icon: <Bot className="size-4" /> },
            { label: 'Active clients', value: clients.filter(c => c.isActive).length, icon: <ShieldCheck className="size-4" /> },
            { label: 'Missing acting admin', value: clients.filter(c => c.scopes.includes('payment-decisions.submit') && !c.actingAdmin).length, icon: <AlertTriangle className="size-4" /> },
          ].map(item => <div key={item.label} className="rounded-xl border bg-card p-4">
            <div className="flex items-center justify-between text-sm text-muted-foreground">{item.label}{item.icon}</div>
            <p className="mt-2 text-2xl font-semibold">{item.value}</p>
          </div>)}
        </section>
        <section className="space-y-4 rounded-xl border bg-card p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Client directory</h2>
            <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => { void query.refetch(); }}>
              <RefreshCw className={`size-4 ${query.isFetching ? 'animate-spin' : ''}`} /> Refresh
            </Button>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-48 flex-1">
              <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input aria-label="Search clients" placeholder="Search name, client ID or admin" value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
            </div>
            <select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)} className="h-10 rounded-md border bg-background px-3 text-sm">
              <option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
            </select>
          </div>
          {filtered.length === 0 ? <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            {clients.length ? 'No clients match your filters.' : 'No machine clients have been registered.'}
          </div> : <div className="grid gap-3 lg:grid-cols-2">
            {filtered.map(client => <article key={client.clientId} className="space-y-4 rounded-xl border bg-background p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="break-words font-semibold">{client.name}</h3>
                  <p className="break-all font-mono text-xs text-muted-foreground">{client.clientId}</p>
                </div>
                <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${client.isActive ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-border bg-muted text-muted-foreground'}`}>
                  {client.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {client.scopes.map(scope => <span key={scope} className="rounded-md border px-2 py-1 font-mono text-xs">{scope}</span>)}
              </div>
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-muted-foreground">Acting admin</dt><dd className="break-words">{client.actingAdmin?.name || client.actingAdmin?.email || 'None'}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Last token issued</dt><dd>{formatClientDate(client.lastUsedAt)}</dd></div>
              </dl>
              <ClientWarnings client={client} checkedAt={query.dataUpdatedAt} />
              <div className="flex flex-wrap gap-2 border-t pt-3">
                <Button variant="outline" size="sm" onClick={() => setModal({ kind: 'detail', id: client.clientId })}>View details</Button>
                {canManage && <Button variant="ghost" size="sm" onClick={() => setModal({ kind: 'form', client })}>Edit</Button>}
                {canManage && <Button variant="ghost" size="sm" onClick={() => setModal({ kind: 'action', client, action: 'rotate' })}><KeyRound className="size-4" /> Rotate secret</Button>}
              </div>
            </article>)}
          </div>}
        </section>
      </>}
    {modal?.kind === 'detail' && <MachineClientDetail id={modal.id} canManage={canManage} onClose={() => closeKind('detail')}
      onEdit={client => setModal({ kind: 'form', client })} onAction={(client, action) => setModal({ kind: 'action', client, action })} />}
    {canManage && modal?.kind === 'form' && <MachineClientFormDialog key={modal.client?.clientId ?? 'new'} client={modal.client} onClose={() => closeKind('form')} onSecret={reveal} />}
    {canManage && modal?.kind === 'action' && <ClientActionDialog client={modal.client} action={modal.action} onClose={() => closeKind('action')} onSecret={reveal} />}
    {modal?.kind === 'secret' && <SecretDialog result={modal.result} onClose={() => closeKind('secret')} />}
  </main>;
}

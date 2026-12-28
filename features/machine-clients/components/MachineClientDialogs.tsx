'use client';

import { useState } from 'react';
import { Copy, Check, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useMachineClient, useMachineClientActions } from '../hooks/use-machine-clients';
import { MACHINE_SCOPES, type MachineClient, type MachineClientSecret } from '../schemas/machine-client.schema';

export function formatClientDate(value: string | null) {
  if (!value) return 'Never';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown' : date.toLocaleString();
}

export function ClientWarningPanel({ children }: { children: ReactNode }) {
  return <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-amber-950">
    <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-700" />
    <div className="space-y-1 text-sm leading-relaxed">{children}</div>
  </div>;
}

export function ClientWarnings({ client, checkedAt }: { client: MachineClient; checkedAt: number }) {
  const missingAdmin = client.scopes.includes('payment-decisions.submit') && !client.actingAdmin;
  const lastUsed = client.lastUsedAt ? new Date(client.lastUsedAt).getTime() : null;
  const idle = client.isActive && lastUsed !== null && checkedAt - lastUsed > 4 * 60 * 60 * 1000;
  if (!missingAdmin && !idle) return null;
  return <ClientWarningPanel>
    {missingAdmin && <p className="font-medium">Payment decisions will be refused because no acting admin is set.</p>}
    {idle && <p>This active client has not requested a token in over four hours. Check its connection if it should be running.</p>}
  </ClientWarningPanel>;
}

export function MachineClientDetail({ id, canManage, onClose, onEdit, onAction }: {
  id: string; canManage: boolean; onClose: () => void; onEdit: (client: MachineClient) => void;
  onAction: (client: MachineClient, action: ClientAction) => void;
}) {
  const query = useMachineClient(id);
  const client = query.data;
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{client?.name ?? 'Machine client'}</DialogTitle>
        <DialogDescription>Client configuration and connection status.</DialogDescription>
      </DialogHeader>
      {query.isLoading ? <p className="text-sm text-muted-foreground">Loading client…</p> :
        query.isError ? <div className="space-y-2"><p className="text-sm text-destructive">{query.error.message}</p>
          <Button variant="outline" onClick={() => { void query.refetch(); }}>Retry</Button>
        </div> : client && <>
          <ClientWarnings client={client} checkedAt={query.dataUpdatedAt} />
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            {[
              ['Client ID', client.clientId], ['Status', client.isActive ? 'Active' : 'Inactive'],
              ['Acting admin', client.actingAdmin ? `${client.actingAdmin.name || client.actingAdmin.email} · ${client.actingAdmin.email}` : 'None'],
              ['Last token issued', formatClientDate(client.lastUsedAt)],
              ['Created', formatClientDate(client.createdAt)], ['Updated', formatClientDate(client.updatedAt)],
            ].map(([label, value]) => <div key={label} className="min-w-0">
              <dt className="text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value}</dd>
            </div>)}
          </dl>
          <div className="space-y-2"><p className="text-sm font-medium">Scopes</p>
            {client.scopes.map(scope => <div key={scope} className="rounded-md border p-2 text-sm">
              <p className="font-mono text-xs">{scope}</p>
              <p className="text-muted-foreground">{MACHINE_SCOPES.find(s => s.value === scope)?.description ?? 'Additional scope'}</p>
            </div>)}
          </div>
          {canManage && <DialogFooter className="flex-wrap gap-2">
            <Button variant="outline" onClick={() => onEdit(client)}>Edit</Button>
            <Button variant="outline" onClick={() => onAction(client, 'rotate')}>Rotate secret</Button>
            <Button variant={client.isActive ? 'destructive' : 'default'} onClick={() => onAction(client, client.isActive ? 'deactivate' : 'activate')}>
              {client.isActive ? 'Switch off' : 'Switch on'}
            </Button>
          </DialogFooter>}
        </>}
    </DialogContent>
  </Dialog>;
}

export type ClientAction = 'rotate' | 'activate' | 'deactivate';

export function ClientActionDialog({ client, action, onClose, onSecret }: {
  client: MachineClient; action: ClientAction; onClose: () => void; onSecret: (value: MachineClientSecret) => void;
}) {
  const actions = useMachineClientActions();
  const [error, setError] = useState('');
  const busy = actions.rotate.isPending || actions.setActive.isPending;
  const title = action === 'rotate' ? 'Rotate client secret' : action === 'deactivate' ? 'Switch client off' : 'Switch client on';
  const description = action === 'rotate'
    ? 'The current secret stops working now. Abode Finance will be disconnected until the new secret is entered in Finance.'
    : action === 'deactivate'
      ? 'This client will lose access immediately and cannot get tokens. Its settings and secret will be kept.'
      : 'This client will be able to get tokens again using its existing secret.';
  async function confirm() {
    try {
      if (action === 'rotate') await actions.rotate.mutateAsync({ id: client.clientId, reveal: onSecret });
      else {
        await actions.setActive.mutateAsync({ id: client.clientId, active: action === 'activate' });
        toast.success(action === 'activate' ? 'Client switched on' : 'Client switched off');
      }
      onClose();
    } catch (err) { setError(err instanceof Error ? err.message : 'Action failed'); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{client.name} · {description}</DialogDescription></DialogHeader>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button variant={action === 'activate' ? 'default' : 'destructive'} disabled={busy} onClick={() => void confirm()}>{busy ? 'Working…' : title}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

export function SecretDialog({ result, onClose }: { result: MachineClientSecret; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(result.clientSecret);
      setCopied(true);
    } catch { toast.error('Could not copy. Select the secret and copy it manually.'); }
  }
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent showCloseButton={false} onInteractOutside={event => event.preventDefault()} onEscapeKeyDown={event => event.preventDefault()}>
      <DialogHeader>
        <DialogTitle>Save the client secret</DialogTitle>
        <DialogDescription>Copy this secret now. You won&apos;t be able to see it again.</DialogDescription>
      </DialogHeader>
      <div className="space-y-3">
        <div><p className="mb-1 text-xs text-muted-foreground">Client ID</p><p className="break-all font-mono text-sm">{result.client.clientId}</p></div>
        <div><p className="mb-1 text-xs text-muted-foreground">Client secret</p>
          <div className="flex gap-2">
            <Input readOnly aria-label="Client secret" value={result.clientSecret} onFocus={event => event.target.select()} className="font-mono" />
            <Button variant="outline" onClick={() => void copy()}>{copied ? <Check className="size-4" /> : <Copy className="size-4" />}{copied ? 'Copied' : 'Copy'}</Button>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">Share the client ID and secret securely with the Finance team for its Abodeflex connection.</p>
      </div>
      <DialogFooter><Button onClick={onClose}>I&apos;ve saved it</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

'use client';

import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ApiClientError } from '@/lib/api-client';
import { useCan } from '@/hooks/use-access';
import { useMachineClientActions, useMachineClientAdmins } from '../hooks/use-machine-clients';
import { MACHINE_SCOPES, MachineClientFormSchema, type MachineClient, type MachineClientForm, type MachineClientSecret } from '../schemas/machine-client.schema';
import { ClientWarningPanel } from './MachineClientDialogs';

export function MachineClientFormDialog({ client, onClose, onSecret }: {
  client: MachineClient | null;
  onClose: () => void;
  onSecret: (value: MachineClientSecret) => void;
}) {
  const canListAdmins = useCan('view_admin');
  const admins = useMachineClientAdmins(canListAdmins);
  const actions = useMachineClientActions();
  const [manual, setManual] = useState(false);
  const [pendingValues, setPendingValues] = useState<MachineClientForm | null>(null);
  const form = useForm<MachineClientForm>({
    resolver: zodResolver(MachineClientFormSchema),
    defaultValues: {
      clientId: client?.clientId ?? '', name: client?.name ?? '',
      scopes: MACHINE_SCOPES.filter(scope => client?.scopes.includes(scope.value)).map(scope => scope.value),
      actingAdminId: client?.actingAdmin?.id ?? '',
    },
  });
  const { register, control, setValue, setError, handleSubmit, formState: { errors } } = form;
  const scopes = useWatch({ control, name: 'scopes' });
  const adminId = useWatch({ control, name: 'actingAdminId' });
  const busy = actions.create.isPending || actions.update.isPending;
  const useManual = !canListAdmins || admins.isError || manual;

  async function save(values: MachineClientForm) {
    try {
      if (client) {
        await actions.update.mutateAsync({ id: client.clientId, body: {
          ...(values.name !== client.name ? { name: values.name } : {}),
          ...(values.scopes.length !== client.scopes.length || values.scopes.some(s => !client.scopes.includes(s)) ? { scopes: values.scopes } : {}),
          ...(values.actingAdminId !== (client.actingAdmin?.id ?? '') ? { actingAdminId: values.actingAdminId || null } : {}),
        } });
        toast.success('Machine client updated');
      } else {
        await actions.create.mutateAsync({ body: {
          clientId: values.clientId, name: values.name, scopes: values.scopes,
          ...(values.actingAdminId ? { actingAdminId: values.actingAdminId } : {}),
        }, reveal: onSecret });
      }
      onClose();
    } catch (error) {
      const code = error instanceof ApiClientError ? error.code : null;
      if (code === 'MACHINE_CLIENT_EXISTS') setError('clientId', { message: 'This client ID is already in use.' });
      else if (code === 'ACTING_ADMIN_NOT_FOUND') setError('actingAdminId', { message: 'This admin was not found.' });
      else if (code === 'ACTING_ADMIN_LACKS_PERMISSION') {
        const details = error instanceof ApiClientError ? error.details as { missing?: unknown } | null : null;
        const missing = Array.isArray(details?.missing) ? details.missing.filter(v => typeof v === 'string').join(', ') : '';
        setError('actingAdminId', { message: `This admin needs permission to approve payments and Associate Pro upgrades.${missing ? ` Missing: ${missing}.` : ''}` });
      } else toast.error(error instanceof Error ? error.message : 'Could not save client');
      setPendingValues(null);
    }
  }

  function submit(values: MachineClientForm) {
    const removesDecisions = client?.scopes.includes('payment-decisions.submit') && !values.scopes.includes('payment-decisions.submit');
    const removesAdmin = !!client?.actingAdmin && !values.actingAdminId;
    if (removesDecisions || removesAdmin) setPendingValues(values);
    else void save(values);
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{client ? 'Edit machine client' : 'Register machine client'}</DialogTitle>
          <DialogDescription>{client ? 'Update the name, scopes and acting admin.' : 'Register a service that can access Abodeflex.'}</DialogDescription>
        </DialogHeader>
        <form className="space-y-5" onSubmit={handleSubmit(submit)}>
          <fieldset disabled={!!pendingValues} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="machine-id">Client ID</Label>
            <Input id="machine-id" {...register('clientId')} readOnly={!!client} placeholder="abode-finance-staging" />
            <p className="text-xs text-muted-foreground">The client ID cannot be changed after registration.</p>
            {errors.clientId && <p className="text-sm text-destructive">{errors.clientId.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="machine-name">Name</Label>
            <Input id="machine-name" {...register('name')} placeholder="Abode Finance" />
            {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
          </div>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Scopes</legend>
            {MACHINE_SCOPES.map(scope => (
              <label key={scope.value} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3">
                <Checkbox checked={scopes.includes(scope.value)} onCheckedChange={checked =>
                  setValue('scopes', checked ? [...scopes, scope.value] : scopes.filter(s => s !== scope.value), { shouldValidate: true })} />
                <span className="space-y-1">
                  <span className="block text-sm font-medium">{scope.label}</span>
                  <span className="block font-mono text-xs text-muted-foreground">{scope.value}</span>
                  <span className="block text-xs text-muted-foreground">{scope.description}</span>
                </span>
              </label>
            ))}
            {errors.scopes && <p className="text-sm text-destructive">{errors.scopes.message}</p>}
          </fieldset>
          <div className="space-y-2">
            <Label htmlFor="machine-admin">Acting admin <span className="text-muted-foreground">(optional)</span></Label>
            {useManual ? (
              <Input id="machine-admin" {...register('actingAdminId')} placeholder="24-character admin ID" />
            ) : (
              <select id="machine-admin" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={adminId}
                disabled={admins.isLoading} onChange={event => setValue('actingAdminId', event.target.value, { shouldValidate: true })}>
                <option value="">No acting admin</option>
                {adminId && !admins.data?.some(a => a._id === adminId) && <option value={adminId}>{client?.actingAdmin?.email ?? adminId}</option>}
                {admins.data?.map(admin => <option key={admin._id} value={admin._id}>
                  {[admin.firstName, admin.lastName].filter(Boolean).join(' ') || admin.email} · {admin.email}
                </option>)}
              </select>
            )}
            {canListAdmins && !admins.isError && <button type="button" className="text-xs text-primary underline" onClick={() => setManual(!manual)}>
              {manual ? 'Choose from admin list' : 'Enter an admin ID instead'}
            </button>}
            <p className="text-xs text-muted-foreground">The admin must be allowed to approve payments and Associate Pro upgrades.</p>
            {errors.actingAdminId && <p className="text-sm text-destructive">{errors.actingAdminId.message}</p>}
          </div>
          {scopes.includes('payment-decisions.submit') && !adminId && <ClientWarningPanel>
            <p>Payment decisions will be refused until an acting admin is set.</p>
          </ClientWarningPanel>}
          </fieldset>
          {pendingValues ? (
            <div role="alert" className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950">
              <p className="text-sm">Removing the payment decision scope or acting admin stops Finance&apos;s decisions immediately. Finance will keep retrying until it is restored.</p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={busy} onClick={() => setPendingValues(null)}>Go back</Button>
                <Button type="button" disabled={busy} onClick={() => void save(pendingValues)}>Confirm and save</Button>
              </div>
            </div>
          ) : (
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={busy}>{busy ? 'Saving…' : client ? 'Save changes' : 'Register client'}</Button>
            </DialogFooter>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}

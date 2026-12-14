'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

import { useRegisterAnyone } from '../hooks/use-attendee-actions';
import type { PickupLocation, RegistrationCategory } from '../schemas/company-event.schema';

/**
 * The registration form, filled in by an admin for anybody: a visitor, a buyer not in this batch, or
 * someone already invited (registered on their invitation). Works while registration is paused.
 * They get their QR pass by email and the trip reminders, the same as registering themselves.
 */
export function RegisterAnyoneDialog({
  open,
  onOpenChange,
  eventId,
  pickupLocations,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  pickupLocations: PickupLocation[];
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState<RegistrationCategory | ''>('');
  const [pickupId, setPickupId] = useState('');
  const [repName, setRepName] = useState('');
  const [repEmail, setRepEmail] = useState('');
  const register = useRegisterAnyone();

  const reset = () => {
    setFullName('');
    setEmail('');
    setPhone('');
    setCategory('');
    setPickupId('');
    setRepName('');
    setRepEmail('');
  };

  const submit = () => {
    if (!fullName.trim() || !email.trim()) return toast.error('Name and email are required to send the pass');
    if (phone.trim().length < 7) return toast.error('Enter a phone number');
    if (!category) return toast.error('Choose what best describes them');
    if (pickupLocations.length && !pickupId) return toast.error('Choose a pickup location');
    if (Boolean(repName.trim()) !== Boolean(repEmail.trim())) {
      return toast.error("Give both the representative's name and email, or neither");
    }

    register.mutate(
      {
        eventId,
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        category,
        ...(pickupId ? { preferred_pickup_location_id: pickupId } : {}),
        ...(repName.trim() ? { representative_name: repName.trim(), representative_email: repEmail.trim() } : {}),
      },
      {
        onSuccess: (result) => {
          if (result.already_registered) toast.info('They were already registered for this event');
          else if (result.via_invitation) toast.success('Registered on their invitation; pass queued');
          else if (result.waitlisted) toast.success('Registered and waitlisted at that pickup; pass queued');
          else toast.success('Registered; pass queued');
          reset();
          onOpenChange(false);
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Register someone</DialogTitle>
          <DialogDescription>
            Fill in the registration form for them. Works while registration is paused. They get their QR pass by email
            and the trip reminders. If they are already invited, they are registered on their invitation.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <Label htmlFor="reg-name">Full name</Label>
            <Input id="reg-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="reg-email">Email (the pass is sent here)</Label>
            <Input id="reg-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="reg-phone">Phone</Label>
            <Input id="reg-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>What best describes them</Label>
            <Select value={category} onValueChange={(value) => setCategory(value as RegistrationCategory)}>
              <SelectTrigger>
                <SelectValue placeholder="Choose" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="client">Client</SelectItem>
                <SelectItem value="associate">Associate</SelectItem>
                <SelectItem value="associate_pro">Associate Pro</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {pickupLocations.length > 0 && (
            <div className="space-y-1">
              <Label>Pickup location</Label>
              <Select value={pickupId} onValueChange={setPickupId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a pickup" />
                </SelectTrigger>
                <SelectContent>
                  {pickupLocations.map((pickup) => (
                    <SelectItem key={pickup.id} value={pickup.id}>
                      {pickup.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-2 rounded-md border border-dashed p-3">
            <p className="text-xs text-muted-foreground">Optional: someone attending in their place gets a copy of the pass.</p>
            <div className="space-y-1">
              <Label htmlFor="reg-rep-name">Representative name</Label>
              <Input id="reg-rep-name" value={repName} onChange={(e) => setRepName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="reg-rep-email">Representative email</Label>
              <Input id="reg-rep-email" type="email" value={repEmail} onChange={(e) => setRepEmail(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={register.isPending}>
            Register and send pass
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { useCompanyEventAssets } from "../hooks/use-company-event-assets";
import { useUpdateCompanyEvent, type CompanyEventUpdate } from "../hooks/use-update-company-event";
import type { CompanyEventWithAssetName } from "../schemas/company-event.schema";

const schema = z.object({
  title: z.string().trim().min(1, "Enter an event title").max(200),
  asset_id: z.string().min(1, "Select a site"),
  date: z.iso.date(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time"),
  available_size: z.string().refine(
    (value) => value === "" || (Number.isFinite(Number(value)) && Number(value) >= 0),
    "Enter a non-negative size",
  ),
  size_unit: z.enum(["sqm", "plots"]),
  open_registration: z.boolean(),
  pickups: z.array(z.object({
    pickupId: z.string().optional(),
    name: z.string().trim().min(1, "Enter a location name").max(120),
    seatLimit: z.string().refine(
      (value) => value === "" || (Number.isSafeInteger(Number(value)) && Number(value) >= 1),
      "Enter a whole number of at least 1",
    ),
  })).max(50, "Add at most 50 pick-up locations"),
});

type EditValues = z.infer<typeof schema>;

function EditCompanyEventForm({ event, updateEvent, onClose }: {
  event: CompanyEventWithAssetName;
  updateEvent: ReturnType<typeof useUpdateCompanyEvent>;
  onClose: () => void;
}) {
  const { data: assets } = useCompanyEventAssets();
  const isAllocation = event.type === "allocation";
  const form = useForm<EditValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: event.title,
      asset_id: event.asset_id,
      date: event.date,
      time: event.time,
      available_size: event.available_size?.toString() ?? "",
      size_unit: event.size_unit === "plots" ? "plots" : "sqm",
      open_registration: event.open_registration !== false,
      pickups: event.pickup_locations.map((pickup) => ({
        pickupId: pickup.id,
        name: pickup.name,
        seatLimit: pickup.seat_limit?.toString() ?? "",
      })),
    },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "pickups" });
  const { defaultValues, dirtyFields, isDirty } = form.formState;

  function onSubmit(values: EditValues) {
    const patch: CompanyEventUpdate = {};
    if (dirtyFields.title) patch.title = values.title;
    if (dirtyFields.asset_id) patch.asset_id = values.asset_id;
    if (dirtyFields.date) patch.date = values.date;
    if (dirtyFields.time) patch.time = values.time;
    if (dirtyFields.open_registration) patch.open_registration = values.open_registration;
    if (isAllocation && dirtyFields.size_unit) patch.size_unit = values.size_unit;
    if (isAllocation && dirtyFields.available_size) {
      if (values.available_size === "" || Number(values.available_size) < event.reserved_size) {
        form.setError("available_size", { message: `Enter a size of at least ${event.reserved_size}` });
        return;
      }
      patch.available_size = Number(values.available_size);
    }
    const originalPickups = defaultValues?.pickups ?? [];
    const pickupsChanged = values.pickups.length !== originalPickups.length ||
      values.pickups.some((pickup, index) => {
        const original = originalPickups[index];
        return pickup.pickupId !== original?.pickupId ||
          pickup.name !== original?.name || pickup.seatLimit !== original?.seatLimit;
      });
    if (pickupsChanged) {
      patch.pickup_locations = values.pickups.map(({ pickupId, name, seatLimit }) => ({
        ...(pickupId ? { id: pickupId } : {}),
        name,
        ...(seatLimit === "" ? {} : { seat_limit: Number(seatLimit) }),
      }));
    }
    if (!Object.keys(patch).length) return;

    updateEvent.mutate(patch, {
      onSuccess: () => {
        toast.success("Event updated");
        onClose();
      },
      onError: (error) => form.setError("root.server", { message: error.message }),
    });
  }

  return (
    <Form {...form}>
      <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <fieldset disabled={updateEvent.isPending} className="min-w-0 space-y-4">
          <FormField control={form.control} name="title" render={({ field }) => (
            <FormItem>
              <FormLabel>Event title</FormLabel>
              <FormControl><Input maxLength={200} {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="asset_id" render={({ field }) => (
            <FormItem>
              <FormLabel>Site</FormLabel>
              <Select value={field.value} onValueChange={field.onChange} disabled={!assets?.length || updateEvent.isPending}>
                <FormControl><SelectTrigger className="w-full"><SelectValue /></SelectTrigger></FormControl>
                <SelectContent>
                  {!assets?.some((asset) => asset._id === event.asset_id) && (
                    <SelectItem value={event.asset_id}>{event.asset_name}</SelectItem>
                  )}
                  {assets?.map((asset) => (
                    <SelectItem key={asset._id} value={asset._id}>{asset.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField control={form.control} name="date" render={({ field }) => (
              <FormItem>
                <FormLabel>Date</FormLabel>
                <FormControl><Input type="date" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="time" render={({ field }) => (
              <FormItem>
                <FormLabel>Time</FormLabel>
                <FormControl><Input type="time" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
          </div>
          {isAllocation && (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField control={form.control} name="available_size" render={({ field }) => (
                <FormItem>
                  <FormLabel>Available size</FormLabel>
                  <FormControl><Input type="number" min={event.reserved_size} step="any" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="size_unit" render={({ field }) => (
                <FormItem>
                  <FormLabel>Size unit</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange} disabled={updateEvent.isPending}>
                    <FormControl><SelectTrigger className="w-full"><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent>
                      <SelectItem value="sqm">sqm</SelectItem>
                      <SelectItem value="plots">plots</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
            </div>
          )}
          {isAllocation && (
            <FormField control={form.control} name="open_registration" render={({ field }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                </FormControl>
                <FormLabel>Open registration</FormLabel>
              </FormItem>
            )} />
          )}
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium">Pick-up locations</legend>
            {fields.map((pickup, index) => (
              <div key={pickup.id} className="grid items-start gap-2 rounded-md border p-3 sm:grid-cols-[1fr_7rem_auto]">
                <FormField control={form.control} name={`pickups.${index}.name`} render={({ field }) => (
                  <FormItem>
                    <FormLabel>Location name</FormLabel>
                    <FormControl><Input maxLength={120} {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name={`pickups.${index}.seatLimit`} render={({ field }) => (
                  <FormItem>
                    <FormLabel>Seat limit</FormLabel>
                    <FormControl><Input type="number" min={1} step={1} placeholder="Unlimited" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <Button
                  type="button" variant="outline" size="sm" className="sm:mt-5"
                  aria-label={`Remove pick-up location ${index + 1}`}
                  onClick={() => remove(index)}
                >
                  Remove
                </Button>
              </div>
            ))}
            <Button
              type="button" variant="outline" size="sm" disabled={fields.length >= 50}
              onClick={() => append({ name: "", seatLimit: "" })}
            >
              Add pick-up location
            </Button>
            {fields.length >= 50 && <p className="text-sm text-muted-foreground">Maximum of 50 locations.</p>}
          </fieldset>
        </fieldset>
        {form.formState.errors.root?.server?.message && (
          <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.server.message}</p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={updateEvent.isPending} onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!isDirty || updateEvent.isPending}>
            {updateEvent.isPending ? "Saving..." : "Save changes"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

export function EditCompanyEventDialog({ event }: { event: CompanyEventWithAssetName }) {
  const [open, setOpen] = useState(false);
  const updateEvent = useUpdateCompanyEvent(event.id);

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => {
      if (!updateEvent.isPending) setOpen(nextOpen);
    }}>
      <DialogTrigger asChild><Button variant="outline" size="sm">Edit event</Button></DialogTrigger>
      <DialogContent showCloseButton={!updateEvent.isPending} className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Edit event</DialogTitle>
          <DialogDescription>Update the event details and pick-up locations.</DialogDescription>
        </DialogHeader>
        {open && <EditCompanyEventForm event={event} updateEvent={updateEvent} onClose={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

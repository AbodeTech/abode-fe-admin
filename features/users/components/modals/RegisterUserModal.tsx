"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserPlus } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { ApiClientError } from "@/lib/api-client";
import { RegisterUserSchema, type RegisterUserInput } from "../../schemas/register-user.schema";
import { useRegisterUser, useResendActivation } from "../../hooks/use-register-user";
import { getErrorMessage } from "../../utils/error-message";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

const fields = [
  ["firstName", "First Name", "text"],
  ["lastName", "Last Name", "text"],
  ["email", "Email", "email"],
  ["phoneNumber", "Phone Number", "tel"],
  ["userName", "Username", "text"],
  ["referralCode", "Referrer's username (optional)", "text"],
] as const;

const sources = [
  "referral", "social-media", "billboard", "email-newsletter", "associate", "african-wealth-festival", "other",
];

export function RegisterUserModal() {
  const [open, setOpen] = useState(false);
  const register = useRegisterUser();
  const resend = useResendActivation();
  const form = useForm<RegisterUserInput>({
    resolver: zodResolver(RegisterUserSchema),
    defaultValues: {
      firstName: "", lastName: "", email: "", phoneNumber: "", userName: "",
      referralCode: "", howYouHearAboutUs: "",
    },
  });
  const busy = form.formState.isSubmitting || register.isPending || resend.isPending;
  const pending = register.data?.invitationStatus === "failed" ? register.data.user : null;

  function close() {
    setOpen(false);
    form.reset();
    register.reset();
    resend.reset();
  }

  async function submit(input: RegisterUserInput) {
    if (busy || pending) return;
    try {
      const result = await register.mutateAsync(input);
      if (result.invitationStatus === "queued") {
        toast.success("User created. Activation email queued.");
        close();
      }
    } catch (error) {
      const uncertain = error instanceof ApiClientError &&
        (error.statusCode == null || error.statusCode >= 500 || error.code === "SCHEMA_MISMATCH");
      form.setError("root", {
        message: uncertain
          ? "Registration could not be confirmed. Search All Users by email before retrying."
          : getErrorMessage(error, "Failed to register user"),
      });
    }
  }

  async function retryInvitation() {
    if (!pending || busy) return;
    try {
      const result = await resend.mutateAsync(pending.id);
      if (result.invitationStatus === "failed") {
        toast.error("Activation email could not be queued. Try again later.");
        return;
      }
      toast.success("Activation email queued.");
      close();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not resend activation email"));
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (next) setOpen(true);
      else if (!busy) close();
    }}>
      <DialogTrigger asChild>
        <Button><UserPlus className="size-4" />Register User</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{pending ? "User created" : "Register User"}</DialogTitle>
          <DialogDescription>
            {pending
              ? `The activation email for ${pending.email} could not be queued. The account already exists.`
              : "The customer will receive an email to set their password and activate their account."}
          </DialogDescription>
        </DialogHeader>
        {pending ? (
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={close}>Close</Button>
            <Button disabled={busy} onClick={retryInvitation}>Resend activation email</Button>
          </DialogFooter>
        ) : (
          <Form {...form}>
            <form noValidate onSubmit={form.handleSubmit(submit)} className="space-y-4">
              <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
                {fields.map(([name, label, type]) => (
                  <FormField key={name} control={form.control} name={name} render={({ field }) => (
                    <FormItem className={name === "email" || name === "referralCode" ? "sm:col-span-2" : undefined}>
                      <FormLabel>{label}</FormLabel>
                      <FormControl><Input type={type} {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                ))}
                <FormField control={form.control} name="howYouHearAboutUs" render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>How User Heard (optional)</FormLabel>
                    <FormControl>
                      <select {...field} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                        <option value="">Select a source</option>
                        {sources.map(source => <option key={source} value={source}>{source}</option>)}
                      </select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </fieldset>
              {form.formState.errors.root && (
                <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
                <Button type="submit" disabled={busy}>
                  {busy && <Loader2 className="size-4 animate-spin" />}Create User
                </Button>
              </DialogFooter>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}

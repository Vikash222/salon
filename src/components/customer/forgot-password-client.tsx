"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CheckCircle2, Clock, Mail, ShieldAlert, Smartphone } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPasswordRequestSchema, resetPasswordSchema } from "@/lib/validations/auth";

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function ForgotPasswordClient() {
  const [channel, setChannel] = useState<"EMAIL" | "SMS">("EMAIL");
  const [identifier, setIdentifier] = useState("");
  const [step, setStep] = useState<"request" | "verify" | "done">("request");
  const [cooldownSec, setCooldownSec] = useState(0);
  const [expirySec, setExpirySec] = useState(0);
  const [busy, setBusy] = useState(false);

  const resetForm = useForm<z.infer<typeof resetPasswordSchema>>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { identifier: "", code: "", newPassword: "" },
  });

  useEffect(() => {
    if (cooldownSec <= 0 && expirySec <= 0) return;
    const id = setInterval(() => {
      setCooldownSec((c) => Math.max(0, c - 1));
      setExpirySec((e) => Math.max(0, e - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [cooldownSec, expirySec]);

  async function sendResetCode() {
    const parsed = forgotPasswordRequestSchema.safeParse({ identifier, channel });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "Enter a valid email or phone");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json();
      if (res.status === 429) {
        const wait = data.error?.details?.retryAfterSec ?? 60;
        setCooldownSec(wait);
        toast.error(`Wait ${wait}s before requesting another reset code`);
        return;
      }
      if (!res.ok) {
        toast.error(data.error?.message || "Unable to send reset code");
        return;
      }
      resetForm.setValue("identifier", identifier.trim());
      setCooldownSec(data.cooldownSeconds ?? 60);
      setExpirySec(data.expiresInSeconds ?? 600);
      setStep("verify");
      toast.success("Reset code issued. Check your inbox or SMS.");
    } finally {
      setBusy(false);
    }
  }

  async function onResetSubmit(values: z.infer<typeof resetPasswordSchema>) {
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Password reset failed");
        return;
      }
      setStep("done");
      toast.success("Password updated successfully");
    } finally {
      setBusy(false);
    }
  }

  if (step === "done") {
    return (
      <div className="mx-auto max-w-md">
        <div className="app-card space-y-4 p-6 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="size-6" />
          </div>
          <h1 className="text-xl font-semibold">Password Reset Complete</h1>
          <p className="text-xs text-muted-foreground">
            All previous sessions have been signed out for your security. Sign in with your new password.
          </p>
          <Button asChild className="w-full rounded-full">
            <Link href="/login">Go to Sign In</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-5">
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> Back to Sign In
      </Link>

      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Reset Password</h1>
        <p className="text-xs text-muted-foreground">
          Verify your identity with a time-limited 6-digit security code.
        </p>
      </div>

      <div className="app-card space-y-4 p-5">
        {step === "request" ? (
          <>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={channel === "EMAIL" ? "default" : "outline"}
                className="flex-1 rounded-full text-xs"
                onClick={() => setChannel("EMAIL")}
              >
                <Mail className="mr-1.5 size-3.5" /> Email
              </Button>
              <Button
                type="button"
                size="sm"
                variant={channel === "SMS" ? "default" : "outline"}
                className="flex-1 rounded-full text-xs"
                onClick={() => setChannel("SMS")}
              >
                <Smartphone className="mr-1.5 size-3.5" /> SMS
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fp-id">
                {channel === "EMAIL" ? "Registered Email" : "Registered Phone"}
              </Label>
              <Input
                id="fp-id"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={channel === "EMAIL" ? "you@example.com" : "+919900112233"}
              />
            </div>

            {cooldownSec > 0 ? (
              <p className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 font-mono text-xs text-amber-900">
                <Clock className="size-3.5" /> Cooldown active: {formatTimer(cooldownSec)}
              </p>
            ) : null}

            <Button
              type="button"
              className="w-full rounded-full"
              disabled={busy || cooldownSec > 0}
              onClick={sendResetCode}
            >
              {busy
                ? "Sending..."
                : cooldownSec > 0
                  ? `Wait ${formatTimer(cooldownSec)}`
                  : "Send Reset Code"}
            </Button>
          </>
        ) : (
          <form onSubmit={resetForm.handleSubmit(onResetSubmit)} className="space-y-3.5">
            <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-medium">
                <Clock className="size-3.5" /> Code expires in
              </span>
              <span className="font-mono font-semibold text-foreground">
                {expirySec > 0 ? formatTimer(expirySec) : "Expired"}
              </span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fp-code">6-Digit Code</Label>
              <Input
                id="fp-code"
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                className="text-center font-mono text-lg tracking-widest"
                {...resetForm.register("code")}
              />
              {resetForm.formState.errors.code ? (
                <p className="text-xs text-destructive">{resetForm.formState.errors.code.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fp-newpw">New Strong Password</Label>
              <Input id="fp-newpw" type="password" {...resetForm.register("newPassword")} />
              <p className="text-[11px] text-muted-foreground">
                Min 8 chars with uppercase, lowercase, number, and special symbol.
              </p>
              {resetForm.formState.errors.newPassword ? (
                <p className="text-xs text-destructive">
                  {resetForm.formState.errors.newPassword.message}
                </p>
              ) : null}
            </div>

            {expirySec === 0 ? (
              <p className="flex items-center gap-1.5 text-xs text-destructive">
                <ShieldAlert className="size-3.5" /> Code expired — request a fresh code below.
              </p>
            ) : null}

            <Button type="submit" className="w-full rounded-full" disabled={busy || expirySec === 0}>
              {busy ? "Resetting..." : "Update Password"}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full font-mono text-xs"
              disabled={busy || cooldownSec > 0}
              onClick={sendResetCode}
            >
              {cooldownSec > 0
                ? `Resend available in ${formatTimer(cooldownSec)}`
                : "Resend Reset Code"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

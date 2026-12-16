"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Clock, KeyRound, Lock, Smartphone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { loginPasswordSchema, otpRequestSchema, registerSchema } from "@/lib/validations/auth";

const otpVerifyFormSchema = z.object({
  identifier: z.string().trim().min(5, "Identifier is required"),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
  purpose: z.enum(["LOGIN", "REGISTER", "VERIFY"]),
});

function formatCountdown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function GoogleContinueButton({ nextUrl = "/my-bookings" }: { nextUrl?: string }) {
  return (
    <Button asChild variant="outline" className="w-full rounded-full">
      <a href={`/api/auth/google?next=${encodeURIComponent(nextUrl)}`}>
        <svg className="mr-2 size-4" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
        </svg>
        Continue with Google
      </a>
    </Button>
  );
}

export function LoginClient({ nextUrl = "/my-bookings" }: { nextUrl?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [lockoutSec, setLockoutSec] = useState(0);
  const [attemptsWarn, setAttemptsWarn] = useState<string | null>(null);

  const [otpSent, setOtpSent] = useState(false);
  const [otpCooldownSec, setOtpCooldownSec] = useState(0);
  const otpChannel = "EMAIL" as const;
  const [otpIdentifier, setOtpIdentifier] = useState("");

  useEffect(() => {
    if (lockoutSec <= 0 && otpCooldownSec <= 0) return;
    const id = setInterval(() => {
      setLockoutSec((v) => Math.max(0, v - 1));
      setOtpCooldownSec((v) => Math.max(0, v - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [lockoutSec, otpCooldownSec]);

  const pwForm = useForm<z.infer<typeof loginPasswordSchema>>({
    resolver: zodResolver(loginPasswordSchema),
    defaultValues: { email: "", password: "" },
  });

  const otpForm = useForm<z.infer<typeof otpVerifyFormSchema>>({
    resolver: zodResolver(otpVerifyFormSchema),
    defaultValues: { identifier: "", code: "", purpose: "LOGIN" },
  });

  async function onPasswordLogin(values: z.infer<typeof loginPasswordSchema>) {
    if (lockoutSec > 0) return;
    setLoading(true);
    setAttemptsWarn(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (res.status === 429) {
        const wait = data.error?.details?.retryAfterSec ?? 300;
        setLockoutSec(wait);
        toast.error(data.error?.message || "Account temporarily locked");
        return;
      }
      if (!res.ok) {
        const msg = data.error?.message || "Invalid credentials";
        setAttemptsWarn(msg);
        toast.error(msg);
        return;
      }
      toast.success(`Welcome back, ${data.user.name}`);
      router.push(nextUrl);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function sendOtp() {
    if (otpCooldownSec > 0) return;
    const parsed = otpRequestSchema.safeParse({
      identifier: otpIdentifier,
      channel: otpChannel,
      purpose: "LOGIN",
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "Enter a valid identifier");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json();
      if (res.status === 429) {
        const wait = data.error?.details?.retryAfterSec ?? 60;
        setOtpCooldownSec(wait);
        toast.error(`Please wait ${wait}s before requesting another code`);
        return;
      }
      if (!res.ok) {
        toast.error(data.error?.message || "Could not send code");
        return;
      }
      otpForm.setValue("identifier", otpIdentifier);
      setOtpCooldownSec(data.cooldownSeconds ?? 60);
      setOtpSent(true);
      toast.success("6-digit verification code sent");
    } finally {
      setLoading(false);
    }
  }

  async function onOtpVerify(values: z.infer<typeof otpVerifyFormSchema>) {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Verification failed");
        return;
      }
      toast.success(`Signed in as ${data.user.name}`);
      router.push(nextUrl);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome Back</h1>
        <p className="text-xs text-muted-foreground">
          Manage your appointments, favorites, and receipts.
        </p>
      </div>

      <div className="app-card space-y-4 p-5">
        <GoogleContinueButton nextUrl={nextUrl} />

        <div className="relative flex items-center py-1 text-[11px] text-muted-foreground">
          <span className="flex-1 border-t border-border" />
          <span className="px-2 uppercase">or</span>
          <span className="flex-1 border-t border-border" />
        </div>

        <Tabs defaultValue="password" className="space-y-4">
          <TabsList className="grid w-full grid-cols-2 rounded-xl">
            <TabsTrigger value="password" className="rounded-lg text-xs">
              <KeyRound className="mr-1.5 size-3.5" /> Password
            </TabsTrigger>
            <TabsTrigger value="otp" className="rounded-lg text-xs">
              <Smartphone className="mr-1.5 size-3.5" /> One-Time Code
            </TabsTrigger>
          </TabsList>

          <TabsContent value="password">
            <form onSubmit={pwForm.handleSubmit(onPasswordLogin)} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email</Label>
                <Input id="login-email" type="email" placeholder="ananya@example.com" {...pwForm.register("email")} />
                {pwForm.formState.errors.email ? (
                  <p className="text-xs text-destructive">{pwForm.formState.errors.email.message}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="login-password">Password</Label>
                  <Link href="/forgot-password" className="text-xs font-medium text-muted-foreground hover:text-foreground">
                    Forgot password?
                  </Link>
                </div>
                <Input id="login-password" type="password" {...pwForm.register("password")} />
                {pwForm.formState.errors.password ? (
                  <p className="text-xs text-destructive">{pwForm.formState.errors.password.message}</p>
                ) : null}
              </div>

              {lockoutSec > 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <Lock className="size-4 shrink-0" />
                  <span>
                    Too many wrong attempts. Try again in{" "}
                    <strong className="font-mono">{formatCountdown(lockoutSec)}</strong>.
                  </span>
                </div>
              ) : attemptsWarn ? (
                <p className="text-xs text-destructive">{attemptsWarn}</p>
              ) : null}

              <Button
                type="submit"
                className="w-full rounded-full"
                disabled={loading || lockoutSec > 0}
              >
                {lockoutSec > 0
                  ? `Locked (${formatCountdown(lockoutSec)})`
                  : loading
                    ? "Signing in..."
                    : "Sign In"}
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="otp" className="space-y-4">
            {!otpSent ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="otp-id">Email Address</Label>
                  <Input
                    id="otp-id"
                    type="email"
                    value={otpIdentifier}
                    onChange={(e) => setOtpIdentifier(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
                <Button
                  type="button"
                  className="w-full rounded-full"
                  onClick={sendOtp}
                  disabled={loading || otpCooldownSec > 0}
                >
                  {otpCooldownSec > 0
                    ? `Wait ${formatCountdown(otpCooldownSec)}`
                    : loading
                      ? "Sending..."
                      : "Send 6-Digit Code"}
                </Button>
              </div>
            ) : (
              <form onSubmit={otpForm.handleSubmit(onOtpVerify)} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="otp-code">Verification Code</Label>
                  <Input
                    id="otp-code"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="000000"
                    className="text-center font-mono text-lg tracking-widest"
                    {...otpForm.register("code")}
                  />
                  {otpForm.formState.errors.code ? (
                    <p className="text-xs text-destructive">{otpForm.formState.errors.code.message}</p>
                  ) : null}
                </div>
                <Button type="submit" className="w-full rounded-full" disabled={loading}>
                  {loading ? "Verifying..." : "Verify & Sign In"}
                </Button>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground"
                    onClick={() => setOtpSent(false)}
                  >
                    Change contact
                  </button>
                  <button
                    type="button"
                    disabled={otpCooldownSec > 0 || loading}
                    className="inline-flex items-center gap-1 font-mono text-muted-foreground hover:text-foreground disabled:opacity-50"
                    onClick={sendOtp}
                  >
                    <Clock className="size-3" />
                    {otpCooldownSec > 0 ? `Resend in ${formatCountdown(otpCooldownSec)}` : "Resend code"}
                  </button>
                </div>
              </form>
            )}
          </TabsContent>
        </Tabs>

        <p className="mt-5 border-t border-border/60 pt-4 text-center text-xs text-muted-foreground">
          New to Atelier Luxe?{" "}
          <Link href="/register" className="font-semibold text-foreground hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export function RegisterClient() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const form = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", phone: "", password: "" },
  });

  async function onSubmit(values: z.infer<typeof registerSchema>) {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Registration failed");
        return;
      }
      toast.success("Account created");
      router.push("/my-bookings");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Create Account</h1>
        <p className="text-xs text-muted-foreground">
          Save favorite treatments and manage bookings effortlessly.
        </p>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} className="app-card space-y-4 p-5">
        <GoogleContinueButton />

        <div className="relative flex items-center py-1 text-[11px] text-muted-foreground">
          <span className="flex-1 border-t border-border" />
          <span className="px-2 uppercase">or register with email</span>
          <span className="flex-1 border-t border-border" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reg-name">Full Name</Label>
          <Input id="reg-name" placeholder="Ananya Sharma" {...form.register("name")} />
          {form.formState.errors.name ? (
            <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reg-email">Email</Label>
          <Input id="reg-email" type="email" placeholder="you@example.com" {...form.register("email")} />
          {form.formState.errors.email ? (
            <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reg-phone">Phone Number</Label>
          <Input id="reg-phone" placeholder="+919900112233" {...form.register("phone")} />
          {form.formState.errors.phone ? (
            <p className="text-xs text-destructive">{form.formState.errors.phone.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reg-password">Strong Password</Label>
          <Input id="reg-password" type="password" {...form.register("password")} />
          <p className="text-[11px] text-muted-foreground">
            Min 8 chars with uppercase, lowercase, number, and symbol.
          </p>
          {form.formState.errors.password ? (
            <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
          ) : null}
        </div>

        <Button type="submit" className="w-full rounded-full" disabled={loading}>
          {loading ? "Creating account..." : "Create Account"}
        </Button>

        <p className="border-t border-border/60 pt-4 text-center text-xs text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-foreground hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}

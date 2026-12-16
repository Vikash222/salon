"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Lock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { BrandMark } from "@/components/shared/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginPasswordSchema } from "@/lib/validations/auth";

function formatLockTimer(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function AdminLoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [lockoutSec, setLockoutSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const id = setInterval(() => setLockoutSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [lockoutSec]);

  const form = useForm<z.infer<typeof loginPasswordSchema>>({
    resolver: zodResolver(loginPasswordSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: z.infer<typeof loginPasswordSchema>) {
    if (lockoutSec > 0) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/login?scope=admin", {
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
        const msg = data.error?.message || "Invalid administrator credentials";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      toast.success(`Signed in as ${data.user.name}`);
      router.push("/admin");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-5">
        <div className="flex flex-col items-center gap-2 text-center">
          <BrandMark className="size-11" />
          <h1 className="text-xl font-semibold tracking-tight">Atelier Luxe Admin</h1>
          <p className="text-xs text-muted-foreground">
            Protected salon management console
          </p>
        </div>

        <form onSubmit={form.handleSubmit(onSubmit)} className="app-card space-y-4 p-5">
          <div className="space-y-1.5">
            <Label htmlFor="admin-email">Staff Email</Label>
            <Input
              id="admin-email"
              type="email"
              placeholder="admin@atelierluxe.salon"
              {...form.register("email")}
            />
            {form.formState.errors.email ? (
              <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-password">Password</Label>
            <Input id="admin-password" type="password" {...form.register("password")} />
            {form.formState.errors.password ? (
              <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
            ) : null}
          </div>

          {lockoutSec > 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <Lock className="size-4 shrink-0" />
              <span>
                Locked after repeated failures. Retry in{" "}
                <strong className="font-mono">{formatLockTimer(lockoutSec)}</strong>.
              </span>
            </div>
          ) : errorMsg ? (
            <p className="text-xs text-destructive">{errorMsg}</p>
          ) : null}

          <Button type="submit" className="w-full rounded-full" disabled={loading || lockoutSec > 0}>
            {lockoutSec > 0
              ? `Locked (${formatLockTimer(lockoutSec)})`
              : loading
                ? "Signing in..."
                : "Sign In to Console"}
          </Button>

          <p className="text-center text-xs text-muted-foreground">
            <Link href="/" className="hover:text-foreground">
              ← Return to Customer Booking App
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}

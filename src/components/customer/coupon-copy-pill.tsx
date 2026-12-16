"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export function CouponCopyPill({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(code);
        setCopied(true);
        toast.success(`Copied ${code}`);
        setTimeout(() => setCopied(false), 1800);
      }}
      className="inline-flex items-center gap-1.5 rounded-full border border-amber-900/20 bg-white px-3 py-1 font-mono text-xs font-semibold text-foreground shadow-2xs transition-colors hover:bg-stone-50"
    >
      <span>{code}</span>
      {copied ? <Check className="size-3.5 text-emerald-700" /> : <Copy className="size-3.5 text-muted-foreground" />}
    </button>
  );
}

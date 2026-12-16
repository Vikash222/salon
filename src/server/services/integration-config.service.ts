import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getServerEnv } from "@/lib/env";
import { prisma } from "@/server/db/prisma";
import { decryptSecret, encryptSecret, maskSecret } from "@/server/security/crypto-vault";
import { resolvePublicSalon } from "@/server/tenant/resolve-salon";

const VAULT_KEY = "integrations_vault";

async function resolveVaultSalonId(salonId?: string): Promise<string | null> {
  if (salonId) return salonId;
  const salon = await resolvePublicSalon();
  return salon?.id ?? null;
}

interface StoredVaultPayload {
  razorpay?: {
    keyId?: string;
    keySecretEnc?: string;
    webhookSecretEnc?: string;
    enabled?: boolean;
  };
  smtp?: {
    host?: string;
    port?: number;
    user?: string;
    passEnc?: string;
    from?: string;
  };
  cloudinary?: {
    cloudName?: string;
    apiKey?: string;
    apiSecretEnc?: string;
  };
  google?: {
    clientId?: string;
    clientSecretEnc?: string;
  };
}

function safeDecrypt(enc: string | undefined, secret: string): string {
  if (!enc) return "";
  try {
    return decryptSecret(enc, secret);
  } catch {
    return "";
  }
}

async function readStoredVault(salonId?: string): Promise<StoredVaultPayload> {
  const targetSalonId = await resolveVaultSalonId(salonId);
  if (!targetSalonId) return {};
  const row = await prisma.setting.findUnique({
    where: { salonId_key: { salonId: targetSalonId, key: VAULT_KEY } },
  });
  if (!row || !row.value || typeof row.value !== "object") return {};
  return row.value as StoredVaultPayload;
}

export async function getEffectiveRazorpayConfig(salonId?: string) {
  const env = getServerEnv();
  const vault = await readStoredVault(salonId);
  const keyId = vault.razorpay?.keyId || env.RAZORPAY_KEY_ID || "";
  const keySecret =
    safeDecrypt(vault.razorpay?.keySecretEnc, env.AUTH_SECRET) || env.RAZORPAY_KEY_SECRET || "";
  const webhookSecret =
    safeDecrypt(vault.razorpay?.webhookSecretEnc, env.AUTH_SECRET) ||
    env.RAZORPAY_WEBHOOK_SECRET ||
    "";
  const enabled = vault.razorpay?.enabled ?? true;
  return {
    enabled,
    keyId,
    keySecret,
    webhookSecret,
    isConfigured: Boolean(enabled && keyId && keySecret),
  };
}

export async function getEffectiveSmtpConfig(salonId?: string) {
  const env = getServerEnv();
  const vault = await readStoredVault(salonId);
  return {
    host: vault.smtp?.host || env.SMTP_HOST || "",
    port: vault.smtp?.port || env.SMTP_PORT || 587,
    user: vault.smtp?.user || env.SMTP_USER || "",
    pass: safeDecrypt(vault.smtp?.passEnc, env.AUTH_SECRET) || env.SMTP_PASS || "",
    from: vault.smtp?.from || env.SMTP_FROM || "Atelier Luxe Salon <noreply@atelierluxe.salon>",
  };
}

export async function getEffectiveCloudinaryConfig(salonId?: string) {
  const env = getServerEnv();
  const vault = await readStoredVault(salonId);
  const cloudName = vault.cloudinary?.cloudName || env.CLOUDINARY_CLOUD_NAME || "";
  const apiKey = vault.cloudinary?.apiKey || env.CLOUDINARY_API_KEY || "";
  const apiSecret =
    safeDecrypt(vault.cloudinary?.apiSecretEnc, env.AUTH_SECRET) || env.CLOUDINARY_API_SECRET || "";
  return {
    cloudName,
    apiKey,
    apiSecret,
    isConfigured: Boolean(cloudName && apiKey && apiSecret),
  };
}

export async function getEffectiveGoogleOAuthConfig(salonId?: string) {
  const env = getServerEnv();
  const vault = await readStoredVault(salonId);
  const clientId = vault.google?.clientId || env.GOOGLE_CLIENT_ID || "";
  const clientSecret =
    safeDecrypt(vault.google?.clientSecretEnc, env.AUTH_SECRET) || env.GOOGLE_CLIENT_SECRET || "";
  return {
    clientId,
    clientSecret,
    isConfigured: Boolean(clientId && clientSecret),
  };
}

export async function getMaskedIntegrationSettings(salonId?: string) {
  const [rzp, smtp, cloud, google] = await Promise.all([
    getEffectiveRazorpayConfig(salonId),
    getEffectiveSmtpConfig(salonId),
    getEffectiveCloudinaryConfig(salonId),
    getEffectiveGoogleOAuthConfig(salonId),
  ]);

  return {
    razorpay: {
      enabled: rzp.enabled,
      keyId: rzp.keyId,
      hasKeySecret: Boolean(rzp.keySecret),
      keySecretMasked: rzp.keySecret ? maskSecret(rzp.keySecret) : "",
      hasWebhookSecret: Boolean(rzp.webhookSecret),
      webhookSecretMasked: rzp.webhookSecret ? maskSecret(rzp.webhookSecret) : "",
    },
    smtp: {
      host: smtp.host,
      port: smtp.port,
      user: smtp.user,
      from: smtp.from,
      hasPass: Boolean(smtp.pass),
      passMasked: smtp.pass ? maskSecret(smtp.pass) : "",
    },
    cloudinary: {
      cloudName: cloud.cloudName,
      apiKey: cloud.apiKey,
      hasApiSecret: Boolean(cloud.apiSecret),
      apiSecretMasked: cloud.apiSecret ? maskSecret(cloud.apiSecret) : "",
    },
    google: {
      clientId: google.clientId,
      hasClientSecret: Boolean(google.clientSecret),
      clientSecretMasked: google.clientSecret ? maskSecret(google.clientSecret) : "",
    },
  };
}

export async function saveIntegrationSettings(
  input: {
    razorpay?: {
      enabled: boolean;
      keyId?: string;
      keySecret?: string;
      webhookSecret?: string;
    };
    smtp?: {
      host?: string;
      port?: number;
      user?: string;
      pass?: string;
      from?: string;
    };
    cloudinary?: {
      cloudName?: string;
      apiKey?: string;
      apiSecret?: string;
    };
    google?: {
      clientId?: string;
      clientSecret?: string;
    };
  },
  salonId: string,
) {
  const env = getServerEnv();
  const existing = await readStoredVault(salonId);

  const nextVault: StoredVaultPayload = {
    razorpay: {
      enabled: input.razorpay?.enabled ?? existing.razorpay?.enabled ?? true,
      keyId: input.razorpay?.keyId !== undefined ? input.razorpay.keyId.trim() : existing.razorpay?.keyId,
      keySecretEnc: input.razorpay?.keySecret?.trim()
        ? encryptSecret(input.razorpay.keySecret.trim(), env.AUTH_SECRET)
        : existing.razorpay?.keySecretEnc,
      webhookSecretEnc: input.razorpay?.webhookSecret?.trim()
        ? encryptSecret(input.razorpay.webhookSecret.trim(), env.AUTH_SECRET)
        : existing.razorpay?.webhookSecretEnc,
    },
    smtp: {
      host: input.smtp?.host !== undefined ? input.smtp.host.trim() : existing.smtp?.host,
      port: input.smtp?.port ?? existing.smtp?.port,
      user: input.smtp?.user !== undefined ? input.smtp.user.trim() : existing.smtp?.user,
      from: input.smtp?.from !== undefined ? input.smtp.from.trim() : existing.smtp?.from,
      passEnc: input.smtp?.pass?.trim()
        ? encryptSecret(input.smtp.pass.trim(), env.AUTH_SECRET)
        : existing.smtp?.passEnc,
    },
    cloudinary: {
      cloudName:
        input.cloudinary?.cloudName !== undefined
          ? input.cloudinary.cloudName.trim()
          : existing.cloudinary?.cloudName,
      apiKey:
        input.cloudinary?.apiKey !== undefined
          ? input.cloudinary.apiKey.trim()
          : existing.cloudinary?.apiKey,
      apiSecretEnc: input.cloudinary?.apiSecret?.trim()
        ? encryptSecret(input.cloudinary.apiSecret.trim(), env.AUTH_SECRET)
        : existing.cloudinary?.apiSecretEnc,
    },
    google: {
      clientId:
        input.google?.clientId !== undefined
          ? input.google.clientId.trim()
          : existing.google?.clientId,
      clientSecretEnc: input.google?.clientSecret?.trim()
        ? encryptSecret(input.google.clientSecret.trim(), env.AUTH_SECRET)
        : existing.google?.clientSecretEnc,
    },
  };

  await prisma.setting.upsert({
    where: { salonId_key: { salonId, key: VAULT_KEY } },
    update: { value: nextVault as Prisma.InputJsonValue },
    create: { salonId, key: VAULT_KEY, value: nextVault as Prisma.InputJsonValue },
  });

  return getMaskedIntegrationSettings(salonId);
}

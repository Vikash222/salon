import "server-only";
import nodemailer from "nodemailer";
import * as webpush from "web-push";
import {
  NotificationChannel,
  NotificationStatus,
  NotificationType,
} from "@/generated/prisma/client";
import { clientEnv, getServerEnv } from "@/lib/env";
import { prisma } from "@/server/db/prisma";
import { getEffectiveSmtpConfig } from "./integration-config.service";

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true;
  const env = getServerEnv();
  const publicKey = clientEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicKey || !env.VAPID_PRIVATE_KEY) return false;
  webpush.setVapidDetails(env.VAPID_SUBJECT, publicKey, env.VAPID_PRIVATE_KEY);
  vapidConfigured = true;
  return true;
}

export async function sendEmailNotification(params: {
  salonId?: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<{ delivered: boolean; error?: string }> {
  const smtp = await getEffectiveSmtpConfig(params.salonId);
  if (!smtp.host || !smtp.user || !smtp.pass) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[EMAIL_DEV_DISPATCH] to=${params.to} subject="${params.subject}" body="${params.text}"`);
      return { delivered: true };
    }
    return { delivered: false, error: "SMTP transport is not configured" };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: { user: smtp.user, pass: smtp.pass },
    });
    await transporter.sendMail({
      from: smtp.from,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html ?? `<p>${params.text}</p>`,
    });
    return { delivered: true };
  } catch (error) {
    return {
      delivered: false,
      error: error instanceof Error ? error.message : "Email dispatch failed",
    };
  }
}

export async function sendSmsNotification(params: {
  phone: string;
  message: string;
}): Promise<{ delivered: boolean; error?: string }> {
  const env = getServerEnv();
  if (!env.SMS_WEBHOOK_URL) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[SMS_DEV_DISPATCH] to=${params.phone} message="${params.message}"`);
      return { delivered: true };
    }
    return { delivered: false, error: "SMS provider is not configured" };
  }

  try {
    const res = await fetch(env.SMS_WEBHOOK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(env.SMS_WEBHOOK_TOKEN ? { Authorization: `Bearer ${env.SMS_WEBHOOK_TOKEN}` } : {}),
      },
      body: JSON.stringify({ to: params.phone, body: params.message }),
    });
    if (!res.ok) {
      return { delivered: false, error: `SMS webhook returned ${res.status}` };
    }
    return { delivered: true };
  } catch (error) {
    return {
      delivered: false,
      error: error instanceof Error ? error.message : "SMS dispatch failed",
    };
  }
}

export async function sendWebPushToUser(
  userId: string,
  payload: { title: string; body: string; url?: string },
): Promise<number> {
  if (!ensureVapidConfigured()) return 0;

  const subs = await prisma.pushSubscription.findMany({ where: { userId } });
  let sentCount = 0;

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        JSON.stringify({
          title: payload.title,
          body: payload.body,
          icon: "/icons/icon-192x192.png",
          url: payload.url ?? "/my-bookings",
        }),
      );
      sentCount += 1;
    } catch (error) {
      const statusCode = (error as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
      }
    }
  }
  return sentCount;
}

export async function dispatchAppointmentNotification(params: {
  salonId?: string;
  userId: string;
  appointmentId: string;
  type: NotificationType;
  title: string;
  body: string;
  email?: string | null;
  phone?: string | null;
  url?: string;
}) {
  await prisma.notification.create({
    data: {
      salonId: params.salonId ?? null,
      userId: params.userId,
      appointmentId: params.appointmentId,
      channel: NotificationChannel.IN_APP,
      type: params.type,
      title: params.title,
      body: params.body,
      status: NotificationStatus.SENT,
      sentAt: new Date(),
    },
  });

  if (params.email) {
    const emailRes = await sendEmailNotification({
      salonId: params.salonId,
      to: params.email,
      subject: params.title,
      text: params.body,
    });
    await prisma.notification.create({
      data: {
        salonId: params.salonId ?? null,
        userId: params.userId,
        appointmentId: params.appointmentId,
        channel: NotificationChannel.EMAIL,
        type: params.type,
        title: params.title,
        body: params.body,
        recipient: params.email,
        status: emailRes.delivered ? NotificationStatus.SENT : NotificationStatus.FAILED,
        errorMessage: emailRes.error ?? null,
        sentAt: emailRes.delivered ? new Date() : null,
      },
    });
  }

  if (params.phone) {
    const smsRes = await sendSmsNotification({
      phone: params.phone,
      message: `${params.title} — ${params.body}`,
    });
    await prisma.notification.create({
      data: {
        salonId: params.salonId ?? null,
        userId: params.userId,
        appointmentId: params.appointmentId,
        channel: NotificationChannel.SMS,
        type: params.type,
        title: params.title,
        body: params.body,
        recipient: params.phone,
        status: smsRes.delivered ? NotificationStatus.SENT : NotificationStatus.FAILED,
        errorMessage: smsRes.error ?? null,
        sentAt: smsRes.delivered ? new Date() : null,
      },
    });
  }

  const pushCount = await sendWebPushToUser(params.userId, {
    title: params.title,
    body: params.body,
    url: params.url ?? "/my-bookings",
  });
  if (pushCount > 0) {
    await prisma.notification.create({
      data: {
        salonId: params.salonId ?? null,
        userId: params.userId,
        appointmentId: params.appointmentId,
        channel: NotificationChannel.PUSH,
        type: params.type,
        title: params.title,
        body: params.body,
        status: NotificationStatus.SENT,
        sentAt: new Date(),
      },
    });
  }
}

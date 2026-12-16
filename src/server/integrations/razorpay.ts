import "server-only";
import Razorpay from "razorpay";
import { ServiceUnavailableError } from "@/lib/errors";
import { getEffectiveRazorpayConfig } from "@/server/services/integration-config.service";

export async function getRazorpayClient(salonId?: string): Promise<{
  client: Razorpay;
  keyId: string;
  keySecret: string;
}> {
  const cfg = await getEffectiveRazorpayConfig(salonId);
  if (!cfg.enabled) {
    throw new ServiceUnavailableError(
      "Online Razorpay payments are currently disabled in Admin Settings.",
      "RAZORPAY_DISABLED",
    );
  }
  if (!cfg.keyId || !cfg.keySecret) {
    throw new ServiceUnavailableError(
      "Razorpay is not configured on the server. Add credentials in Admin Settings or .env, or select Pay at Salon.",
      "RAZORPAY_NOT_CONFIGURED",
    );
  }
  const client = new Razorpay({
    key_id: cfg.keyId,
    key_secret: cfg.keySecret,
  });
  return { client, keyId: cfg.keyId, keySecret: cfg.keySecret };
}

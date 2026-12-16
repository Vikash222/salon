import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyRazorpayCheckoutSignature, verifyRazorpayWebhookSignature } from "./payment-crypto";

describe("Razorpay cryptographic verification", () => {
  it("verifies valid checkout HMAC-SHA256 signature and rejects tampered ones", () => {
    const secret = "test_rzp_secret_12345";
    const orderId = "order_ABC123";
    const paymentId = "pay_XYZ789";
    const validSig = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(verifyRazorpayCheckoutSignature(orderId, paymentId, validSig, secret)).toBe(true);
    expect(verifyRazorpayCheckoutSignature(orderId, paymentId, "0".repeat(validSig.length), secret)).toBe(
      false,
    );
    expect(verifyRazorpayCheckoutSignature(orderId, "pay_TAMPERED", validSig, secret)).toBe(false);
  });

  it("verifies valid webhook signature over raw body", () => {
    const webhookSecret = "whsec_test_999";
    const rawBody = JSON.stringify({ event: "payment.captured", payload: { id: "pay_1" } });
    const sig = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");

    expect(verifyRazorpayWebhookSignature(rawBody, sig, webhookSecret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(`${rawBody} `, sig, webhookSecret)).toBe(false);
  });
});

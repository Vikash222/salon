import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, maskSecret } from "./crypto-vault";

describe("AES-256-GCM crypto vault", () => {
  const masterKey = "0123456789abcdef0123456789abcdef";

  it("encrypts and decrypts secrets round-trip with unique IVs", () => {
    const plain = "rzp_live_secret_987654321";
    const c1 = encryptSecret(plain, masterKey);
    const c2 = encryptSecret(plain, masterKey);
    expect(c1).not.toBe(plain);
    expect(c1).not.toBe(c2);
    expect(decryptSecret(c1, masterKey)).toBe(plain);
    expect(decryptSecret(c2, masterKey)).toBe(plain);
  });

  it("fails cleanly on tampered ciphertext and masks secrets safely", () => {
    const encrypted = encryptSecret("smtp_pass_xyz", masterKey);
    const tampered = `${encrypted.slice(0, -2)}aa`;
    expect(() => decryptSecret(tampered, masterKey)).toThrow();
    expect(maskSecret("rzp_test_abcdef1234")).toBe("••••••••1234");
    expect(maskSecret("abc")).toBe("••••");
  });
});

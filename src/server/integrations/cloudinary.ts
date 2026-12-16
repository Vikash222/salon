import "server-only";
import { v2 as cloudinary } from "cloudinary";
import { ServiceUnavailableError } from "@/lib/errors";
import { getEffectiveCloudinaryConfig } from "@/server/services/integration-config.service";

async function ensureCloudinaryConfigured(salonId?: string) {
  const cfg = await getEffectiveCloudinaryConfig(salonId);
  if (!cfg.isConfigured) {
    throw new ServiceUnavailableError(
      "Cloudinary is not configured. Set Cloudinary credentials in Admin Settings or .env.",
      "CLOUDINARY_NOT_CONFIGURED",
    );
  }
  cloudinary.config({
    cloud_name: cfg.cloudName,
    api_key: cfg.apiKey,
    api_secret: cfg.apiSecret,
    secure: true,
  });
  return cfg;
}

export async function createCloudinarySignedUpload(folder = "salon", salonId?: string) {
  const cfg = await ensureCloudinaryConfigured(salonId);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = cloudinary.utils.api_sign_request({ timestamp, folder }, cfg.apiSecret);
  return {
    cloudName: cfg.cloudName,
    apiKey: cfg.apiKey,
    timestamp,
    folder,
    signature,
  };
}

export async function uploadBufferToCloudinary(
  buffer: Buffer,
  options: { folder: string; publicId?: string; salonId?: string },
): Promise<{
  url: string;
  publicId: string;
  width: number;
  height: number;
  bytes: number;
}> {
  await ensureCloudinaryConfigured(options.salonId);
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder,
        public_id: options.publicId,
        resource_type: "image",
      },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error("Cloudinary upload failed"));
          return;
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          bytes: result.bytes,
        });
      },
    );
    stream.end(buffer);
  });
}

export async function deleteFromCloudinary(publicId: string, salonId?: string) {
  await ensureCloudinaryConfigured(salonId);
  await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
}

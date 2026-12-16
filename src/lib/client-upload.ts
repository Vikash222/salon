export interface UploadedMediaResult {
  id: string;
  title: string;
  url: string;
  folder: string;
  provider: string;
}

export async function uploadImageAsset(params: {
  file: File;
  title?: string;
  folder?: string;
}): Promise<UploadedMediaResult> {
  const title = params.title?.trim() || params.file.name || "Salon Upload";
  const folder = params.folder?.trim() || "salon";

  // 1. Try direct browser-to-Cloudinary signed upload (supports large mobile photos without serverless body limits)
  const signRes = await fetch("/api/admin/media/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ folder }),
  });

  if (signRes.ok) {
    const signed = (await signRes.json()) as {
      cloudName: string;
      apiKey: string;
      timestamp: number;
      folder: string;
      signature: string;
    };

    const cloudForm = new FormData();
    cloudForm.append("file", params.file);
    cloudForm.append("api_key", signed.apiKey);
    cloudForm.append("timestamp", String(signed.timestamp));
    cloudForm.append("folder", signed.folder);
    cloudForm.append("signature", signed.signature);

    const cloudRes = await fetch(
      `https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`,
      { method: "POST", body: cloudForm },
    );

    if (cloudRes.ok) {
      const uploaded = (await cloudRes.json()) as {
        secure_url: string;
        public_id: string;
        width?: number;
        height?: number;
        bytes?: number;
      };

      const regRes = await fetch("/api/admin/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          folder,
          url: uploaded.secure_url,
          publicId: uploaded.public_id,
          provider: "CLOUDINARY",
          width: uploaded.width,
          height: uploaded.height,
          bytes: uploaded.bytes,
        }),
      });
      const regData = await regRes.json();
      if (!regRes.ok) throw new Error(regData.error?.message || "Failed to register media");
      return regData.media;
    }
  }

  // 2. Fallback to local server upload (/api/media/local/...)
  const formData = new FormData();
  formData.append("file", params.file);
  formData.append("title", title);
  formData.append("folder", folder);

  const res = await fetch("/api/admin/media", { method: "POST", body: formData });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || "Upload failed");
  return data.media;
}

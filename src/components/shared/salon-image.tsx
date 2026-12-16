import Image, { type ImageProps } from "next/image";

export function SalonImage({ src, alt, ...props }: ImageProps) {
  const srcStr = typeof src === "string" ? src : "";
  const skipOptimize =
    srcStr.startsWith("http://") ||
    srcStr.startsWith("https://") ||
    srcStr.startsWith("/api/");

  return <Image src={src} alt={alt} unoptimized={skipOptimize} {...props} />;
}

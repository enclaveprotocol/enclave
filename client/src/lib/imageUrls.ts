const IMAGE_CDN_BASE =
  import.meta.env.VITE_IMAGE_CDN_BASE ?? "https://images.enclave.xyz";

function trimTrailingSlashes(value: string) {
  return value.replace(/\/+$/, "");
}

function trimLeadingSlashes(value: string) {
  return value.replace(/^\/+/, "");
}

export function getImageBaseUrl(): string {
  return trimTrailingSlashes(IMAGE_CDN_BASE);
}

export function getOptimizedImageUrl(key: string, width: number, height?: number): string {
  if (!key) return "";
  const base = getImageBaseUrl();
  if (!base) return "";
  const safeKey = trimLeadingSlashes(key);
  const safeHeight = typeof height === "number" ? height : 0;
  return `${base}/fit-in/${width}x${safeHeight}/${safeKey}`;
}

export function getOptimizedImageSrcSet(
  key: string,
  widths: number[],
  height?: number
): string {
  if (!key) return "";
  const base = getImageBaseUrl();
  if (!base) return "";
  const safeKey = trimLeadingSlashes(key);
  const safeHeight = typeof height === "number" ? height : 0;
  return widths
    .map(width => `${base}/fit-in/${width}x${safeHeight}/${safeKey} ${width}w`)
    .join(", ");
}

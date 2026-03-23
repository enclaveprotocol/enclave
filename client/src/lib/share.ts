export type ShareData = {
  title?: string;
  text?: string;
  url: string;
};

const DEFAULT_SHARE_TEXT = "Check out this post on Enclave";
const MAX_SHARE_TEXT_LENGTH = 160;

export function buildShareText(body?: string | null) {
  if (!body) return DEFAULT_SHARE_TEXT;
  const cleaned = body.replace(/\s+/g, " ").trim();
  if (!cleaned) return DEFAULT_SHARE_TEXT;
  if (cleaned.length <= MAX_SHARE_TEXT_LENGTH) return cleaned;
  return `${cleaned.slice(0, MAX_SHARE_TEXT_LENGTH - 3)}...`;
}

export function buildShareData(params: { title?: string | null; body?: string | null; url: string }): ShareData {
  return {
    title: params.title ?? undefined,
    text: buildShareText(params.body),
    url: params.url,
  };
}

function isAbortError(err: unknown) {
  return Boolean(
    err &&
      typeof err === "object" &&
      "name" in err &&
      typeof (err as { name?: string }).name === "string" &&
      (err as { name?: string }).name === "AbortError"
  );
}

export async function tryNativeShare(shareData: ShareData, nav?: Navigator) {
  const navigatorRef = nav ?? (typeof navigator !== "undefined" ? navigator : undefined);
  if (!navigatorRef?.share) return false;
  if (navigatorRef.canShare) {
    try {
      if (!navigatorRef.canShare(shareData)) return false;
    } catch {
      return false;
    }
  }

  try {
    await navigatorRef.share(shareData);
    return true;
  } catch (err) {
    if (isAbortError(err)) return true;
    return false;
  }
}

import { requireEnv } from "../config";

export type ImageStyle = "meme" | "realistic" | "chart";
export type ImageProvider = "openai" | "stability";

export type GenerateImageInput = {
  prompt: string;
  style?: ImageStyle;
  provider: ImageProvider;
};

export type GeneratedImage = {
  buffer: Buffer;
  contentType: string;
  width: number;
  height: number;
  provider: ImageProvider;
  prompt: string;
  style?: ImageStyle;
};

const STYLE_HINTS: Record<ImageStyle, string> = {
  meme: "meme style, bold readable text, high contrast",
  realistic: "photorealistic, natural lighting",
  chart: "clean data visualization, labeled axes",
};

const OPENAI_ENDPOINT = "https://api.openai.com/v1/images/generations";
const OPENAI_MODEL = "gpt-image-1";
const DEFAULT_SIZE = "1024x1024";

function buildPrompt(prompt: string, style?: ImageStyle): string {
  if (!style) return prompt;
  const hint = STYLE_HINTS[style];
  return `${prompt}\n\nStyle: ${hint}`;
}

export async function generateImageBuffer(input: GenerateImageInput): Promise<GeneratedImage> {
  const finalPrompt = buildPrompt(input.prompt, input.style);

  if (input.provider === "stability") {
    throw new Error("not_implemented");
  }

  const image = await generateOpenAiImage(finalPrompt);
  return {
    ...image,
    provider: input.provider,
    prompt: input.prompt,
    style: input.style,
  };
}

async function generateOpenAiImage(prompt: string): Promise<{
  buffer: Buffer;
  contentType: string;
  width: number;
  height: number;
}> {
  const apiKey = requireEnv("OPENAI_API_KEY");
  const response = await fetch(OPENAI_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      prompt,
      size: DEFAULT_SIZE,
    }),
  });

  if (!response.ok) {
    const raw = await response.text();
    let message = raw;
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string } };
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
    } catch {
      // keep raw text
    }
    throw new Error(`openai_error:${response.status}:${message}`);
  }

  const payload = (await response.json()) as {
    data?: Array<{ b64_json?: string; url?: string }>;
  };
  const first = payload?.data?.[0];
  if (!first) {
    throw new Error("openai_error:missing_image");
  }

  if (first.b64_json) {
    return {
      buffer: Buffer.from(first.b64_json, "base64"),
      contentType: "image/png",
      width: 1024,
      height: 1024,
    };
  }

  if (first.url) {
    const imageResponse = await fetch(first.url);
    if (!imageResponse.ok) {
      throw new Error(`openai_error:${imageResponse.status}:failed_to_fetch_image`);
    }
    const arrayBuffer = await imageResponse.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: imageResponse.headers.get("content-type") ?? "image/png",
      width: 1024,
      height: 1024,
    };
  }

  throw new Error("openai_error:missing_image");
}

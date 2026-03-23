export async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) {
    return file;
  }

  if (file.type === "image/gif") {
    return file;
  }

  const shouldConvert =
    (file.type === "image/png" || file.type === "image/webp") && file.size > 1024 * 1024;
  const targetType = shouldConvert ? "image/jpeg" : file.type;

  const dataUrl = await readAsDataUrl(file);
  const img = await loadImage(dataUrl);

  const maxWidth = 2000;
  const targetMaxBytes = 900 * 1024;
  const initialScale = img.width > maxWidth ? maxWidth / img.width : 1;
  let scale = initialScale;
  let quality = 0.86;
  const minQuality = 0.6;
  const minScale = 0.5;
  let attempt = 0;
  let blob: Blob | null = null;

  while (attempt < 8) {
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return file;
    }

    if (targetType === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }

    ctx.drawImage(img, 0, 0, width, height);

    blob = await canvasToBlob(canvas, targetType, quality);
    if (!blob) {
      return file;
    }

    if (blob.size <= targetMaxBytes || (scale <= minScale && quality <= minQuality)) {
      break;
    }

    if (quality > minQuality) {
      quality -= 0.08;
    } else {
      scale *= 0.82;
    }

    attempt += 1;
  }

  if (!blob) {
    return file;
  }

  const filename = shouldConvert ? replaceExtension(file.name, "jpg") : file.name;
  return new File([blob], filename, { type: targetType });
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = src;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

function replaceExtension(name: string, extension: string): string {
  const lastDot = name.lastIndexOf(".");
  if (lastDot === -1) return `${name}.${extension}`;
  return `${name.slice(0, lastDot)}.${extension}`;
}

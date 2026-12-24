/**
 * Compresses an uploaded/captured proof photo into a JPEG data URL
 * sized cleanly for localStorage persistence.
 */
export async function compressProofPhoto(
  file: File,
  maxDimension = 900,
  quality = 0.62
): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file.'));
    el.src = rawUrl;
  });

  let { width, height } = img;
  if (width > maxDimension || height > maxDimension) {
    const scale = Math.min(maxDimension / width, maxDimension / height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawUrl;

  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export function estimateDataUrlKb(dataUrl: string | null): number {
  if (!dataUrl) return 0;
  const base64Length = dataUrl.length - (dataUrl.indexOf(',') + 1);
  return Math.round((base64Length * 3) / 4 / 1024);
}

/**
 * Processes an uploaded/captured Packing Slip photo into a crisp
 * A4 portrait (1 : 1.414) cropped JPEG data URL with subtle contrast enhancement
 * so 1–50 rows remain sharp and legible in WhatsApp and localStorage.
 */
export async function compressProofPhoto(
  file: File,
  maxWidth = 960,
  quality = 0.78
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

  const A4_RATIO = 1 / 1.414; // portrait width / height
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const srcRatio = srcW / srcH;

  // Smart center-crop to exact A4 portrait aspect ratio (1 : 1.414)
  let cropX = 0;
  let cropY = 0;
  let cropW = srcW;
  let cropH = srcH;

  if (srcRatio > A4_RATIO) {
    // Source is wider than A4 portrait — trim left/right edges
    cropW = Math.round(srcH * A4_RATIO);
    cropX = Math.round((srcW - cropW) / 2);
  } else if (srcRatio < A4_RATIO) {
    // Source is taller than A4 portrait — trim top/bottom edges
    cropH = Math.round(srcW / A4_RATIO);
    cropY = Math.round((srcH - cropH) / 2);
  }

  // Output dimensions capped cleanly for crisp text & localStorage safety
  const outW = Math.min(maxWidth, Math.max(600, cropW));
  const outH = Math.round(outW / A4_RATIO);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawUrl;

  // Pure white backing + subtle document contrast boost for crisp row legibility
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outW, outH);
  try {
    ctx.filter = 'contrast(1.08) brightness(1.03)';
  } catch {
    // Fallback if canvas filter is unsupported
  }
  ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, outW, outH);

  return canvas.toDataURL('image/jpeg', quality);
}

export function estimateDataUrlKb(dataUrl: string | null): number {
  if (!dataUrl) return 0;
  const base64Length = dataUrl.length - (dataUrl.indexOf(',') + 1);
  return Math.round((base64Length * 3) / 4 / 1024);
}

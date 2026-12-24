import QRCode from 'qrcode';
import { VerifiedItem } from '../types';
import { buildBagQrText, formatWeightKg, round2 } from './weight';

export async function generateQrDataUrl(text: string, width = 260): Promise<string> {
  return QRCode.toDataURL(text, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

export async function downloadBagQrPng(
  item: VerifiedItem,
  header: {
    supplierName: string;
    slipNo: string;
    vehicleNo: string;
    tripNo: string;
    date: string;
  }
): Promise<void> {
  const qrText = buildBagQrText(item, header);
  const qrDataUrl = await generateQrDataUrl(qrText, 400);

  const canvas = document.createElement('canvas');
  const W = 720;
  const H = 960;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // White sticker base
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Outer frame
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, W - 36, H - 36);

  // Status banner color
  const statusBg =
    item.status === 'OK' ? '#059669' : item.status === 'SHORTAGE' ? '#DC2626' : '#D97706';
  const statusLabel =
    item.status === 'OK'
      ? 'WEIGHT OK / எடை சரி'
      : item.status === 'SHORTAGE'
        ? `SHORTAGE / குறைவு (${round2(item.missingNos)} Nos)`
        : `EXCESS / அதிகம் (+${round2(item.extraNos)} Nos)`;

  // Top header band
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(18, 18, W - 36, 92);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 28px "Plus Jakarta Sans", "Noto Sans Tamil", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SUPPLIER WEIGHT VERIFIED', 44, 62);
  ctx.font = '500 20px "Plus Jakarta Sans", "Noto Sans Tamil", sans-serif';
  ctx.fillStyle = '#CBD5E1';
  ctx.fillText(`${header.date}   ·   Slip: ${header.slipNo || '-'}`, 44, 94);

  // Container badge right side
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(W - 220, 34, 178, 60);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px "JetBrains Mono", monospace';
  ctx.fillText(item.containerCode, W - 131, 75);

  // Status stripe
  ctx.fillStyle = statusBg;
  ctx.fillRect(18, 110, W - 36, 68);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px "Plus Jakarta Sans", "Noto Sans Tamil", sans-serif';
  ctx.fillText(statusLabel, W / 2, 155);

  // QR Image centered
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = qrDataUrl;
  });

  const qrSize = 360;
  const qrX = (W - qrSize) / 2;
  const qrY = 204;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 3;
  ctx.strokeRect(qrX - 12, qrY - 12, qrSize + 24, qrSize + 24);
  ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

  // Part No & Description
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PART NO', 48, 616);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 42px "JetBrains Mono", monospace';
  ctx.fillText(item.partNo, 48, 662);

  ctx.fillStyle = '#334155';
  ctx.font = '600 24px "Plus Jakarta Sans", "Noto Sans Tamil", sans-serif';
  const descLines = wrapText(ctx, item.description || '-', W - 96, 2);
  descLines.forEach((ln, idx) => {
    ctx.fillText(ln, 48, 700 + idx * 30);
  });

  // Divider
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, 750);
  ctx.lineTo(W - 48, 750);
  ctx.stroke();

  // Data grid
  const rows: [string, string, string, string][] = [
    ['QTY (NOS)', `${item.supplierQty} Nos`, 'STD WEIGHT', formatWeightKg(item.stdWeightG)],
    ['ACTUAL WT', formatWeightKg(item.actualWeightG), 'TOLERANCE', `±${round2(item.toleranceG)} g`],
    ['SUPPLIER', (header.supplierName || '-').slice(0, 18), 'VEHICLE', `${header.vehicleNo || '-'}${header.tripNo ? ` (${header.tripNo})` : ''}`],
  ];

  let rowY = 790;
  for (const [l1, v1, l2, v2] of rows) {
    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(l1, 48, rowY);
    ctx.fillText(l2, W / 2 + 12, rowY);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 24px "JetBrains Mono", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(v1, 48, rowY + 30);
    ctx.fillText(v2, W / 2 + 12, rowY + 30);
    rowY += 62;
  }

  // Trigger download
  const safePart = item.partNo.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSlip = (header.slipNo || 'DRAFT').replace(/[^a-zA-Z0-9_-]/g, '_');
  const link = document.createElement('a');
  link.download = `BagQR_${safeSlip}_${item.containerCode}_${safePart}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  // Include UTF-8 BOM so Tamil text displays properly in Microsoft Excel
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

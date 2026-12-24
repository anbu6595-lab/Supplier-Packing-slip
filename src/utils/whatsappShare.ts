import { VerifiedItem } from '../types';

export interface SlipShareInfo {
  supplierName: string;
  slipNo: string;
  vehicleNo: string;
  tripNo?: string;
  date?: string;
  items?: VerifiedItem[];
  totalQty?: number;
}

export function buildWhatsAppSummaryText(info: SlipShareInfo): string {
  const parts = [
    'Packing Slip',
    `Supplier: ${info.supplierName || '-'}`,
    `Slip No: ${info.slipNo || '-'}`,
    `Vehicle: ${info.vehicleNo || '-'}`,
  ];
  if (info.tripNo) parts.push(`Trip: ${info.tripNo}`);
  if (info.date) parts.push(`Date: ${info.date}`);
  if (info.items && info.items.length > 0) {
    parts.push(`Entries: ${info.items.length}`);
  }
  if (info.totalQty && info.totalQty > 0) {
    parts.push(`Total Qty: ${info.totalQty} Nos`);
  }
  return parts.join(', ');
}

export async function dataUrlToFile(dataUrl: string, filename: string): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const mime = blob.type || 'image/jpeg';
  return new File([blob], filename, { type: mime });
}

function triggerDownload(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function openWhatsAppTextLink(text: string): void {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Renders a crisp high-resolution A4 portrait PNG of the Packing Slip table
 * as a fallback when no uploaded photo is attached.
 */
export function renderSlipTableToA4DataUrl(info: SlipShareInfo): string {
  const items = info.items || [];
  const W = 1240; // Crisp A4 width
  const H = 1754; // Exact 1 : 1.414 A4 portrait height
  const rowH = items.length > 34 ? 26 : items.length > 22 ? 32 : 40;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  const pad = 54;
  const innerW = W - pad * 2;

  // Outer header box
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(pad, pad, innerW, 178);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(pad, pad, innerW, 56);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PACKING SLIP — SUPPLIER WEIGHT VERIFICATION', pad + 22, pad + 38);

  ctx.fillStyle = '#000000';
  ctx.font = 'bold 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Supplier: ${info.supplierName || '-'}`, pad + 22, pad + 100);
  ctx.fillText(`Slip No: ${info.slipNo || '-'}`, pad + innerW / 2 + 20, pad + 100);
  ctx.fillText(`Vehicle: ${info.vehicleNo || '-'}`, pad + 22, pad + 144);
  ctx.fillText(
    `Trip: ${info.tripNo || '-'}   ·   Date: ${info.date || '-'}`,
    pad + innerW / 2 + 20,
    pad + 144
  );

  // Table columns
  const cols = [
    { label: 'S.No', w: 80, align: 'center' as CanvasTextAlign },
    { label: 'Part No', w: 230, align: 'left' as CanvasTextAlign },
    { label: 'Description', w: innerW - 80 - 230 - 130 - 190, align: 'left' as CanvasTextAlign },
    { label: 'Qty', w: 130, align: 'right' as CanvasTextAlign },
    { label: 'Pallet / Bin', w: 190, align: 'center' as CanvasTextAlign },
  ];

  let y = pad + 196;
  const headerH = 44;

  // Draw table header
  let x = pad;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(pad, y, innerW, headerH);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.5;
  ctx.fillStyle = '#000000';
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';

  for (const col of cols) {
    ctx.strokeRect(x, y, col.w, headerH);
    ctx.textAlign = col.align;
    const tx =
      col.align === 'center' ? x + col.w / 2 : col.align === 'right' ? x + col.w - 14 : x + 14;
    ctx.fillText(col.label, tx, y + 29);
    x += col.w;
  }
  y += headerH;

  // Draw rows (cap cleanly before signature block)
  const maxRows = Math.floor((H - pad - 190 - y) / rowH);
  const visibleItems = items.slice(0, Math.max(1, maxRows));

  ctx.font = `${rowH <= 28 ? 16 : 19}px "Plus Jakarta Sans", sans-serif`;
  visibleItems.forEach((item, idx) => {
    const values = [
      String(idx + 1),
      item.partNo,
      item.description.slice(0, 42),
      String(item.supplierQty),
      item.containerCode,
    ];
    let cx = pad;
    cols.forEach((col, cIdx) => {
      ctx.strokeRect(cx, y, col.w, rowH);
      ctx.fillStyle = '#000000';
      ctx.textAlign = col.align;
      const tx =
        col.align === 'center'
          ? cx + col.w / 2
          : col.align === 'right'
            ? cx + col.w - 14
            : cx + 14;
      ctx.fillText(values[cIdx], tx, y + rowH * 0.67);
      cx += col.w;
    });
    y += rowH;
  });

  if (items.length > visibleItems.length) {
    ctx.fillStyle = '#475569';
    ctx.font = 'italic 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `+ ${items.length - visibleItems.length} more rows (print A4 PDF for complete list)`,
      W / 2,
      y + 28
    );
    y += 42;
  }

  // Bottom Totals & Signature Box
  const totalQty = items.reduce((s, i) => s + i.supplierQty, 0);
  const uniqueParts = new Set(items.map((i) => i.partNo.toUpperCase())).size;

  const boxY = Math.max(y + 18, H - pad - 165);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(pad, boxY, innerW, 52);
  ctx.strokeRect(pad, boxY, innerW, 52);
  ctx.fillStyle = '#000000';
  ctx.font = 'bold 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Total Parts: ${uniqueParts} (${items.length} lines)`, pad + 22, boxY + 34);
  ctx.textAlign = 'right';
  ctx.fillText(`Total Qty: ${totalQty.toLocaleString('en-IN')} Nos`, pad + innerW - 22, boxY + 34);

  const sigY = boxY + 52;
  const sigW = innerW / 3;
  const sigLabels = ['Prepared By', 'Checked By', 'Driver / Receiver Sign'];
  sigLabels.forEach((lbl, i) => {
    const sx = pad + i * sigW;
    ctx.strokeRect(sx, sigY, sigW, 100);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(lbl, sx + 18, sigY + 30);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Signature & Date', sx + 18, sigY + 84);
  });

  return canvas.toDataURL('image/png');
}

/**
 * Shares the cropped A4 Packing Slip image + summary to WhatsApp via Web Share API.
 * On unsupported browsers/desktops, automatically downloads the image and opens wa.me with summary text.
 */
export async function sharePackingSlipToWhatsApp(
  photoDataUrl: string | null | undefined,
  info: SlipShareInfo
): Promise<'shared' | 'fallback' | 'cancelled'> {
  const safeSlip = (info.slipNo || 'DRAFT').replace(/[^a-zA-Z0-9_-]/g, '_');
  const imageDataUrl = photoDataUrl || renderSlipTableToA4DataUrl(info);
  const ext = imageDataUrl.startsWith('data:image/png') ? 'png' : 'jpg';
  const filename = `PackingSlip_${safeSlip}.${ext}`;
  const text = buildWhatsAppSummaryText(info);

  if (imageDataUrl && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = await dataUrlToFile(imageDataUrl, filename);
      const canShareFiles =
        typeof navigator.canShare === 'function'
          ? navigator.canShare({ files: [file] })
          : true;

      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: `Packing Slip ${info.slipNo || ''}`.trim(),
          text,
        });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to download + wa.me fallback
    }
  }

  // Fallback for desktop / browsers without direct file sharing
  if (imageDataUrl) {
    triggerDownload(imageDataUrl, filename);
  }
  openWhatsAppTextLink(text);
  return 'fallback';
}

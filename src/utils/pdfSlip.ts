import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { VerifiedItem } from '../types';

export interface PdfSlipHeader {
  supplierName: string;
  slipNo: string;
  vehicleNo: string;
  tripNo: string;
  date: string;
}

function sanitizeFileSegment(raw: string, fallback: string): string {
  const cleaned = (raw || '').trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

/**
 * Generates and immediately downloads a crisp, compact A4 Portrait (210 x 297 mm)
 * Packing Slip PDF supporting 20–50+ part numbers with repeating table headers,
 * summary totals, and Supplier Sign / QC Verified Sign boxes.
 */
export function downloadPackingSlipPdf(header: PdfSlipHeader, items: VerifiedItem[]): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth(); // 210mm
  const pageH = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 10;
  const contentW = pageW - marginX * 2; // 190mm

  // Title banner
  doc.setDrawColor(0, 0, 0);
  doc.setFillColor(15, 23, 42); // #0f172a
  doc.rect(marginX, 10, contentW, 13, 'F');
  doc.setFillColor(16, 185, 129); // #10b981 accent line
  doc.rect(marginX, 23, contentW, 1.4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('PACKING SLIP', pageW / 2, 18.2, { align: 'center' });

  doc.setTextColor(0, 0, 0);

  // Structured Header Info Grid
  const slipDate = header.date || new Date().toISOString().slice(0, 10);
  autoTable(doc, {
    startY: 26,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.2,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 32, fontStyle: 'bold', fillColor: [241, 245, 249] },
      1: { cellWidth: 73, fontStyle: 'bold' },
      2: { cellWidth: 30, fontStyle: 'bold', fillColor: [241, 245, 249] },
      3: { cellWidth: 55, fontStyle: 'bold' },
    },
    body: [
      ['Supplier Name', header.supplierName || '—', 'Packing Slip No', header.slipNo || '—'],
      ['Vehicle No', header.vehicleNo || '—', 'Trip No', header.tripNo || '—'],
      ['Date', slipDate, 'Total Entries', String(items.length)],
    ],
  });

  const headerEndY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 48;

  // Auto-populated Packing Slip Items Table (repeats header on every page)
  const totalQty = items.reduce((sum, it) => sum + it.supplierQty, 0);
  const tableRows = items.map((item, idx) => [
    String(idx + 1),
    item.partNo || '—',
    item.description || '—',
    String(item.supplierQty),
    `${item.containerType} (${item.containerCode})`,
  ]);

  if (tableRows.length === 0) {
    tableRows.push(['—', 'No items added', '—', '0', '—']);
  }

  autoTable(doc, {
    startY: headerEndY + 3,
    margin: { left: marginX, right: marginX, top: 12, bottom: 16 },
    showHead: 'everyPage',
    theme: 'grid',
    head: [['S.No', 'Part No', 'Description', 'Qty', 'Pallet / Bin']],
    body: tableRows,
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: { top: 2, right: 2.2, bottom: 2, left: 2.2 },
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [226, 232, 240],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'left',
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      1: { cellWidth: 34, fontStyle: 'bold' },
      2: { cellWidth: 84 },
      3: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
      4: { cellWidth: 40, halign: 'center' },
    },
    alternateRowStyles: {
      fillColor: [250, 250, 250],
    },
  });

  // Summary Totals + Signature Footer Block (keeps together on page)
  let footerY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120) + 4;
  const requiredFooterH = 38;
  if (footerY + requiredFooterH > pageH - 12) {
    doc.addPage();
    footerY = 14;
  }

  // Summary bar (Total Parts + Total Qty)
  autoTable(doc, {
    startY: footerY,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      fontStyle: 'bold',
      cellPadding: 2.5,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
      fillColor: [241, 245, 249],
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 95 },
      1: { cellWidth: 95, halign: 'right' },
    },
    body: [[`Total Parts: ${items.length}`, `Total Qty: ${totalQty.toLocaleString('en-IN')} Nos`]],
  });

  const signY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ??
      footerY + 8) + 4;
  const boxGap = 6;
  const boxW = (contentW - boxGap) / 2;
  const boxH = 22;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.28);

  // Supplier Signature Box
  doc.rect(marginX, signY, boxW, boxH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 0, 0);
  doc.text('Supplier Sign', marginX + 3, signY + 5);
  doc.setLineWidth(0.2);
  doc.line(marginX + 3, signY + 17, marginX + boxW - 3, signY + 17);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('Authorized Signature / Date', marginX + 3, signY + 20.5);

  // QC Verified Signature Box
  const qcX = marginX + boxW + boxGap;
  doc.setLineWidth(0.28);
  doc.rect(qcX, signY, boxW, boxH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('QC Verified Sign', qcX + 3, signY + 5);
  doc.setLineWidth(0.2);
  doc.line(qcX + 3, signY + 17, qcX + boxW - 3, signY + 17);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('Verified By / Date', qcX + 3, signY + 20.5);

  // Add page numbers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(80, 80, 80);
    doc.text('Supplier Weight Verification', marginX, pageH - 6);
    doc.text(`Page ${p} of ${totalPages}`, pageW - marginX, pageH - 6, { align: 'right' });
  }

  const safeSlip = sanitizeFileSegment(header.slipNo, 'DRAFT');
  const safeDate = sanitizeFileSegment(slipDate, new Date().toISOString().slice(0, 10));
  const filename = `PackingSlip_${safeSlip}_${safeDate}.pdf`;

  doc.save(filename);
  return filename;
}

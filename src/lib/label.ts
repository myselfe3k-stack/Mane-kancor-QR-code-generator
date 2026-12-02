import QRCode from 'qrcode';
import type { LabelData, LabelSize } from '../types';
import { LABEL_SIZES } from '../types';

export function qrDataUrl(payload: string, width = 600): Promise<string> {
  return QRCode.toDataURL(payload, { errorCorrectionLevel: 'M', margin: 1, width, color: { dark: '#000000', light: '#ffffff' } });
}

/** Renders the label (QR code only, centred) to a PNG at ~300 dpi and triggers a download. */
export async function downloadLabelPng(label: LabelData, size: LabelSize) {
  const { w, h } = LABEL_SIZES[size];
  const pxPerMm = 12; // ≈ 305 dpi
  const W = Math.round(w * pxPerMm);
  const H = Math.round(h * pxPerMm);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const pad = Math.round(Math.min(w, h) * 0.06 * pxPerMm);
  const qrSize = Math.min(W, H) - pad * 2;
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, label.payload, { errorCorrectionLevel: 'M', margin: 0, width: qrSize });
  ctx.drawImage(qrCanvas, Math.round((W - qrSize) / 2), Math.round((H - qrSize) / 2), qrSize, qrSize);

  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `label-${label.productName}-${label.description}-${label.year}.png`.replace(/\s+/g, '-');
  a.click();
}

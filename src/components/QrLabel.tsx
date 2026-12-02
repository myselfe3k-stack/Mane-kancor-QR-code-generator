import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LabelData, LabelSize, PrinterMedia } from '../types';
import { LABEL_SIZES } from '../types';
import { qrDataUrl } from '../lib/label';

/** Hook: QR image data URL for a payload. */
export function useQrDataUrl(payload: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!payload) {
      setUrl(null);
      return;
    }
    qrDataUrl(payload).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [payload]);
  return url;
}

interface LabelProps {
  label: LabelData;
  qrUrl: string | null;
  size: LabelSize;
}

/** A label at true physical size (mm): the QR code only, centred. Used on screen (scaled) and for printing. */
export function QrLabel({ label, qrUrl, size }: LabelProps) {
  const { w, h } = LABEL_SIZES[size];
  const pad = Math.min(w, h) * 0.04;
  const qr = Math.min(w, h) - pad * 2;
  const mm = (v: number) => `${v}mm`;
  return (
    <div className="qr-label flex items-center justify-center overflow-hidden bg-white" style={{ width: mm(w), height: mm(h), boxSizing: 'border-box' }}>
      <div className="qr-box" style={{ width: mm(qr), height: mm(qr) }}>
        {qrUrl && <img src={qrUrl} alt={`QR code for ${label.productName} / ${label.description}`} style={{ width: '100%', height: '100%', imageRendering: 'pixelated' }} />}
      </div>
    </div>
  );
}

/** On-screen preview, scaled up to be readable while keeping true proportions. */
export function LabelPreview({ label, qrUrl, size, maxPx = 340 }: LabelProps & { maxPx?: number }) {
  const { w, h } = LABEL_SIZES[size];
  const pxPerMm = 96 / 25.4;
  const scale = Math.min(2, maxPx / (w * pxPerMm));
  return (
    <div className="inline-block rounded-md shadow-[0_0_0_1px_rgba(15,23,42,0.15),0_4px_14px_rgba(15,23,42,0.08)]" style={{ width: w * pxPerMm * scale, height: h * pxPerMm * scale }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}>
        <QrLabel label={label} qrUrl={qrUrl} size={size} />
      </div>
    </div>
  );
}

export interface PrintJob {
  label: LabelData;
  copies: number;
  size: LabelSize;
  media: PrinterMedia;
}

/**
 * Renders the print job into a print-only root, opens the browser print dialog,
 * then calls onDone. Roll printers get one label per page at label size; A4 sheets
 * get labels tiled on the page.
 */
export function PrintRoot({ job, onDone }: { job: PrintJob | null; onDone: () => void }) {
  const qrUrl = useQrDataUrl(job?.label.payload);

  useEffect(() => {
    if (!job || !qrUrl) return;
    const { w, h } = LABEL_SIZES[job.size];
    const style = document.createElement('style');
    // A4 sheets keep a small margin for tiling; label rolls print edge to edge.
    style.textContent = job.media === 'a4' ? '@page { size: A4; margin: 8mm; }' : `@page { size: ${w}mm ${h}mm; margin: 0; }`;
    document.head.appendChild(style);
    const finish = () => onDone();
    // Let the images paint before opening the dialog.
    const t = setTimeout(() => {
      window.addEventListener('afterprint', finish, { once: true });
      window.print();
    }, 150);
    return () => {
      clearTimeout(t);
      window.removeEventListener('afterprint', finish);
      style.remove();
    };
  }, [job, qrUrl, onDone]);

  if (!job) return null;
  return createPortal(
    <div className={`print-root ${job.media === 'a4' ? 'print-a4' : 'print-roll'}`}>
      {Array.from({ length: job.copies }, (_, i) => (
        <QrLabel key={i} label={job.label} qrUrl={qrUrl} size={job.size} />
      ))}
    </div>,
    document.body,
  );
}

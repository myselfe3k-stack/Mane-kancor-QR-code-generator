import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Keyboard, ScanLine, Type, CheckCircle2, XCircle, AlertTriangle, RotateCcw, Search } from 'lucide-react';
import type { CodeView, ScanMethod, ScanResult, Scanner } from '../types';
import * as api from '../mock/api';
import { buildPayload } from '../lib/payload';
import { cx, formatDateTime } from '../lib/format';
import { useUi, errorMessage } from '../context/UiContext';
import { CameraScanner } from '../components/CameraScanner';
import { EmptyState, Field, Loading, PageHeader, Spinner, Tabs } from '../components/ui';

const isTouchDevice = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

interface RecentScan {
  id: number;
  at: string;
  result: ScanResult;
}

export default function ScanPage() {
  const { toast } = useUi();
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<ScanMethod>(() => (isTouchDevice() ? 'camera' : 'handheld'));
  const [scanners, setScanners] = useState<Scanner[]>([]);
  const [scannerId, setScannerId] = useState('');
  const [codes, setCodes] = useState<CodeView[]>([]);
  const [activeYear, setActiveYear] = useState(0);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<RecentScan[]>([]);
  const [resumeKey, setResumeKey] = useState(0);
  const last = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const nextId = useRef(1);

  useEffect(() => {
    Promise.all([api.listDevices(), api.listCodes()])
      .then(([devices, cs]) => {
        setScanners(devices.scanners);
        setScannerId(devices.settings.defaultScannerId);
        setActiveYear(devices.settings.activeYear);
        setCodes(cs);
      })
      .catch((e) => toast.error(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [toast]);

  const deviceName = (method: ScanMethod) => {
    if (method === 'manual') return 'Manual entry';
    if (method === 'camera') return scanners.find((s) => s.kind === 'camera')?.name ?? 'Device camera';
    return scanners.find((s) => s.id === scannerId)?.name ?? 'Handheld scanner';
  };

  const handle = useCallback(
    async (text: string, method: ScanMethod) => {
      const now = Date.now();
      // Ignore accidental double reads of the same label.
      if (method !== 'manual' && text === last.current.text && now - last.current.at < 1500) return;
      last.current = { text, at: now };
      setBusy(true);
      try {
        const r = await api.resolveScan(text, method, deviceName(method));
        setResult(r);
        setRecent((list) => [{ id: nextId.current++, at: new Date().toISOString(), result: r }, ...list].slice(0, 8));
        navigator.vibrate?.(r.ok ? 80 : [60, 40, 60]);
      } catch (e) {
        toast.error(errorMessage(e));
      } finally {
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scanners, scannerId, toast],
  );

  const scanAnother = () => {
    setResult(null);
    if (tab === 'camera') setResumeKey((k) => k + 1);
  };

  if (loading) return <Loading />;

  return (
    <div>
      <PageHeader title="Scan QR Code" info={`Scan a product label to check its details. Active code year: ${activeYear}.`} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="card p-4 sm:p-5">
          <Tabs<ScanMethod>
            value={tab}
            onChange={(t) => {
              setTab(t);
              setResult(null);
            }}
            tabs={[
              { value: 'handheld', label: 'Handheld scanner', icon: <ScanLine className="h-4 w-4" /> },
              { value: 'camera', label: 'Camera', icon: <Camera className="h-4 w-4" /> },
              { value: 'manual', label: 'Manual entry', icon: <Type className="h-4 w-4" /> },
            ]}
          />
          <div className="mt-5">
            {tab === 'camera' && <CameraScanner onDecoded={(t) => handle(t, 'camera')} resumeKey={resumeKey} />}
            {tab === 'handheld' && (
              <HandheldInput onScan={(t) => handle(t, 'handheld')} scanners={scanners.filter((s) => s.kind === 'handheld')} scannerId={scannerId} onScannerChange={setScannerId} paused={busy} />
            )}
            {tab === 'manual' && <ManualInput onSubmit={(t) => handle(t, 'manual')} codes={codes} activeYear={activeYear} busy={busy} />}
          </div>
        </div>

        <div className="space-y-5">
          {busy && !result ? (
            <div className="card">
              <Loading label="Looking up code…" />
            </div>
          ) : result ? (
            <ResultCard result={result} onScanAnother={scanAnother} />
          ) : (
            <div className="card">
              <EmptyState title="Waiting for a scan" message="The product details will appear here after you scan a label." icon={<ScanLine className="h-6 w-6" />} />
            </div>
          )}

          {recent.length > 0 && (
            <div className="card">
              <h2 className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900 sm:px-5">Scans this session</h2>
              <ul className="divide-y divide-slate-100">
                {recent.map((r) => (
                  <li key={r.id}>
                    <button className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 sm:px-5" onClick={() => setResult(r.result)}>
                      {r.result.ok ? (
                        r.result.isActiveYear ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                        ) : (
                          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-500" />
                        )
                      ) : (
                        <XCircle className="h-5 w-5 shrink-0 text-red-500" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">
                          {r.result.ok ? `${r.result.item.productName} / ${r.result.item.description}` : r.result.error}
                        </span>
                        <span className="block truncate font-mono text-xs text-slate-500">{r.result.ok ? r.result.code.finalCode : r.result.raw || '—'}</span>
                      </span>
                      <span className="shrink-0 text-xs text-slate-400">{new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * USB/Bluetooth 2D scanners in keyboard-wedge mode "type" the QR text and press Enter.
 * This keeps a focused input ready to capture that.
 */
function HandheldInput({
  onScan,
  scanners,
  scannerId,
  onScannerChange,
  paused,
}: {
  onScan: (t: string) => void;
  scanners: Scanner[];
  scannerId: string;
  onScannerChange: (id: string) => void;
  paused: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);
  const [keepFocus, setKeepFocus] = useState(() => !isTouchDevice());

  useEffect(() => {
    if (!isTouchDevice()) ref.current?.focus();
  }, []);

  // Re-focus after clicks elsewhere (buttons, the page), but never steal focus from another form field.
  useEffect(() => {
    if (!keepFocus) return;
    const t = setInterval(() => {
      const el = document.activeElement;
      const inField = el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;
      if (!inField && !document.querySelector('[role="dialog"]')) ref.current?.focus();
    }, 500);
    return () => clearInterval(t);
  }, [keepFocus]);

  return (
    <div>
      <div
        className={cx(
          'flex cursor-text flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors',
          focused ? 'border-emerald-400 bg-emerald-50' : 'border-slate-300 bg-slate-50',
        )}
        onClick={() => ref.current?.focus()}
      >
        <ScanLine className={cx('h-12 w-12', focused ? 'text-emerald-600' : 'text-slate-400')} />
        {focused ? (
          <p className="flex items-center gap-2 font-medium text-emerald-800">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </span>
            Ready — scan a label now
          </p>
        ) : (
          <p className="font-medium text-slate-600">Tap here to activate the scanner input</p>
        )}
        <input
          ref={ref}
          className="input input-lg max-w-md text-center font-mono"
          placeholder="Scanned text appears here"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              const t = value.trim();
              setValue('');
              if (t && !paused) onScan(t);
            }
          }}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label="Handheld scanner input"
        />
        <p className="max-w-md text-xs text-slate-500">The scanner types the QR code text and presses Enter. You can also type a code and press Enter.</p>
      </div>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        {scanners.length > 0 && (
          <div className="min-w-[220px] flex-1">
            <label className="label" htmlFor="scanner">
              Scanner
            </label>
            <select id="scanner" className="input" value={scannerId} onChange={(e) => onScannerChange(e.target.value)}>
              {scanners.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-600" checked={keepFocus} onChange={(e) => setKeepFocus(e.target.checked)} />
          Keep scanner input focused
        </label>
      </div>
    </div>
  );
}

function ManualInput({ onSubmit, codes, activeYear, busy }: { onSubmit: (t: string) => void; codes: CodeView[]; activeYear: number; busy: boolean }) {
  const [text, setText] = useState('');
  const current = codes.find((c) => c.year === activeYear && c.item.active);
  const old = codes.find((c) => c.year !== activeYear && c.item.active);
  const samples = [
    current && { label: `${activeYear} label`, text: buildPayload({ finalCode: current.finalCode, year: current.year, itemId: current.itemId, generatedAt: new Date().toISOString() }) },
    old && { label: `${old.year} label (old code)`, text: buildPayload({ finalCode: old.finalCode, year: old.year, itemId: old.itemId, generatedAt: `${old.year}-03-14T10:20:00.000Z` }) },
    current && { label: 'Final code only', text: current.finalCode },
    { label: 'Invalid code', text: 'https://example.com/not-a-product' },
  ].filter(Boolean) as { label: string; text: string }[];

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onSubmit(text.trim());
      }}
    >
      <label className="label" htmlFor="manual">
        Code text
      </label>
      <textarea
        id="manual"
        rows={3}
        className="input font-mono"
        placeholder="Paste the QR text (MK|…) or type a final code such as RSP-0142-Y26"
        value={text}
        onChange={(e) => setText(e.target.value)}
        spellCheck={false}
      />
      <button className="btn btn-primary btn-lg mt-3 w-full" disabled={!text.trim() || busy}>
        {busy ? <Spinner className="text-white" /> : <Search className="h-5 w-5" />}
        Look up code
      </button>
      <div className="mt-5 rounded-lg bg-slate-50 p-3">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Keyboard className="h-3.5 w-3.5" /> Demo: try a sample
        </p>
        <div className="flex flex-wrap gap-2">
          {samples.map((s) => (
            <button key={s.label} type="button" className="btn btn-secondary btn-sm" onClick={() => setText(s.text)}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </form>
  );
}

function ResultCard({ result, onScanAnother }: { result: ScanResult; onScanAnother: () => void }) {
  if (!result.ok) {
    return (
      <div className="card overflow-hidden border-red-200">
        <div className="flex items-center gap-3 bg-red-50 px-5 py-4">
          <XCircle className="h-7 w-7 shrink-0 text-red-600" />
          <div>
            <p className="font-semibold text-red-900">{result.error}</p>
            {result.hint && <p className="text-sm text-red-700">{result.hint}</p>}
          </div>
        </div>
        <div className="px-5 py-4">
          {result.raw && (
            <>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Scanned text</p>
              <p className="mt-1 break-all font-mono text-sm text-slate-700">{result.raw}</p>
            </>
          )}
          <button className="btn btn-primary btn-lg mt-4 w-full" onClick={onScanAnother}>
            <RotateCcw className="h-5 w-5" /> Scan another
          </button>
        </div>
      </div>
    );
  }

  const { item, code, isActiveYear, currentCode, activeYear, generatedAt } = result;
  return (
    <div className={cx('card overflow-hidden', isActiveYear ? 'border-emerald-200' : 'border-amber-300')}>
      <div className={cx('flex items-center gap-3 px-5 py-4', isActiveYear ? 'bg-emerald-50' : 'bg-amber-50')}>
        {isActiveYear ? <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-600" /> : <AlertTriangle className="h-7 w-7 shrink-0 text-amber-600" />}
        <div className="min-w-0">
          <p className={cx('text-xs font-semibold uppercase tracking-wide', isActiveYear ? 'text-emerald-700' : 'text-amber-700')}>Code recognised</p>
          <p className="truncate text-lg font-semibold text-slate-900">
            {item.productName} <span className="font-normal text-slate-500">/ {item.description}</span>
          </p>
        </div>
      </div>
      <div className="px-5 py-4">
        {isActiveYear ? (
          <span className="badge bg-emerald-100 px-3 py-1 text-sm text-emerald-800">Current {activeYear} code</span>
        ) : (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900">
            <p className="font-semibold">
              {code.year} code –{' '}
              {currentCode ? (
                <>
                  current code is <span className="font-mono">{currentCode.finalCode}</span>
                </>
              ) : (
                <>no {activeYear} code exists for this item</>
              )}
            </p>
            <p className="mt-0.5 text-sm text-amber-800">This label was made with a previous year’s code set.</p>
          </div>
        )}
        <dl className="mt-4 grid grid-cols-2 gap-4">
          <Field label="Product name" value={item.productName} />
          <Field label="Category" value={item.category} />
          <Field label="Description" value={item.description} />
          <Field label="Year the code belongs to" value={`${code.year} (${code.yearCode})`} />
          <div className="col-span-2">
            <Field label="Final code" value={code.finalCode} mono large />
          </div>
          <Field label="Date generated" value={generatedAt ? formatDateTime(generatedAt) : 'Not in code (final code entered)'} />
          <Field label="Item ID" value={item.id} mono />
        </dl>
        <button className="btn btn-primary btn-lg mt-5 w-full" onClick={onScanAnother}>
          <RotateCcw className="h-5 w-5" /> Scan another
        </button>
      </div>
    </div>
  );
}

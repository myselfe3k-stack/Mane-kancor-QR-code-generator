import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QrCode, Printer as PrinterIcon, Download, Search, Minus, Plus, X, AlertTriangle } from 'lucide-react';
import type { CodeView, ItemView, LabelData, MasterEntity, Printer } from '../types';
import { LABEL_SIZES } from '../types';
import * as api from '../mock/api';
import { buildPayload } from '../lib/payload';
import { maskCode } from '../lib/codes';
import { downloadLabelPng } from '../lib/label';
import { cx, norm } from '../lib/format';
import { useUi, errorMessage } from '../context/UiContext';
import { LabelPreview, PrintRoot, useQrDataUrl, type PrintJob } from '../components/QrLabel';
import { EmptyState, Field, Loading, PageHeader, Spinner } from '../components/ui';

const MAX_RESULTS = 8;

export default function GeneratePage() {
  const { toast } = useUi();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ItemView[]>([]);
  const [categories, setCategories] = useState<MasterEntity[]>([]);
  const [descriptions, setDescriptions] = useState<MasterEntity[]>([]);
  const [codes, setCodes] = useState<CodeView[]>([]);
  const [activeYear, setActiveYear] = useState(0);
  const [printers, setPrinters] = useState<Printer[]>([]);
  const [printerId, setPrinterId] = useState('');

  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [descFilter, setDescFilter] = useState('');
  const [resultsOpen, setResultsOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [year, setYear] = useState(0);

  const [label, setLabel] = useState<LabelData | null>(null);
  const qrUrl = useQrDataUrl(label?.payload);
  const [copies, setCopies] = useState(1);
  const [job, setJob] = useState<PrintJob | null>(null);
  const [busy, setBusy] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([api.getMasterData(), api.listCodes(), api.getSettings(), api.listDevices()])
      .then(([md, cs, settings, devices]) => {
        setItems(md.items);
        setCategories(md.categories.filter((c) => c.active));
        setDescriptions(md.descriptions.filter((d) => d.active));
        setCodes(cs);
        setActiveYear(settings.activeYear);
        setYear(settings.activeYear);
        setPrinters(devices.printers);
        setPrinterId(devices.settings.defaultPrinterId);
      })
      .catch((e) => toast.error(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [toast]);

  const years = useMemo(() => Array.from(new Set(codes.map((c) => c.year))).sort((a, b) => b - a), [codes]);
  const codeFor = useCallback((itemId: string, y: number) => codes.find((c) => c.itemId === itemId && c.year === y), [codes]);

  // Items matching the typed product name. The category and description dropdowns only offer
  // values that exist for these items, so the filters can never combine into a dead end.
  const pool = useMemo(() => {
    const q = norm(query);
    return items.filter((i) => i.active && (!q || norm(i.productName).includes(q)));
  }, [items, query]);
  const catOptions = categories.filter((c) => pool.some((i) => i.categoryId === c.id && (!descFilter || i.descriptionId === descFilter)));
  const descOptions = descriptions.filter((d) => pool.some((i) => i.descriptionId === d.id && (!catFilter || i.categoryId === catFilter)));
  const results = pool.filter((i) => (!catFilter || i.categoryId === catFilter) && (!descFilter || i.descriptionId === descFilter));

  // When the typed name changes, drop a filter value that no longer applies.
  useEffect(() => {
    if (catFilter && !pool.some((i) => i.categoryId === catFilter)) setCatFilter('');
    if (descFilter && !pool.some((i) => i.descriptionId === descFilter && (!catFilter || i.categoryId === catFilter))) setDescFilter('');
  }, [pool, catFilter, descFilter]);

  const selected = items.find((i) => i.id === selectedId) ?? null;
  const code = selected ? codeFor(selected.id, year) : undefined;
  const printer = printers.find((p) => p.id === printerId) ?? printers[0];
  const size = printer?.labelSize ?? '75x50';
  const showResults = (!selected || resultsOpen) && results.length > 0;

  const select = (item: ItemView) => {
    setSelectedId(item.id);
    setResultsOpen(false);
    setQuery(item.productName);
    setCatFilter(item.categoryId);
    setDescFilter(item.descriptionId);
    setLabel(null);
  };

  const clearSelection = () => {
    setSelectedId(null);
    setQuery('');
    setCatFilter('');
    setDescFilter('');
    setLabel(null);
    searchRef.current?.focus();
  };

  const onFilterChange = (setter: (v: string) => void, value: string) => {
    setter(value);
    setSelectedId(null);
    setLabel(null);
    setResultsOpen(true);
    setHighlight(0);
  };

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setResultsOpen(true);
      setHighlight((h) => Math.min(h + 1, Math.min(results.length, MAX_RESULTS) - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === 'Enter' && showResults && results[highlight]) {
      e.preventDefault();
      select(results[highlight]);
    } else if (e.key === 'Escape') {
      setResultsOpen(false);
    }
  };

  const generate = async () => {
    if (!selected || !code) return;
    setBusy(true);
    try {
      const generatedAt = new Date().toISOString();
      const l: LabelData = {
        payload: buildPayload({ finalCode: code.finalCode, year: code.year, itemId: selected.id, generatedAt }),
        itemId: selected.id,
        productName: selected.productName,
        category: selected.category,
        description: selected.description,
        initialCode: code.initialCode,
        finalCode: code.finalCode,
        year: code.year,
        yearCode: code.yearCode,
        generatedAt,
      };
      await api.recordGeneration(l);
      setLabel(l);
      toast.success(`QR code generated for ${selected.productName} / ${selected.description}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const clampCopies = (n: number) => Math.max(1, Math.min(100, Math.round(n) || 1));

  const print = async () => {
    if (!label) return;
    if (!printer) return toast.error('No printer is configured. Ask an administrator to add one.');
    const n = clampCopies(copies);
    setCopies(n);
    try {
      await api.recordPrint(label, n, printer.name);
      setJob({ label, copies: n, size: printer.labelSize, media: printer.media });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const downloadPng = async () => {
    if (!label) return;
    try {
      await downloadLabelPng(label, size);
      await api.recordDownload(label);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const onPrintDone = useCallback(() => setJob(null), []);

  if (loading) return <Loading />;

  return (
    <div>
      <PageHeader title="Generate QR Code" info="Search for a product, then generate and print its QR code." />
      <p className="-mt-2 mb-5 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="note">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          <strong>Test data only.</strong> The products and codes shown here are sample data for this demo and must not be used on real labels.
        </span>
      </p>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Left: search and item details */}
        <div className="space-y-5">
          <div className="card p-4 sm:p-5">
            <label className="label" htmlFor="product-search">
              Product name
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                id="product-search"
                ref={searchRef}
                className="input input-lg pl-10 pr-10"
                placeholder="Type a product name, e.g. Rosemary"
                value={query}
                autoComplete="off"
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedId(null);
                  setLabel(null);
                  setResultsOpen(true);
                  setHighlight(0);
                }}
                onFocus={() => selected && setResultsOpen(true)}
                onKeyDown={onSearchKey}
                role="combobox"
                aria-expanded={showResults}
                aria-controls="product-results"
              />
              {(query || catFilter || descFilter) && (
                <button className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-slate-400 hover:bg-slate-100" onClick={clearSelection} aria-label="Clear search">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label className="label text-xs" htmlFor="cat-filter">
                  Category
                </label>
                <select id="cat-filter" className="input" value={catFilter} onChange={(e) => onFilterChange(setCatFilter, e.target.value)}>
                  <option value="">All categories</option>
                  {catOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label text-xs" htmlFor="desc-filter">
                  Description
                </label>
                <select id="desc-filter" className="input" value={descFilter} onChange={(e) => onFilterChange(setDescFilter, e.target.value)}>
                  <option value="">All descriptions</option>
                  {descOptions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {showResults && (
              <div id="product-results" role="listbox" className="mt-3 overflow-hidden rounded-lg border border-slate-200">
                <ul className="divide-y divide-slate-100">
                  {results.slice(0, MAX_RESULTS).map((i, idx) => {
                    const c = codeFor(i.id, year);
                    return (
                      <li key={i.id}>
                        <button
                          role="option"
                          aria-selected={i.id === selectedId}
                          onMouseEnter={() => setHighlight(idx)}
                          onClick={() => select(i)}
                          className={cx('flex w-full items-center justify-between gap-3 px-4 py-3 text-left', idx === highlight ? 'bg-brand-50' : 'hover:bg-slate-50')}
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-slate-900">
                              {i.productName} <span className="font-normal text-slate-500">/ {i.description}</span>
                            </span>
                            <span className="block truncate text-xs text-slate-500">{i.category}</span>
                          </span>
                          {c ? (
                            <span className="shrink-0 font-mono text-xs text-slate-500">{maskCode(c.finalCode)}</span>
                          ) : (
                            <span className="badge shrink-0 bg-amber-50 text-amber-700">No {year} code</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {results.length > MAX_RESULTS && (
                  <p className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-xs text-slate-500">
                    {results.length - MAX_RESULTS} more — keep typing or use the filters to narrow down.
                  </p>
                )}
              </div>
            )}
          </div>

          {selected && (
            <div className="card p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold text-slate-900">Selected item</h2>
                <div className="flex items-center gap-2">
                  <label htmlFor="year" className="text-sm text-slate-600">
                    Code year
                  </label>
                  <select
                    id="year"
                    className="input w-auto"
                    value={year}
                    onChange={(e) => {
                      setYear(Number(e.target.value));
                      setLabel(null);
                    }}
                  >
                    {years.map((y) => (
                      <option key={y} value={y}>
                        {y}
                        {y === activeYear ? ' (active)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Field label="Product category" value={selected.category} />
                <Field label="Product name" value={selected.productName} />
                <Field label="Description" value={selected.description} />
                <Field label="Initial code" value={maskCode(code?.initialCode ?? selected.initialCode)} mono />
                <Field label="Final code" value={code ? maskCode(code.finalCode) : '—'} mono />
                <Field label="Year" value={code ? `${year} (${code.yearCode})` : year} />
              </dl>
              {!code && (
                <p className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> This item has no code for {year}. An administrator can add it from Admin → Master Data.
                </p>
              )}
              {code && year !== activeYear && (
                <p className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> You are generating a {year} code. The active code year is {activeYear}.
                </p>
              )}
              <button className="btn btn-primary btn-lg mt-5 w-full" disabled={!code || busy} onClick={generate}>
                {busy ? <Spinner className="text-white" /> : <QrCode className="h-5 w-5" />}
                Generate QR
              </button>
            </div>
          )}
        </div>

        {/* Right: QR preview and print */}
        <div className="card self-start p-4 sm:p-5">
          <h2 className="mb-4 font-semibold text-slate-900">QR code</h2>
          {!label ? (
            <EmptyState title="No QR code yet" message="Select a product and press Generate QR to see the QR code here." icon={<QrCode className="h-6 w-6" />} />
          ) : (
            <>
              <div className="flex justify-center overflow-hidden rounded-lg bg-slate-100 p-4 sm:p-6">
                <LabelPreview label={label} qrUrl={qrUrl} size={size} />
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="printer">
                    Printer
                  </label>
                  <select id="printer" className="input input-lg" value={printer?.id ?? ''} onChange={(e) => setPrinterId(e.target.value)}>
                    {printers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {printer && (
                    <p className="mt-1 text-xs text-slate-500">
                      {LABEL_SIZES[printer.labelSize].label} · {printer.media === 'a4' ? 'tiled on A4 sheets' : 'one label per page'}
                    </p>
                  )}
                </div>
                <div>
                  <label className="label" htmlFor="copies">
                    Copies (1–100)
                  </label>
                  <div className="flex">
                    <button className="btn btn-secondary btn-lg rounded-r-none px-4" onClick={() => setCopies((c) => clampCopies(c - 1))} aria-label="Fewer copies">
                      <Minus className="h-4 w-4" />
                    </button>
                    <input
                      id="copies"
                      type="number"
                      min={1}
                      max={100}
                      inputMode="numeric"
                      className="input input-lg rounded-none text-center"
                      value={copies}
                      onChange={(e) => setCopies(Number(e.target.value))}
                      onBlur={() => setCopies((c) => clampCopies(c))}
                    />
                    <button className="btn btn-secondary btn-lg rounded-l-none px-4" onClick={() => setCopies((c) => clampCopies(c + 1))} aria-label="More copies">
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button className="btn btn-primary btn-lg" onClick={print}>
                  <PrinterIcon className="h-5 w-5" /> Print {clampCopies(copies)} label{clampCopies(copies) === 1 ? '' : 's'}
                </button>
                <button className="btn btn-secondary btn-lg" onClick={downloadPng}>
                  <Download className="h-5 w-5" /> Download PNG
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <PrintRoot job={job} onDone={onPrintDone} />
    </div>
  );
}

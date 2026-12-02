import { useEffect, useRef, useState } from 'react';
import { Download, FileSpreadsheet, UploadCloud, Wand2, Save, X, CheckCircle2, AlertCircle, Sparkles } from 'lucide-react';
import type { ItemView, UploadRow } from '../types';
import * as api from '../mock/api';
import type { UploadSummary } from '../mock/api';
import { downloadSampleFile, downloadTemplate, parseUploadFile } from '../lib/excel';
import { useUi, errorMessage } from '../context/UiContext';
import { Modal } from './Modal';
import { Spinner, Tabs } from './ui';
import { cx } from '../lib/format';

type Filter = 'all' | 'errors' | 'missing' | 'generated';

const STATUS_LABEL: Record<NonNullable<UploadRow['status']>, { text: string; cls: string }> = {
  'new-item': { text: 'New item', cls: 'bg-blue-50 text-blue-700' },
  'new-code': { text: 'New code', cls: 'bg-brand-50 text-brand-700' },
  update: { text: 'Update', cls: 'bg-violet-50 text-violet-700' },
  unchanged: { text: 'No change', cls: 'bg-slate-100 text-slate-500' },
};

/**
 * Bulk add / update items and their codes from an Excel file:
 * download template → upload → preview → (generate missing final codes) → save.
 */
export function BulkUpload({ onSaved, showSample = true }: { onSaved?: (s: UploadSummary) => void; showSample?: boolean }) {
  const { toast, confirm } = useUi();
  const [items, setItems] = useState<ItemView[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [activeYear, setActiveYear] = useState(new Date().getFullYear());
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<UploadRow[] | null>(null);
  const [parseError, setParseError] = useState('');
  const [working, setWorking] = useState<'' | 'parsing' | 'generating' | 'saving'>('');
  const [askOpen, setAskOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [summary, setSummary] = useState<UploadSummary | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([api.getMasterData(), api.getYears(), api.getSettings()]).then(([md, ys, s]) => {
      setItems(md.items.filter((i) => i.active));
      setYears(ys);
      setActiveYear(s.activeYear);
    });
  }, [summary]);

  const nextYear = (years[0] ?? new Date().getFullYear()) + 1;
  const isMissing = (r: UploadRow) => !r.finalCode && r.errors.length === 0;
  const counts = rows && {
    total: rows.length,
    errors: rows.filter((r) => r.errors.length).length,
    missing: rows.filter(isMissing).length,
    generated: rows.filter((r) => r.generated).length,
    ready: rows.filter((r) => !r.errors.length && r.finalCode).length,
    updates: rows.filter((r) => !r.errors.length && r.finalCode && r.status === 'update').length,
    newItems: rows.filter((r) => !r.errors.length && r.status === 'new-item').length,
    years: Array.from(new Set(rows.map((r) => r.year).filter((y): y is number => y !== null))).sort(),
  };

  const reset = () => {
    setRows(null);
    setFileName('');
    setParseError('');
    setFilter('all');
    if (fileInput.current) fileInput.current.value = '';
  };

  const handleFile = async (file: File) => {
    setSummary(null);
    setParseError('');
    setRows(null);
    setFileName(file.name);
    setWorking('parsing');
    try {
      const parsed = await parseUploadFile(file, activeYear);
      const previewed = await api.previewUpload(parsed);
      setRows(previewed);
      setFilter('all');
      if (previewed.some(isMissing)) setAskOpen(true);
    } catch (e) {
      setParseError(errorMessage(e));
    } finally {
      setWorking('');
    }
  };

  const generateMissing = async () => {
    if (!rows) return;
    setAskOpen(false);
    setWorking('generating');
    try {
      const n = rows.filter(isMissing).length;
      setRows(await api.generateMissingFinalCodes(rows));
      setFilter('generated');
      toast.success(`Generated ${n} final code${n === 1 ? '' : 's'}. Review the highlighted rows, then save.`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setWorking('');
    }
  };

  const save = async () => {
    if (!rows || !counts) return;
    const skipped = counts.total - counts.ready;
    const notes: string[] = [];
    if (counts.newItems) notes.push(`${counts.newItems} new item${counts.newItems === 1 ? '' : 's'} will be added to master data.`);
    if (counts.updates) notes.push(`${counts.updates} existing code${counts.updates === 1 ? '' : 's'} will be updated.`);
    if (skipped) notes.push(`${skipped} row${skipped === 1 ? '' : 's'} with errors or no final code will be skipped.`);
    const ok = await confirm({
      title: `Save ${counts.ready} item${counts.ready === 1 ? '' : 's'} for ${counts.years.join(', ')}?`,
      message: (
        <div className="space-y-2">
          <p>Items are added or updated, with their codes for {counts.years.length === 1 ? 'this year' : 'these years'}. Other years are not changed.</p>
          {notes.map((n) => (
            <p key={n} className="font-medium text-slate-700">
              {n}
            </p>
          ))}
        </div>
      ),
      confirmLabel: 'Save',
    });
    if (!ok) return;
    setWorking('saving');
    try {
      const s = await api.saveCodeUpload(rows, fileName);
      setSummary(s);
      reset();
      toast.success(`Saved ${s.saved} items for ${s.years.join(', ')}`);
      onSaved?.(s);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setWorking('');
    }
  };

  const visible = (rows ?? []).filter((r) =>
    filter === 'errors' ? r.errors.length > 0 : filter === 'missing' ? isMissing(r) : filter === 'generated' ? r.generated : true,
  );

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold text-slate-900">1. Download the template</h3>
          <p className="mt-1 text-sm text-slate-500">
            For each item fill in the <strong>Product Category</strong>, <strong>Product Name</strong> and <strong>Description</strong>, each with its own initial code
            (e.g. Spice Extracts SPE, Rosemary REY, Liquid LIQ). Final Code and Year are optional — a blank final code is generated from the year’s code key, and a
            blank year means {activeYear}.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={downloadTemplate}>
              <Download className="h-4 w-4" /> Download template
            </button>
            {showSample && (
              <button
                className="btn btn-secondary"
                disabled={!items.length}
                onClick={() =>
                  downloadSampleFile(
                    items.map((i) => ({ category: i.category, categoryCode: i.categoryCode, productName: i.productName, productNameCode: i.productNameCode, description: i.description, descriptionCode: i.descriptionCode })),
                    nextYear,
                  )
                }
              >
                <FileSpreadsheet className="h-4 w-4" /> Sample file for {nextYear}
              </button>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold text-slate-900">2. Upload the filled file</h3>
          <div
            className={cx(
              'mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors',
              dragOver ? 'border-brand-400 bg-brand-50' : 'border-slate-300 hover:border-brand-300 hover:bg-slate-50',
            )}
            onClick={() => fileInput.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files[0];
              if (f) handleFile(f);
            }}
          >
            {working === 'parsing' ? <Spinner className="h-8 w-8" /> : <UploadCloud className="h-8 w-8 text-brand-500" />}
            <p className="mt-2 text-sm font-medium text-slate-700">{working === 'parsing' ? `Reading ${fileName}…` : 'Drop an Excel file here or click to choose'}</p>
            <p className="text-xs text-slate-500">.xlsx, .xls or .csv</p>
            <input
              ref={fileInput}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
              }}
            />
          </div>
          {parseError && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {parseError}
            </p>
          )}
        </div>
      </div>

      {summary && (
        <div className="mt-5 flex flex-wrap items-center gap-4 rounded-xl border border-brand-200 bg-brand-50 p-5">
          <CheckCircle2 className="h-8 w-8 text-brand-600" />
          <div className="flex-1">
            <p className="font-semibold text-brand-900">
              Saved {summary.saved} items for {summary.years.join(', ')}
            </p>
            <p className="text-sm text-brand-800">
              {summary.itemsCreated} new items · {summary.codesCreated} new codes · {summary.codesUpdated} updated · {summary.skipped} skipped
            </p>
          </div>
        </div>
      )}

      {rows && counts && (
        <div className="mt-5 rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-slate-900">3. Review and save</h3>
              <p className="truncate text-sm text-slate-500">
                {fileName} · {counts.total} rows · year {counts.years.join(', ') || '—'}
              </p>
            </div>
            <button className="btn btn-secondary" onClick={reset} disabled={!!working}>
              <X className="h-4 w-4" /> Discard
            </button>
            {counts.missing > 0 && (
              <button className="btn btn-secondary" onClick={() => setAskOpen(true)} disabled={!!working}>
                <Wand2 className="h-4 w-4" /> Generate {counts.missing} missing
              </button>
            )}
            <button className="btn btn-primary" onClick={save} disabled={!!working || counts.ready === 0}>
              {working === 'saving' ? <Spinner className="text-white" /> : <Save className="h-4 w-4" />}
              Save {counts.ready} items
            </button>
          </div>

          <div className="flex flex-wrap gap-2 px-4 pt-4 text-xs">
            <span className="badge bg-brand-50 text-brand-700">{counts.ready} ready</span>
            {counts.newItems > 0 && <span className="badge bg-blue-50 text-blue-700">{counts.newItems} new items</span>}
            {counts.errors > 0 && <span className="badge bg-red-50 text-red-700">{counts.errors} with errors</span>}
            {counts.missing > 0 && <span className="badge bg-amber-50 text-amber-700">{counts.missing} missing final code</span>}
            {counts.generated > 0 && <span className="badge bg-amber-100 text-amber-800">{counts.generated} generated</span>}
          </div>

          <div className="p-4">
            <Tabs<Filter>
              value={filter}
              onChange={setFilter}
              tabs={[
                { value: 'all', label: `All (${counts.total})` },
                { value: 'errors', label: `Errors (${counts.errors})` },
                { value: 'missing', label: `Missing (${counts.missing})` },
                { value: 'generated', label: `Generated (${counts.generated})` },
              ]}
            />
          </div>

          {working === 'generating' ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <Spinner /> Generating final codes…
            </div>
          ) : visible.length === 0 ? (
            <p className="px-4 pb-8 pt-4 text-center text-sm text-slate-500">No rows in this view.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Status</th>
                    <th>Category</th>
                    <th>Product name</th>
                    <th>Description</th>
                    <th>Initial code</th>
                    <th>Final code</th>
                    <th>Year</th>
                    <th>Issues</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.rowNo} className={cx(r.errors.length > 0 && 'bg-red-50/60', r.generated && 'bg-amber-50')}>
                      <td className="text-xs text-slate-500">{r.rowNo}</td>
                      <td>{r.status && !r.errors.length ? <span className={cx('badge', STATUS_LABEL[r.status].cls)}>{STATUS_LABEL[r.status].text}</span> : '—'}</td>
                      <td className="whitespace-nowrap">
                        {r.category || '—'} <span className="font-mono text-xs text-slate-500">{r.categoryCode}</span>
                      </td>
                      <td className="whitespace-nowrap font-medium text-slate-900">
                        {r.productName || '—'} <span className="font-mono text-xs font-normal text-slate-500">{r.productNameCode}</span>
                      </td>
                      <td className="whitespace-nowrap">
                        {r.description || '—'} <span className="font-mono text-xs text-slate-500">{r.descriptionCode}</span>
                      </td>
                      <td className="whitespace-nowrap font-mono">{r.initialCode || '—'}</td>
                      <td className="whitespace-nowrap">
                        {r.finalCode ? (
                          <span className={cx('font-mono', r.generated && 'rounded bg-amber-200/70 px-1.5 py-0.5 font-semibold text-amber-950')}>{r.finalCode}</span>
                        ) : (
                          <span className="italic text-amber-700">to be generated</span>
                        )}
                        {r.generated && (
                          <span className="badge ml-2 bg-amber-100 text-amber-800">
                            <Sparkles className="h-3 w-3" /> Generated
                          </span>
                        )}
                        {r.status === 'update' && r.existingFinalCode && (
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            was <span className="font-mono">{r.existingFinalCode}</span>
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        {r.year ?? '—'} {r.yearCode && <span className="font-mono text-xs text-slate-500">({r.yearCode})</span>}
                      </td>
                      <td className="min-w-[180px] text-xs text-red-700">{r.errors.join('; ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        open={askOpen}
        title="Generate missing final codes?"
        onClose={() => setAskOpen(false)}
        size="sm"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setAskOpen(false)}>
              No
            </button>
            <button className="btn btn-primary" onClick={generateMissing}>
              <Wand2 className="h-4 w-4" /> Yes, generate
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          Final codes were not provided for <strong>{counts?.missing ?? 0} items</strong>. Do you want the system to generate them?
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Each letter of the initial codes is converted to its number from that year’s code key (e.g. REY → 111221), and the year code is added. Generated codes are highlighted for review before saving. If you choose No, those rows are skipped when you save.
        </p>
      </Modal>
    </div>
  );
}

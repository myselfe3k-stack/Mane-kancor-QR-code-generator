import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Save, Undo2, AlertTriangle, ArrowRight } from 'lucide-react';
import type { CodeKey } from '../../types';
import * as api from '../../mock/api';
import { useUi, errorMessage } from '../../context/UiContext';
import { Modal } from '../../components/Modal';
import { Loading, PageHeader, Spinner } from '../../components/ui';
import { LETTERS, encodeSegment, validateCodeKey, yearCodeFor } from '../../lib/codes';
import { cx } from '../../lib/format';

export default function CodeKeyPage() {
  const { toast, confirm } = useUi();
  const [keys, setKeys] = useState<{ year: number; key: CodeKey }[] | null>(null);
  const [codeYears, setCodeYears] = useState<number[]>([]);
  const [activeYear, setActiveYear] = useState(0);
  const [year, setYear] = useState(0);
  const [draft, setDraft] = useState<CodeKey>({});
  const [saving, setSaving] = useState(false);
  const [sample, setSample] = useState('REY');
  const [newOpen, setNewOpen] = useState(false);
  const [newYear, setNewYear] = useState('');
  const [newFrom, setNewFrom] = useState<string>('random');

  const load = useCallback(
    async (selectYear?: number) => {
      try {
        const [ks, ys, s] = await Promise.all([api.listCodeKeys(), api.getYears(), api.getSettings()]);
        setKeys(ks);
        setCodeYears(ys);
        setActiveYear(s.activeYear);
        const y = selectYear ?? (ks.find((k) => k.year === s.activeYear) ?? ks[0])?.year ?? 0;
        setYear(y);
        setDraft({ ...(ks.find((k) => k.year === y)?.key ?? {}) });
      } catch (e) {
        toast.error(errorMessage(e));
      }
    },
    [toast],
  );
  useEffect(() => {
    load();
  }, [load]);

  const saved = keys?.find((k) => k.year === year)?.key ?? {};
  const dirty = LETTERS.some((l) => (draft[l] ?? '') !== (saved[l] ?? ''));
  const error = useMemo(() => validateCodeKey(draft), [draft]);
  const duplicates = useMemo(() => {
    const count = new Map<string, number>();
    LETTERS.forEach((l) => draft[l] && count.set(draft[l], (count.get(draft[l]) ?? 0) + 1));
    return new Set([...count].filter(([, n]) => n > 1).map(([v]) => v));
  }, [draft]);

  const preview = useMemo(() => {
    const s = sample.trim().toUpperCase();
    if (!s) return '';
    try {
      return encodeSegment(s.replace(/[^A-Z]/g, ''), draft);
    } catch (e) {
      return errorMessage(e);
    }
  }, [sample, draft]);

  const switchYear = async (y: number) => {
    if (dirty && !(await confirm({ title: 'Discard unsaved changes?', message: `Your changes to the ${year} key have not been saved.`, confirmLabel: 'Discard', danger: true }))) return;
    setYear(y);
    setDraft({ ...(keys?.find((k) => k.year === y)?.key ?? {}) });
  };

  const save = async () => {
    if (codeYears.includes(year)) {
      const ok = await confirm({
        title: `Save the ${year} code key?`,
        message: `${year} already has final codes. They are not changed automatically — upload the items again (leaving final codes blank) to regenerate them with the new key.`,
        confirmLabel: 'Save key',
      });
      if (!ok) return;
    }
    setSaving(true);
    try {
      await api.saveCodeKey(year, draft);
      toast.success(`${year} code key saved`);
      await load(year);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const createKey = async () => {
    const y = Number(newYear);
    try {
      await api.createCodeKey(y, newFrom === 'random' ? 'random' : Number(newFrom));
      toast.success(`Code key for ${y} created`);
      setNewOpen(false);
      await load(y);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (!keys) return <Loading />;

  return (
    <div>
      <PageHeader
        title="Code Key"
        info={
          <>
            Each year has a code key that gives every letter a two-digit number. Final codes are made by converting each letter of the item’s initial codes —
            e.g. with R = 11, E = 12, Y = 21, Rosemary’s code REY becomes 111221 — and adding the year code. Using a different key each year gives each year its own
            set of final codes.
          </>
        }
        actions={
          <button
            className="btn btn-primary"
            onClick={() => {
              setNewYear(String((keys[0]?.year ?? new Date().getFullYear()) + 1));
              setNewFrom('random');
              setNewOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> New year key
          </button>
        }
      />

      <div className="card">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <label className="text-sm text-slate-600" htmlFor="key-year">
            Year
          </label>
          <select id="key-year" className="input w-auto" value={year} onChange={(e) => switchYear(Number(e.target.value))}>
            {keys.map((k) => (
              <option key={k.year} value={k.year}>
                {k.year} ({yearCodeFor(k.year)}){k.year === activeYear ? ' — active' : ''}
              </option>
            ))}
          </select>
          {codeYears.includes(year) ? (
            <span className="badge bg-brand-50 text-brand-700">Used by {year} final codes</span>
          ) : (
            <span className="badge bg-slate-100 text-slate-600">No {year} codes yet</span>
          )}
          <div className="ml-auto flex gap-2">
            <button className="btn btn-secondary" disabled={!dirty || saving} onClick={() => setDraft({ ...saved })}>
              <Undo2 className="h-4 w-4" /> Discard changes
            </button>
            <button className="btn btn-primary" disabled={!dirty || !!error || saving} onClick={save}>
              {saving ? <Spinner className="text-white" /> : <Save className="h-4 w-4" />} Save key
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 p-4 sm:grid-cols-7 md:grid-cols-9 xl:grid-cols-[repeat(13,minmax(0,1fr))]">
          {LETTERS.map((l) => {
            const v = draft[l] ?? '';
            const bad = !/^[1-9]\d$/.test(v) || duplicates.has(v);
            return (
              <label key={l} className={cx('flex flex-col items-center rounded-lg border p-2', bad ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-slate-50')}>
                <span className="text-lg font-bold text-slate-800">{l}</span>
                <input
                  className="input mt-1 px-1 text-center font-mono"
                  inputMode="numeric"
                  maxLength={2}
                  value={v}
                  onChange={(e) => setDraft({ ...draft, [l]: e.target.value.replace(/\D/g, '').slice(0, 2) })}
                  aria-label={`Number for ${l}`}
                />
              </label>
            );
          })}
        </div>
        {error && (
          <p className="mx-4 mb-4 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </p>
        )}
      </div>

      <div className="card mt-5 p-4 sm:p-5">
        <h2 className="font-semibold text-slate-900">Try it</h2>
        <p className="mt-1 text-sm text-slate-500">Type an initial code to see what it becomes with this key.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input className="input w-40 font-mono uppercase" value={sample} maxLength={10} onChange={(e) => setSample(e.target.value.toUpperCase())} />
          <ArrowRight className="h-5 w-5 text-slate-400" />
          <span className="font-mono text-lg font-semibold text-brand-800">{preview || '—'}</span>
        </div>
      </div>

      <Modal
        open={newOpen}
        title="New year code key"
        onClose={() => setNewOpen(false)}
        size="sm"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setNewOpen(false)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={createKey}>
              Create
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label">Year</label>
            <input className="input" inputMode="numeric" value={newYear} onChange={(e) => setNewYear(e.target.value.replace(/\D/g, '').slice(0, 4))} />
          </div>
          <div>
            <label className="label">Start from</label>
            <select className="input" value={newFrom} onChange={(e) => setNewFrom(e.target.value)}>
              <option value="random">Random numbers</option>
              {keys.map((k) => (
                <option key={k.year} value={k.year}>
                  Copy of the {k.year} key
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">You can edit every number after creating the key.</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}

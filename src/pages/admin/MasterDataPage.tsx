import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Ban, RotateCcw, Package, Sparkles, AlertTriangle } from 'lucide-react';
import type { CodeView, ItemView } from '../../types';
import * as api from '../../mock/api';
import type { MasterData } from '../../mock/api';
import { useUi, errorMessage } from '../../context/UiContext';
import { Modal } from '../../components/Modal';
import { BulkUpload } from '../../components/BulkUpload';
import { EmptyState, Loading, PageHeader, SearchInput, StatusBadge } from '../../components/ui';
import { formatDate, norm } from '../../lib/format';

/**
 * Master data and code sets in one place: items with their codes for each year,
 * bulk add / code upload from Excel, and deactivate.
 */
export default function MasterDataPage() {
  const { toast, confirm } = useUi();
  const [data, setData] = useState<MasterData | null>(null);
  const [codes, setCodes] = useState<CodeView[]>([]);
  const [activeYear, setActiveYear] = useState(0);
  const [year, setYear] = useState('');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [codeFilter, setCodeFilter] = useState<'' | 'with' | 'without'>('');
  const [bulkOpen, setBulkOpen] = useState(false);

  const reload = useCallback(() => {
    Promise.all([api.getSettings(), api.getMasterData(), api.listCodes()])
      .then(([s, md, cs]) => {
        setActiveYear(s.activeYear);
        setYear((y) => y || String(s.activeYear));
        setData(md);
        setCodes(cs);
      })
      .catch((e) => toast.error(errorMessage(e)));
  }, [toast]);
  useEffect(reload, [reload]);

  const years = useMemo(() => Array.from(new Set(codes.map((c) => c.year))).sort((a, b) => b - a), [codes]);
  const codeByItem = useMemo(() => new Map(codes.filter((c) => String(c.year) === year).map((c) => [c.itemId, c])), [codes, year]);

  if (!data) return <Loading />;

  const rows = data.items.filter((i) => {
    const code = codeByItem.get(i.id);
    if (cat && i.categoryId !== cat) return false;
    if (codeFilter === 'with' && !code) return false;
    if (codeFilter === 'without' && code) return false;
    if (q && ![i.productName, i.description, i.category, i.id, code?.finalCode ?? ''].some((v) => norm(v).includes(norm(q)))) return false;
    return true;
  });
  const withCode = data.items.filter((i) => codeByItem.has(i.id)).length;

  const toggle = async (i: ItemView) => {
    if (i.active) {
      const ok = await confirm({
        title: `Deactivate ${i.productName} / ${i.description}?`,
        message: 'It will no longer appear on the Generate screen. Its codes are kept and existing labels can still be scanned. You can reactivate it later.',
        confirmLabel: 'Deactivate',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await api.setItemActive(i.id, !i.active);
      toast.success(`${i.productName} / ${i.description} ${i.active ? 'deactivated' : 'reactivated'}`);
      reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div>
      <PageHeader
        title="Master Data"
        info={
          <>
            All items and their codes, year by year. Use <strong>Add items / upload codes</strong> to bulk add items or upload a year’s codes from Excel (the
            template is available in that window). Category, product name and description each have their own initial code (e.g. SPE, REY, LIQ); together they form the item’s initial code. Final codes are optional — the system converts each letter using that year’s code key (see Code Key). Older years are kept as history.
          </>
        }
        actions={
          <button className="btn btn-primary" onClick={() => setBulkOpen(true)}>
            <Plus className="h-4 w-4" /> Add items / upload codes
          </button>
        }
      />

      <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="note">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p>
          <strong>Sample data only.</strong> The items, final codes and code keys shown here are dummy data created for this prototype. They do not represent real
          products, the client’s actual codes or their real coding rules, and should not be used for labelling.
        </p>
      </div>

      <div className="card">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <SearchInput value={q} onChange={setQ} placeholder="Search product, code or item ID…" className="max-w-xs" />
          <select className="input w-auto" value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year">
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
                {y === activeYear ? ' (active)' : ''}
              </option>
            ))}
          </select>
          <select className="input w-auto" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select className="input w-auto" value={codeFilter} onChange={(e) => setCodeFilter(e.target.value as typeof codeFilter)} aria-label="Code filter">
            <option value="">All items</option>
            <option value="with">With a {year} code</option>
            <option value="without">Without a {year} code</option>
          </select>
          <span className="ml-auto text-sm text-slate-500">
            {rows.length} items · {withCode} of {data.items.length} have {year} codes
          </span>
        </div>
        {data.items.length === 0 ? (
          <EmptyState
            title="No items yet"
            message="Download the template, fill in your items and upload it."
            icon={<Package className="h-6 w-6" />}
            action={
              <button className="btn btn-primary" onClick={() => setBulkOpen(true)}>
                <Plus className="h-4 w-4" /> Add items
              </button>
            }
          />
        ) : rows.length === 0 ? (
          <EmptyState title="No items match" message="Try a different search or filter." />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Item ID</th>
                  <th>Category</th>
                  <th>Product name</th>
                  <th>Description</th>
                  <th>Final code</th>
                  <th>Year code</th>
                  <th>Source</th>
                  <th>Updated</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => {
                  const c = codeByItem.get(i.id);
                  return (
                    <tr key={i.id} className={i.active ? '' : 'opacity-60'}>
                      <td className="whitespace-nowrap font-mono text-xs">{i.id}</td>
                      <td className="whitespace-nowrap">{i.category}</td>
                      <td className="whitespace-nowrap font-medium text-slate-900">{i.productName}</td>
                      <td className="whitespace-nowrap">{i.description}</td>
                      <td className="whitespace-nowrap font-mono font-semibold text-slate-900">
                        {c ? c.finalCode : <span className="font-sans text-xs font-normal text-amber-700">No {year} code</span>}
                      </td>
                      <td className="font-mono">{c?.yearCode ?? '—'}</td>
                      <td>
                        {!c ? (
                          '—'
                        ) : c.systemGenerated ? (
                          <span className="badge bg-amber-50 text-amber-700">
                            <Sparkles className="h-3 w-3" /> Generated
                          </span>
                        ) : (
                          <span className="badge bg-slate-100 text-slate-600">Uploaded</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-500">{c ? formatDate(c.updatedAt) : '—'}</td>
                      <td>
                        <StatusBadge active={i.active} />
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <button className="btn btn-ghost btn-sm" onClick={() => toggle(i)}>
                          {i.active ? <Ban className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />}
                          {i.active ? 'Deactivate' : 'Reactivate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={bulkOpen} title="Add items / upload codes from Excel" onClose={() => setBulkOpen(false)} size="xl">
        <BulkUpload onSaved={reload} />
      </Modal>

    </div>
  );
}

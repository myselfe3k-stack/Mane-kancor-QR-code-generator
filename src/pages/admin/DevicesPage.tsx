import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Info, Printer as PrinterIcon, ScanLine, Star } from 'lucide-react';
import type { LabelSize, Printer, PrinterMedia, Scanner, Settings } from '../../types';
import { LABEL_SIZES } from '../../types';
import * as api from '../../mock/api';
import { useUi, errorMessage } from '../../context/UiContext';
import { Modal } from '../../components/Modal';
import { Loading, PageHeader } from '../../components/ui';
import { cx } from '../../lib/format';

type PrinterForm = Omit<Printer, 'id'> & { id?: string };
type ScannerForm = Omit<Scanner, 'id'> & { id?: string };

/** embedded: shown inside Settings, so the page title is left to Settings. */
export default function DevicesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { toast, confirm } = useUi();
  const [printers, setPrinters] = useState<Printer[] | null>(null);
  const [scanners, setScanners] = useState<Scanner[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [pForm, setPForm] = useState<PrinterForm | null>(null);
  const [sForm, setSForm] = useState<ScannerForm | null>(null);

  const reload = useCallback(() => {
    api
      .listDevices()
      .then((d) => {
        setPrinters(d.printers);
        setScanners(d.scanners);
        setSettings(d.settings);
      })
      .catch((e) => toast.error(errorMessage(e)));
  }, [toast]);
  useEffect(reload, [reload]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      reload();
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    }
  };

  const setLabelSize = (p: Printer, labelSize: LabelSize) => run(() => api.savePrinter({ ...p, labelSize }), `${p.name}: label size set to ${LABEL_SIZES[labelSize].label}`);

  if (!printers || !settings) return <Loading />;

  return (
    <div>
      {!embedded && <PageHeader title="Devices" info="Simulated printers and scanners used by the Generate and Scan screens." />}
      <div className="mb-5 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          In this prototype, choosing a printer only changes the label size and print layout; printing goes through the browser’s print dialog. Real printer and
          scanner integration comes with the backend.
        </p>
      </div>

      <div className="card mb-5">
        <div className="flex items-center gap-2 border-b border-slate-100 p-4">
          <PrinterIcon className="h-5 w-5 text-slate-400" />
          <h2 className="font-semibold text-slate-900">Printers</h2>
          <button className="btn btn-primary ml-auto" onClick={() => setPForm({ name: '', location: '', media: 'roll', labelSize: '75x50' })}>
            <Plus className="h-4 w-4" /> Add printer
          </button>
        </div>
        <ul className="divide-y divide-slate-100">
          {printers.map((p) => {
            const isDefault = settings.defaultPrinterId === p.id;
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-[200px] flex-1">
                  <p className="flex items-center gap-2 font-medium text-slate-900">
                    {p.name}
                    {isDefault && (
                      <span className="badge bg-brand-50 text-brand-700">
                        <Star className="h-3 w-3" /> Default
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500">
                    {p.location || '—'} · {p.media === 'a4' ? 'A4 sheets (labels tiled)' : 'Label roll (one label per page)'}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  Label size
                  <select className="input w-auto" value={p.labelSize} onChange={(e) => setLabelSize(p, e.target.value as LabelSize)}>
                    {Object.entries(LABEL_SIZES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex gap-1">
                  {!isDefault && (
                    <button className="btn btn-ghost btn-sm" onClick={() => run(() => api.setDefaultDevice('printer', p.id), `${p.name} is now the default printer`)}>
                      <Star className="h-3.5 w-3.5" /> Make default
                    </button>
                  )}
                  <button className="btn btn-ghost btn-sm" onClick={() => setPForm({ ...p })}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    className="btn btn-ghost btn-sm text-red-600 hover:bg-red-50"
                    onClick={async () => {
                      if (await confirm({ title: `Remove ${p.name}?`, message: 'It will no longer be available on the Generate screen.', confirmLabel: 'Remove', danger: true }))
                        run(() => api.deletePrinter(p.id), `${p.name} removed`);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="card">
        <div className="flex items-center gap-2 border-b border-slate-100 p-4">
          <ScanLine className="h-5 w-5 text-slate-400" />
          <h2 className="font-semibold text-slate-900">Scanners</h2>
          <button className="btn btn-primary ml-auto" onClick={() => setSForm({ name: '', location: '', kind: 'handheld' })}>
            <Plus className="h-4 w-4" /> Add scanner
          </button>
        </div>
        <ul className="divide-y divide-slate-100">
          {scanners.map((s) => {
            const isDefault = settings.defaultScannerId === s.id;
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-[200px] flex-1">
                  <p className="flex items-center gap-2 font-medium text-slate-900">
                    {s.name}
                    {isDefault && (
                      <span className="badge bg-brand-50 text-brand-700">
                        <Star className="h-3 w-3" /> Default
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500">
                    {s.location || '—'} · {s.kind === 'camera' ? 'Device camera' : 'Handheld (keyboard wedge)'}
                  </p>
                </div>
                <div className="flex gap-1">
                  {!isDefault && s.kind === 'handheld' && (
                    <button className="btn btn-ghost btn-sm" onClick={() => run(() => api.setDefaultDevice('scanner', s.id), `${s.name} is now the default scanner`)}>
                      <Star className="h-3.5 w-3.5" /> Make default
                    </button>
                  )}
                  <button className="btn btn-ghost btn-sm" onClick={() => setSForm({ ...s })}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    className="btn btn-ghost btn-sm text-red-600 hover:bg-red-50"
                    onClick={async () => {
                      if (await confirm({ title: `Remove ${s.name}?`, message: 'It will no longer be listed on the Scan screen.', confirmLabel: 'Remove', danger: true }))
                        run(() => api.deleteScanner(s.id), `${s.name} removed`);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <Modal
        open={!!pForm}
        title={pForm?.id ? 'Edit printer' : 'Add printer'}
        onClose={() => setPForm(null)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setPForm(null)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={async () => pForm && (await run(() => api.savePrinter(pForm), 'Printer saved')) && setPForm(null)}>
              Save
            </button>
          </>
        }
      >
        {pForm && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label">Name</label>
              <input className="input" value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} placeholder="e.g. Zebra ZD421 – Dispatch" autoFocus />
            </div>
            <div>
              <label className="label">Location</label>
              <input className="input" value={pForm.location} onChange={(e) => setPForm({ ...pForm, location: e.target.value })} />
            </div>
            <div>
              <label className="label">Media</label>
              <select className="input" value={pForm.media} onChange={(e) => setPForm({ ...pForm, media: e.target.value as PrinterMedia })}>
                <option value="roll">Label roll</option>
                <option value="a4">A4 sheets</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="label">Label size</label>
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(LABEL_SIZES).map(([k, v]) => (
                  <button
                    key={k}
                    type="button"
                    className={cx('rounded-lg border px-3 py-3 text-sm font-medium', pForm.labelSize === k ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 hover:bg-slate-50')}
                    onClick={() => setPForm({ ...pForm, labelSize: k as LabelSize })}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!sForm}
        title={sForm?.id ? 'Edit scanner' : 'Add scanner'}
        onClose={() => setSForm(null)}
        size="sm"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setSForm(null)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={async () => sForm && (await run(() => api.saveScanner(sForm), 'Scanner saved')) && setSForm(null)}>
              Save
            </button>
          </>
        }
      >
        {sForm && (
          <div className="space-y-4">
            <div>
              <label className="label">Name</label>
              <input className="input" value={sForm.name} onChange={(e) => setSForm({ ...sForm, name: e.target.value })} placeholder="e.g. Zebra DS2208 – Stores" autoFocus />
            </div>
            <div>
              <label className="label">Location</label>
              <input className="input" value={sForm.location} onChange={(e) => setSForm({ ...sForm, location: e.target.value })} />
            </div>
            <div>
              <label className="label">Type</label>
              <select className="input" value={sForm.kind} onChange={(e) => setSForm({ ...sForm, kind: e.target.value as Scanner['kind'] })}>
                <option value="handheld">Handheld (USB / Bluetooth, keyboard wedge)</option>
                <option value="camera">Device camera</option>
              </select>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

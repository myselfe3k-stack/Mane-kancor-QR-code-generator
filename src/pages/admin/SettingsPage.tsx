import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, RotateCcw, Save, SlidersHorizontal, Users, Printer } from 'lucide-react';
import * as api from '../../mock/api';
import { useUi, errorMessage } from '../../context/UiContext';
import { Loading, PageHeader, Spinner, Tabs } from '../../components/ui';
import UsersRolesPage from './UsersRolesPage';
import DevicesPage from './DevicesPage';
import { yearCodeFor } from '../../lib/codes';

function GeneralSettings() {
  const { toast, confirm } = useUi();
  const [years, setYears] = useState<number[] | null>(null);
  const [activeYear, setActiveYear] = useState(0);
  const [selected, setSelected] = useState(0);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    Promise.all([api.getYears(), api.getSettings()]).then(([ys, s]) => {
      setYears(ys);
      setActiveYear(s.activeYear);
      setSelected(s.activeYear);
    });
  }, []);

  const saveYear = async () => {
    const ok = await confirm({
      title: `Make ${selected} the active code year?`,
      message: `Generate will default to ${selected} codes, and scans of other years' codes will be flagged as old codes.`,
      confirmLabel: `Use ${selected}`,
    });
    if (!ok) return;
    setSaving(true);
    try {
      const s = await api.updateSettings({ activeYear: selected });
      setActiveYear(s.activeYear);
      toast.success(`Active code year is now ${s.activeYear}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    const ok = await confirm({
      title: 'Reset all demo data?',
      message: 'All master data, code sets, users, roles, devices and the activity log will go back to the original demo data. Any changes you made will be lost.',
      confirmLabel: 'Reset demo data',
      danger: true,
    });
    if (!ok) return;
    setResetting(true);
    try {
      await api.resetDemoData();
      toast.success('Demo data reset');
      setTimeout(() => window.location.assign('/'), 600);
    } catch (e) {
      toast.error(errorMessage(e));
      setResetting(false);
    }
  };

  if (!years) return <Loading />;

  return (
    <div className="max-w-2xl">
      <div className="card p-5">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-slate-400" />
          <h2 className="font-semibold text-slate-900">Active code year</h2>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          The year whose code set is current. Currently <strong>{activeYear}</strong> ({yearCodeFor(activeYear)}). Only years with an uploaded code set can be chosen.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <select className="input input-lg w-auto min-w-[160px]" value={selected} onChange={(e) => setSelected(Number(e.target.value))}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y} ({yearCodeFor(y)})
              </option>
            ))}
          </select>
          <button className="btn btn-primary btn-lg" disabled={selected === activeYear || saving} onClick={saveYear}>
            {saving ? <Spinner className="text-white" /> : <Save className="h-5 w-5" />} Save
          </button>
        </div>
      </div>

      <div className="card mt-5 border-red-200 p-5">
        <h2 className="font-semibold text-red-800">Reset demo data</h2>
        <p className="mt-1 text-sm text-slate-600">
          All data in this prototype lives in your browser (localStorage). Resetting restores the original dummy data for everyone using this browser.
        </p>
        <button className="btn btn-danger mt-4" onClick={reset} disabled={resetting}>
          {resetting ? <Spinner className="text-white" /> : <RotateCcw className="h-4 w-4" />} Reset demo data
        </button>
      </div>
    </div>
  );
}

type SettingsTab = 'general' | 'users' | 'devices';
const TABS: SettingsTab[] = ['users', 'devices', 'general'];

/** Settings with tabs: Users & Roles (default), Devices, General. The tab is kept in the URL (?tab=devices). */
export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab') as SettingsTab | null;
  const tab: SettingsTab = requested && TABS.includes(requested) ? requested : 'users';

  return (
    <div>
      <PageHeader
        title="Settings"
        info="Users and roles, the printers and scanners used by the Generate and Scan screens, and general settings (active code year, demo data)."
      />
      <Tabs<SettingsTab>
        value={tab}
        onChange={(t) => setParams(t === 'users' ? {} : { tab: t }, { replace: true })}
        className="mb-5"
        tabs={[
          { value: 'users', label: 'Users & Roles', icon: <Users className="h-4 w-4" /> },
          { value: 'devices', label: 'Devices', icon: <Printer className="h-4 w-4" /> },
          { value: 'general', label: 'General', icon: <SlidersHorizontal className="h-4 w-4" /> },
        ]}
      />
      {tab === 'general' && <GeneralSettings />}
      {tab === 'users' && <UsersRolesPage embedded />}
      {tab === 'devices' && <DevicesPage embedded />}
    </div>
  );
}

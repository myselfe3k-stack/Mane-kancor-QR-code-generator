import { useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import type { ActivityAction, ActivityEntry } from '../../types';
import * as api from '../../mock/api';
import { exportActivity } from '../../lib/excel';
import { useUi, errorMessage } from '../../context/UiContext';
import { EmptyState, Loading, PageHeader, SearchInput } from '../../components/ui';
import { cx, formatDateTime, norm } from '../../lib/format';

const ACTION_STYLE: Record<ActivityAction, string> = {
  login: 'bg-slate-100 text-slate-600',
  upload: 'bg-blue-50 text-blue-700',
  generate: 'bg-brand-50 text-brand-700',
  print: 'bg-violet-50 text-violet-700',
  scan: 'bg-emerald-50 text-emerald-700',
  admin: 'bg-amber-50 text-amber-700',
};

const PAGE = 100;

export default function ActivityLogPage() {
  const { toast } = useUi();
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null);
  const [action, setAction] = useState('');
  const [user, setUser] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);

  const load = () => {
    setEntries(null);
    api
      .listActivity()
      .then(setEntries)
      .catch((e) => toast.error(errorMessage(e)));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, []);

  const users = useMemo(() => Array.from(new Map((entries ?? []).map((e) => [e.userEmail, e.userName])).entries()), [entries]);

  const filtered = (entries ?? []).filter((e) => {
    if (action && e.action !== action) return false;
    if (user && e.userEmail !== user) return false;
    const d = new Date(e.ts);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (from && day < from) return false;
    if (to && day > to) return false;
    if (q && ![e.summary, e.finalCode ?? '', e.device ?? '', e.userName].some((v) => norm(v).includes(norm(q)))) return false;
    return true;
  });

  return (
    <div>
      <PageHeader
        title="Activity Log"
        info="Who uploaded, generated, printed or scanned what, when, and on which device."
        actions={
          <>
            <button className="btn btn-secondary" onClick={load}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </button>
            <button className="btn btn-secondary" disabled={!filtered.length} onClick={() => exportActivity(filtered, `activity-log-${new Date().toISOString().slice(0, 10)}.xlsx`)}>
              <Download className="h-4 w-4" /> Export to Excel
            </button>
          </>
        }
      />
      <div className="card">
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <SearchInput value={q} onChange={setQ} placeholder="Search details, code, device…" />
          <select className="input" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Action">
            <option value="">All actions</option>
            {Object.keys(ACTION_STYLE).map((a) => (
              <option key={a} value={a}>
                {a[0].toUpperCase() + a.slice(1)}
              </option>
            ))}
          </select>
          <select className="input" value={user} onChange={(e) => setUser(e.target.value)} aria-label="User">
            <option value="">All users</option>
            {users.map(([email, name]) => (
              <option key={email} value={email}>
                {name}
              </option>
            ))}
          </select>
          <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" title="From date" />
          <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" title="To date" />
        </div>
        {!entries ? (
          <Loading />
        ) : filtered.length === 0 ? (
          <EmptyState title="No activity found" message="Try changing the filters." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>User</th>
                    <th>Action</th>
                    <th>Details</th>
                    <th>Final code</th>
                    <th>Device</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, limit).map((e) => (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap text-xs text-slate-500">{formatDateTime(e.ts)}</td>
                      <td className="whitespace-nowrap">
                        <div className="font-medium text-slate-900">{e.userName}</div>
                        <div className="text-xs text-slate-500">{e.userEmail}</div>
                      </td>
                      <td>
                        <span className={cx('badge capitalize', ACTION_STYLE[e.action])}>{e.action}</span>
                        {e.success === false && <span className="badge ml-1 bg-red-50 text-red-700">failed</span>}
                      </td>
                      <td className="min-w-[260px]">{e.summary}</td>
                      <td className="whitespace-nowrap font-mono text-xs">{e.finalCode ?? '—'}</td>
                      <td className="whitespace-nowrap text-xs">{e.device ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
              <span>
                Showing {Math.min(limit, filtered.length)} of {filtered.length}
              </span>
              {filtered.length > limit && (
                <button className="btn btn-secondary btn-sm" onClick={() => setLimit((l) => l + PAGE)}>
                  Show more
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

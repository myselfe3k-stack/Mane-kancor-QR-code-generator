import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Ban, RotateCcw, Trash2, ShieldCheck, KeyRound, Copy, Check, QrCode, ScanLine } from 'lucide-react';
import type { Feature, PublicUser, Role } from '../../types';
import { FEATURE_LABELS } from '../../types';
import * as api from '../../mock/api';
import { useUi, errorMessage } from '../../context/UiContext';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../../components/Modal';
import { EmptyState, Loading, PageHeader, SearchInput, StatusBadge, Tabs } from '../../components/ui';
import { cx, norm } from '../../lib/format';

interface UserForm {
  id?: string;
  name: string;
  email: string;
  features: Feature[];
  isAdmin: boolean;
}
interface RoleForm {
  id?: string;
  name: string;
  features: Feature[];
}

const FEATURE_ICON: Record<Feature, typeof QrCode> = { generate: QrCode, scan: ScanLine };

/** embedded: shown inside Settings, so the page title is left to Settings. */
export default function UsersRolesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { toast, confirm } = useUi();
  const { user: me, refresh } = useAuth();
  const [tab, setTab] = useState<'users' | 'roles'>('users');
  const [users, setUsers] = useState<PublicUser[] | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [q, setQ] = useState('');
  const [userForm, setUserForm] = useState<UserForm | null>(null);
  const [roleForm, setRoleForm] = useState<RoleForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [tempPw, setTempPw] = useState<{ user: PublicUser; password: string; isNew: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const reload = useCallback(() => {
    Promise.all([api.listUsers(), api.listRoles()])
      .then(([u, r]) => {
        setUsers(u);
        setRoles(r);
      })
      .catch((e) => toast.error(errorMessage(e)));
  }, [toast]);
  useEffect(reload, [reload]);

  const roleOf = (u: PublicUser) => roles.find((r) => r.id === u.roleId);

  const openEdit = (u: PublicUser) => {
    const r = roleOf(u);
    setUserForm({ id: u.id, name: u.name, email: u.email, features: r && !r.isAdmin ? [...r.features] : [], isAdmin: !!r?.isAdmin });
  };

  const saveUser = async () => {
    if (!userForm) return;
    setSaving(true);
    try {
      const { user, tempPassword } = await api.saveUser(userForm);
      setUserForm(null);
      reload();
      if (tempPassword) {
        setCopied(false);
        setTempPw({ user, password: tempPassword, isNew: true });
      } else toast.success('User updated');
      if (userForm.id === me?.id) refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const resetPassword = async (u: PublicUser) => {
    const ok = await confirm({
      title: `Reset password for ${u.name}?`,
      message: 'A new temporary password will be generated. Their current password stops working, and they must choose a new one when they next sign in.',
      confirmLabel: 'Reset password',
    });
    if (!ok) return;
    try {
      const password = await api.resetPassword(u.id);
      setCopied(false);
      setTempPw({ user: u, password, isNew: false });
      reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const toggleUser = async (u: PublicUser) => {
    if (u.active) {
      const ok = await confirm({ title: `Deactivate ${u.name}?`, message: `${u.email} will no longer be able to sign in. You can reactivate the account later.`, confirmLabel: 'Deactivate', danger: true });
      if (!ok) return;
    }
    try {
      await api.setUserActive(u.id, !u.active);
      toast.success(`${u.name} ${u.active ? 'deactivated' : 'reactivated'}`);
      reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const saveRole = async () => {
    if (!roleForm) return;
    setSaving(true);
    try {
      await api.saveRole(roleForm);
      toast.success(`Role ${roleForm.id ? 'updated' : 'created'}`);
      setRoleForm(null);
      reload();
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const deleteRole = async (r: Role) => {
    const ok = await confirm({ title: `Delete role "${r.name}"?`, message: 'This cannot be undone.', confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    try {
      await api.deleteRole(r.id);
      toast.success(`Role "${r.name}" deleted`);
      reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const copy = async () => {
    if (!tempPw) return;
    try {
      await navigator.clipboard.writeText(tempPw.password);
      setCopied(true);
    } catch {
      toast.error('Could not copy. Select the password and copy it manually.');
    }
  };

  if (!users) return <Loading />;
  const filteredUsers = users.filter((u) => !q || [u.name, u.email, roleOf(u)?.name ?? ''].some((v) => norm(v).includes(norm(q))));

  const AccessBadges = ({ role }: { role?: Role }) =>
    !role ? (
      <span className="text-slate-400">—</span>
    ) : role.isAdmin ? (
      <span className="badge bg-brand-50 text-brand-700">
        <ShieldCheck className="h-3 w-3" /> Admin (all features)
      </span>
    ) : (
      <div className="flex flex-wrap gap-1">
        {role.features.map((f) => {
          const Icon = FEATURE_ICON[f];
          return (
            <span key={f} className="badge bg-slate-100 text-slate-700">
              <Icon className="h-3 w-3" /> {f === 'generate' ? 'Generation' : 'Scanning'}
            </span>
          );
        })}
      </div>
    );

  return (
    <div>
      {!embedded && (
        <PageHeader
          title="Users & Roles"
          info="Add users and tick whether they can use QR code generation, scanning or both. New users get a temporary password and must set their own when they first sign in. Admins always have access to everything."
        />
      )}
      <Tabs
        value={tab}
        onChange={setTab}
        className="mb-4"
        tabs={[
          { value: 'users', label: `Users (${users.length})` },
          { value: 'roles', label: `Roles (${roles.length})` },
        ]}
      />

      {tab === 'users' ? (
        <div className="card">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
            <SearchInput value={q} onChange={setQ} placeholder="Search users…" className="max-w-xs" />
            <button className="btn btn-primary ml-auto" onClick={() => setUserForm({ name: '', email: '', features: [], isAdmin: false })}>
              <Plus className="h-4 w-4" /> Add user
            </button>
          </div>
          {filteredUsers.length === 0 ? (
            <EmptyState title="No users match" />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Access</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className={u.active ? '' : 'opacity-60'}>
                      <td className="font-medium text-slate-900">
                        {u.name} {u.id === me?.id && <span className="badge bg-slate-100 text-slate-500">you</span>}
                      </td>
                      <td>{u.email}</td>
                      <td>
                        <AccessBadges role={roleOf(u)} />
                      </td>
                      <td>{roleOf(u)?.name ?? '—'}</td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          <StatusBadge active={u.active} />
                          {u.mustChangePassword && <span className="badge bg-amber-50 text-amber-700">Temporary password</span>}
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <button className="btn btn-ghost btn-sm" onClick={() => openEdit(u)}>
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button className="btn btn-ghost btn-sm" onClick={() => resetPassword(u)}>
                          <KeyRound className="h-3.5 w-3.5" /> Reset password
                        </button>
                        {u.id !== me?.id && (
                          <button className="btn btn-ghost btn-sm" onClick={() => toggleUser(u)}>
                            {u.active ? <Ban className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />}
                            {u.active ? 'Deactivate' : 'Reactivate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="card">
          <div className="flex items-center border-b border-slate-100 p-4">
            <p className="text-sm text-slate-500">Roles are created automatically from the access you tick for each user. You can also manage them here.</p>
            <button className="btn btn-primary ml-auto shrink-0" onClick={() => setRoleForm({ name: '', features: [] })}>
              <Plus className="h-4 w-4" /> Add role
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Access</th>
                  <th>Users</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {roles.map((r) => (
                  <tr key={r.id}>
                    <td className="font-medium text-slate-900">{r.name}</td>
                    <td>
                      <AccessBadges role={r} />
                    </td>
                    <td>{users.filter((u) => u.roleId === r.id).length}</td>
                    <td className="whitespace-nowrap text-right">
                      {r.system ? (
                        <span className="text-xs text-slate-400">Built-in</span>
                      ) : (
                        <>
                          <button className="btn btn-ghost btn-sm" onClick={() => setRoleForm({ id: r.id, name: r.name, features: [...r.features] })}>
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </button>
                          <button className="btn btn-ghost btn-sm text-red-600 hover:bg-red-50" onClick={() => deleteRole(r)}>
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / edit user */}
      <Modal
        open={!!userForm}
        title={userForm?.id ? 'Edit user' : 'Add user'}
        onClose={() => setUserForm(null)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setUserForm(null)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={saveUser} disabled={saving || !userForm || (!userForm.isAdmin && userForm.features.length === 0)}>
              {userForm?.id ? 'Save' : 'Create user'}
            </button>
          </>
        }
      >
        {userForm && (
          <div className="space-y-4">
            <div>
              <label className="label">Full name</label>
              <input className="input" value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} autoFocus />
            </div>
            <div>
              <label className="label">Email</label>
              <input className="input" type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} />
            </div>
            <fieldset>
              <legend className="label">Access</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(Object.keys(FEATURE_LABELS) as Feature[]).map((f) => {
                  const Icon = FEATURE_ICON[f];
                  const checked = userForm.isAdmin || userForm.features.includes(f);
                  return (
                    <label
                      key={f}
                      className={cx(
                        'flex items-center gap-3 rounded-lg border px-3 py-3',
                        userForm.isAdmin ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-70' : 'cursor-pointer hover:bg-slate-50',
                        checked && !userForm.isAdmin ? 'border-brand-400 bg-brand-50' : 'border-slate-200',
                      )}
                    >
                      <input
                        type="checkbox"
                        className="h-5 w-5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                        checked={checked}
                        disabled={userForm.isAdmin}
                        onChange={(e) =>
                          setUserForm({ ...userForm, features: e.target.checked ? [...userForm.features, f] : userForm.features.filter((x) => x !== f) })
                        }
                      />
                      <Icon className="h-4 w-4 text-slate-500" />
                      <span className="text-sm font-medium text-slate-800">{FEATURE_LABELS[f]}</span>
                    </label>
                  );
                })}
              </div>
              <label className="mt-2 flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3 py-3 hover:bg-slate-50">
                <input
                  type="checkbox"
                  className="h-5 w-5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  checked={userForm.isAdmin}
                  onChange={(e) => setUserForm({ ...userForm, isAdmin: e.target.checked })}
                />
                <ShieldCheck className="h-4 w-4 text-slate-500" />
                <span className="text-sm font-medium text-slate-800">Administrator</span>
                <span className="text-xs text-slate-500">— all features plus Admin screens</span>
              </label>
              <p className="mt-2 text-xs text-slate-500">
                Role: <strong className="text-slate-700">{api.describeAccess(roles, userForm.features, userForm.isAdmin)}</strong>
              </p>
            </fieldset>
            {!userForm.id && (
              <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" />A temporary password is generated when you create the user. They must change it the first time they sign in.
              </p>
            )}
          </div>
        )}
      </Modal>

      {/* Temporary password, shown once */}
      <Modal
        open={!!tempPw}
        title={tempPw?.isNew ? 'User created' : 'Password reset'}
        onClose={() => setTempPw(null)}
        size="sm"
        footer={
          <button className="btn btn-primary" onClick={() => setTempPw(null)}>
            Done
          </button>
        }
      >
        {tempPw && (
          <div className="space-y-3 text-sm text-slate-600">
            <p>
              Share this temporary password with <strong className="text-slate-800">{tempPw.user.name}</strong> ({tempPw.user.email}). They will be asked to set
              their own password when they sign in.
            </p>
            <div className="flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 p-3">
              <code className="flex-1 select-all font-mono text-lg font-semibold tracking-wide text-brand-900">{tempPw.password}</code>
              <button className="btn btn-secondary btn-sm" onClick={copy}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="text-xs text-slate-500">This password is shown only once. If it is lost, use Reset password to generate a new one.</p>
          </div>
        )}
      </Modal>

      {/* Add / edit role */}
      <Modal
        open={!!roleForm}
        title={roleForm?.id ? 'Edit role' : 'Add role'}
        onClose={() => setRoleForm(null)}
        size="sm"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setRoleForm(null)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={saveRole} disabled={saving}>
              Save
            </button>
          </>
        }
      >
        {roleForm && (
          <div className="space-y-4">
            <div>
              <label className="label">Role name</label>
              <input className="input" value={roleForm.name} onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })} placeholder="e.g. Dispatch" autoFocus />
            </div>
            <fieldset>
              <legend className="label">Access</legend>
              <div className="space-y-2">
                {(Object.keys(FEATURE_LABELS) as Feature[]).map((f) => (
                  <label key={f} className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3 py-3 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      className="h-5 w-5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                      checked={roleForm.features.includes(f)}
                      onChange={(e) =>
                        setRoleForm({ ...roleForm, features: e.target.checked ? [...roleForm.features, f] : roleForm.features.filter((x) => x !== f) })
                      }
                    />
                    <span className="text-sm font-medium text-slate-800">{FEATURE_LABELS[f]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        )}
      </Modal>
    </div>
  );
}

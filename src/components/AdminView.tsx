import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Edit3,
  KeyRound,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  type AppReleaseUpdate,
  type AppSettings,
  type CloudSyncStatus,
  type DailyReport,
  type UserPublic,
  type UserRole,
} from '../types.ts';
import { formatDateArabic, formatDateTimeArabic, formatMoney } from '../lib/format.ts';
import {
  getDisplayCurrency,
  getRoleDescription,
  getRoleLabel,
  useLanguage,
} from '../lib/i18n.tsx';
import { splitUpdateNotes } from './AppUpdateBanner.tsx';

interface AdminViewProps {
  users: UserPublic[];
  reports: DailyReport[];
  settings: AppSettings;
  latestUpdate?: AppReleaseUpdate | null;
  cloudProvider: 'supabase' | 'local';
  cloudSync?: CloudSyncStatus;
  currentUser: UserPublic;
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onWorkspaceUpdated: (data: unknown) => void;
  onEditUserReport: (report: DailyReport) => void;
  onDeleteReport: (report: DailyReport) => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export function AdminView({
  users,
  reports,
  settings,
  latestUpdate = null,
  cloudProvider,
  cloudSync,
  currentUser,
  authFetch,
  onWorkspaceUpdated,
  onEditUserReport,
  onDeleteReport,
  onNotify,
}: AdminViewProps) {
  const { lang, isRtl, tr } = useLanguage();
  const displayCurrency = getDisplayCurrency(settings.currency, lang);
  const startAlign = isRtl ? 'text-right' : 'text-left';
  const endAlign = isRtl ? 'text-left' : 'text-right';

  const [subTab, setSubTab] = useState<'users' | 'reports' | 'settings' | 'updates'>('users');
  const [userFilter, setUserFilter] = useState<string>('all');

  // Create / Edit User modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserPublic | null>(null);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('storekeeper');
  const [unitName, setUnitName] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  // Social links settings
  const [social, setSocial] = useState({ ...settings.socialLinks });
  const [savingSettings, setSavingSettings] = useState(false);
  const [syncingSupabase, setSyncingSupabase] = useState(false);

  // Live app updates publisher
  const [updateVersion, setUpdateVersion] = useState('');
  const [updateTitle, setUpdateTitle] = useState('');
  const [updateNotes, setUpdateNotes] = useState('');
  const [publishingUpdate, setPublishingUpdate] = useState(false);
  const [removingUpdate, setRemovingUpdate] = useState(false);

  const filteredReports = useMemo(() => {
    if (userFilter === 'all') return reports;
    return reports.filter((r) => r.ownerId === userFilter);
  }, [reports, userFilter]);

  const openCreateUser = () => {
    setEditingUser(null);
    setFullName('');
    setUsername('');
    setPassword('');
    setRole('storekeeper');
    setUnitName('');
    setUserModalOpen(true);
  };

  const openEditUser = (u: UserPublic) => {
    setEditingUser(u);
    setFullName(u.fullName);
    setUsername(u.username);
    setPassword('');
    setRole(u.role);
    setUnitName(u.unitName);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUser(true);
    try {
      const res = editingUser
        ? await authFetch(`/api/admin/users/${editingUser.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              fullName,
              username,
              role,
              unitName,
              ...(password.trim() ? { newPassword: password } : {}),
            }),
          })
        : await authFetch('/api/admin/users', {
            method: 'POST',
            body: JSON.stringify({ fullName, username, password, role, unitName }),
          });
      const data = (await res.json()) as {
        error?: string;
        workspace?: unknown;
        syncWarning?: string;
      };
      if (!res.ok) {
        onNotify(data.error ?? tr('تعذّر حفظ بيانات المستخدم.', 'Could not save user account.'), 'err');
        return;
      }
      if (data.workspace) onWorkspaceUpdated(data.workspace);
      setUserModalOpen(false);
      if (data.syncWarning) {
        onNotify(
          tr(
            `حُفظ الحساب محلياً لكن لم يُرفع إلى Supabase: ${data.syncWarning}`,
            `Account saved locally but failed to sync to Supabase: ${data.syncWarning}`,
          ),
          'err',
        );
      } else {
        onNotify(
          editingUser
            ? tr('تم تحديث بيانات المستخدم بنجاح.', 'User updated successfully.')
            : tr('تم إنشاء حساب المستخدم بنجاح.', 'User account created successfully.'),
          'ok',
        );
      }
    } catch {
      onNotify(tr('تعذّر الاتصال بالخادم.', 'Could not reach the server.'), 'err');
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleActive = async (u: UserPublic) => {
    try {
      const res = await authFetch(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !u.active }),
      });
      const data = (await res.json()) as {
        error?: string;
        workspace?: unknown;
        syncWarning?: string;
      };
      if (!res.ok) {
        onNotify(data.error ?? tr('تعذّر تحديث الحالة.', 'Could not update account status.'), 'err');
        return;
      }
      if (data.workspace) onWorkspaceUpdated(data.workspace);
      if (data.syncWarning) {
        onNotify(
          tr(
            `تحديث الحالة لم يُرفع إلى Supabase: ${data.syncWarning}`,
            `Status update did not sync to Supabase: ${data.syncWarning}`,
          ),
          'err',
        );
      } else {
        onNotify(
          u.active
            ? tr('تم إيقاف الحساب.', 'Account deactivated.')
            : tr('تم تفعيل الحساب.', 'Account activated.'),
          'ok',
        );
      }
    } catch {
      onNotify(tr('تعذّر الاتصال بالخادم.', 'Could not reach the server.'), 'err');
    }
  };

  const handleDeleteUser = async (u: UserPublic) => {
    try {
      const res = await authFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
      const data = (await res.json()) as {
        error?: string;
        workspace?: unknown;
        syncWarning?: string;
      };
      if (!res.ok) {
        onNotify(data.error ?? tr('تعذّر حذف المستخدم.', 'Could not delete user.'), 'err');
        return;
      }
      if (data.workspace) onWorkspaceUpdated(data.workspace);
      if (data.syncWarning) {
        onNotify(
          tr(
            `حُذف محلياً لكن تعذّر الحذف من Supabase: ${data.syncWarning}`,
            `Deleted locally but failed to remove from Supabase: ${data.syncWarning}`,
          ),
          'err',
        );
      } else {
        onNotify(
          tr(`تم حذف حساب "${u.fullName}".`, `Deleted account "${u.fullName}".`),
          'ok',
        );
      }
    } catch {
      onNotify(tr('تعذّر الاتصال بالخادم.', 'Could not reach the server.'), 'err');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ socialLinks: social }),
      });
      const data = (await res.json()) as {
        error?: string;
        workspace?: unknown;
        syncWarning?: string;
      };
      if (!res.ok) {
        onNotify(data.error ?? tr('تعذّر حفظ الإعدادات.', 'Could not save settings.'), 'err');
        return;
      }
      if (data.workspace) onWorkspaceUpdated(data.workspace);
      if (data.syncWarning) {
        onNotify(
          tr(
            `حُفظت الإعدادات محلياً لكن لم تُرفع إلى Supabase: ${data.syncWarning}`,
            `Settings saved locally but failed to sync to Supabase: ${data.syncWarning}`,
          ),
          'err',
        );
      } else {
        onNotify(tr('تم حفظ الإعدادات وروابط التواصل.', 'Settings and contact links saved.'), 'ok');
      }
    } catch {
      onNotify(tr('تعذّر الاتصال بالخادم.', 'Could not reach the server.'), 'err');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSyncSupabaseNow = async () => {
    setSyncingSupabase(true);
    try {
      const res = await authFetch('/api/admin/supabase/sync', { method: 'POST' });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        pushed?: { users: number; reports: number };
        workspace?: unknown;
      };
      if (data.workspace) onWorkspaceUpdated(data.workspace);
      if (!res.ok || !data.ok) {
        onNotify(data.error ?? tr('تعذّرت المزامنة مع Supabase.', 'Failed to sync with Supabase.'), 'err');
        return;
      }
      onNotify(
        tr(
          `تمت المزامنة مع Supabase بنجاح (${data.pushed?.users ?? 0} مستخدم، ${data.pushed?.reports ?? 0} تقرير).`,
          `Synced with Supabase successfully (${data.pushed?.users ?? 0} users, ${data.pushed?.reports ?? 0} reports).`,
        ),
        'ok',
      );
    } catch {
      onNotify(tr('تعذّر الاتصال بالخادم.', 'Could not reach the server.'), 'err');
    } finally {
      setSyncingSupabase(false);
    }
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishingUpdate(true);
    try {
      const res = await authFetch('/api/admin/updates', {
        method: 'POST',
        body: JSON.stringify({
          version: updateVersion.trim(),
          title: updateTitle.trim(),
          notes: updateNotes.trim(),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        workspace?: unknown;
        syncWarning?: string;
      };
      if (!res.ok) {
        onNotify(data.error ?? tr('تعذّر إرسال التحديث.', 'Could not publish update.'), 'err');
        return;
      }
      if (data.workspace) onWorkspaceUpdated(data.workspace);
      setUpdateVersion('');
      setUpdateTitle('');
      setUpdateNotes('');
      if (data.syncWarning) {
        onNotify(
          tr(
            `أُرسل التحديث مباشرة لكن تعذّر حفظه في Supabase: ${data.syncWarning}`,
            `Update broadcasted live but failed to save to Supabase: ${data.syncWarning}`,
          ),
          'err',
        );
      } else {
        onNotify(
          tr(
            'تم إرسال التحديث مباشرة لجميع المستخدمين المتصلين.',
            'Update published live to all connected users.',
          ),
          'ok',
        );
      }
    } catch {
      onNotify(tr('تعذّر الاتصال بالخادم.', 'Could not reach the server.'), 'err');
    } finally {
      setPublishingUpdate(false);
    }
  };

  const handleWithdrawUpdate = async () => {
    setRemovingUpdate(true);
    try {
      const res = await authFetch('/api/admin/updates', { method: 'DELETE' });
      const data = (await res.json()) as {
        error?: string;
        workspace?: unknown;
        syncWarning?: string;
      };
      if (!res.ok) {
        onNotify(data.error ?? tr('تعذّر سحب التحديث.', 'Could not withdraw update.'), 'err');
        return;
      }
      if (data.workspace) onWorkspaceUpdated(data.workspace);
      if (data.syncWarning) {
        onNotify(
          tr(
            `سُحب محلياً لكن تعذّر التحديث في Supabase: ${data.syncWarning}`,
            `Withdrawn locally but failed to update Supabase: ${data.syncWarning}`,
          ),
          'err',
        );
      } else {
        onNotify(tr('تم سحب إشعار التحديث بنجاح.', 'Update notification withdrawn.'), 'ok');
      }
    } catch {
      onNotify(tr('تعذّر الاتصال بالخادم.', 'Could not reach the server.'), 'err');
    } finally {
      setRemovingUpdate(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
            {tr(
              'خاصة بمدير التطبيق فقط — مخفية عن أمناء المخازن ورؤساء المصالح',
              'Restricted to app admins — hidden from storekeepers and department heads',
            )}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {tr('لوحة المدير', 'Admin Panel')}
          </h1>
        </div>
        {subTab === 'users' && (
          <button
            type="button"
            onClick={openCreateUser}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap min-h-[42px]"
          >
            <UserPlus className="h-4 w-4" />
            <span>{tr('إضافة مستخدم جديد', 'Add New User')}</span>
          </button>
        )}
      </div>

      {/* Sub Tabs */}
      <div className="flex flex-wrap items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 gap-1 w-fit">
        {(
          [
            ['users', tr(`المستخدمون (${users.length})`, `Users (${users.length})`)],
            ['reports', tr(`تقارير الجميع (${reports.length})`, `All Reports (${reports.length})`)],
            ['settings', tr('الإعدادات والتواصل', 'Settings & Contact')],
            ['updates', tr('التحديثات', 'Updates')],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setSubTab(val)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === val
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* USERS TAB */}
      {subTab === 'users' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(['admin', 'storekeeper', 'head'] as UserRole[]).map((r) => (
              <div key={r} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <p className="text-sm font-bold text-slate-900 dark:text-white">{getRoleLabel(r, lang)}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{getRoleDescription(r, lang)}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto table-scroll">
              <table className={`w-full text-sm ${startAlign}`}>
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                    <th className="py-3 px-5 whitespace-nowrap">{tr('الاسم والوحدة', 'Name & Unit')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{tr('اسم المستخدم', 'Username')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{tr('الدور', 'Role')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{tr('عدد التقارير', 'Reports')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{tr('آخر دخول', 'Last Login')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{tr('الحالة', 'Status')}</th>
                    <th className={`py-3 px-5 whitespace-nowrap ${endAlign}`}>{tr('إجراءات', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    const count = reports.filter((r) => r.ownerId === u.id).length;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-5 whitespace-nowrap">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {u.fullName}{' '}
                            {isSelf && (
                              <span className="text-xs font-normal text-teal-700 dark:text-teal-400">
                                {tr('(أنت)', '(You)')}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{u.unitName}</p>
                        </td>
                        <td className={`py-3 px-4 font-num text-xs font-semibold text-slate-800 dark:text-slate-200 ${startAlign} whitespace-nowrap`}>
                          {u.username}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {getRoleLabel(u.role, lang)}
                        </td>
                        <td className={`py-3 px-4 font-num text-xs text-slate-700 dark:text-slate-300 ${startAlign} whitespace-nowrap`}>
                          {count}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                          {u.lastLoginAt ? formatDateTimeArabic(u.lastLoginAt, lang) : tr('لم يسجل بعد', 'Never')}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                          {isSelf ? (
                            <span className="text-emerald-700 dark:text-emerald-400">{tr('نشط', 'Active')}</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleToggleActive(u)}
                              className={`underline ${u.active ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}
                            >
                              {u.active ? tr('نشط', 'Active') : tr('موقوف', 'Disabled')}
                            </button>
                          )}
                        </td>
                        <td className={`py-3 px-5 whitespace-nowrap ${endAlign}`}>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditUser(u)}
                              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-400"
                              aria-label={tr('تعديل المستخدم أو كلمة المرور', 'Edit user or password')}
                            >
                              <KeyRound className="h-4 w-4" />
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteUser(u)}
                                className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                aria-label={tr('حذف المستخدم', 'Delete user')}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ALL USERS REPORTS TAB */}
      {subTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr(
                'يمكنك مراجعة وتعديل أو حذف تقرير أي أمين مخزني أو رئيس مصلحة.',
                'Review, edit, or delete any storekeeper or department head report.',
              )}
            </p>
            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium min-h-[40px]"
            >
              <option value="all">{tr('جميع المستخدمين', 'All Users')}</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} — {u.unitName}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto table-scroll">
              <table className={`w-full text-sm ${startAlign}`}>
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                    <th className="py-3 px-4 whitespace-nowrap">{tr('المستخدم / الوحدة', 'User / Unit')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{tr('التاريخ', 'Date')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{tr('الفطور', 'Breakfast')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{tr('الغداء', 'Lunch')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{tr('العشاء', 'Dinner')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{tr('المبلغ الكلي', 'Total Amount')}</th>
                    <th className={`py-3 px-4 whitespace-nowrap ${endAlign}`}>{tr('تعديل / حذف', 'Edit / Delete')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredReports.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-semibold text-slate-900 dark:text-white">{r.ownerName}</p>
                        <p className="text-[11px] text-slate-500">{r.unitName} · {r.ownerUsername}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatDateArabic(r.date, lang)}
                      </td>
                      <td className={`py-3 px-4 font-num text-xs ${startAlign} whitespace-nowrap`}>
                        {formatMoney(r.breakfast.costPerStudent, displayCurrency)}
                      </td>
                      <td className={`py-3 px-4 font-num text-xs ${startAlign} whitespace-nowrap`}>
                        {formatMoney(r.lunch.costPerStudent, displayCurrency)}
                      </td>
                      <td className={`py-3 px-4 font-num text-xs ${startAlign} whitespace-nowrap`}>
                        {formatMoney(r.dinner.costPerStudent, displayCurrency)}
                      </td>
                      <td className={`py-3 px-4 font-num text-xs font-semibold text-emerald-700 dark:text-emerald-400 ${startAlign} whitespace-nowrap`}>
                        {formatMoney(r.totalAmount, displayCurrency)}
                      </td>
                      <td className={`py-3 px-4 whitespace-nowrap ${endAlign}`}>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditUserReport(r)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-400"
                            aria-label={tr('تعديل التقرير', 'Edit report')}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteReport(r)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            aria-label={tr('حذف التقرير', 'Delete report')}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredReports.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                        {tr('لا توجد تقارير مسجلة حالياً.', 'No reports recorded yet.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS & SOCIAL LINKS TAB */}
      {subTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => void handleSaveSettings(e)}
            className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5"
          >
            <div className="space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {tr('روابط صفحة التواصل (تظهر لجميع المستخدمين)', 'Contact Page Links (visible to all users)')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('فيسبوك (Facebook)', 'Facebook')}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    placeholder="https://facebook.com/..."
                    value={social.facebook}
                    onChange={(e) => setSocial({ ...social, facebook: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-left min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('إنستغرام (Instagram)', 'Instagram')}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    placeholder="https://instagram.com/..."
                    value={social.instagram}
                    onChange={(e) => setSocial({ ...social, instagram: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-left min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('يوتيوب (YouTube)', 'YouTube')}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    placeholder="https://youtube.com/@..."
                    value={social.youtube}
                    onChange={(e) => setSocial({ ...social, youtube: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-left min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('تيك توك (TikTok)', 'TikTok')}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    placeholder="https://tiktok.com/@..."
                    value={social.tiktok}
                    onChange={(e) => setSocial({ ...social, tiktok: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-left min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('تيليغرام (Telegram)', 'Telegram')}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    placeholder="https://t.me/..."
                    value={social.telegram}
                    onChange={(e) => setSocial({ ...social, telegram: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-left min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('واتساب (رابط أو رقم مع رمز الدولة)', 'WhatsApp (link or number with country code)')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    placeholder={tr('213555000000 أو https://wa.me/...', '213555000000 or https://wa.me/...')}
                    value={social.whatsapp}
                    onChange={(e) => setSocial({ ...social, whatsapp: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-left min-h-[42px]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('رسالة ترحيبية في صفحة التواصل', 'Welcome message on Contact page')}
                  </label>
                  <textarea
                    rows={2}
                    value={social.contactNote}
                    onChange={(e) => setSocial({ ...social, contactNote: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="rounded-lg bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 min-h-[42px]"
              >
                {savingSettings
                  ? tr('جارٍ الحفظ...', 'Saving...')
                  : tr('حفظ الإعدادات والروابط', 'Save Settings & Links')}
              </button>
            </div>
          </form>

          <div className="lg:col-span-4 space-y-4 h-fit">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cloud className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {tr('المزامنة مع Supabase', 'Supabase Sync')}
                  </h2>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    cloudProvider === 'supabase' && !cloudSync?.lastError
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                  }`}
                >
                  {cloudProvider === 'supabase'
                    ? cloudSync?.lastError
                      ? tr('خطأ في المزامنة', 'Sync Error')
                      : tr('متصل', 'Connected')
                    : tr('غير مرتبط', 'Not Connected')}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {cloudProvider === 'supabase'
                  ? tr(
                      'التطبيق مهيأ للاتصال بقاعدة Supabase السحابية لحفظ المستخدمين (app_users)، التقارير (meal_reports)، والإعدادات (app_settings) بشكل دائم.',
                      'The app is configured to sync users (app_users), reports (meal_reports), and settings (app_settings) permanently with Supabase.',
                    )
                  : tr(
                      'المفاتيح غير مضافة حالياً، لذا تُحفظ البيانات مؤقتاً فقط وقد تضيع عند إعادة تشغيل الخادم. أضف SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في إعدادات الأسرار (Secrets) ثم نفّذ الملف supabase/schema.sql داخل SQL Editor في Supabase.',
                      'Credentials are not configured yet, so data is stored locally only and may reset when the server restarts. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Secrets, then run supabase/schema.sql in the Supabase SQL Editor.',
                    )}
              </p>
              {cloudSync?.lastSyncedAt && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {tr('آخر مزامنة ناجحة:', 'Last successful sync:')} {formatDateTimeArabic(cloudSync.lastSyncedAt, lang)}
                </p>
              )}
              {cloudSync?.lastError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-[11px] font-medium text-red-700 dark:text-red-300">
                  {cloudSync.lastError}
                </div>
              )}
              {cloudProvider === 'supabase' && (
                <button
                  type="button"
                  onClick={() => void handleSyncSupabaseNow()}
                  disabled={syncingSupabase}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-teal-700/30 bg-teal-50 dark:bg-teal-950/40 px-4 py-2.5 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/40 disabled:opacity-60 min-h-[40px]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingSupabase ? 'animate-spin' : ''}`} />
                  <span>
                    {syncingSupabase
                      ? tr('جارٍ المزامنة...', 'Syncing...')
                      : tr('فحص ومزامنة جميع البيانات الآن', 'Check & Sync All Data Now')}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* LIVE APP UPDATES TAB */}
      {subTab === 'updates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => void handlePublishUpdate(e)}
            className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5"
          >
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="h-4.5 w-4.5 text-teal-700 dark:text-teal-400" />
                <span>{tr('إرسال تحديث جديد للمستخدمين', 'Publish a New Update')}</span>
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {tr(
                  'بمجرد الإرسال، سيظهر إشعار فوري لجميع المستخدمين داخل التطبيق مع زر «تحديث الآن» لعرض كل ما هو جديد.',
                  'Once published, an instant banner appears to all users inside the app with an Update Now button to view what is new.',
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('عنوان التحديث', 'Update Title')}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  placeholder={tr('مثال: تحسينات في الطباعة والوضع الليلي', 'e.g., Printing and dark mode improvements')}
                  value={updateTitle}
                  onChange={(e) => setUpdateTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('رقم الإصدار', 'Version')}{' '}
                  <span className="font-normal text-slate-400">{tr('(اختياري)', '(optional)')}</span>
                </label>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={32}
                  placeholder="1.2.0"
                  value={updateVersion}
                  onChange={(e) => setUpdateVersion(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-left min-h-[42px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {tr('ما الجديد في هذا التحديث؟', "What's new in this update?")}{' '}
                <span className="font-normal text-slate-400">
                  {tr('(اكتب كل ميزة في سطر مستقل)', '(one item per line)')}
                </span>
              </label>
              <textarea
                rows={5}
                required
                minLength={3}
                maxLength={2000}
                placeholder={tr(
                  'إصلاح طباعة التقارير بشكل أفقي واضح\nإضافة زر الوضع الليلي في الأعلى\nتسريع حفظ ومراجعة الوجبات اليومية',
                  'Fixed landscape report printing\nAdded dark mode toggle button in the top bar\nImproved daily meal saving speed',
                )}
                value={updateNotes}
                onChange={(e) => setUpdateNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm leading-relaxed"
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={publishingUpdate}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 min-h-[42px]"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {publishingUpdate
                    ? tr('جارٍ الإرسال...', 'Publishing...')
                    : tr('إرسال التحديث لجميع المستخدمين', 'Publish Update to All Users')}
                </span>
              </button>
            </div>
          </form>

          <div className="lg:col-span-4 space-y-4 h-fit">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {tr('التحديث النشط حالياً', 'Current Active Update')}
                </h2>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    latestUpdate
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {latestUpdate ? latestUpdate.version : tr('لا يوجد', 'None')}
                </span>
              </div>

              {latestUpdate ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {latestUpdate.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {tr('نُشر في', 'Published on')} {formatDateTimeArabic(latestUpdate.publishedAt, lang)}
                    </p>
                  </div>
                  <div className="space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-3">
                    {splitUpdateNotes(latestUpdate.notes).map((line, i) => (
                      <div key={`${i}-${line.slice(0, 12)}`} className="flex items-start gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {line}
                        </p>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleWithdrawUpdate()}
                    disabled={removingUpdate}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-2 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/40 disabled:opacity-60 min-h-[40px]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{removingUpdate ? tr('جارٍ السحب...', 'Withdrawing...') : tr('سحب التحديث', 'Withdraw Update')}</span>
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {tr(
                    'لم يُنشر أي تحديث نشط بعد. استخدم النموذج المجاور لإرسال إشعار فوري لجميع المستخدمين.',
                    'No active update has been published yet. Use the form to broadcast an instant notification to all users.',
                  )}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit User Modal */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingUser
                  ? tr(`تعديل حساب: ${editingUser.fullName}`, `Edit Account: ${editingUser.fullName}`)
                  : tr('إضافة مستخدم جديد', 'Add New User')}
              </h2>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={tr('إغلاق', 'Close')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveUser(e)} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('الاسم الكامل', 'Full Name')}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={tr('مثال: أحمد بن علي', 'e.g., Ahmed Ben Ali')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('اسم المطعم / الوحدة', 'Dining Hall / Unit Name')}
                </label>
                <input
                  type="text"
                  required
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  placeholder={tr('مثال: مطعم الإقامة ب', 'e.g., Residence B Dining Hall')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('اسم المستخدم للدخول', 'Username')}{' '}
                  <span className="font-normal text-slate-400">
                    {tr('(حروف إنجليزية/أرقام)', '(letters/numbers)')}
                  </span>
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ahmed_01"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-left min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {editingUser
                    ? tr('كلمة مرور جديدة (اتركها فارغة لعدم التغيير)', 'New Password (leave blank to keep current)')
                    : tr('كلمة المرور (6 أحرف على الأقل)', 'Password (at least 6 characters)')}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  minLength={editingUser ? undefined : 6}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-left min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('الدور الوظيفي', 'Role')}
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  disabled={editingUser?.id === currentUser.id}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm disabled:opacity-60 min-h-[42px]"
                >
                  <option value="storekeeper">{getRoleLabel('storekeeper', lang)}</option>
                  <option value="head">{getRoleLabel('head', lang)}</option>
                  <option value="admin">{getRoleLabel('admin', lang)}</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold min-h-[42px]"
                >
                  {tr('إلغاء', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 min-h-[42px]"
                >
                  {savingUser
                    ? tr('جارٍ الحفظ...', 'Saving...')
                    : editingUser
                      ? tr('تحديث الحساب', 'Update Account')
                      : tr('إنشاء الحساب', 'Create Account')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

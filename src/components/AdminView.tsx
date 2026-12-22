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
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  type AppReleaseUpdate,
  type AppSettings,
  type CloudSyncStatus,
  type DailyReport,
  type UserPublic,
  type UserRole,
} from '../types.ts';
import { formatDateArabic, formatDateTimeArabic, formatMoney } from '../lib/format.ts';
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
        onNotify(data.error ?? 'تعذّر حفظ بيانات المستخدم.', 'err');
        return;
      }
      if (data.workspace) onWorkspaceUpdated(data.workspace);
      setUserModalOpen(false);
      if (data.syncWarning) {
        onNotify(`حُفظ الحساب محلياً لكن لم يُرفع إلى Supabase: ${data.syncWarning}`, 'err');
      } else {
        onNotify(editingUser ? 'تم تحديث بيانات المستخدم بنجاح.' : 'تم إنشاء حساب المستخدم بنجاح.', 'ok');
      }
    } catch {
      onNotify('تعذّر الاتصال بالخادم.', 'err');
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
        onNotify(data.error ?? 'تعذّر تحديث الحالة.', 'err');
        return;
      }
      if (data.workspace) onWorkspaceUpdated(data.workspace);
      if (data.syncWarning) {
        onNotify(`تحديث الحالة لم يُرفع إلى Supabase: ${data.syncWarning}`, 'err');
      } else {
        onNotify(u.active ? 'تم إيقاف الحساب.' : 'تم تفعيل الحساب.', 'ok');
      }
    } catch {
      onNotify('تعذّر الاتصال بالخادم.', 'err');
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
        onNotify(data.error ?? 'تعذّر حذف المستخدم.', 'err');
        return;
      }
      if (data.workspace) onWorkspaceUpdated(data.workspace);
      if (data.syncWarning) {
        onNotify(`حُذف محلياً لكن تعذّر الحذف من Supabase: ${data.syncWarning}`, 'err');
      } else {
        onNotify(`تم حذف حساب "${u.fullName}".`, 'ok');
      }
    } catch {
      onNotify('تعذّر الاتصال بالخادم.', 'err');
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
        onNotify(data.error ?? 'تعذّر حفظ الإعدادات.', 'err');
        return;
      }
      if (data.workspace) onWorkspaceUpdated(data.workspace);
      if (data.syncWarning) {
        onNotify(`حُفظت الإعدادات محلياً لكن لم تُرفع إلى Supabase: ${data.syncWarning}`, 'err');
      } else {
        onNotify('تم حفظ الإعدادات وروابط التواصل.', 'ok');
      }
    } catch {
      onNotify('تعذّر الاتصال بالخادم.', 'err');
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
        onNotify(data.error ?? 'تعذّرت المزامنة مع Supabase.', 'err');
        return;
      }
      onNotify(
        `تمت المزامنة مع Supabase بنجاح (${data.pushed?.users ?? 0} مستخدم، ${data.pushed?.reports ?? 0} تقرير).`,
        'ok',
      );
    } catch {
      onNotify('تعذّر الاتصال بالخادم.', 'err');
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
        onNotify(data.error ?? 'تعذّر إرسال التحديث.', 'err');
        return;
      }
      if (data.workspace) onWorkspaceUpdated(data.workspace);
      setUpdateVersion('');
      setUpdateTitle('');
      setUpdateNotes('');
      if (data.syncWarning) {
        onNotify(`أُرسل التحديث مباشرة لكن تعذّر حفظه في Supabase: ${data.syncWarning}`, 'err');
      } else {
        onNotify('تم إرسال التحديث مباشرة لجميع المستخدمين المتصلين.', 'ok');
      }
    } catch {
      onNotify('تعذّر الاتصال بالخادم.', 'err');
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
        onNotify(data.error ?? 'تعذّر سحب التحديث.', 'err');
        return;
      }
      if (data.workspace) onWorkspaceUpdated(data.workspace);
      if (data.syncWarning) {
        onNotify(`سُحب محلياً لكن تعذّر التحديث في Supabase: ${data.syncWarning}`, 'err');
      } else {
        onNotify('تم سحب إشعار التحديث بنجاح.', 'ok');
      }
    } catch {
      onNotify('تعذّر الاتصال بالخادم.', 'err');
    } finally {
      setRemovingUpdate(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
            خاصة بمدير التطبيق فقط — مخفية عن أمناء المخازن ورؤساء المصالح
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            لوحة المدير
          </h1>
        </div>
        {subTab === 'users' && (
          <button
            type="button"
            onClick={openCreateUser}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap min-h-[42px]"
          >
            <UserPlus className="h-4 w-4" />
            <span>إضافة مستخدم جديد</span>
          </button>
        )}
      </div>

      {/* Sub Tabs */}
      <div className="flex flex-wrap items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 gap-1 w-fit">
        {(
          [
            ['users', `المستخدمون (${users.length})`],
            ['reports', `تقارير الجميع (${reports.length})`],
            ['settings', 'الإعدادات والتواصل'],
            ['updates', 'التحديثات'],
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
                <p className="text-sm font-bold text-slate-900 dark:text-white">{ROLE_LABELS[r]}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{ROLE_DESCRIPTIONS[r]}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto table-scroll">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                    <th className="py-3 px-5 whitespace-nowrap">الاسم والوحدة</th>
                    <th className="py-3 px-4 whitespace-nowrap">اسم المستخدم</th>
                    <th className="py-3 px-4 whitespace-nowrap">الدور</th>
                    <th className="py-3 px-4 whitespace-nowrap">عدد التقارير</th>
                    <th className="py-3 px-4 whitespace-nowrap">آخر دخول</th>
                    <th className="py-3 px-4 whitespace-nowrap">الحالة</th>
                    <th className="py-3 px-5 whitespace-nowrap text-left">إجراءات</th>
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
                            {u.fullName} {isSelf && <span className="text-xs font-normal text-teal-700 dark:text-teal-400">(أنت)</span>}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{u.unitName}</p>
                        </td>
                        <td className="py-3 px-4 font-num text-xs font-semibold text-slate-800 dark:text-slate-200 text-right whitespace-nowrap">
                          {u.username}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {ROLE_LABELS[u.role]}
                        </td>
                        <td className="py-3 px-4 font-num text-xs text-slate-700 dark:text-slate-300 text-right whitespace-nowrap">
                          {count}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                          {u.lastLoginAt ? formatDateTimeArabic(u.lastLoginAt) : 'لم يسجل بعد'}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                          {isSelf ? (
                            <span className="text-emerald-700 dark:text-emerald-400">نشط</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleToggleActive(u)}
                              className={`underline ${u.active ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}
                            >
                              {u.active ? 'نشط' : 'موقوف'}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-5 whitespace-nowrap text-left">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditUser(u)}
                              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-400"
                              aria-label="تعديل المستخدم أو كلمة المرور"
                            >
                              <KeyRound className="h-4 w-4" />
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteUser(u)}
                                className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                aria-label="حذف المستخدم"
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
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              يمكنك مراجعة وتعديل أو حذف تقرير أي أمين مخزني أو رئيس مصلحة.
            </p>
            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium min-h-[40px]"
            >
              <option value="all">جميع المستخدمين</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} — {u.unitName}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto table-scroll">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                    <th className="py-3 px-4 whitespace-nowrap">المستخدم / الوحدة</th>
                    <th className="py-3 px-4 whitespace-nowrap">التاريخ</th>
                    <th className="py-3 px-4 whitespace-nowrap">الفطور</th>
                    <th className="py-3 px-4 whitespace-nowrap">الغداء</th>
                    <th className="py-3 px-4 whitespace-nowrap">العشاء</th>
                    <th className="py-3 px-4 whitespace-nowrap">المبلغ الكلي</th>
                    <th className="py-3 px-4 whitespace-nowrap text-left">تعديل / حذف</th>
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
                        {formatDateArabic(r.date)}
                      </td>
                      <td className="py-3 px-4 font-num text-xs text-right whitespace-nowrap">
                        {formatMoney(r.breakfast.costPerStudent, settings.currency)}
                      </td>
                      <td className="py-3 px-4 font-num text-xs text-right whitespace-nowrap">
                        {formatMoney(r.lunch.costPerStudent, settings.currency)}
                      </td>
                      <td className="py-3 px-4 font-num text-xs text-right whitespace-nowrap">
                        {formatMoney(r.dinner.costPerStudent, settings.currency)}
                      </td>
                      <td className="py-3 px-4 font-num text-xs font-semibold text-emerald-700 dark:text-emerald-400 text-right whitespace-nowrap">
                        {formatMoney(r.totalAmount, settings.currency)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-left">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditUserReport(r)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-400"
                            aria-label="تعديل التقرير"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteReport(r)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            aria-label="حذف التقرير"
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
                        لا توجد تقارير مسجلة حالياً.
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
                روابط صفحة التواصل (تظهر لجميع المستخدمين)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">فيسبوك (Facebook)</label>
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
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">إنستغرام (Instagram)</label>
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
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">يوتيوب (YouTube)</label>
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
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">تيك توك (TikTok)</label>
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
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">تيليغرام (Telegram)</label>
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
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">واتساب (رابط أو رقم مع رمز الدولة)</label>
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="213555000000 أو https://wa.me/..."
                    value={social.whatsapp}
                    onChange={(e) => setSocial({ ...social, whatsapp: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-left min-h-[42px]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">رسالة ترحيبية في صفحة التواصل</label>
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
                {savingSettings ? 'جارٍ الحفظ...' : 'حفظ الإعدادات والروابط'}
              </button>
            </div>
          </form>

          <div className="lg:col-span-4 space-y-4 h-fit">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cloud className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    المزامنة مع Supabase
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
                      ? 'خطأ في المزامنة'
                      : 'متصل'
                    : 'غير مرتبط'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {cloudProvider === 'supabase'
                  ? 'التطبيق مهيأ للاتصال بقاعدة Supabase السحابية لحفظ المستخدمين (app_users)، التقارير (meal_reports)، والإعدادات (app_settings) بشكل دائم.'
                  : 'المفاتيح غير مضافة حالياً، لذا تُحفظ البيانات مؤقتاً فقط وقد تضيع عند إعادة تشغيل الخادم. أضف SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في إعدادات الأسرار (Secrets) ثم نفّذ الملف supabase/schema.sql داخل SQL Editor في Supabase.'}
              </p>
              {cloudSync?.lastSyncedAt && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  آخر مزامنة ناجحة: {formatDateTimeArabic(cloudSync.lastSyncedAt)}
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
                  <span>{syncingSupabase ? 'جارٍ المزامنة...' : 'فحص ومزامنة جميع البيانات الآن'}</span>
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
                <span>إرسال تحديث جديد للمستخدمين</span>
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                بمجرد الإرسال، سيظهر إشعار فوري لجميع المستخدمين داخل التطبيق مع زر «تحديث الآن» لعرض كل ما هو جديد.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  عنوان التحديث
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  placeholder="مثال: تحسينات في الطباعة والوضع الليلي"
                  value={updateTitle}
                  onChange={(e) => setUpdateTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  رقم الإصدار <span className="font-normal text-slate-400">(اختياري)</span>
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
                ما الجديد في هذا التحديث؟ <span className="font-normal text-slate-400">(اكتب كل ميزة في سطر مستقل)</span>
              </label>
              <textarea
                rows={5}
                required
                minLength={3}
                maxLength={2000}
                placeholder={'إصلاح طباعة التقارير بشكل أفقي واضح\nإضافة زر الوضع الليلي في الأعلى\nتسريع حفظ ومراجعة الوجبات اليومية'}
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
                <span>{publishingUpdate ? 'جارٍ الإرسال...' : 'إرسال التحديث لجميع المستخدمين'}</span>
              </button>
            </div>
          </form>

          <div className="lg:col-span-4 space-y-4 h-fit">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  التحديث النشط حالياً
                </h2>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    latestUpdate
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {latestUpdate ? latestUpdate.version : 'لا يوجد'}
                </span>
              </div>

              {latestUpdate ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {latestUpdate.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      نُشر في {formatDateTimeArabic(latestUpdate.publishedAt)}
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
                    <span>{removingUpdate ? 'جارٍ السحب...' : 'سحب التحديث'}</span>
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  لم يُنشر أي تحديث نشط بعد. استخدم النموذج المجاور لإرسال إشعار فوري لجميع المستخدمين.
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
                {editingUser ? `تعديل حساب: ${editingUser.fullName}` : 'إضافة مستخدم جديد'}
              </h2>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveUser(e)} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">الاسم الكامل</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="مثال: أحمد بن علي"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">اسم المطعم / الوحدة</label>
                <input
                  type="text"
                  required
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  placeholder="مثال: مطعم الإقامة ب"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  اسم المستخدم للدخول <span className="font-normal text-slate-400">(حروف إنجليزية/أرقام)</span>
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
                  {editingUser ? 'كلمة مرور جديدة (اتركها فارغة لعدم التغيير)' : 'كلمة المرور (6 أحرف على الأقل)'}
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
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">الدور الوظيفي</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  disabled={editingUser?.id === currentUser.id}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm disabled:opacity-60 min-h-[42px]"
                >
                  <option value="storekeeper">أمين مخزني</option>
                  <option value="head">رئيس مصلحة</option>
                  <option value="admin">مدير التطبيق</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold min-h-[42px]"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 min-h-[42px]"
                >
                  {savingUser ? 'جارٍ الحفظ...' : editingUser ? 'تحديث الحساب' : 'إنشاء الحساب'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

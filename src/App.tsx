import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Calculator,
  KeyRound,
  LogOut,
  MessageCircle,
  Moon,
  RefreshCw,
  Shield,
  Sun,
} from 'lucide-react';
import {
  computeMealEntry,
  computeReportTotals,
  type DailyReport,
  type UserPublic,
  type WorkspacePayload,
} from './types.ts';
import { AuthScreen } from './components/AuthScreen.tsx';
import { MealEntryView } from './components/MealEntryView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { AdminView } from './components/AdminView.tsx';
import { ContactView } from './components/ContactView.tsx';
import { ChangePasswordModal } from './components/ChangePasswordModal.tsx';
import { BrandLogo } from './components/BrandLogo.tsx';
import { LiveDateTime } from './components/LiveDateTime.tsx';
import {
  AppUpdateBanner,
  ChangelogModal,
  getSeenUpdateVersion,
  setSeenUpdateVersion,
} from './components/AppUpdateBanner.tsx';
import {
  LanguageToggle,
  getBrandName,
  getDisplayAppTitle,
  getDisplayCurrency,
  getRoleLabel,
  useLanguage,
} from './lib/i18n.tsx';
import { OfflineIndicator, useOnlineStatus } from './lib/usePWAInstall.tsx';

type ActiveTab = 'meals' | 'reports' | 'admin' | 'contact';

interface OfflineQueueOp {
  id: string;
  action: 'upsert' | 'delete';
  reportId?: string;
  payload?: Record<string, unknown>;
}

const OFFLINE_CACHE_KEY = 'zaad_reports_cache_v2';
const OFFLINE_QUEUE_KEY = 'zaad_offline_queue_v2';
const THEME_KEY = 'zaad_theme';

function loadQueue(): OfflineQueueOp[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveQueue(ops: OfflineQueueOp[]): void {
  try {
    if (ops.length === 0) localStorage.removeItem(OFFLINE_QUEUE_KEY);
    else localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(ops));
  } catch {
    // ignore storage errors
  }
}

export default function App() {
  const { lang, tr } = useLanguage();
  const isOnline = useOnlineStatus();
  const [authStatus, setAuthStatus] = useState<{
    loading: boolean;
    needsSetup: boolean;
    appTitle: string;
  }>({ loading: true, needsSetup: false, appTitle: '' });

  // Optional in-memory Bearer token (never persisted in localStorage); persistent stay-signed-in uses HttpOnly cookie
  const [token, setToken] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<UserPublic | null>(null);
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('meals');
  const [reportToEdit, setReportToEdit] = useState<DailyReport | null>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [pendingOps, setPendingOps] = useState<OfflineQueueOp[]>(() => loadQueue());
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'err' } | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });
  const [seenUpdateVersion, setSeenUpdateVersionState] = useState<string | null>(() =>
    getSeenUpdateVersion(),
  );
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState<string | null>(null);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [hasSwUpdate, setHasSwUpdate] = useState(false);

  const toastTimer = useRef<number | null>(null);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const lastKnownUpdateVersionRef = useRef<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  const notify = useCallback((message: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ message, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  const applyWorkspace = useCallback((next: unknown) => {
    const payload = next as WorkspacePayload;
    if (!payload || !Array.isArray(payload.reports)) return;
    lastKnownUpdateVersionRef.current = payload.latestUpdate?.version ?? null;
    setWorkspace(payload);
    try {
      localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      let needsSetup = false;
      let appTitle = 'تكلفتي — حساب تكلفة الوجبات والتقارير';

      try {
        const statusRes = await fetch('/api/auth/status', { credentials: 'same-origin' });
        const statusType = statusRes.headers.get('content-type') ?? '';
        if (statusRes.ok && statusType.includes('application/json')) {
          const data = (await statusRes.json()) as { needsSetup?: boolean; appTitle?: string };
          needsSetup = Boolean(data.needsSetup);
          if (data.appTitle) appTitle = data.appTitle;
        }
      } catch {
        // continue to attempt session restore
      }

      try {
        const meRes = await fetch('/api/auth/me', {
          credentials: 'same-origin',
          headers: { 'X-Requested-With': 'taklufati-spa' },
        });
        const meType = meRes.headers.get('content-type') ?? '';
        if (meRes.ok && meType.includes('application/json') && active) {
          const data = (await meRes.json()) as { user?: UserPublic; workspace?: WorkspacePayload };
          if (data.user && data.workspace) {
            setCurrentUser(data.user);
            applyWorkspace(data.workspace);
            setIsAuthenticated(true);
            setAuthStatus({
              loading: false,
              needsSetup: false,
              appTitle: data.workspace.settings.appTitle || appTitle,
            });
            return;
          }
        }
      } catch {
        // no network or session unavailable
      }

      if (!active) return;
      setAuthStatus({
        loading: false,
        needsSetup,
        appTitle,
      });
    }

    void bootstrapSession();
    return () => {
      active = false;
    };
  }, [applyWorkspace]);

  const authFetch = useCallback(
    async (url: string, init: RequestInit = {}): Promise<Response> => {
      const headers = new Headers(init.headers);
      headers.set('X-Requested-With', 'taklufati-spa');
      if (token) headers.set('Authorization', `Bearer ${token}`);
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, {
        ...init,
        credentials: 'same-origin',
        headers,
      });
      if (res.status === 401) {
        setToken(null);
        setIsAuthenticated(false);
        setCurrentUser(null);
        notify(
          tr(
            'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.',
            'Your session expired. Please sign in again.',
          ),
          'err',
        );
      }
      return res;
    },
    [token, notify, tr],
  );

  // Flush offline queue automatically when online
  const flushOfflineQueue = useCallback(async () => {
    if (!isAuthenticated || !navigator.onLine) return;
    const ops = loadQueue();
    if (ops.length === 0) return;
    setSyncing(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'taklufati-spa',
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/reports/sync', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ operations: ops }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          syncedCount?: number;
          workspace?: WorkspacePayload;
          syncWarning?: string;
        };
        saveQueue([]);
        setPendingOps([]);
        if (data.workspace) applyWorkspace(data.workspace);
        if (data.syncWarning) {
          notify(
            tr(
              `تمت المزامنة مع الخادم لكن تعذّر الحفظ في Supabase: ${data.syncWarning}`,
              `Synced to server, but Supabase sync failed: ${data.syncWarning}`,
            ),
            'err',
          );
        } else if ((data.syncedCount ?? 0) > 0) {
          notify(
            tr(
              `تمت مزامنة ${data.syncedCount} تقرير مع الخادم بنجاح.`,
              `Synced ${data.syncedCount} report(s) with the server.`,
            ),
            'ok',
          );
        }
      }
    } catch {
      // keep queued until next reconnect
    } finally {
      setSyncing(false);
    }
  }, [isAuthenticated, token, applyWorkspace, notify, tr]);

  useEffect(() => {
    if (isOnline && isAuthenticated && pendingOps.length > 0) {
      void flushOfflineQueue();
    }
  }, [isOnline, isAuthenticated, pendingOps.length, flushOfflineQueue]);

  // Real-time SSE sync via same-origin cookie + optional Bearer fetch stream
  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();

    async function listenEvents() {
      try {
        const headers: Record<string, string> = {
          'X-Requested-With': 'taklufati-spa',
        };
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/events', {
          credentials: 'same-origin',
          headers,
          signal: controller.signal,
        });
        const eventContentType = res.headers.get('content-type') ?? '';
        if (!res.ok || !res.body || !eventContentType.includes('text/event-stream')) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';
          for (const block of blocks) {
            if (block.includes('event: app_update')) {
              const prevVersion = lastKnownUpdateVersionRef.current;
              const wsRes = await fetch('/api/workspace', {
                credentials: 'same-origin',
                headers,
                signal: controller.signal,
              });
              if (wsRes.ok) {
                const nextWs = (await wsRes.json()) as WorkspacePayload;
                const nextVersion = nextWs.latestUpdate?.version ?? null;
                applyWorkspace(nextWs);
                if (nextVersion && nextVersion !== prevVersion) {
                  setDismissedUpdateVersion(null);
                  notify(tr('يوجد تحديث جديد متاح للتطبيق!', 'A new app update is available!'), 'ok');
                }
              }
            } else if (block.includes('event: sync')) {
              const wsRes = await fetch('/api/workspace', {
                credentials: 'same-origin',
                headers,
                signal: controller.signal,
              });
              if (wsRes.ok) applyWorkspace(await wsRes.json());
            }
          }
        }
      } catch {
        // stream closed
      }
    }

    void listenEvents();
    return () => controller.abort();
  }, [isAuthenticated, token, applyWorkspace, notify, tr]);

  // Refresh workspace when returning to the tab (keeps Vercel serverless deployments synced without long SSE streams)
  useEffect(() => {
    if (!isAuthenticated) return;
    let lastRefreshAt = Date.now();
    const MIN_REFRESH_INTERVAL_MS = 15000;

    const refreshOnReturn = () => {
      if (document.visibilityState === 'hidden' || !navigator.onLine) return;
      if (Date.now() - lastRefreshAt < MIN_REFRESH_INTERVAL_MS) return;
      lastRefreshAt = Date.now();

      const headers: Record<string, string> = { 'X-Requested-With': 'taklufati-spa' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const prevVersion = lastKnownUpdateVersionRef.current;
      void fetch('/api/workspace', { credentials: 'same-origin', headers })
        .then(async (res) => {
          if (!res.ok || !(res.headers.get('content-type') ?? '').includes('application/json')) return;
          const nextWs = (await res.json()) as WorkspacePayload;
          const nextVersion = nextWs.latestUpdate?.version ?? null;
          applyWorkspace(nextWs);
          if (nextVersion && nextVersion !== prevVersion) {
            setDismissedUpdateVersion(null);
            notify(tr('يوجد تحديث جديد متاح للتطبيق!', 'A new app update is available!'), 'ok');
          }
        })
        .catch(() => {
          // ignore transient network errors
        });
    };

    window.addEventListener('focus', refreshOnReturn);
    document.addEventListener('visibilitychange', refreshOnReturn);
    return () => {
      window.removeEventListener('focus', refreshOnReturn);
      document.removeEventListener('visibilitychange', refreshOnReturn);
    };
  }, [isAuthenticated, token, applyWorkspace, notify, tr]);

  // Detect real Service Worker / build updates safely
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    let active = true;
    let registrationRef: ServiceWorkerRegistration | undefined;

    const handleInstalling = (worker: ServiceWorker | null) => {
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (!active) return;
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          waitingWorkerRef.current = worker;
          setHasSwUpdate(true);
        }
      });
    };

    const onUpdateFound = () => {
      if (registrationRef) handleInstalling(registrationRef.installing);
    };

    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (!active || !reg) return;
        registrationRef = reg;
        if (reg.waiting && navigator.serviceWorker.controller) {
          waitingWorkerRef.current = reg.waiting;
          setHasSwUpdate(true);
        }
        reg.addEventListener('updatefound', onUpdateFound);
      })
      .catch(() => {
        // ignore SW errors in unsupported contexts
      });

    return () => {
      active = false;
      registrationRef?.removeEventListener('updatefound', onUpdateFound);
    };
  }, []);

  const handleApplySwUpdate = useCallback(async () => {
    try {
      const worker = waitingWorkerRef.current;
      if (worker) {
        worker.postMessage({ type: 'SKIP_WAITING' });
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // proceed to reload anyway
    }
    window.location.reload();
  }, []);

  const handleTriggerUpdate = useCallback(async () => {
    setApplyingUpdate(true);
    try {
      let latest = workspace?.latestUpdate ?? null;
      if (isAuthenticated && navigator.onLine) {
        const wsRes = await authFetch('/api/workspace');
        if (wsRes.ok) {
          const nextWs = (await wsRes.json()) as WorkspacePayload;
          applyWorkspace(nextWs);
          latest = nextWs.latestUpdate ?? null;
        }
      }
      if (latest) {
        setSeenUpdateVersion(latest.version);
        setSeenUpdateVersionState(latest.version);
        setDismissedUpdateVersion(null);
        setChangelogOpen(true);
      } else if (hasSwUpdate) {
        await handleApplySwUpdate();
      } else {
        notify(tr('التطبيق محدث بالفعل إلى آخر إصدار.', 'The app is already up to date.'), 'ok');
      }
    } catch {
      if (hasSwUpdate) {
        await handleApplySwUpdate();
      } else {
        notify(
          tr('تعذّر جلب تفاصيل التحديث حالياً.', 'Unable to load update details right now.'),
          'err',
        );
      }
    } finally {
      setApplyingUpdate(false);
    }
  }, [workspace?.latestUpdate, isAuthenticated, authFetch, applyWorkspace, hasSwUpdate, handleApplySwUpdate, notify, tr]);

  const handleSaveReport = useCallback(
    async (input: {
      reportId?: string;
      ownerId?: string;
      date: string;
      breakfast: { cookedMeals: number; servedMeals: number; studentCount: number; amount: number; ingredients?: string };
      lunch: { cookedMeals: number; servedMeals: number; studentCount: number; amount: number; ingredients?: string };
      dinner: { cookedMeals: number; servedMeals: number; studentCount: number; amount: number; ingredients?: string };
      notes: string;
    }): Promise<boolean> => {
      if (!currentUser || !workspace) return false;
      const clientId = input.reportId ?? `rep-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const payload = { ...input, clientId };

      if (!navigator.onLine) {
        // Save locally & queue for sync when back online
        const bf = computeMealEntry(input.breakfast);
        const lu = computeMealEntry(input.lunch);
        const dn = computeMealEntry(input.dinner);
        const totals = computeReportTotals(bf, lu, dn);
        const nowIso = new Date().toISOString();
        const localReport: DailyReport = {
          id: clientId,
          ownerId: input.ownerId ?? currentUser.id,
          ownerName: currentUser.fullName,
          ownerUsername: currentUser.username,
          ownerRole: currentUser.role,
          unitName: currentUser.unitName,
          date: input.date,
          breakfast: bf,
          lunch: lu,
          dinner: dn,
          ...totals,
          notes: input.notes,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const nextReports = input.reportId
          ? workspace.reports.map((r) => (r.id === input.reportId ? localReport : r))
          : [localReport, ...workspace.reports];
        applyWorkspace({ ...workspace, reports: nextReports });

        const nextQueue: OfflineQueueOp[] = [
          ...loadQueue(),
          { id: clientId, action: 'upsert', reportId: input.reportId, payload },
        ];
        saveQueue(nextQueue);
        setPendingOps(nextQueue);
        notify('تم الحفظ محلياً — سيُرفع التقرير تلقائياً عند توفر الإنترنت.', 'ok');
        return true;
      }

      try {
        const res = await authFetch(
          input.reportId ? `/api/reports/${input.reportId}` : '/api/reports',
          {
            method: input.reportId ? 'PUT' : 'POST',
            body: JSON.stringify(payload),
          },
        );
        const data = (await res.json()) as {
          error?: string;
          workspace?: WorkspacePayload;
          syncWarning?: string;
        };
        if (!res.ok) {
          notify(data.error ?? 'تعذّر حفظ التقرير.', 'err');
          return false;
        }
        if (data.workspace) applyWorkspace(data.workspace);
        if (data.syncWarning) {
          notify(`حُفظ مؤقتاً لكن لم يُرفع إلى Supabase: ${data.syncWarning}`, 'err');
        } else {
          notify(input.reportId ? 'تم تعديل التقرير وحفظه بنجاح.' : 'تم حفظ تقرير اليوم وحساب التكلفة.', 'ok');
        }
        return true;
      } catch {
        notify('تعذّر الاتصال بالخادم، تحقق من الإنترنت.', 'err');
        return false;
      }
    },
    [currentUser, workspace, authFetch, applyWorkspace, notify],
  );

  const handleDeleteReport = useCallback(
    async (report: DailyReport) => {
      if (!workspace) return;
      if (!navigator.onLine) {
        applyWorkspace({
          ...workspace,
          reports: workspace.reports.filter((r) => r.id !== report.id),
        });
        const nextQueue: OfflineQueueOp[] = [
          ...loadQueue(),
          { id: `del-${Date.now()}`, action: 'delete', reportId: report.id },
        ];
        saveQueue(nextQueue);
        setPendingOps(nextQueue);
        notify('تم الحذف محلياً — سيُزامَن عند عودة الإنترنت.', 'ok');
        return;
      }

      try {
        const res = await authFetch(`/api/reports/${report.id}`, { method: 'DELETE' });
        const data = (await res.json()) as {
          error?: string;
          workspace?: WorkspacePayload;
          syncWarning?: string;
        };
        if (!res.ok) {
          notify(data.error ?? 'تعذّر حذف التقرير.', 'err');
          return;
        }
        if (data.workspace) applyWorkspace(data.workspace);
        if (data.syncWarning) {
          notify(`حُذف مؤقتاً لكن لم يُحذف من Supabase: ${data.syncWarning}`, 'err');
        } else {
          notify('تم حذف التقرير بنجاح.', 'ok');
        }
      } catch {
        notify('تعذّر الاتصال بالخادم.', 'err');
      }
    },
    [workspace, authFetch, applyWorkspace, notify],
  );

  const handleAuthenticated = (newToken: string, user: UserPublic, ws: WorkspacePayload) => {
    setToken(newToken);
    setIsAuthenticated(true);
    setCurrentUser(user);
    applyWorkspace(ws);
    setAuthStatus((prev) => ({ ...prev, needsSetup: false, appTitle: ws.settings.appTitle }));
    setActiveTab('meals');
    notify(`مرحباً ${user.fullName}`, 'ok');
  };

  const handleLogout = async () => {
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'taklufati-spa',
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
      });
    } catch {
      // ignore
    }
    setToken(null);
    setIsAuthenticated(false);
    setCurrentUser(null);
    setWorkspace(null);
    setActiveTab('meals');
    setReportToEdit(null);
    try {
      localStorage.removeItem(OFFLINE_CACHE_KEY);
    } catch {
      // ignore
    }
    try {
      const res = await fetch('/api/auth/status', { credentials: 'same-origin' });
      if (res.ok && (res.headers.get('content-type') ?? '').includes('application/json')) {
        const data = (await res.json()) as { needsSetup?: boolean; appTitle?: string };
        setAuthStatus({
          loading: false,
          needsSetup: Boolean(data.needsSetup),
          appTitle: data.appTitle ?? 'تكلفتي — حساب تكلفة الوجبات والتقارير',
        });
      }
    } catch {
      // ignore
    }
  };

  if (authStatus.loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] dark:bg-slate-950">
        <div className="text-center">
          <div className="flex justify-center">
            <BrandLogo size={48} />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-400">
            {tr('جارٍ تحميل تكلفتي...', 'Loading Taklufati...')}
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !currentUser || !workspace) {
    return (
      <>
        <AuthScreen
          needsSetup={authStatus.needsSetup}
          appTitle={authStatus.appTitle}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onAuthenticated={handleAuthenticated}
        />
        <OfflineIndicator />
      </>
    );
  }

  const isAdmin = currentUser.role === 'admin';
  const brandName = getBrandName(lang);
  const displayTitle = getDisplayAppTitle(workspace.settings.appTitle, lang);
  const displayCurrency = getDisplayCurrency(workspace.settings.currency, lang);
  const roleLabel = getRoleLabel(currentUser.role, lang);

  // Admin panel tab is STRICTLY excluded for storekeepers and department heads
  const navItems: Array<{ id: ActiveTab; label: string; shortLabel: string; icon: typeof Calculator }> = [
    { id: 'meals', label: tr('الوجبات اليومية', 'Daily Meals'), shortLabel: tr('الوجبات', 'Meals'), icon: Calculator },
    { id: 'reports', label: tr('التقارير', 'Reports'), shortLabel: tr('التقارير', 'Reports'), icon: BarChart3 },
    ...(isAdmin
      ? [{ id: 'admin' as const, label: tr('لوحة المدير', 'Admin Panel'), shortLabel: tr('المدير', 'Admin'), icon: Shield }]
      : []),
    { id: 'contact', label: tr('تواصل معي', 'Contact'), shortLabel: tr('تواصل', 'Contact'), icon: MessageCircle },
  ];

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-slate-950 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:w-64 md:flex-col border-e border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 sticky top-0 h-screen">
        <div className="px-5 py-5 flex items-center gap-3 border-b border-slate-100 dark:border-slate-800">
          <BrandLogo size={38} />
          <div className="min-w-0">
            <p className="font-display text-lg font-bold text-slate-900 dark:text-white leading-tight truncate">
              {brandName}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {roleLabel}
            </p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap min-h-[44px] ${
                  active
                    ? 'bg-teal-700/10 text-teal-800 dark:bg-teal-400/15 dark:text-teal-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          {pendingOps.length > 0 && (
            <button
              type="button"
              onClick={() => void flushOfflineQueue()}
              disabled={syncing || !isOnline}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 min-h-[40px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{tr(`مزامنة (${pendingOps.length})`, `Sync (${pendingOps.length})`)}</span>
            </button>
          )}
          <div className="flex items-center justify-between gap-2 px-2 py-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{currentUser.fullName}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{currentUser.unitName}</p>
            </div>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              aria-label={tr('تبديل المظهر', 'Toggle theme')}
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswordModal(true)}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[40px]"
          >
            <KeyRound className="h-4 w-4" />
            <span>{tr('تغيير كلمة المرور', 'Change Password')}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[40px]"
          >
            <LogOut className="h-4 w-4" />
            <span>{tr('تسجيل الخروج', 'Sign Out')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print hidden md:flex sticky top-0 z-20 h-14 px-6 lg:px-8 items-center justify-between gap-4 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
              {displayTitle}
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <LiveDateTime variant="bar" />
            <LanguageToggle />
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={
                darkMode
                  ? tr('تفعيل الوضع النهاري', 'Enable light mode')
                  : tr('تفعيل الوضع الليلي', 'Enable dark mode')
              }
              title={
                darkMode
                  ? tr('تفعيل الوضع النهاري', 'Enable light mode')
                  : tr('تفعيل الوضع الليلي', 'Enable dark mode')
              }
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors min-w-[36px] min-h-[36px]"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4 text-slate-600" />}
            </button>
          </div>
        </header>

        <header className="no-print md:hidden sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="h-12 px-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <BrandLogo size={26} />
              <span className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white whitespace-nowrap truncate">
                {brandName} · {roleLabel}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {pendingOps.length > 0 && (
                <button
                  type="button"
                  onClick={() => void flushOfflineQueue()}
                  className="rounded-lg p-2 text-amber-600 min-w-[36px] min-h-[36px] flex items-center justify-center"
                  aria-label={tr('مزامنة التقارير', 'Sync reports')}
                >
                  <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                </button>
              )}
              <LanguageToggle compact className="min-w-0 px-1.5 min-h-[34px]" />
              <button
                type="button"
                onClick={() => setShowPasswordModal(true)}
                className="rounded-lg p-2 text-slate-600 dark:text-slate-300 min-w-[36px] min-h-[36px] flex items-center justify-center"
                aria-label={tr('تغيير كلمة المرور', 'Change password')}
              >
                <KeyRound className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className="rounded-lg p-2 text-slate-600 dark:text-slate-300 min-w-[36px] min-h-[36px] flex items-center justify-center"
                aria-label={tr('تبديل المظهر', 'Toggle theme')}
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="rounded-lg p-2 text-slate-600 dark:text-slate-300 min-w-[36px] min-h-[36px] flex items-center justify-center"
                aria-label={tr('تسجيل الخروج', 'Sign out')}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="px-4 py-1.5 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50">
            <LiveDateTime variant="compact" />
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-8">
          <AppUpdateBanner
            latestUpdate={workspace.latestUpdate ?? null}
            hasSwUpdate={hasSwUpdate}
            isNewAnnouncement={Boolean(
              workspace.latestUpdate &&
                workspace.latestUpdate.version !== seenUpdateVersion &&
                workspace.latestUpdate.version !== dismissedUpdateVersion,
            )}
            updating={applyingUpdate}
            onUpdateClick={() => void handleTriggerUpdate()}
            onDismiss={
              workspace.latestUpdate
                ? () => setDismissedUpdateVersion(workspace.latestUpdate!.version)
                : undefined
            }
          />

          {activeTab === 'meals' && (
            <MealEntryView
              reports={workspace.reports}
              users={workspace.users}
              currentUser={currentUser}
              currency={displayCurrency}
              initialEditReport={reportToEdit}
              onClearInitialEditReport={() => setReportToEdit(null)}
              onSaveReport={handleSaveReport}
              onDeleteReport={handleDeleteReport}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              reports={workspace.reports}
              users={workspace.users}
              currentUser={currentUser}
              appTitle={displayTitle}
              currency={displayCurrency}
              onNotify={notify}
            />
          )}

          {activeTab === 'admin' && isAdmin && (
            <AdminView
              users={workspace.users}
              reports={workspace.reports}
              settings={workspace.settings}
              appTitle={displayTitle}
              latestUpdate={workspace.latestUpdate ?? null}
              cloudProvider={workspace.cloudProvider}
              cloudSync={workspace.cloudSync}
              currentUser={currentUser}
              authFetch={authFetch}
              onWorkspaceUpdated={applyWorkspace}
              onEditUserReport={(rep) => {
                setReportToEdit(rep);
                setActiveTab('meals');
              }}
              onDeleteReport={handleDeleteReport}
              onNotify={notify}
            />
          )}

          {activeTab === 'contact' && (
            <ContactView
              appTitle={displayTitle}
              socialLinks={workspace.settings.socialLinks}
              isAdmin={isAdmin}
              onOpenAdminSettings={isAdmin ? () => setActiveTab('admin') : undefined}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        className={`no-print md:hidden fixed bottom-0 inset-x-0 z-30 h-14 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid items-center ${
          navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
        }`}
        aria-label={tr('التنقل الرئيسي', 'Primary navigation')}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
                active ? 'text-teal-700 dark:text-teal-400 font-semibold' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-[19px] w-[19px]" />
              <span className="text-[10px] whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-lg px-4 py-2.5 text-xs font-semibold shadow-lg whitespace-nowrap ${
            toast.tone === 'err'
              ? 'bg-red-700 text-white'
              : 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
          }`}
        >
          {toast.message}
        </div>
      )}

      {showPasswordModal && (
        <ChangePasswordModal
          username={currentUser.username}
          authFetch={authFetch}
          onTokenRotated={(newToken) => setToken(newToken)}
          onClose={() => setShowPasswordModal(false)}
          onNotify={notify}
        />
      )}

      {changelogOpen && workspace.latestUpdate && (
        <ChangelogModal
          update={workspace.latestUpdate}
          hasSwUpdate={hasSwUpdate}
          onApplySwUpdate={() => void handleApplySwUpdate()}
          onClose={() => setChangelogOpen(false)}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}

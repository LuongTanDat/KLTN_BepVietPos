import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { DemoRoleTopBar, LoginModal, parseStoreInfo, StoreInfoContext } from './components/SharedUI';
import { apiGet, apiPatch, apiPost } from './lib/api';
import CustomerPortal from './portals/CustomerPortal';
import StaffPortal from './portals/StaffPortal';
import CashierPortal from './portals/CashierPortal';
import KitchenPortal from './portals/KitchenPortal';
import ManagerPortal from './portals/ManagerPortal';
import OwnerPortal from './portals/OwnerPortal';
import SupportPortal from './portals/SupportPortal';

export default function App() {
  const [bootstrap, setBootstrap] = useState(null);
  const [loadingBoot, setLoadingBoot] = useState(true);
  const [session, setSession] = useState(() => {
    try {
      const raw = localStorage.getItem('bepviet_session');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [lang, setLang] = useState(() => localStorage.getItem('bepviet_lang') || 'vi');
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await apiGet('/api/bootstrap');
      setBootstrap(data);
    } catch (err) {
      console.error('Bootstrap error:', err);
    } finally {
      setLoadingBoot(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const loadNotifications = useCallback(async () => {
    const role = session?.account?.role_code || '';
    if (!role || role === 'CUSTOMER') return;
    try {
      const d = await apiGet(`/api/notifications?role=${role}`);
      setNotifications(d.notifications || []);
    } catch {
      // ignore
    }
  }, [session?.account?.role_code]);

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 10000);
    return () => clearInterval(timer);
  }, [loadNotifications]);

  const handleLogin = async (username, password) => {
    const res = await apiPost('/api/auth/login', { username, password });
    setSession(res);
    localStorage.setItem('bepviet_session', JSON.stringify(res));
    showToast(`Đăng nhập thành công: ${res.account.role_name} (${res.account.username})`);
    return res;
  };

  const handleQuickSwitchRole = async (username, password = '123') => {
    try {
      await handleLogin(username, password);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSelectProfile = (profile) => {
    setSession((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, activeProfile: profile };
      localStorage.setItem('bepviet_session', JSON.stringify(updated));
      return updated;
    });
    showToast(`Đã chuyển hồ sơ trực ca: ${profile.name} (${profile.title})`);
  };

  const storeInfo = useMemo(() => parseStoreInfo(bootstrap?.settings), [bootstrap?.settings]);

  useEffect(() => {
    document.title = `${storeInfo.brandName} | Hệ thống Website & Quản lý Quán ăn ${storeInfo.brandName} POS`;
  }, [storeInfo.brandName]);

  const handleLogout = () => {
    setSession(null);
    localStorage.removeItem('bepviet_session');
    showToast(`Đã đăng xuất – Trở về Trang chủ Khách hàng ${storeInfo.brandName}`);
  };

  const handleToggleLang = () => {
    setLang((prev) => {
      const next = prev === 'vi' ? 'en' : 'vi';
      localStorage.setItem('bepviet_lang', next);
      return next;
    });
  };

  const handleMarkNotificationsRead = async () => {
    const role = session?.account?.role_code || '';
    await apiPatch('/api/notifications/read-all', { role });
    loadNotifications();
  };

  if (loadingBoot && !bootstrap) {
    return (
      <div className="min-h-screen bg-[#FBF8F3] flex flex-col items-center justify-center gap-3">
        <div className="w-11 h-11 rounded-full border-4 border-[#0B5B33] border-t-amber-400 animate-spin" />
        <div className="font-extrabold text-[#0B5B33] text-sm">
          Đang khởi tạo Hệ thống Thương hiệu Bếp Việt POS...
        </div>
      </div>
    );
  }

  const roleCode = session?.account?.role_code || 'CUSTOMER';

  const sharedProps = {
    bootstrap,
    session,
    onQuickSwitchRole: handleQuickSwitchRole,
    onSelectProfile: handleSelectProfile,
    onOpenLogin: () => setLoginModalOpen(true),
    onLogout: handleLogout,
    notifications,
    onMarkNotificationsRead: handleMarkNotificationsRead,
    onRefreshBootstrap: loadBootstrap,
    lang,
    onToggleLang: handleToggleLang,
    showToast,
  };

  let ActivePortalComponent = CustomerPortal;
  if (roleCode === 'STAFF') ActivePortalComponent = StaffPortal;
  else if (roleCode === 'CASHIER') ActivePortalComponent = CashierPortal;
  else if (roleCode === 'KITCHEN') ActivePortalComponent = KitchenPortal;
  else if (roleCode === 'MANAGER') ActivePortalComponent = ManagerPortal;
  else if (roleCode === 'SUPPORT') ActivePortalComponent = SupportPortal;
  else if (roleCode === 'OWNER') ActivePortalComponent = OwnerPortal;

  return (
    <StoreInfoContext.Provider value={storeInfo}>
    <div className="min-h-screen flex flex-col overflow-x-clip">
      {/* Slim Non-Overlapping Top Demo Role Switcher Strip */}
      <DemoRoleTopBar
        roleCode={roleCode}
        onQuickSwitchRole={handleQuickSwitchRole}
        onOpenLogin={() => setLoginModalOpen(true)}
        lang={lang}
      />

      <div className="flex-1 pt-[36px]">
        <ActivePortalComponent {...sharedProps} />
      </div>

      {/* Global Toast Notification — Bottom-anchored so it NEVER covers top RoleShell header controls */}
      {toast && (
        <div key={toast.id} className="bv-toast-in fixed bottom-16 md:bottom-5 left-3 right-3 sm:left-auto sm:right-5 z-50 sm:max-w-md">
          <div
            className={`relative overflow-hidden px-3.5 py-2.5 rounded-2xl shadow-[0_14px_32px_-8px_rgba(0,0,0,0.28)] border flex items-center gap-2.5 text-xs font-bold backdrop-blur-md ${
              toast.type === 'error'
                ? 'bg-red-600/95 text-white border-red-400/60'
                : 'bg-[#094D2B]/95 text-white border-emerald-400/40'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-200" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-amber-300" />
            )}
            <span className="flex-1 min-w-0 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Đóng thông báo"
              className="p-0.5 rounded-full hover:bg-white/15 text-white/80 hover:text-white shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <span
              className={`bv-toast-bar absolute bottom-0 left-0 h-0.5 ${
                toast.type === 'error' ? 'bg-red-200/80' : 'bg-amber-300/90'
              }`}
            />
          </div>
        </div>
      )}

      {/* Official Accounts & Login Modal */}
      <LoginModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onLoginSubmit={handleLogin}
        currentAccount={session?.account}
      />
    </div>
    </StoreInfoContext.Provider>
  );
}

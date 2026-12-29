import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  Users,
  PhoneCall,
  GraduationCap,
  BookOpen,
  Layers,
  IndianRupee,
  UserCheck,
  CalendarCheck,
  CalendarDays,
  MessageSquare,
  BarChart3,
  Bell,
  CreditCard,
  Settings,
  ShieldCheck,
  Menu,
  X,
  Sun,
  Moon,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { setApiToken, apiRequest } from './lib/api';
import { hasPermission } from './shared/domain';
import type {
  AppNotification,
  AuthSession,
  Institute,
  InstituteSettings,
  ResourceModule,
} from './shared/types';
import { AuthScreen, CoachFlowMark } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { LeadsView } from './components/LeadsView';
import { FollowUpsView } from './components/FollowUpsView';
import { StudentsView } from './components/StudentsView';
import { CoursesBatchesView } from './components/CoursesBatchesView';
import { FeesView } from './components/FeesView';
import { CounsellorsView } from './components/CounsellorsView';
import { AttendanceView, TimetableView } from './components/AttendanceTimetableViews';
import { ReportsView, CommunicationsView, NotificationsView } from './components/ReportsCommsViews';
import { BillingView, SettingsView, SuperAdminView } from './components/AdminSettingsBillingViews';
import { ToastBanner } from './components/ui';

type NavItem = {
  id: string;
  label: string;
  module: ResourceModule;
  icon: React.ComponentType<{ className?: string }>;
};

const NAV_ITEMS: NavItem[] = [
  { id: 'super_admin', label: 'Super Admin', module: 'super_admin', icon: ShieldCheck },
  { id: 'dashboard', label: 'Dashboard', module: 'dashboard', icon: LayoutDashboard },
  { id: 'leads', label: 'Leads CRM', module: 'leads', icon: Users },
  { id: 'follow_ups', label: 'Follow-ups', module: 'follow_ups', icon: PhoneCall },
  { id: 'students', label: 'Students', module: 'students', icon: GraduationCap },
  { id: 'courses', label: 'Courses', module: 'courses', icon: BookOpen },
  { id: 'batches', label: 'Batches', module: 'batches', icon: Layers },
  { id: 'fees', label: 'Fees & Payments', module: 'fees', icon: IndianRupee },
  { id: 'counsellors', label: 'Counsellors', module: 'counsellors', icon: UserCheck },
  { id: 'attendance', label: 'Attendance', module: 'attendance', icon: CalendarCheck },
  { id: 'timetable', label: 'Timetable', module: 'timetable', icon: CalendarDays },
  { id: 'communications', label: 'WhatsApp & Email', module: 'communications', icon: MessageSquare },
  { id: 'reports', label: 'Reports', module: 'reports', icon: BarChart3 },
  { id: 'notifications', label: 'Notifications', module: 'notifications', icon: Bell },
  { id: 'billing', label: 'Billing', module: 'billing', icon: CreditCard },
  { id: 'settings', label: 'Settings', module: 'settings', icon: Settings },
];

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  function handleAuthenticated(next: AuthSession) {
    setApiToken(next.token);
    setSession(next);
    if (next.user.role === 'super_admin') {
      setActiveTab('super_admin');
    } else if (next.user.role === 'teacher') {
      setActiveTab('attendance');
    } else if (next.user.role === 'accountant') {
      setActiveTab('fees');
    } else if (next.user.role === 'student') {
      setActiveTab('students');
    } else {
      setActiveTab('dashboard');
    }
    if (next.user.instituteId) {
      apiRequest<AppNotification[]>('/notifications')
        .then((list) => setUnreadCount(list.filter((n) => !n.read).length))
        .catch(() => {});
    }
  }

  function handleLogout() {
    setApiToken(null);
    setSession(null);
    setUnreadCount(0);
    setMobileOpen(false);
  }

  if (!session) {
    return (
      <>
        <AuthScreen
          onAuthenticated={handleAuthenticated}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((d) => !d)}
        />
        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  const role = session.user.role;
  const visibleNav = NAV_ITEMS.filter((item) => {
    if (role === 'super_admin') return item.id === 'super_admin';
    if (item.id === 'super_admin') return false;
    return hasPermission(role, item.module, 'read');
  });

  const activeNav = visibleNav.find((n) => n.id === activeTab) || visibleNav[0];
  const instName = session.institute?.name || 'ScaleStack Platform';

  function renderMainContent() {
    if (!session) return null;
    if (activeTab === 'super_admin' && role === 'super_admin') {
      return <SuperAdminView onToast={showToast} />;
    }
    switch (activeTab) {
      case 'dashboard':
        return (
          <DashboardView
            instituteName={instName}
            isDemo={Boolean(session.institute?.isDemo)}
            onNavigate={(tab) => setActiveTab(tab)}
          />
        );
      case 'leads':
        return (
          <LeadsView
            onToast={showToast}
            canCreate={hasPermission(role, 'leads', 'create')}
            canEdit={hasPermission(role, 'leads', 'edit')}
            canDelete={hasPermission(role, 'leads', 'delete')}
            canExport={hasPermission(role, 'leads', 'export')}
            canConvert={hasPermission(role, 'students', 'create')}
          />
        );
      case 'follow_ups':
        return (
          <FollowUpsView
            onToast={showToast}
            canCreate={hasPermission(role, 'follow_ups', 'create')}
            canEdit={hasPermission(role, 'follow_ups', 'edit')}
          />
        );
      case 'students':
        return (
          <StudentsView
            institute={session.institute}
            onToast={showToast}
            canCreate={hasPermission(role, 'students', 'create')}
            canEdit={hasPermission(role, 'students', 'edit')}
            canExport={hasPermission(role, 'students', 'export')}
          />
        );
      case 'courses':
        return (
          <CoursesBatchesView
            mode="courses"
            onToast={showToast}
            canCreate={hasPermission(role, 'courses', 'create')}
            canDelete={hasPermission(role, 'courses', 'delete')}
          />
        );
      case 'batches':
        return (
          <CoursesBatchesView
            mode="batches"
            onToast={showToast}
            canCreate={hasPermission(role, 'batches', 'create')}
            canDelete={hasPermission(role, 'batches', 'delete')}
          />
        );
      case 'fees':
        return (
          <FeesView
            institute={session.institute}
            onToast={showToast}
            canCreate={hasPermission(role, 'fees', 'create')}
            canExport={hasPermission(role, 'fees', 'export')}
          />
        );
      case 'counsellors':
        return <CounsellorsView onToast={showToast} />;
      case 'attendance':
        return (
          <AttendanceView
            onToast={showToast}
            canMark={hasPermission(role, 'attendance', 'create')}
          />
        );
      case 'timetable':
        return (
          <TimetableView
            onToast={showToast}
            canCreate={hasPermission(role, 'timetable', 'create')}
            canDelete={hasPermission(role, 'timetable', 'delete')}
          />
        );
      case 'communications':
        return <CommunicationsView onToast={showToast} />;
      case 'reports':
        return <ReportsView instituteName={instName} onToast={showToast} />;
      case 'notifications':
        return <NotificationsView onToast={showToast} onCountChange={setUnreadCount} />;
      case 'billing':
        return <BillingView onToast={showToast} canEdit={hasPermission(role, 'billing', 'edit')} />;
      case 'settings':
        return (
          <SettingsView
            onToast={showToast}
            onInstituteUpdated={(inst: Institute, settings: InstituteSettings) =>
              setSession((prev) => (prev ? { ...prev, institute: inst, settings } : prev))
            }
          />
        );
      default:
        return (
          <DashboardView
            instituteName={instName}
            isDemo={Boolean(session.institute?.isDemo)}
            onNavigate={(tab) => setActiveTab(tab)}
          />
        );
    }
  }

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-[#0B1526] dark:bg-[#070D19] text-slate-200 border-r border-[#182741]">
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#182741] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <CoachFlowMark className="w-8 h-8 shrink-0" />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white tracking-tight truncate">CoachFlow</div>
              <div className="text-[10px] text-blue-200/70 truncate">ScaleStack Technologies</div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-md text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileOpen(false);
              }}
              title={collapsed && !isMobile ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-blue-600/20 text-blue-300'
                  : 'text-slate-300/85 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {(!collapsed || isMobile) && (
                <span className="flex-1 text-left truncate">{item.label}</span>
              )}
              {(!collapsed || isMobile) && item.id === 'notifications' && unreadCount > 0 && (
                <span className="text-[10px] font-mono tabular-nums text-blue-300 font-semibold">
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#182741] shrink-0">
        <div className="flex items-center gap-2.5 px-2 py-2">
          <div className="w-8 h-8 rounded-lg bg-blue-600/25 text-blue-200 flex items-center justify-center text-xs font-semibold shrink-0">
            {session.user.avatarInitials}
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-white truncate">{session.user.fullName}</div>
              <div className="text-[10px] text-slate-400 capitalize truncate">
                {session.user.role.replace('_', ' ')}
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full mt-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          {(!collapsed || isMobile) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6FA] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 no-print ${
          collapsed ? 'w-[68px]' : 'w-[248px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative w-[260px] h-full z-10">{sidebarContent(true)}</div>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="truncate max-w-[200px] sm:max-w-none">{instName}</span>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {activeNav?.label || 'Dashboard'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {role !== 'super_admin' && (
              <button
                type="button"
                onClick={() => setActiveTab('notifications')}
                aria-label="Open notifications"
                className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[10px] font-mono flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {renderMainContent()}
        </main>
      </div>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

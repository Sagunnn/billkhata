import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  BookOpen, CalendarDays, ChartColumn, House, ListChecks, Map, ScanLine, SlidersHorizontal, Users, Wallet, Zap,
} from 'lucide-react';
import { useStore } from './store.jsx';
import { ModalHost } from './components/Modals.jsx';
import { StorageNote, useKeepStorage } from './components/LocalFirst.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { Wordmark } from './components/Brand.jsx';
import { useUpdateReady } from './lib/offline.js';
import { needsWelcome } from './components/Welcome.jsx';
import { Kbd, Skeleton } from './components/ui.jsx';
import Dashboard from './views/Dashboard.jsx';
import Ledger from './views/Ledger.jsx';
import Scan from './views/Scan.jsx';
import Money, { moneyLookCount } from './views/Money.jsx';

// Pages opened less often load when first opened (the service worker still keeps them offline).
const named = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const Reports = lazy(() => import('./views/Reports.jsx'));
const Settings = lazy(() => import('./views/Settings.jsx'));
const Tasks = lazy(() => import('./views/Tasks.jsx'));
const Calendar = lazy(() => import('./views/Calendar.jsx')); // brings the sun and moon maths only when opened
const CouponImport = lazy(() => import('./views/CouponImport.jsx'));
const loadSplit = () => import('./views/Split.jsx');
const SplitHub = named(loadSplit, 'SplitHub');
const SplitEditor = named(loadSplit, 'SplitEditor');
const SplitShare = named(loadSplit, 'SplitShare');
const loadTrips = () => import('./views/Trips.jsx');
const TripsHub = named(loadTrips, 'TripsHub');
const TripView = named(loadTrips, 'TripView');

// Phone: five tabs, Scan raised in the middle; Trips live inside Split, Reports inside Ledger,
// Settings in the Home header. Desktop: the same five plus Trips and Reports in the sidebar.
const ROUTES = [
  { path: '', label: 'Home', icon: House, view: Dashboard, tab: true },
  { path: 'ledger', label: 'Ledger', icon: BookOpen, view: Ledger, tab: true },
  { path: 'scan', label: 'Scan', icon: ScanLine, view: Scan, tab: true },
  { path: 'split', label: 'Split', icon: Users, view: SplitHub, tab: true },
  { path: 'trips', label: 'Trips', icon: Map, view: TripsHub },
  { path: 'money', label: 'Money', icon: Wallet, view: Money, tab: true },
  { path: 'reports', label: 'Reports', icon: ChartColumn, view: Reports },
  { path: 'calendar', label: 'Calendar', icon: CalendarDays, view: Calendar },
  { path: 'tasks', label: 'Tasks', icon: ListChecks, view: Tasks, hidden: (s) => !s.tasksOn }, // turned on in Settings
  { path: 'settings', label: 'Settings', icon: SlidersHorizontal, view: Settings },
];
// Old addresses keep working.
const ALIASES = { bank: 'money' };

function useHashRoute() {
  const read = () => {
    const r = window.location.hash.replace(/^#\/?/, '').split('?')[0];
    return ALIASES[r] ?? r;
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

/** Counts shown beside sidebar items: bills, open trips, bank rows that need a look. */
function useNavCounts() {
  const { expenses, trips, bankRecon, money } = useStore();
  return useMemo(() => ({
    ledger: expenses.length,
    trips: trips.filter((t) => t.status !== 'settled').length,
    money: moneyLookCount({ bankRecon, money }),
  }), [expenses, trips, bankRecon, money]);
}

function Sidebar({ route }) {
  const { openSheet, settings } = useStore();
  const counts = useNavCounts();
  return (
    <aside className="glass-bar fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-glass-edge px-4 py-5 md:flex">
      <a href="#/" aria-label="BillKhata home"><Wordmark size={36} /></a>
      <div className="mt-5 grid gap-2">
        <a href="#/scan" className="tap bg-brand-grad relative flex h-[52px] items-center justify-center gap-2 rounded-[16px] text-[15px] font-semibold">
          <ScanLine className="size-5" />Scan a bill<Kbd tone="brand" className="absolute right-3">S</Kbd>
        </a>
        <button type="button" onClick={() => openSheet('quickOut')} className="tap relative flex h-10 items-center justify-center gap-2 rounded-lg border border-glass-edge bg-glass text-[14px] font-medium text-ink hover:bg-glass-strong">
          <Zap className="size-[18px]" />Quick expense<Kbd className="absolute right-3">Q</Kbd>
        </button>
      </div>
      <nav className="mt-5 space-y-0.5" aria-label="Main">
        {ROUTES.filter((r) => r.path !== 'scan' && !r.hidden?.(settings)).map(({ path, label, icon: Icon }) => {
          const active = route === path;
          const count = counts[path];
          return (
            <a key={path} href={`#/${path}`} aria-current={active ? 'page' : undefined}
              className={`flex h-[42px] items-center gap-3 rounded-lg px-3 text-[15px] font-medium transition ${active ? 'bg-glass-strong text-ink shadow-[inset_0_0_0_1px_var(--bk-glass-edge)]' : 'text-ink-2 hover:bg-glass hover:text-ink'}`}>
              <Icon className={`size-5 ${active ? 'text-brand' : ''}`} strokeWidth={active ? 2.25 : 2} />
              <span className="flex-1">{label}</span>
              {count > 0 && <span className="num text-[13px] text-ink-3">{count}</span>}
            </a>
          );
        })}
      </nav>
      <div className="mt-auto space-y-4">
        <p className="kbd flex items-center gap-1.5 px-1 text-[12px] text-ink-3">Press <Kbd>?</Kbd> for keyboard shortcuts</p>
        <StorageNote />
      </div>
    </aside>
  );
}

function BottomNav({ route }) {
  return (
    <nav aria-label="Main" className="hide-typing glass-bar fixed inset-x-0 bottom-0 z-40 border-t border-glass-edge pb-safe md:hidden">
      <div className="relative mx-auto grid h-[66px] max-w-lg grid-cols-5 items-center">
        {ROUTES.filter((r) => r.tab).map(({ path, label, icon: Icon }) => {
          const active = route === path;
          if (path === 'scan') {
            return (
              <a key={path} href="#/scan" aria-label="Scan a bill" aria-current={active ? 'page' : undefined} className="flex flex-col items-center gap-1 self-start">
                <span className="bg-brand-grad -mt-[23px] flex size-16 items-center justify-center rounded-full border-4 border-canvas shadow-scan">
                  <ScanLine className="size-7" />
                </span>
                <span className="text-[12px] font-semibold leading-4 text-ink">Scan</span>
              </a>
            );
          }
          return (
            <a key={path} href={`#/${path}`} aria-current={active ? 'page' : undefined} className="flex flex-col items-center gap-1">
              <span className={`flex h-[30px] w-14 items-center justify-center rounded-full transition ${active ? 'bg-glass-strong text-brand shadow-[inset_0_0_0_1px_var(--bk-glass-edge)]' : 'text-ink-3'}`}>
                <Icon className="size-[22px]" strokeWidth={active ? 2.25 : 2} />
              </span>
              <span className={`text-[12px] leading-4 ${active ? 'font-semibold text-ink' : 'font-medium text-ink-3'}`}>{label}</span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}

/** A newer version was downloaded in the background: one tap switches to it. */
function UpdateBanner() {
  const reload = useUpdateReady();
  if (!reload) return null;
  return (
    <div className="above-nav fixed inset-x-0 z-50 flex justify-center px-4 md:bottom-6" role="status">
      <div className="flex w-full max-w-md items-center gap-3 rounded-[16px] bg-ink px-4 py-3 text-[14px] text-ink-inverse shadow-lg">
        <span className="flex-1">A new version of BillKhata is ready.</span>
        <button type="button" onClick={reload} className="font-semibold underline">Reload</button>
      </div>
    </div>
  );
}

function LoadingView() {
  return (
    <div aria-busy="true" aria-label="Loading your bills">
      <Skeleton className="h-7 w-52" />
      <Skeleton className="mt-2 h-4 w-60" />
      <div className="mt-5 h-64 rounded-2xl bg-hero" />
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="card p-4"><Skeleton className="h-3 w-20" /><Skeleton className="mt-3 h-7 w-28" /></div>)}
      </div>
      <span className="sr-only">Loading your bills…</span>
    </div>
  );
}

/**
 * Phones: while a text field has focus (the keyboard is up), mark <html data-typing> so the
 * floating Save bar, bottom tabs and sheet footers get out of the way (see index.css).
 */
const TEXT_INPUT = /^(text|search|tel|number|email|url|password|)$/;
function isTextField(el) {
  if (!el) return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA') return true;
  return el.tagName === 'INPUT' && TEXT_INPUT.test((el.getAttribute('type') || '').toLowerCase());
}
function useTypingFlag() {
  useEffect(() => {
    const root = document.documentElement;
    let timer = 0;
    const sync = () => {
      clearTimeout(timer);
      // Moving from one field to the next blurs then focuses: wait a moment so the bar doesn't flash.
      timer = setTimeout(() => {
        if (isTextField(document.activeElement)) root.setAttribute('data-typing', '');
        else root.removeAttribute('data-typing');
      }, 80);
    };
    document.addEventListener('focusin', sync);
    document.addEventListener('focusout', sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('focusin', sync);
      document.removeEventListener('focusout', sync);
      root.removeAttribute('data-typing');
    };
  }, []);
}

/** A file dropped outside a drop zone would make the browser open it and leave the app. */
function useDropGuard() {
  useEffect(() => {
    const stop = (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); };
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => { window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop); };
  }, []);
}

/**
 * Keyboard first on desktop: S scan · Q quick expense · / search · ? shortcut list.
 * J / K / ↵ move through and open bills (handled by the lists). Off while typing in a field, or with
 * Cmd / Ctrl / Alt held; Esc closes sheets (handled by each sheet).
 */
function useShortcuts() {
  const { openEditor, openSheet, closeModal, profile, modal } = useStore();
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return;
      const k = e.key;
      if (k === '?') {
        e.preventDefault();
        if (modal?.type === 'shortcuts') closeModal(); else openSheet('shortcuts');
        return;
      }
      if (modal) return;
      if (k === 's' || k === 'S') { e.preventDefault(); window.location.hash = '#/scan'; }
      else if (k === 'q' || k === 'Q') { e.preventDefault(); openSheet('quickOut'); }
      else if (k === '/') {
        e.preventDefault();
        const box = document.querySelector('[data-search]');
        if (box) box.focus();
        else window.location.hash = '#/ledger?search';
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [openEditor, openSheet, closeModal, profile.region, modal]);
}

export default function App() {
  const route = useHashRoute();
  useDropGuard();
  useShortcuts();
  useTypingFlag();
  useKeepStorage();
  const { ready, loadError, profile, expenses, modal, openSheet, closeModal } = useStore();
  // A first visit opens the welcome (on Home only, so a shared link or shortcut isn't interrupted).
  useEffect(() => {
    if (route === '' && !modal && needsWelcome({ profile, expenses, ready })) openSheet('welcome');
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // #/coupon/<billId>/<code> comes back from the portal helper.
  const couponMatch = /^coupon\/([^/]+)\/(\d+)$/.exec(route);
  const shareMatch = /^split\/([A-Za-z0-9_-]+)$/.exec(route);
  const editMatch = /^split-bill\/(.+)$/.exec(route);
  const tripMatch = /^trip\/(.+)$/.exec(route);
  let current;
  let viewProps = {};
  if (couponMatch) {
    current = { path: 'coupon', label: 'Save coupon', view: CouponImport };
    viewProps = { billId: decodeURIComponent(couponMatch[1]), code: couponMatch[2] };
  } else if (shareMatch) {
    current = { path: 'split', label: 'Shared split', view: SplitShare };
    viewProps = { token: shareMatch[1] };
  } else if (tripMatch) {
    current = { path: 'trips', label: 'Trip', view: TripView };
    viewProps = { tripId: decodeURIComponent(tripMatch[1]) };
  } else if (editMatch) {
    current = { path: 'split', label: 'Split bill', view: SplitEditor };
    viewProps = { billId: decodeURIComponent(editMatch[1]) };
  } else {
    current = ROUTES.find((r) => r.path === route) || ROUTES[0];
  }
  const View = current.view;
  // Trips sit under the Split tab on phones.
  const tabRoute = current.path === 'trips' ? 'split' : current.path;

  useEffect(() => {
    document.title = `${current.label} · BillKhata`;
  }, [current.label]);

  return (
    <div className="min-h-dvh">
      <Sidebar route={current.path} />
      {/* Phone screens have no shared header: Home shows the logo and settings, other screens their title. */}
      <main className="pt-safe gutter main-pad md:ml-[248px]" style={{ '--header-h': 'var(--safe-top)' }}>
        <div className="mx-auto max-w-[1032px] pt-4 md:pt-8">
          {loadError && (
            <div className="mb-4 rounded-[14px] bg-danger-soft p-3 text-[14px] text-danger">
              Could not open local storage: {loadError} Bills will not be saved in this window.
            </div>
          )}
          {ready ? <ErrorBoundary resetKey={route}><Suspense fallback={<LoadingView />}><View key={route} {...viewProps} /></Suspense></ErrorBoundary> : <LoadingView />}
        </div>
      </main>
      <BottomNav route={tabRoute} />
      <UpdateBanner />
      <ErrorBoundary scope="window" resetKey={modal?.type} onClose={closeModal}><ModalHost /></ErrorBoundary>
    </div>
  );
}

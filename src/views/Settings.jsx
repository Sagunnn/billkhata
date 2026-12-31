import { useEffect, useState } from 'react';
import { hasPhoto } from '../lib/expense.js';
import {
  CircleCheck, CircleDashed, Database, Download, Eye, EyeOff, FileSpreadsheet, HardDriveUpload, KeyRound, LoaderCircle, Monitor, Moon, Palette, ScanText, ShieldCheck, Smartphone, Sparkles, Sun, Trash, UserRound, Wifi, WifiOff,
} from 'lucide-react';
import { OCR_ENGINES, REGIONS, VISION_PROVIDERS } from '../lib/constants.js';
import { backupSize, csvFilename, expensesCsv, readBackupFile, validateBackup } from '../lib/backup.js';
import { StorageSafetyRow, useBackupStatus, useDownloadBackup } from '../components/LocalFirst.jsx';
import { bytes, downloadBlob } from '../lib/format.js';
import { restoreExtras, validateProfile } from '../lib/profile.js';
import { useStore } from '../store.jsx';
import { downloadForOffline, offlineStatus, READER_MB, useInstallPrompt, useOnline } from '../lib/offline.js';
import { useToast } from '../components/Toast.jsx';
import { Button, Card, Field, Modal, PageHeader, Segmented, Toggle } from '../components/ui.jsx';
import { HelperSetup } from '../components/Ird.jsx';
import { PaymentQrSettings } from '../components/PaymentQr.jsx';

function ProfileSection() {
  const { profile, setProfile } = useStore();
  const toast = useToast();
  const [p, setP] = useState(profile);
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setP({ ...p, [k]: e.target.value });

  function save() {
    const errs = validateProfile(p);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setProfile({ ...p, fullName: p.fullName.trim(), address: p.address.trim(), phone: p.phone.trim(), pan: (p.pan || '').trim() })
      .then((removed) => toast(removed ? `Profile saved. The ${removed} sample bills were removed.` : 'Profile saved.'));
  }

  return (
    <Card className="p-4 md:p-5">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><UserRound className="size-5" />Your profile</h2>
      <p className="mb-4 text-sm text-slate-600">Used to fill the IRD form and the PDF header. Stored only in this browser.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="p-name" error={errors.fullName}>
          <input id="p-name" className={`input ${errors.fullName ? 'input-error' : ''}`} value={p.fullName} onChange={set('fullName')} autoComplete="name" maxLength={120} />
        </Field>
        <Field label="Mobile number" htmlFor="p-phone" error={errors.phone} hint="98XXXXXXXX or 97XXXXXXXX">
          <input id="p-phone" inputMode="tel" className={`input num ${errors.phone ? 'input-error' : ''}`} value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} autoComplete="tel" />
        </Field>
        <Field label="Address" htmlFor="p-addr" error={errors.address} className="sm:col-span-2">
          <input id="p-addr" className={`input ${errors.address ? 'input-error' : ''}`} value={p.address} onChange={set('address')} autoComplete="street-address" maxLength={250} placeholder="e.g. Baneshwor-10, Kathmandu" />
        </Field>
        <Field label="Personal PAN (optional)" htmlFor="p-pan" error={errors.pan} hint="Shown on PDF reports; handy for prize claims">
          <input id="p-pan" inputMode="numeric" className={`input num ${errors.pan ? 'input-error' : ''}`} value={p.pan || ''} onChange={(e) => setP({ ...p, pan: e.target.value.replace(/\D/g, '').slice(0, 9) })} />
        </Field>
        <Field label="Default region">
          <Segmented value={p.region} onChange={(region) => setP({ ...p, region })} options={[{ value: REGIONS.NEPAL, label: 'Nepal (NPR रु)' }, { value: REGIONS.INTL, label: 'International' }]} />
        </Field>
      </div>
      <div className="mt-5 flex justify-end"><Button variant="dark" onClick={save}>Save profile</Button></div>
    </Card>
  );
}

/** What works without a connection, the offline download, and installing the app. */
function OfflineSection() {
  const { settings, openSheet } = useStore();
  const toast = useToast();
  const online = useOnline();
  const { installed, install } = useInstallPrompt();
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(null); // { status, progress } while downloading
  const nepali = Boolean(settings.nepaliScript);
  const refresh = () => offlineStatus({ nepali }).then(setSt).catch(() => setSt(null));
  useEffect(() => { refresh(); }, [nepali]); // eslint-disable-line react-hooks/exhaustive-deps

  async function download() {
    setBusy({ status: 'Starting', progress: 0 });
    try {
      await downloadForOffline({ nepali, onProgress: setBusy });
      toast('Everything is on this phone: BillKhata works offline, scans included.');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(null);
      refresh();
    }
  }
  const row = (ok, title, sub) => (
    <li className="flex items-start gap-3 py-2.5">
      {ok ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-leaf" /> : <CircleDashed className="mt-0.5 size-5 shrink-0 text-ink-3" />}
      <span className="min-w-0"><span className="t-body block font-medium text-ink">{title}</span><span className="t-caption block text-ink-3">{sub}</span></span>
    </li>
  );
  const all = st && st.app && st.reader && st.missing === 0;
  return (
    <Card id="offline" className="scroll-mt-[calc(var(--header-h)+1rem)] p-4 md:scroll-mt-6 md:p-5">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-bold">{online ? <Wifi className="size-5" /> : <WifiOff className="size-5" />}Use offline</h2>
      <p className="mb-2 text-sm text-slate-600">Your bills, money and trips are always on this phone. Download the app too and it works with no connection: scanning, statements and reports included. Only the IRD website and vision AI need the internet.</p>
      {st?.supported === false ? (
        <p className="t-label text-warn">This browser can’t keep the app for offline use. Chrome, Edge, Safari or Firefox can.</p>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {row(st?.app, st?.app ? 'Opens without a connection' : 'Opens offline after this visit', st?.app ? 'The app itself is saved on this device.' : 'Reload once while online and it’s kept.')}
            {row(st?.reader, st?.reader ? 'Reads bills offline' : 'Bill reader not downloaded yet', st?.reader ? `On-device OCR${nepali ? ', with the Nepali reader' : ''}.` : `About ${READER_MB.latin} MB${nepali ? ` + ${READER_MB.nepali} MB for Nepali bills` : ''}. Comes with the first scan, or below.`)}
            {row(st && st.missing === 0, st && st.missing === 0 ? 'Statements, PDFs and reports offline' : 'Statements, PDFs and reports need a download', st && st.missing === 0 ? 'Every part of the app is saved.' : 'Reading statements, PDF bills and making reports.')}
          </ul>
          {busy ? (
            <div className="mt-3">
              <p className="t-label flex items-center gap-2 text-ink-2"><LoaderCircle className="size-4 animate-spin" />{busy.status}…</p>
              <div className="mt-2 h-2 rounded-full bg-sunken"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${Math.max(4, Math.round(busy.progress * 100))}%` }} /></div>
            </div>
          ) : !all && (
            <Button variant="primary" className="mt-3 w-full sm:w-auto" icon={Download} disabled={!online} onClick={download}>
              {online ? `Download for offline use${st?.mb ? ` (up to ${Math.ceil(st.mb)} MB)` : ''}` : 'Connect to download'}
            </Button>
          )}
          {all && <p className="t-label mt-2 text-leaf">All set: BillKhata works offline on this device.</p>}
        </>
      )}
      <div className="mt-4 border-t border-line pt-3">
        {installed ? <p className="t-label text-ink-2">Installed: open BillKhata from your home screen.</p> : (
          <div className="flex flex-wrap gap-2">
            {install && <Button variant="primary" icon={Smartphone} onClick={install}>Install app</Button>}
            <Button icon={Smartphone} onClick={() => openSheet('install')}>{install ? 'Other ways' : 'Add to home screen'}</Button>
          </div>
        )}
      </div>
    </Card>
  );
}

function AppearanceSection() {
  const { settings, setSettings } = useStore();
  return (
    <Card className="p-4 md:p-5">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><Palette className="size-5" />Appearance</h2>
      <p className="mb-4 text-sm text-slate-600">Dark glass by default. Light is the same look in white; System follows your phone.</p>
      <Segmented value={settings.theme || 'dark'} onChange={(theme) => setSettings({ ...settings, theme })}
        options={[{ value: 'dark', label: 'Dark', icon: Moon }, { value: 'light', label: 'Light', icon: Sun }, { value: 'system', label: 'System', icon: Monitor }]} />
      <div className="mt-4">
        <Toggle id="s-lucky" checked={settings.showLuckyDraw !== false} onChange={(showLuckyDraw) => setSettings({ ...settings, showLuckyDraw })}
          label="Lucky draw on Home" description="The strip that says how many cash bills are ready for the IRD draw, while a draw window is open." />
      </div>
      <div className="mt-3">
        {/* Out of sight unless wanted: no Home card or menu entry while it's off. */}
        <Toggle id="s-tasks" checked={Boolean(settings.tasksOn)} onChange={(tasksOn) => setSettings({ ...settings, tasksOn })}
          label="Task tracker" description="Things you do some days a week, like teaching tuition 5 days a week: tick them off on Home, see this week, this month and your streak. Off unless you want it." />
        {settings.tasksOn && <a href="#/tasks" className="mt-1 inline-block pl-1 text-[14px] font-medium text-brand hover:underline">Open Tasks</a>}
      </div>
    </Card>
  );
}

function OcrSection() {
  const { settings, setSettings } = useStore();
  const toast = useToast();
  const [s, setS] = useState(settings);
  const [show, setShow] = useState(false);
  const prov = s.visionProvider;

  function save() {
    setSettings(s);
    toast('OCR settings saved.');
  }

  return (
    <Card className="p-4 md:p-5">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><ScanText className="size-5" />OCR engine</h2>
      <p className="mb-4 text-sm text-slate-600">How BillKhata reads your bill photos.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          { v: OCR_ENGINES.LOCAL, t: 'On this device (free)', d: 'PaddleOCR in your browser: reads crumpled and faded bills well. A one-time ~6 MB download, kept on this device. Bills never leave it.' },
          { v: OCR_ENGINES.VISION, t: 'Vision API (high accuracy)', d: 'Uses your own Gemini, OpenAI or Claude key. Much better on handwritten and Nepali bills.' },
        ].map((o) => (
          <button key={o.v} type="button" onClick={() => setS({ ...s, ocrEngine: o.v })} aria-pressed={s.ocrEngine === o.v} className={`rounded-xl border-2 p-4 text-left transition ${s.ocrEngine === o.v ? 'border-navy bg-blue-50/50' : 'border-slate-200 hover:border-slate-300'}`}>
            <span className="flex items-center gap-2 font-bold text-slate-900">{o.v === OCR_ENGINES.VISION ? <Sparkles className="size-4" /> : <ScanText className="size-4" />}{o.t}</span>
            <span className="mt-1 block text-sm text-slate-600">{o.d}</span>
          </button>
        ))}
      </div>

      {s.ocrEngine === OCR_ENGINES.LOCAL ? (
        <div className="mt-4 rounded-lg border border-slate-200 p-3.5">
          <Toggle id="o-nep" checked={Boolean(s.nepaliScript)} onChange={(v) => setS({ ...s, nepaliScript: v })} label="Read Nepali (Devanagari) bills" description="Uses the Devanagari reading model instead (a one-time ~13 MB download). Reads English and numbers too; turn it on if your bills are mostly in Nepali." />
        </div>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Provider" htmlFor="o-prov">
            <select id="o-prov" className="input" value={prov} onChange={(e) => setS({ ...s, visionProvider: e.target.value })}>
              {Object.entries(VISION_PROVIDERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </Field>
          <Field label="Model" htmlFor="o-model" hint={`Default: ${VISION_PROVIDERS[prov].defaultModel}`}>
            <input id="o-model" className="input font-mono text-sm" value={s.models[prov]} onChange={(e) => setS({ ...s, models: { ...s.models, [prov]: e.target.value.trim() } })} />
          </Field>
          <Field label={`${VISION_PROVIDERS[prov].label} API key`} htmlFor="o-key" className="sm:col-span-2" hint="Stored only in this browser’s localStorage and sent only to the provider. Never included in backups.">
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input id="o-key" type={show ? 'text' : 'password'} className="input pl-9 pr-10 font-mono text-sm" value={s.apiKeys[prov]} placeholder={VISION_PROVIDERS[prov].keyHint} onChange={(e) => setS({ ...s, apiKeys: { ...s.apiKeys, [prov]: e.target.value.trim() } })} autoComplete="off" spellCheck="false" />
              <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-slate-500 hover:bg-slate-100" aria-label={show ? 'Hide key' : 'Show key'}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </Field>
        </div>
      )}
      <div className="mt-5 flex justify-end"><Button variant="dark" onClick={save}>Save OCR settings</Button></div>
    </Card>
  );
}

function DataSection() {
  const { expenses, trips, replaceAll, mergeExpenses, replaceAllTrips, mergeTrips, setProfile, removeSamples, loadSamples, payments, restoreBankData, setSettings } = useStore();
  const toast = useToast();
  const [pending, setPending] = useState(null); // validated backup awaiting a mode choice
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState('merge');
  // Sizes from the photo lengths: no building the whole backup just to show a number.
  const fullSize = backupSize(expenses, trips, payments);
  const smallSize = backupSize(expenses, trips, payments, { photos: false });
  const samples = expenses.filter((e) => e.isSample).length;
  const status = useBackupStatus();
  const download = useDownloadBackup();

  function downloadCsv() {
    // The byte-order mark makes Excel read Nepali text as UTF-8.
    downloadBlob(new Blob(['\uFEFF', expensesCsv(expenses)], { type: 'text/csv;charset=utf-8' }), csvFilename());
    toast(`Spreadsheet downloaded (${expenses.length} bills).`);
  }

  async function pick(file) {
    try {
      const result = validateBackup(await readBackupFile(file));
      if (!result.ok) throw new Error(result.errors.join(' '));
      setPending({ ...result, fileName: file.name });
      setMode('merge');
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function restore() {
    const { expenses: list, profile: p } = pending;
    if (mode === 'overwrite') {
      const photosHere = expenses.filter(hasPhoto).length;
      const lose = !pending.photos && photosHere ? ` This backup has no photos, so the ${photosHere} bill photo${photosHere === 1 ? '' : 's'} here will be gone.` : '';
      if (!window.confirm(`Replace all ${expenses.length} bills and ${trips.length} trips in this browser with the ${list.length} bills and ${(pending.trips || []).length} trips from the backup?${lose}`)) return;
      await replaceAll(list);
      await replaceAllTrips(pending.trips || []);
      await restoreBankData(pending, 'overwrite');
      const restoredSettings = restoreExtras(pending.extras, 'overwrite');
      if (restoredSettings) setSettings(restoredSettings);
      if (p) setProfile(p);
      toast(`Restored ${list.length} bills and ${(pending.trips || []).length} trips.`);
    } else {
      const added = await mergeExpenses(list);
      const addedTrips = await mergeTrips(pending.trips || []);
      await restoreBankData(pending, 'merge');
      restoreExtras(pending.extras, 'merge');
      toast(`Added ${added} new bill${added === 1 ? '' : 's'} and ${addedTrips} trip${addedTrips === 1 ? '' : 's'}; the rest were already here.`);
    }
    setPending(null);
  }

  async function wipe() {
    if (!window.confirm('Delete every bill in this browser? Download a backup first if you might want them back.')) return;
    await replaceAll([]);
    toast('All bills deleted.');
  }

  return (
    <Card id="backup" className="scroll-mt-[calc(var(--header-h)+1rem)] p-4 md:scroll-mt-6 md:p-5">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><Database className="size-5" />Backup & restore</h2>
      <p className="mb-3 text-sm text-slate-600">
        Your bills live only in this browser. Clearing site data deletes them, so keep a backup file somewhere other than this phone.
      </p>
      <StorageSafetyRow />
      <div className={`mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-sm ring-1 ring-inset ${status.stale ? 'bg-amber-50 text-amber-950 ring-amber-200' : 'bg-emerald-50 text-emerald-950 ring-emerald-200'}`}>
        <span className="flex items-center gap-1.5 font-semibold"><ShieldCheck className="size-4" />Saved on this device</span>
        <span className="num text-xs">{expenses.length} bills · {trips.length} trips</span>
        <span className="text-xs font-semibold sm:ml-auto">{status.text}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1 rounded-xl border-2 border-slate-200 p-1 hover:border-slate-400">
          <button type="button" onClick={() => download()} className="flex min-w-0 items-center gap-3 rounded-lg p-3 text-left">
            <Download className="size-6 shrink-0 text-navy" />
            <span className="min-w-0"><span className="block font-bold">Download backup <span className="num font-normal text-slate-500">· about {bytes(fullSize)}</span></span><span className="block text-sm text-slate-600">Bills, photos, trips, bank data, your payment QR, friends and settings in one .json file (never API keys)</span></span>
          </button>
          {fullSize - smallSize > 2e6 && (
            <button type="button" onClick={() => download({ photos: false })} className="mx-3 mb-2 self-start text-left text-sm font-semibold text-navy underline-offset-2 hover:underline">
              Without photos: about {bytes(smallSize)}, easy to email or send
            </button>
          )}
        </div>
        <label
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
          className={`flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed p-4 ${dragging ? 'border-navy bg-blue-50' : 'border-slate-300 hover:border-slate-400'}`}
        >
          <HardDriveUpload className="size-6 shrink-0 text-navy" />
          <span><span className="block font-bold">Restore from backup</span><span className="text-sm text-slate-600">Drop a .json file here or tap to choose</span></span>
          <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button size="sm" variant="ghost" icon={FileSpreadsheet} onClick={downloadCsv} disabled={!expenses.length}>Export bills as CSV</Button>
        <span className="text-xs text-slate-500">For Excel or Google Sheets. No photos, and it can’t be restored: keep the .json backup for that.</span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
        {samples > 0
          ? <Button icon={Trash} onClick={async () => toast(`Removed ${await removeSamples()} sample bills.`)}>Remove {samples} sample bills</Button>
          : <Button icon={Sparkles} onClick={async () => { await loadSamples(); toast('Sample bills added.'); }}>Load sample bills</Button>}
        <Button variant="danger" icon={Trash} onClick={wipe} disabled={!expenses.length} className="sm:ml-auto">Delete all bills</Button>
      </div>

      {pending && (
        <Modal
          open
          onClose={() => setPending(null)}
          title="Restore backup"
          size="md"
          footer={<><Button variant="ghost" onClick={() => setPending(null)}>Cancel</Button><Button variant={mode === 'overwrite' ? 'primary' : 'dark'} onClick={restore}>{mode === 'overwrite' ? 'Overwrite and restore' : 'Merge bills'}</Button></>}
        >
          <p className="text-sm text-slate-700">
            <b>{pending.fileName}</b>{pending.exportedAt ? `, made ${new Date(pending.exportedAt).toLocaleString('en-GB')}` : ''}: {pending.expenses.length} valid bills, {(pending.trips || []).length} trips
            {pending.profile ? ` and a profile for ${pending.profile.fullName || 'someone'}` : ''}.
            {!pending.photos && ' This backup was made without photos.'}
          </p>
          {pending.skipped.length > 0 && (
            <details className="mt-2 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-950">
              <summary className="cursor-pointer font-semibold">{pending.skipped.length} item(s) will be skipped</summary>
              <ul className="mt-1 list-disc pl-5">{pending.skipped.map((s) => <li key={s}>{s}</li>)}</ul>
            </details>
          )}
          <div className="mt-4 space-y-2">
            {[
              ['merge', 'Merge', 'Add bills that are not already here (matched by id). Keeps your current bills and profile.'],
              ['overwrite', 'Overwrite', 'Replace everything in this browser with the backup, including the profile.'],
            ].map(([v, t, d]) => (
              <label key={v} className={`flex cursor-pointer gap-3 rounded-lg border-2 p-3 ${mode === v ? 'border-navy bg-blue-50/50' : 'border-slate-200'}`}>
                <input type="radio" name="mode" value={v} checked={mode === v} onChange={() => setMode(v)} className="mt-1 accent-navy" />
                <span><span className="block font-semibold">{t}</span><span className="text-sm text-slate-600">{d}</span></span>
              </label>
            ))}
          </div>
        </Modal>
      )}
    </Card>
  );
}

/** #/settings?backup (from the "On this device" pill) jumps to the backup card. */
function useJumpToBackup() {
  useEffect(() => {
    const jump = () => {
      const to = ['backup', 'offline'].find((id) => window.location.hash.includes(`?${id}`));
      if (to) requestAnimationFrame(() => document.getElementById(to)?.scrollIntoView({ behavior: 'smooth' }));
    };
    jump();
    window.addEventListener('hashchange', jump);
    return () => window.removeEventListener('hashchange', jump);
  }, []);
}

export default function Settings() {
  const { profile } = useStore();
  useJumpToBackup();
  return (
    <div>
      <PageHeader title="Settings" subtitle="Profile, appearance, reading bills and your data" />
      <div className="space-y-5">
        {/* Re-mount when a restore replaces the profile. */}
        <ProfileSection key={JSON.stringify(profile)} />
        <OfflineSection />
        <AppearanceSection />
        <OcrSection />
        <PaymentQrSettings />
        <Card className="p-4 md:p-5">
          <h2 className="mb-1 text-lg font-bold">IRD portal auto-fill</h2>
          <p className="mb-4 text-sm text-slate-600">Lets one click on prize.ird.gov.np fill a cash bill’s 8 fields and save the coupon back here.</p>
          <HelperSetup defaultOpen />
        </Card>
        <DataSection />
        <p className="px-1 text-xs text-slate-500">
          BillKhata is an independent helper and is not affiliated with Nepal’s Inland Revenue Department. Always check your entry on prize.ird.gov.np.
        </p>
      </div>
    </div>
  );
}

// Trip Khata: trips list (#/trips) and one trip (#/trip/<id>).
// Multi-payer expenses (scanned bills and no-bill cash), per-item veg/non-veg/drink splits,
// and a settlement with as few transfers as possible. Everything stays on this device.
import { useMemo, useState } from 'react';
import {
  ArrowRight, Beer, Camera, CupSoda, ImageUp, Popcorn, CircleCheck, Drumstick, FileDown, FileUp, Flag, Send, ImagePlus, Leaf, ListPlus, LoaderCircle, Luggage,
  NotebookPen, Pencil, Plus, QrCode, Receipt, RotateCcw, ScanLine, ScanText, Trash, UserPlus, Users, UsersRound, Zap,
} from 'lucide-react';
import { PAYMENT, PAYMENT_METHODS, REGIONS } from '../lib/constants.js';
import { newId } from '../lib/db.js';
import { downloadBlob, money } from '../lib/format.js';
import { getIrdStatus } from '../lib/ird.js';
import { adToBs, formatAD, formatBS, todayAD } from '../lib/nepaliDate.js';
import { decodeQrFromImage, qrKind, qrPayee } from '../lib/qr.js';
import {
  calculateTripSettlement, classifyTripItem, entryFromExpense, entryPayers, entryShares, getDefaultAssignedMembers, hereMembers, makeEntry, makeTripItem,
  makeTripMember, quickTripEntry, TRIP_CATEGORIES, TRIP_CATEGORY_LABELS, transferKey, tripStatus, tripWord, TripWord,
} from '../lib/trips.js';
import { useStore } from '../store.jsx';
import { crossReferenceBill } from '../lib/dedupe.js';
import { CrossReferenceCard, unresolvedMatches } from '../components/CrossReference.jsx';
import { QrBox, usePaymentQr } from '../components/PaymentQr.jsx';
import { useToast } from '../components/Toast.jsx';
import { Badge, Button, Card, CopyButton, EmptyState, Field, Modal, PageHeader, Segmented, StatusBadge, Toggle } from '../components/ui.jsx';
import { AmountInput } from '../components/MoneySheets.jsx';
import { StartTripSheet, useGroups } from '../components/Groups.jsx';
import { tripMembersFromGroup } from '../lib/groups.js';
import { AvatarButton, GenderButton } from '../components/PixelAvatar.jsx';
import { usePhoto } from '../components/usePhoto.js';
import { hasPhoto } from '../lib/expense.js';
import { photoOf } from '../lib/photos.js';
import PaidByEditor from '../components/PaidBy.jsx';

const CAT_STYLE = {
  veg: ['bg-emerald-50 text-emerald-800 ring-emerald-200', Leaf],
  'non-veg': ['bg-red-50 text-red-800 ring-red-200', Drumstick],
  soft: ['bg-sky-50 text-sky-900 ring-sky-200', CupSoda],
  drink: ['bg-amber-50 text-amber-900 ring-amber-200', Beer],
  shared: ['bg-slate-100 text-slate-700 ring-slate-300', UsersRound],
};
function CatChip({ cat }) {
  const [cls, Icon] = CAT_STYLE[cat] || CAT_STYLE.shared;
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${cls}`}><Icon className="size-3" />{TRIP_CATEGORY_LABELS[cat]}</span>;
}

/* ---------------- list ---------------- */

export function TripsHub() {
  const { trips, profile, openSheet } = useStore();
  const [name, setName] = useState('');
  const [groups] = useGroups();
  const [withGroup, setWithGroup] = useState(null);
  const sorted = [...trips].sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));

  // Starting a trip asks who's coming first (a group to start from, or anyone added by name).
  function create(e) {
    e.preventDefault();
    setWithGroup({ group: null, name });
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Trips & outings" subtitle="A trip away, or movies and dinner tonight: many bills, many payers, split by who had what and settled in as few payments as possible." />
      <Card className="p-4">
        <form onSubmit={create} className="flex flex-wrap gap-2">
          <input className="input min-w-[200px] flex-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Trip name, e.g. Nagarkot Weekend" aria-label="Trip name" />
          <Button type="submit" variant="primary" icon={Plus}>Start a trip</Button>
          <Button icon={Popcorn} onClick={() => setWithGroup({ group: null, name, kind: 'outing' })}>Going out</Button>
        </form>
        {groups.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="t-caption text-ink-3">Or start with a group:</span>
            {groups.map((g) => <button key={g.name} type="button" className="chip tap h-8 text-[13px]" onClick={() => setWithGroup({ group: g, name })}><Users className="size-3.5" />{g.name} · {g.members.length + 1}</button>)}
          </div>
        )}
        {withGroup && <StartTripSheet group={withGroup.group} name={withGroup.name} kind={withGroup.kind || 'trip'} onClose={() => setWithGroup(null)} />}
      </Card>
      <button type="button" onClick={() => openSheet('receive')} className="card flex w-full items-center gap-3 rounded-2xl p-4 text-left hover:border-line-strong">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-navy-soft text-navy"><FileUp className="size-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-ink">Open a trip a friend sent</span>
          <span className="t-caption block text-ink-3">Their expenses join yours; nothing is counted twice</span>
        </span>
      </button>
      <Card>
        <h2 className="border-b border-slate-200 px-4 py-3 font-bold">Your trips</h2>
        {sorted.length ? (
          <ul className="divide-y divide-slate-100">
            {sorted.map((t) => {
              const s = calculateTripSettlement(t);
              const me = s.members.find((m) => m.isMe);
              return (
                <li key={t.id}>
                  <a href={`#/trip/${encodeURIComponent(t.id)}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-slate-50">
                    {t.kind === 'outing' ? <Popcorn className="size-5 text-slate-400" aria-label="Outing" /> : <Luggage className="size-5 text-slate-400" aria-label="Trip" />}
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{t.name} <TripBadge status={tripStatus(t)} /></div>
                      <div className="text-xs text-slate-500">{t.members.length} people · {t.entries.length} expenses · {money(s.total, profile.region)}</div>
                    </div>
                    {me && (
                      <span className={`text-sm font-semibold ${me.netBalance > 0.5 ? 'text-emerald-700' : me.netBalance < -0.5 ? 'text-red-700' : 'text-slate-500'}`}>
                        {me.netBalance > 0.5 ? `You get ${money(me.netBalance, profile.region)}` : me.netBalance < -0.5 ? `You owe ${money(-me.netBalance, profile.region)}` : 'You’re even'}
                      </span>
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        ) : <EmptyState icon={Luggage} title="No trips yet">Start one above, add your friends, then log every bill and cash payment as you go.</EmptyState>}
      </Card>
    </div>
  );
}

/* ---------------- members ---------------- */

function MembersCard({ trip, update, myQr }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [qrFor, setQrFor] = useState('');
  const used = new Set(trip.entries.flatMap((e) => entryPayers(e).map((p) => p.memberId)));
  const [groups] = useGroups();
  const onTrip = new Set(trip.members.map((m) => m.name.trim().toLowerCase()));
  const addable = groups.filter((g) => g.members.some((m) => !onTrip.has(m.name.trim().toLowerCase())));
  const away = trip.members.filter((m) => m.away).length;
  const setMember = (id, patch) => update({ ...trip, members: trip.members.map((m) => (m.id === id ? { ...m, ...patch } : m)) });

  async function qrFromImage(id, file) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const text = await decodeQrFromImage(url);
      if (!text) toast('Couldn’t read a QR in that image. Try a tighter screenshot of just the QR.', 'error');
      else { setMember(id, { paymentQrRaw: text, pendingQr: undefined, pendingQrFrom: undefined }); toast(qrKind(text) === 'emv-invalid' ? 'QR read, but its checksum is wrong: it may be misread.' : 'Payment QR saved for this person.', qrKind(text) === 'emv-invalid' ? 'error' : 'success'); }
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return (
    <Card className="p-4">
      <h2 className="mb-1 flex items-center gap-2 font-bold"><Users className="size-4" />People ({trip.members.length})</h2>
      <p className="mb-3 text-xs text-slate-500">Diet and drinks set who shares each item by default. Someone who left early or joins later: mark them <b>Not here</b> and new expenses leave them out until they're back (earlier ones stay as they are).</p>
      {away > 0 && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{away} not here: new expenses are split between the other {trip.members.length - away}.</p>}
      <ul className="space-y-2">
        {trip.members.map((m) => (
          <li key={m.id} className="rounded-lg border border-slate-200 p-2">
            <div className="flex flex-wrap items-center gap-2">
              <AvatarButton person={m} dim={m.away} size={38} onChange={(patch) => setMember(m.id, patch)} />
              <span className="flex min-w-[120px] flex-1 flex-col">
                <input className="input py-1.5" value={m.name} onChange={(e) => setMember(m.id, { name: e.target.value })} aria-label="Name" />
                <GenderButton person={m} onChange={(patch) => setMember(m.id, patch)} className="mt-0.5 self-start" />
              </span>
              {m.isMe && <span className="rounded-full bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">You</span>}
              <Segmented value={m.isVeg ? 'veg' : 'non-veg'} onChange={(v) => setMember(m.id, { isVeg: v === 'veg' })} options={[{ value: 'veg', label: 'Veg' }, { value: 'non-veg', label: 'Non-veg' }]} />
              <button type="button" aria-pressed={m.drinks} onClick={() => setMember(m.id, { drinks: !m.drinks })} className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ring-1 ring-inset ${m.drinks ? 'bg-amber-100 text-amber-900 ring-amber-300' : 'bg-white text-slate-500 ring-slate-300'}`}>
                <Beer className="size-4" />{m.drinks ? 'Drinks' : 'No drinks'}
              </button>
              <button type="button" aria-pressed={Boolean(m.away)} onClick={() => setMember(m.id, { away: !m.away })} title={m.away ? 'Not here: new expenses leave them out. Tap when they’re back.' : 'Here: tap if they left or haven’t arrived'}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ring-1 ring-inset ${m.away ? 'bg-amber-100 text-amber-900 ring-amber-300' : 'bg-white text-slate-500 ring-slate-300'}`}>
                {m.away ? 'Not here' : 'Here'}
              </button>
              <button type="button" onClick={() => setQrFor(qrFor === m.id ? '' : m.id)} className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ring-1 ring-inset ${(m.isMe ? myQr : m.paymentQrRaw) ? 'bg-emerald-50 text-emerald-800 ring-emerald-300' : 'bg-white text-slate-500 ring-slate-300'}`} aria-expanded={qrFor === m.id}>
                <QrCode className="size-4" />QR
              </button>
              {!m.isMe && (
                <button type="button" disabled={used.has(m.id)} title={used.has(m.id) ? 'They paid for something; change that first' : `Remove ${m.name}`} onClick={() => update({ ...trip, members: trip.members.filter((x) => x.id !== m.id), entries: trip.entries.map((e) => ({ ...e, items: e.items.map((it) => ({ ...it, assignedMemberIds: it.assignedMemberIds.filter((id) => id !== m.id) })) })) })} className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-brand disabled:opacity-30" aria-label={`Remove ${m.name}`}>
                  <Trash className="size-4" />
                </button>
              )}
            </div>
            {m.pendingQr && !m.isMe && (
              <div className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-inset ring-amber-300" role="alert">
                <p className="font-semibold">{m.name}’s payment QR changed in a file{m.pendingQrFrom ? ` from ${m.pendingQrFrom}` : ''}</p>
                <p className="mt-0.5 text-xs">Use the new one only if {m.name || 'they'} told you it changed: a swapped QR sends the money to someone else. Until then, the old one is used.</p>
                {/* Names only: the new QR isn't shown as a code until it's accepted, so nobody pays it by mistake. */}
                <ul className="mt-2 space-y-0.5 text-xs">
                  <li>In use now: pays <b>{qrPayee(m.paymentQrRaw) || 'a name the QR doesn’t show'}</b></li>
                  <li>New one in the file: pays <b>{qrPayee(m.pendingQr) || 'a name the QR doesn’t show'}</b></li>
                </ul>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => { setMember(m.id, { pendingQr: undefined, pendingQrFrom: undefined }); toast(`Kept ${m.name}’s old QR.`); }}>Keep the old one</Button>
                  <Button size="sm" variant="ghost" onClick={() => { setMember(m.id, { paymentQrRaw: m.pendingQr, pendingQr: undefined, pendingQrFrom: undefined }); toast(`${m.name}’s new QR is in use.`); }}>Use the new one</Button>
                </div>
              </div>
            )}
            {qrFor === m.id && (
              <div className="mt-2 rounded-lg bg-slate-50 p-3 text-sm">
                {m.isMe ? (
                  myQr ? <QrBox text={myQr.image ? '' : myQr.text} image={myQr.image} label={myQr.label} size={150} /> : <a href="#/settings" className="font-semibold text-navy underline">Set up your payment QR in Settings</a>
                ) : (
                  <div className="space-y-2">
                    <p className="text-slate-600">So people who owe {m.name || 'them'} can scan it: upload a screenshot of their QR, or paste its text.</p>
                    <div className="flex flex-wrap gap-2">
                      <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 font-semibold hover:bg-slate-50">
                        <ImagePlus className="size-4" />Upload QR image
                        <input type="file" accept="image/*" className="sr-only" onChange={(e) => { qrFromImage(m.id, e.target.files?.[0]); e.target.value = ''; }} />
                      </label>
                      {m.paymentQrRaw && <Button size="md" variant="danger" onClick={() => setMember(m.id, { paymentQrRaw: '' })}>Remove</Button>}
                    </div>
                    <textarea rows={2} className="input font-mono text-xs" value={m.paymentQrRaw} onChange={(e) => setMember(m.id, { paymentQrRaw: e.target.value.trim(), pendingQr: undefined, pendingQrFrom: undefined })} placeholder="000201… (NepalQR text) or eSewa QR text" aria-label="Payment QR text" />
                    {m.paymentQrRaw && <QrBox text={m.paymentQrRaw} label={qrKind(m.paymentQrRaw) === 'emv-invalid' ? 'Checksum wrong: may be misread' : m.name} size={150} />}
                    {m.paymentQrRaw && qrPayee(m.paymentQrRaw) && <p className="text-xs text-slate-600">This QR pays <b>{qrPayee(m.paymentQrRaw)}</b>.</p>}
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { update({ ...trip, members: [...trip.members, makeTripMember({ name })] }); setName(''); } }}>
        <input className="input py-2" value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a person" aria-label="New person's name" />
        <Button type="submit" variant="dark" icon={UserPlus}>Add</Button>
      </form>
      {addable.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="t-caption text-ink-3">Add a group:</span>
          {addable.map((g) => (
            <button key={g.name} type="button" className="chip tap h-8 text-[13px]" onClick={() => { const add = tripMembersFromGroup(g, { existing: trip.members }); update({ ...trip, members: [...trip.members, ...add] }); toast(`Added ${add.map((m) => m.name).join(', ')}.`); }}>
              <Users className="size-3.5" />{g.name}
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}

/* ---------------- entry editor ---------------- */

function MemberPills({ members, ids, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {members.map((m) => {
        const on = ids.includes(m.id);
        return (
          <button key={m.id} type="button" aria-pressed={on} onClick={() => onChange(on ? ids.filter((x) => x !== m.id) : [...ids, m.id])} className={`rounded-full px-3 py-1 text-sm font-semibold ring-1 ring-inset ${on ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-500 ring-slate-300'}`}>
            {on ? '✓ ' : ''}{m.name || 'Person'}{m.away ? <span className="font-normal opacity-70"> · not here</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function ItemRow({ item, members, onChange, onRemove }) {
  const setCat = (category) => onChange({ ...item, category, vegOnly: false, assignedMemberIds: getDefaultAssignedMembers(category, members) });
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 p-2.5">
      <div className="grid grid-cols-[minmax(0,1fr)_96px_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_110px_120px_auto]">
        <input className="input py-1.5" value={item.name} onChange={(e) => { const name = e.target.value; onChange({ ...item, name }); }} onBlur={(e) => { const c = classifyTripItem(e.target.value); if (!item.touchedCategory && c !== item.category) setCat(c); }} placeholder="Item" aria-label="Item name" />
        <input className="input num py-1.5" inputMode="decimal" value={item.amount} onChange={(e) => onChange({ ...item, amount: e.target.value.replace(/[^\d.]/g, '') })} placeholder="0" aria-label="Amount" />
        <select className="input col-span-1 py-1.5 sm:col-auto" value={item.category} onChange={(e) => onChange({ ...item, touchedCategory: true, category: e.target.value, vegOnly: false, assignedMemberIds: getDefaultAssignedMembers(e.target.value, members) })} aria-label="Type">
          {TRIP_CATEGORIES.map((c) => <option key={c} value={c}>{TRIP_CATEGORY_LABELS[c]}</option>)}
        </select>
        {onRemove && <button type="button" onClick={onRemove} className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-brand" aria-label="Delete item"><Trash className="size-4" /></button>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <MemberPills members={members} ids={item.assignedMemberIds} onChange={(ids) => onChange({ ...item, assignedMemberIds: ids })} />
        {item.category === 'veg' && members.some((m) => m.isVeg) && (
          <button type="button" aria-pressed={Boolean(item.vegOnly)} onClick={() => { const vegOnly = !item.vegOnly; onChange({ ...item, vegOnly, assignedMemberIds: getDefaultAssignedMembers('veg', members, { vegOnly }) }); }} className={`ml-auto rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${item.vegOnly ? 'bg-emerald-700 text-white ring-emerald-700' : 'text-emerald-800 ring-emerald-300'}`}>
            Veg members only
          </button>
        )}
      </div>
      {!item.assignedMemberIds.length && <p className="text-xs font-semibold text-amber-900">Nobody ticked: it will be shared by everyone.</p>}
    </div>
  );
}

function EntryModal({ trip, entry, onClose, onSave }) {
  const { settings, profile, expenses, openEditor } = useStore();
  const toast = useToast();
  const members = trip.members;
  const me = members.find((m) => m.isMe) || members[0];
  const linked = entry?.linkedExpenseId ? expenses.find((x) => x.id === entry.linkedExpenseId) : null;
  const [d, setD] = useState(() => {
    // A ledger bill's photo is shown (linkedPhoto) but not copied in: it stays put unless re-scanned.
    if (entry) return { ...entry, items: entry.items.map((it) => ({ ...it })), receiptImage: entry.receiptImage || '', paymentMethod: linked?.paymentMethod || entry.paymentMethod || PAYMENT.CASH, itemised: entry.hasBill || entry.items.length > 1 };
    return { title: '', paidByMemberId: me.id, dateAD: todayAD(), totalAmount: '', hasBill: false, items: [], receiptImage: '', sellerPan: '', invoiceNumber: '', vatAmount: '', paymentMethod: PAYMENT.CASH, itemised: false };
  });
  const [simple, setSimple] = useState(() => {
    const it = entry && entry.items.length === 1 ? entry.items[0] : null;
    return { category: it?.category || 'shared', touched: Boolean(it), ids: it?.assignedMemberIds || getDefaultAssignedMembers('shared', members) };
  });
  const [reading, setReading] = useState(false);
  const [rawText, setRawText] = useState('');
  const linkedPhoto = usePhoto(linked);
  const shownPhoto = d.receiptImage || linkedPhoto;
  const set = (patch) => setD((x) => ({ ...x, ...patch }));
  const itemsSum = d.items.reduce((s, it) => s + (Number(it.amount) || 0), 0);
  const total = Number(d.totalAmount) || 0;

  // Simple (one-line) expense: the category follows the title until changed by hand.
  const simpleCat = simple.touched ? simple.category : d.hasBill ? 'shared' : classifyTripItem(d.title);
  const simpleIds = simple.touched ? simple.ids : getDefaultAssignedMembers(simpleCat, members);

  async function readPhoto(file) {
    if (!file) return;
    setReading(true);
    try {
      const [{ compressImage, fileToDataUrl, prepareForOcr }, { extractBill }] = await Promise.all([import('../lib/image.js'), import('../lib/ocr/index.js')]);
      const src = await fileToDataUrl(file);
      const [stored, images] = await Promise.all([compressImage(src), prepareForOcr(src)]);
      const { imageHash } = await import('../lib/image.js');
      set({ receiptImage: stored.dataUrl, imageHash: await imageHash(stored.dataUrl).catch(() => '') });
      const { fields, rawText: text } = await extractBill(images, settings, { region: profile.region });
      setRawText(text || '');
      const items = (fields.lineItems || []).map((it) => makeTripItem({ name: it.name, amount: it.amount }, members));
      setD((x) => ({
        ...x,
        hasBill: true,
        // No item rows: keep the whole bill as one line rather than an empty, unsaveable item list.
        itemised: items.length > 0 || x.items.length > 0,
        title: x.title || fields.merchantName || '',
        sellerPan: fields.sellerPan || x.sellerPan,
        invoiceNumber: fields.invoiceNumber || x.invoiceNumber,
        dateAD: fields.billDateAD || x.dateAD,
        totalAmount: fields.totalAmount || x.totalAmount,
        vatAmount: fields.vatAmount || x.vatAmount,
        paymentMethod: fields.paymentMethod || x.paymentMethod,
        items: items.length ? items : x.items,
      }));
      toast(items.length ? `Read ${items.length} items. Check them against the bill.` : 'Read the bill but found no item rows, so it’s one line shared by everyone. Use “Split into items” to add them.');
    } catch (e) {
      toast(`Couldn’t read the bill: ${e.message}`, 'error');
    } finally {
      setReading(false);
    }
  }

  // Is this bill already logged? Compared with your ledger and with this trip's other expenses
  // (bills a friend paid aren't in your ledger). Only bills count, not cash with no bill.
  const candidate = useMemo(() => ({
    id: entry?.linkedExpenseId || entry?.id || 'new-trip-bill',
    createdAt: entry?.createdAt || '9999',
    merchantName: d.title,
    sellerPan: d.sellerPan,
    invoiceNumber: d.invoiceNumber,
    totalAmount: Number(d.totalAmount) || 0,
    billDateAD: d.dateAD,
    billDateBS: adToBs(d.dateAD) || '',
    lineItems: d.itemised ? d.items.map((it) => ({ name: it.name, amount: Number(it.amount) || 0 })) : [],
    imageHash: d.imageHash || '',
    receiptImage: d.receiptImage,
    duplicateOverride: d.duplicateOverride,
  }), [d, entry]);
  const pool = useMemo(() => [
    ...expenses.filter((x) => x.id !== entry?.linkedExpenseId),
    ...trip.entries.filter((e) => e.hasBill && e.id !== entry?.id && !e.linkedExpenseId).map((e) => ({
      id: e.id, createdAt: '', billCode: '', merchantName: `${e.title} (this trip)`, sellerPan: e.sellerPan, invoiceNumber: e.invoiceNumber,
      totalAmount: e.totalAmount, billDateAD: e.dateAD, billDateBS: e.dateBS, lineItems: e.items, receiptImage: e.receiptImage, fromTrip: true,
    })),
  ], [expenses, trip.entries, entry]);
  const matches = useMemo(() => (d.hasBill ? crossReferenceBill(candidate, pool) : []), [d.hasBill, candidate, pool]);

  function save() {
    if (unresolvedMatches(matches, candidate).length) {
      return toast('This bill looks already logged. Discard it, or choose “Save Anyway (Override)” if it really is a different bill.', 'error');
    }
    if (!d.title.trim()) return toast('Give the expense a name.', 'error');
    if (!(total > 0)) return toast('Enter the amount paid.', 'error');
    const othersPaid = (d.alsoPaid || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    if (othersPaid >= total && othersPaid > 0) return toast('What the others paid is the whole bill or more. Whoever has the bill paid part too: lower their amounts.', 'error');
    const listed = d.itemised
      ? d.items.filter((it) => it.name.trim() || Number(it.amount) > 0).map((it) => makeTripItem({ ...it, amount: Number(it.amount) || 0 }, members))
      : [];
    // No items listed: the whole expense is one line, shared as chosen.
    const items = listed.length ? listed : [makeTripItem({ name: d.title, amount: total, category: simpleCat, assignedMemberIds: simpleIds }, members)];
    const { itemised: _i, ...rest } = d;
    onSave(makeEntry({ ...rest, id: entry?.id, totalAmount: total, items, vatAmount: d.vatAmount === '' ? '' : Number(d.vatAmount) || 0 }, members));
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={entry ? 'Edit expense' : 'Add expense'}
      size="xl"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="dark" onClick={save}>Save expense</Button></>}
    >
      <div className="space-y-4">
        <Segmented value={d.hasBill ? 'bill' : 'cash'} onChange={(v) => set({ hasBill: v === 'bill', itemised: d.items.length > 0 && d.itemised })} options={[{ value: 'cash', label: 'No bill (cash)' }, { value: 'bill', label: 'Has a bill' }]} />
        <CrossReferenceCard
          matches={matches}
          bill={candidate}
          region={profile.region}
          onView={(b) => (b.fromTrip ? toast('That bill is in this trip’s expense list.') : openEditor(b))}
          onDiscard={onClose}
          discardLabel="Discard this bill"
          onOverride={(id, on) => set({ duplicateOverride: on ? [...new Set([...(d.duplicateOverride || []), id])] : (d.duplicateOverride || []).filter((x) => x !== id) })}
        />
        {d.hasBill && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 p-3">
            {shownPhoto ? <img src={shownPhoto} alt="Bill" className="h-24 rounded border border-slate-200 object-contain" /> : <Receipt className="size-8 text-slate-300" />}
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800">
              {reading ? <LoaderCircle className="size-4 animate-spin" /> : <Camera className="size-4" />}{reading ? 'Reading…' : shownPhoto || hasPhoto(linked) ? 'Re-scan bill' : 'Scan / upload bill'}
              <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" disabled={reading} onChange={(e) => { readPhoto(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <span className="text-xs text-slate-500">Reads the shop, PAN, bill number, total and items.</span>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={d.hasBill ? 'Shop / bill' : 'What was it?'} htmlFor="te-title">
            <input id="te-title" className="input" value={d.title} onChange={(e) => set({ title: e.target.value })} placeholder={d.hasBill ? 'e.g. Nagarkot Sekuwa Corner' : 'e.g. Taxi to Nagarkot, Petrol, Snacks'} />
          </Field>
          <Field label="Paid by" htmlFor="te-paid">
            <select id="te-paid" className="input" value={d.paidByMemberId} onChange={(e) => set({ paidByMemberId: e.target.value, alsoPaid: (d.alsoPaid || []).filter((p) => p.memberId !== e.target.value) })}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name || 'Person'}{m.isMe ? ' (you)' : ''}</option>)}
            </select>
          </Field>
          <Field label="Amount paid (रु)" htmlFor="te-total">
            <input id="te-total" inputMode="decimal" className="input num text-lg font-semibold" value={d.totalAmount} onChange={(e) => set({ totalAmount: e.target.value.replace(/[^\d.]/g, '') })} placeholder="0" />
          </Field>
          <Field label="Date" htmlFor="te-date" hint={d.dateAD ? `${formatBS(adToBs(d.dateAD))} BS` : ''}>
            <input id="te-date" type="date" className="input" value={d.dateAD} onChange={(e) => set({ dateAD: e.target.value })} />
          </Field>
          <div className="col-span-full">
            <PaidByEditor members={members} primaryId={d.paidByMemberId} primaryName={members.find((m) => m.id === d.paidByMemberId)?.name || 'They'}
              total={Number(d.totalAmount) || 0} alsoPaid={(d.alsoPaid || []).map((p) => ({ ...p, amount: String(p.amount ?? '') }))} onChange={(alsoPaid) => set({ alsoPaid })} />
          </div>
          {d.hasBill && (
            <>
              <Field label="Seller PAN / VAT" htmlFor="te-pan"><input id="te-pan" inputMode="numeric" className="input num" value={d.sellerPan || ''} onChange={(e) => set({ sellerPan: e.target.value.replace(/\D/g, '').slice(0, 9) })} /></Field>
              <Field label="Bill / invoice no." htmlFor="te-inv"><input id="te-inv" className="input" value={d.invoiceNumber || ''} onChange={(e) => set({ invoiceNumber: e.target.value })} /></Field>
              <Field label="VAT amount" htmlFor="te-vat" hint="Optional"><input id="te-vat" inputMode="decimal" className="input num" value={d.vatAmount ?? ''} onChange={(e) => set({ vatAmount: e.target.value.replace(/[^\d.]/g, '') })} /></Field>
              <Field label="Paid with" htmlFor="te-pay">
                <select id="te-pay" className="input" value={d.paymentMethod} onChange={(e) => set({ paymentMethod: e.target.value })}>{PAYMENT_METHODS.map((p) => <option key={p}>{p}</option>)}</select>
              </Field>
            </>
          )}
        </div>
        {d.hasBill && d.paidByMemberId === me.id && <p className="rounded-lg bg-blue-50 p-2.5 text-xs text-blue-950">You paid this bill, so it’s also saved in your ledger for the IRD lucky draw. It isn’t counted as your spending there; your trip share is.</p>}
        {d.hasBill && d.paidByMemberId !== me.id && <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">{members.find((m) => m.id === d.paidByMemberId)?.name || 'They'} paid, so they hold the bill and can enter it in the IRD draw themselves.</p>}

        {rawText && (
          <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
            <summary className="cursor-pointer font-semibold text-slate-700">Text the scanner read</summary>
            <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap font-mono text-xs text-slate-700">{rawText}</pre>
          </details>
        )}
        {d.itemised ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between"><h3 className="text-sm font-bold">Items</h3><button type="button" className="text-xs font-semibold text-navy underline" onClick={() => set({ itemised: false })}>Single line instead</button></div>
            {d.items.map((it, i) => (
              <ItemRow key={it.id} item={it} members={members} onChange={(next) => set({ items: d.items.map((x, k) => (k === i ? next : x)) })} onRemove={() => set({ items: d.items.filter((_, k) => k !== i) })} />
            ))}
            <Button size="sm" icon={ListPlus} onClick={() => set({ items: [...d.items, makeTripItem({ name: '', amount: '' }, members)] })}>Add item</Button>
            {itemsSum > 0 ? (
              <p className="text-sm text-slate-600">
                Items {money(itemsSum)} · paid {money(total)}
                {total && Math.abs(total - itemsSum) >= 0.01 ? ` · ${total > itemsSum ? 'VAT / service charge' : 'discount'} ${money(Math.abs(total - itemsSum))} shared in proportion to each person’s items` : ''}
              </p>
            ) : <p className="text-sm text-slate-600">Add the items with their amounts, or use “Single line instead”.</p>}
          </div>
        ) : (
          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold">Shared by</span>
              <CatChip cat={simpleCat} />
              <select className="input w-auto py-1" value={simpleCat} onChange={(e) => setSimple({ category: e.target.value, touched: true, ids: getDefaultAssignedMembers(e.target.value, members) })} aria-label="Type">
                {TRIP_CATEGORIES.map((c) => <option key={c} value={c}>{TRIP_CATEGORY_LABELS[c]}</option>)}
              </select>
              <button type="button" className="ml-auto text-xs font-semibold text-navy underline" onClick={() => set({ itemised: true, items: d.items.length ? d.items : [d.hasBill ? makeTripItem({ name: '', amount: '' }, members) : makeTripItem({ name: d.title, amount: d.totalAmount, category: simpleCat, assignedMemberIds: simpleIds }, members)] })}>Split into items</button>
            </div>
            <MemberPills members={members} ids={simpleIds} onChange={(ids) => setSimple({ category: simpleCat, touched: true, ids })} />
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ---------------- settlement ---------------- */

function TransferQr({ to, amount, myQr }) {
  const qr = to.isMe ? myQr : to.paymentQrRaw ? { text: to.paymentQrRaw, image: '', label: to.name } : null;
  const fixed = Number(amount).toFixed(2);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-4 rounded-lg bg-slate-50 p-3">
      {qr ? <QrBox text={qr.image ? '' : qr.text} image={qr.image} label={qr.label} size={170} /> : <p className="text-sm text-slate-600">No QR saved for {to.name}. Add one under People.</p>}
      <div className="space-y-2 text-sm">
        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Pay {to.name}</div>
        {!to.isMe && qr && qrPayee(qr.text) && <div className="text-xs text-slate-600">The QR pays <b>{qrPayee(qr.text)}</b></div>}
        {!to.isMe && to.pendingQr && <div className="max-w-[16rem] rounded bg-amber-50 px-2 py-1 text-xs text-amber-950">A different QR for {to.name} came in a file. This is the one you had; check under People.</div>}
        <div className="num text-3xl font-extrabold">{money(amount)}</div>
        <CopyButton value={fixed} label={`Copy ${fixed}`} />
        <p className="text-xs text-slate-500">Scan, then type this amount in the app.</p>
      </div>
    </div>
  );
}

function Settlement({ trip, settlement, update, myQr, region }) {
  const [qrFor, setQrFor] = useState('');
  const byId = Object.fromEntries(trip.members.map((m) => [m.id, m]));
  return (
    <Card className="p-4">
      <h2 className="mb-3 font-bold">Settle up</h2>
      <ul className="divide-y divide-slate-100">
        {settlement.members.map((m) => (
          <li key={m.memberId} className="py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{m.name || 'Person'}{m.isMe ? ' (you)' : ''}</span>
              <span className={`num font-extrabold ${m.netBalance > 0.5 ? 'text-emerald-700' : m.netBalance < -0.5 ? 'text-red-700' : 'text-slate-500'}`}>
                {m.netBalance > 0.5 ? `gets ${money(m.netBalance, region)}` : m.netBalance < -0.5 ? `owes ${money(-m.netBalance, region)}` : 'even'}
              </span>
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              paid {money(m.totalPaid, region)} · used {money(m.totalConsumed, region)}
              {' '}(veg {money(m.breakdown.veg, region)} · non-veg {money(m.breakdown.nonVeg, region)}{m.breakdown.soft >= 0.01 ? ` · soft drinks ${money(m.breakdown.soft, region)}` : ''} · alcohol {money(m.breakdown.drink, region)} · shared {money(m.breakdown.shared, region)}{Math.abs(m.breakdown.tax) >= 0.01 ? ` · tax/SC ${money(m.breakdown.tax, region)}` : ''})
            </div>
          </li>
        ))}
      </ul>
      <h3 className="mb-2 mt-4 text-sm font-bold">Who pays whom ({settlement.transfers.length} payment{settlement.transfers.length === 1 ? '' : 's'})</h3>
      {settlement.transfers.length ? (
        <ul className="space-y-2">
          {settlement.transfers.map((t) => {
            const key = transferKey(t);
            const done = Boolean(trip.paidTransfers?.[key]);
            return (
              <li key={key} className={`rounded-lg border p-2.5 ${done ? 'border-emerald-200 bg-emerald-50/50' : 'border-slate-200'}`}>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <b>{byId[t.fromMemberId]?.name}</b><ArrowRight className="size-4 text-slate-400" /><b>{byId[t.toMemberId]?.name}</b>
                  <span className="num ml-auto text-base font-extrabold">{money(t.amount, region)}</span>
                  <button type="button" onClick={() => setQrFor(qrFor === key ? '' : key)} className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-bold ring-1 ring-inset ring-slate-300" aria-expanded={qrFor === key}><QrCode className="size-3.5" />QR</button>
                  <button type="button" aria-pressed={done} onClick={() => update({ ...trip, paidTransfers: { ...trip.paidTransfers, [key]: done ? undefined : t.amount } })} className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-bold ring-1 ring-inset ${done ? 'bg-emerald-50 text-emerald-800 ring-emerald-300' : 'text-slate-600 ring-slate-300'}`}>
                    <CircleCheck className="size-3.5" />{done ? 'Paid' : 'Mark paid'}
                  </button>
                </div>
                {qrFor === key && byId[t.toMemberId] && <TransferQr to={byId[t.toMemberId]} amount={t.amount} myQr={myQr} />}
              </li>
            );
          })}
        </ul>
      ) : <p className="text-sm text-slate-600">{trip.entries.length ? 'Everyone is even.' : 'Add expenses to see who owes whom.'}</p>}
      {settlement.warnings.length > 0 && <ul className="mt-3 space-y-1 text-xs text-amber-900">{settlement.warnings.map((w) => <li key={w}>• {w}</li>)}</ul>}
    </Card>
  );
}

function LedgerPicker({ trip, onPick, onClose }) {
  const { expenses, profile } = useStore();
  const linked = new Set(trip.entries.map((e) => e.linkedExpenseId).filter(Boolean));
  const list = expenses.filter((e) => !linked.has(e.id) && !e.tripId && !e.tripShareOf && Number(e.totalAmount) > 0).sort((a, b) => (b.billDateAD || '').localeCompare(a.billDateAD || '')).slice(0, 30);
  return (
    <Modal open onClose={onClose} title="Add a bill from your ledger" size="lg">
      {list.length ? (
        <ul className="divide-y divide-slate-100">
          {list.map((e) => (
            <li key={e.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1"><div className="truncate font-semibold">{e.merchantName}</div><div className="text-xs text-slate-500">{formatAD(e.billDateAD)} · {e.category}{e.lineItems?.length ? ` · ${e.lineItems.length} items` : ''}</div></div>
              <span className="num font-semibold">{money(e.totalAmount, profile.region)}</span>
              <Button size="sm" variant="dark" onClick={() => onPick(e)}>Add</Button>
            </li>
          ))}
        </ul>
      ) : <EmptyState icon={Receipt} title="No bills to add">Scan a bill first, or use “Add expense” to scan it straight into the trip.</EmptyState>}
    </Modal>
  );
}

/* ---------------- trip page ---------------- */

function TripBadge({ status }) {
  if (status === 'active') return <Badge tone="success" icon={Luggage}>On now</Badge>;
  if (status === 'ended') return <Badge tone="warning">Ended · settle up</Badge>;
  return <Badge tone="neutral" icon={CircleCheck}>Settled</Badge>;
}

/** Ending a trip: Home stops offering it, and your share can go into your ledger in one go. */
function EndTripSheet({ trip, share, region, onClose, onEnd }) {
  const [logShare, setLogShare] = useState(share > 0);
  return (
    <Modal open size="md" title={`End ${trip.name}?`} subtitle="No more expenses expected: time to settle up" onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Not yet</Button><Button variant="primary" icon={Flag} onClick={() => onEnd(logShare)}>End {tripWord(trip)}</Button></>}>
      <div className="space-y-4">
        <p className="t-body text-ink-2">Home stops showing this {tripWord(trip)}. You can still add or fix expenses here, and reopen it any time.</p>
        {share > 0 && (
          <Toggle id="end-share" checked={logShare} onChange={setLogShare} label={`Add my share (${money(share, region)}) to my ledger`}
            description={`Your real spending on the ${tripWord(trip)}. Bills you paid stay in the ledger for the IRD draw but aren't counted twice.`} />
        )}
      </div>
    </Modal>
  );
}

const QUICK_TRIP = ['Taxi', 'Petrol', 'Food', 'Snacks', 'Drinks', 'Hotel', 'Tickets'];

/**
 * A trip expense with no bill, from Home: how much, what, who paid and who it's for. Registered as
 * the 'tripQuick' sheet ({ tripId }).
 */
export function TripQuickSheet({ tripId: id, onClose }) {
  const { trips, saveTrip, profile } = useStore();
  const toast = useToast();
  const trip = trips.find((t) => t.id === id);
  const members = trip?.members || [];
  const me = members.find((m) => m.isMe) || members[0];
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [paidBy, setPaidBy] = useState(me?.id || '');
  const [alsoPaid, setAlsoPaid] = useState([]);
  const [forIds, setForIds] = useState(hereMembers(members).map((m) => m.id));
  const [error, setError] = useState('');
  const [count, setCount] = useState(0);
  if (!trip) return null;
  async function save(again) {
    if (!(Number(amount) > 0)) { setError('Enter an amount above zero.'); return; }
    const othersPaid = alsoPaid.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    if (othersPaid >= Number(amount) && othersPaid > 0) { setError('What the others paid is the whole amount or more.'); return; }
    const entry = quickTripEntry({ title, amount: Number(amount), paidByMemberId: paidBy, alsoPaid, forIds }, members);
    await saveTrip({ ...trip, entries: [...trip.entries, entry] });
    const who = members.find((m) => m.id === paidBy);
    toast(`${money(Number(amount), profile.region)} ${entry.title.toLowerCase()} added to ${trip.name}${who && !who.isMe ? `, paid by ${who.name}` : ''}.`);
    if (again) { setAmount(''); setTitle(''); setError(''); setCount((n) => n + 1); return; }
    onClose();
  }
  const pill = (on) => `tap rounded-full px-3 py-1.5 text-[14px] font-medium ring-1 ring-inset ${on ? 'bg-ink text-ink-inverse ring-ink' : 'bg-surface text-ink-2 ring-line-strong'}`;
  return (
    <Modal open keepFooter size="md" title={`Add to ${trip.name}`} subtitle={count ? `${count} added · no bill needed` : trip.kind === 'outing' ? 'No bill: tickets, popcorn, a round of drinks…' : 'No bill: a taxi, petrol, snacks…'} onClose={onClose}
      footer={(
        <div className="w-full">
          <Button variant="primary" size="lg" icon={Plus} className="w-full" onClick={() => save(false)}>Add {amount ? `${money(Number(amount), profile.region)} ` : ''}to the trip</Button>
          <button type="button" onClick={() => save(true)} className="mt-2 w-full text-center text-[14px] font-medium text-brand">Add &amp; add another</button>
        </div>
      )}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(false); }}>
        <AmountInput value={amount} onChange={(v) => { setAmount(v); setError(''); }} error={error} />
        <Field label="What was it?" htmlFor="tq-title">
          <input id="tq-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Taxi to Nagarkot, momo, petrol…" maxLength={80} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_TRIP.map((q) => <button key={q} type="button" className={pill(title === q)} onClick={() => setTitle(q)}>{q}</button>)}
          </div>
        </Field>
        <fieldset>
          <legend className="label">Paid by</legend>
          <div className="flex flex-wrap gap-1.5">
            {members.map((m) => <button key={m.id} type="button" aria-pressed={paidBy === m.id} className={pill(paidBy === m.id)} onClick={() => { setPaidBy(m.id); setAlsoPaid((l) => l.filter((p) => p.memberId !== m.id)); }}>{m.isMe ? 'Me' : m.name || 'Person'}</button>)}
          </div>
          <div className="mt-2">
            <PaidByEditor members={members.map((m) => ({ ...m, name: m.isMe ? 'Me' : m.name }))} primaryId={paidBy} primaryName={members.find((m) => m.id === paidBy)?.isMe ? 'You' : members.find((m) => m.id === paidBy)?.name || 'They'}
              total={Number(amount) || 0} alsoPaid={alsoPaid} onChange={setAlsoPaid} region={profile.region} />
          </div>
        </fieldset>
        <fieldset>
          <legend className="label">Split between</legend>
          <MemberPills members={members} ids={forIds} onChange={setForIds} />
          <p className="t-caption mt-1.5 text-ink-3">{forIds.length && forIds.length < members.length ? `${forIds.length} of ${members.length} people${members.some((m) => m.away) ? ' (the rest are not here)' : ''}` : 'Everyone on the trip'}. Fine-tune it on the trip page.</p>
        </fieldset>
        <button type="submit" className="sr-only" aria-hidden="true" tabIndex={-1}>Add</button>
      </form>
    </Modal>
  );
}

export function TripView({ tripId: id }) {
  const { trips, saveTrip, deleteTrip, expenses, saveExpense, removeExpense, profile, openSheet } = useStore();
  const toast = useToast();
  const myQr = usePaymentQr();
  const trip = trips.find((t) => t.id === id);
  const [editing, setEditing] = useState(null); // null | 'new' | entry
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState(false);
  const settlement = useMemo(() => (trip ? calculateTripSettlement(trip) : null), [trip]);
  const region = profile.region || REGIONS.NEPAL;

  if (!trip) return <Card><EmptyState icon={Luggage} title="Trip not found" action={<a href="#/trips" className="font-semibold text-navy underline">All trips</a>} /></Card>;
  const me = trip.members.find((m) => m.isMe);
  const status = tripStatus(trip);
  const update = (next) => saveTrip(next);
  const byId = Object.fromEntries(trip.members.map((m) => [m.id, m]));

  /** Bills you paid also live in the ledger (for the IRD draw) but don't count as spending. */
  async function syncLedger(entry, previous) {
    const prevLinked = previous?.linkedExpenseId ? expenses.find((x) => x.id === previous.linkedExpenseId) : null;
    const mine = entry.hasBill && entry.paidByMemberId === me?.id;
    if (mine) {
      const base = prevLinked || { id: newId(), createdAt: new Date().toISOString(), createdByTrip: true, irdCoupon: '', notes: '' };
      const saved = await saveExpense({
        ...base,
        merchantName: entry.title,
        sellerPan: entry.sellerPan || '',
        invoiceNumber: entry.invoiceNumber || '',
        billDateAD: entry.dateAD,
        billDateBS: entry.dateBS,
        totalAmount: entry.totalAmount,
        vatAmount: entry.vatAmount === '' || entry.vatAmount == null ? null : entry.vatAmount,
        paymentMethod: entry.paymentMethod || PAYMENT.CASH,
        category: base.category || (entry.items.some((it) => it.category !== 'shared') ? 'Food & Dining' : 'Other'),
        isNepalBill: base.isNepalBill ?? region === REGIONS.NEPAL,
        // A new photo goes in; otherwise a ledger bill keeps the photo it has (photos store).
        ...(entry.receiptImage ? { receiptImage: entry.receiptImage } : hasPhoto(base) ? {} : { receiptImage: null }),
        imageHash: entry.receiptImage ? (entry.imageHash || '') : base.imageHash || '',
        duplicateOverride: entry.duplicateOverride || base.duplicateOverride || [],
        lineItems: entry.items.map((it) => ({ id: it.id, name: it.name, qty: 1, price: it.amount, amount: it.amount })),
        excludeFromSpend: true,
        tripId: trip.id,
      });
      const { receiptImage: _photo, paymentMethod, ...rest } = entry;
      return { ...rest, paymentMethod, linkedExpenseId: saved.id };
    }
    let photo = entry.receiptImage || '';
    if (prevLinked) {
      // No longer your bill: one the trip created is removed (its photo comes back to the trip
      // expense first); one you added from your ledger goes back to being a normal bill.
      const { excludeFromSpend: _x, tripId: _t, ...plain } = prevLinked;
      if (prevLinked.createdByTrip) {
        if (!photo) photo = await photoOf(prevLinked);
        await removeExpense(prevLinked.id);
      } else await saveExpense(plain);
    }
    return { ...entry, ...(photo ? { receiptImage: photo } : {}), linkedExpenseId: '' };
  }

  async function saveEntry(entry) {
    const previous = trip.entries.find((e) => e.id === entry.id);
    const synced = await syncLedger(entry, previous);
    await update({ ...trip, entries: previous ? trip.entries.map((e) => (e.id === entry.id ? synced : e)) : [...trip.entries, synced] });
    setEditing(null);
    toast(previous ? 'Expense updated.' : 'Expense added.');
  }

  async function removeEntry(entry) {
    if (!window.confirm(`Remove “${entry.title}” from the ${tripWord(trip)}?${entry.linkedExpenseId ? ' The bill stays in your ledger.' : ''}`)) return;
    const linked = entry.linkedExpenseId && expenses.find((x) => x.id === entry.linkedExpenseId);
    if (linked) { const { excludeFromSpend: _x, tripId: _t, ...plain } = linked; await saveExpense(plain); }
    await update({ ...trip, entries: trip.entries.filter((e) => e.id !== entry.id) });
  }

  async function addFromLedger(exp) {
    const entry = entryFromExpense(exp, trip);
    await saveExpense({ ...exp, excludeFromSpend: true, tripId: trip.id });
    await update({ ...trip, entries: [...trip.entries, entry] });
    setPicking(false);
    toast(`Added ${exp.merchantName}. Check who had what.`);
  }

  async function logMyShare() {
    const mine = settlement.members.find((m) => m.isMe);
    if (!mine) return;
    const b = mine.breakdown;
    const dates = trip.entries.map((e) => e.dateAD).filter(Boolean).sort();
    const id = `trip-share-${trip.id}`;
    const existing = expenses.find((x) => x.id === id);
    await saveExpense({
      ...(existing || { id, createdAt: new Date().toISOString(), irdCoupon: '', receiptImage: null }),
      merchantName: `${TripWord(trip)}: ${trip.name} (my share)`,
      totalAmount: mine.totalConsumed,
      billDateAD: dates.at(-1) || todayAD(),
      billDateBS: adToBs(dates.at(-1) || todayAD()) || '',
      category: 'Other',
      paymentMethod: PAYMENT.CASH,
      isNepalBill: false,
      sellerPan: '',
      invoiceNumber: '',
      vatAmount: null,
      notes: `Veg ${b.veg} · Non-veg ${b.nonVeg} · Soft drinks ${b.soft || 0} · Alcohol ${b.drink} · Shared ${b.shared} · Tax/SC ${b.tax}`,
      tripShareOf: trip.id,
    });
    toast(existing ? `Your ${tripWord(trip)} share in the ledger is updated.` : `Logged ${money(mine.totalConsumed, region)} as your ${tripWord(trip)} share.`);
  }

  /** The summary as a JPEG for the group chat: the share sheet, or a download where there's none. */
  async function sharePicture() {
    setBusy(true);
    try {
      const { drawTripSummary, tripImageName } = await import('../lib/tripImage.js');
      const blob = await drawTripSummary({ trip, settlement });
      const file = new File([blob], tripImageName(trip), { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: trip.name });
      else { downloadBlob(blob, tripImageName(trip)); toast('Picture downloaded. Send it to the group.'); }
    } catch (e) {
      if (e.name !== 'AbortError') toast(`Couldn’t make the picture: ${e.message}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function pdf() {
    setBusy(true);
    try {
      const { buildTripPdf, tripPdfFilename } = await import('../lib/pdf.js');
      const doc = await buildTripPdf({ trip, settlement, profile });
      downloadBlob(doc.output('blob'), tripPdfFilename(trip));
    } catch (e) {
      toast(`Couldn’t build the PDF: ${e.message}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function removeTrip() {
    if (!window.confirm(`Delete the ${tripWord(trip)} “${trip.name}”? Bills from it stay in your ledger.`)) return;
    for (const e of trip.entries) {
      const linked = e.linkedExpenseId && expenses.find((x) => x.id === e.linkedExpenseId);
      if (linked) { const { excludeFromSpend: _x, tripId: _t, ...plain } = linked; await saveExpense(plain); }
    }
    await deleteTrip(trip.id);
    window.location.hash = '#/trips';
  }

  const shareLogged = expenses.find((x) => x.id === `trip-share-${trip.id}`);
  const myRow = settlement.members.find((m) => m.isMe);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <input className="w-full bg-transparent text-2xl font-bold tracking-tight outline-none focus:underline" value={trip.name} onChange={(e) => update({ ...trip, name: e.target.value })} aria-label="Trip name" />
          <p className="text-sm text-slate-600">
            <TripBadge status={status} />{' '}
            {trip.members.length} {trip.members.length === 1 ? 'person' : 'people'} · {trip.entries.length} expense{trip.entries.length === 1 ? '' : 's'} · total {money(settlement.total, region)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {status === 'active' && <Button icon={Flag} onClick={() => setEnding(true)}>End {tripWord(trip)}</Button>}
          {status === 'ended' && <Button variant="ghost" icon={RotateCcw} onClick={() => { update({ ...trip, status: 'active', endedAt: '' }); toast(`${TripWord(trip)} reopened: it’s on Home again.`); }}>Reopen</Button>}
          {status !== 'active' && <Button variant={status === 'settled' ? 'outline' : 'ghost'} icon={CircleCheck} onClick={() => update({ ...trip, status: status === 'settled' ? 'ended' : 'settled' })}>{status === 'settled' ? 'Settled ✓' : 'Mark settled'}</Button>}
          <Button variant="primary" icon={busy ? LoaderCircle : ImageUp} disabled={busy || !trip.entries.length} onClick={sharePicture}>Share picture</Button>
          <Button icon={Send} onClick={() => openSheet('sendTrip', { tripId: trip.id })}>Send to friends</Button>
          <Button icon={busy ? LoaderCircle : FileDown} disabled={busy || !trip.entries.length} onClick={pdf}>{TripWord(trip)} PDF</Button>
          <Button variant="ghost" icon={Trash} onClick={removeTrip}>Delete</Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          <Card className="p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="mr-auto font-bold">Expenses</h2>
              <a href={`#/scan?trip=${encodeURIComponent(trip.id)}`} className="tap inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-3.5 text-[14px] font-medium text-on-brand hover:bg-brand-dark"><ScanLine className="size-4" />Scan a bill</a>
              <Button icon={Zap} onClick={() => openSheet('tripQuick', { tripId: trip.id })}>Quick expense</Button>
              <Button icon={Plus} onClick={() => setEditing('new')}>Add expense</Button>
              <Button icon={ScanText} onClick={() => setPicking(true)}>From ledger</Button>
            </div>
            {trip.entries.length ? (
              <ul className="divide-y divide-slate-100">
                {[...trip.entries].sort((a, b) => (b.dateAD || '').localeCompare(a.dateAD || '')).map((e) => {
                  const linked = e.linkedExpenseId && expenses.find((x) => x.id === e.linkedExpenseId);
                  const { shares } = entryShares(e, trip.members);
                  return (
                    <li key={e.id} className="flex flex-wrap items-center gap-3 py-2.5">
                      {e.hasBill ? <Receipt className="size-5 text-slate-500" /> : <NotebookPen className="size-5 text-slate-400" />}
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">{e.title}</div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span>{formatAD(e.dateAD)} · paid by {e.alsoPaid?.length ? entryPayers(e).map((p) => `${byId[p.memberId]?.name || '?'} ${money(p.amount, region)}`).join(' + ') : byId[e.paidByMemberId]?.name || '?'} · {e.hasBill ? 'bill' : 'no bill'}</span>
                          {[...new Set(e.items.map((it) => it.category))].map((c) => <CatChip key={c} cat={c} />)}
                          {linked && <StatusBadge status={getIrdStatus(linked)} />}
                        </div>
                        {me && shares[me.id] && <div className="text-xs text-slate-500">your part {money(shares[me.id].total, region)}</div>}
                      </div>
                      <span className="num font-bold">{money(e.totalAmount, region)}</span>
                      <button type="button" onClick={() => setEditing(e)} className="rounded-md p-2 text-slate-500 hover:bg-slate-100" aria-label={`Edit ${e.title}`}><Pencil className="size-4" /></button>
                      <button type="button" onClick={() => removeEntry(e)} className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-brand" aria-label={`Remove ${e.title}`}><Trash className="size-4" /></button>
                    </li>
                  );
                })}
              </ul>
            ) : <EmptyState icon={NotebookPen} title="No expenses yet">Add a taxi fare, a hotel bill, a round of drinks… with or without a bill.</EmptyState>}
          </Card>
          <MembersCard trip={trip} update={update} myQr={myQr} />
        </div>
        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Settlement trip={trip} settlement={settlement} update={update} myQr={myQr} region={region} />
          {myRow && trip.entries.length > 0 && (
            <Card className="p-4 text-sm">
              <p>Your real {tripWord(trip)} spend is <b className="num">{money(myRow.totalConsumed, region)}</b>. Bills you paid stay in the IRD tracker but don’t count as spending.</p>
              <Button variant="dark" icon={NotebookPen} className="mt-3" onClick={logMyShare}>{shareLogged ? `Update my ${tripWord(trip)} share in the ledger` : `Log my ${tripWord(trip)} share to my ledger`}</Button>
              {shareLogged && Math.abs(shareLogged.totalAmount - myRow.totalConsumed) >= 0.01 && <p className="mt-2 text-xs font-semibold text-amber-900">The ledger shows {money(shareLogged.totalAmount, region)}; update it to match.</p>}
            </Card>
          )}
        </div>
      </div>

      {ending && (
        <EndTripSheet trip={trip} share={myRow?.totalConsumed || 0} region={region} onClose={() => setEnding(false)}
          onEnd={async (logShare) => {
            await update({ ...trip, status: 'ended', endedAt: new Date().toISOString() });
            if (logShare) await logMyShare();
            setEnding(false);
            toast(settlement.transfers.length ? `${TripWord(trip)} ended. Settle up below.` : `${TripWord(trip)} ended.`);
          }} />
      )}
      {editing && <EntryModal trip={trip} entry={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSave={saveEntry} />}
      {picking && <LedgerPicker trip={trip} onPick={addFromLedger} onClose={() => setPicking(false)} />}
    </div>
  );
}


// A trip or outing as one picture for the group chat (WhatsApp, Viber, Messenger, Instagram):
// who pays whom first, then what everyone paid and used, then the bills. Pixel faces beside the
// names. A JPEG drawn on this phone with canvas; nothing is uploaded.
import { avatarPixels } from './pixelAvatar.js';
import { loadMyAvatar } from './profile.js';
import { entryPayers, transferKey, TripWord } from './trips.js';
import { adToBs, formatAD, formatBS } from './nepaliDate.js';

const W = 1080;
const PAD = 56;
const INK = '#0f172a';
const MUTED = '#64748b';
const BRAND = '#b91c1c';
const LEAF = '#15803d';
const SOFT = '#f8fafc';
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", sans-serif';
const BILLS_SHOWN = 8;

const npr = (n) => `Rs. ${(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

function fit(g, text, max) {
  let s = String(text);
  if (g.measureText(s).width <= max) return s;
  while (s.length > 1 && g.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

/** A person's pixel face (the same one the app shows), `size` px square with rounded corners. */
function face(g, person, x, y, size) {
  const mine = person?.isMe;
  const look = mine ? loadMyAvatar() : { gender: person?.gender || '', look: person?.look || 0 };
  const { bg, cells } = avatarPixels(mine ? '\u0000me' : person?.name || '', look);
  const u = size / 12;
  g.save();
  g.beginPath();
  g.roundRect?.(x, y, size, size, size * 0.22);
  g.clip();
  g.fillStyle = bg;
  g.fillRect(x, y, size, size);
  for (const [cx, cy, c] of cells) { g.fillStyle = c; g.fillRect(x + cx * u, y + cy * u, Math.ceil(u), Math.ceil(u)); }
  g.restore();
}

/** "8–10 Poush 2083", or one day. */
function when(trip) {
  const days = [(trip.createdAt || '').slice(0, 10), ...(trip.entries || []).map((e) => e.dateAD)].filter(Boolean).sort();
  if (!days.length) return '';
  const a = formatBS(adToBs(days[0]) || '') || formatAD(days[0]);
  const b = formatBS(adToBs(days.at(-1)) || '') || formatAD(days.at(-1));
  return a === b ? a : `${a.replace(/ \d{4}$/, '')} – ${b}`;
}

/** @returns {Promise<Blob>} JPEG */
export async function drawTripSummary({ trip, settlement }) {
  const people = settlement.members;
  const byId = Object.fromEntries(trip.members.map((m) => [m.id, m]));
  const nameOf = (id) => (byId[id]?.isMe ? `${byId[id]?.name || 'Me'}` : byId[id]?.name || 'Someone');
  const transfers = settlement.transfers;
  const bills = [...(trip.entries || [])].sort((a, b) => (a.dateAD || '').localeCompare(b.dateAD || ''));
  const shown = bills.slice(0, BILLS_SHOWN);

  const H = 330
    + 90 + Math.max(1, transfers.length) * 96
    + 90 + people.length * 92
    + (shown.length ? 90 + shown.length * 58 + (bills.length > BILLS_SHOWN ? 44 : 0) : 0)
    + 100;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, H);
  g.fillStyle = BRAND;
  g.fillRect(0, 0, W, 10);

  // Header
  let y = 84;
  g.fillStyle = MUTED;
  g.font = `600 26px ${FONT}`;
  g.fillText(`BillKhata · ${TripWord(trip)}`, PAD, y);
  y += 60;
  g.fillStyle = INK;
  g.font = `800 54px ${FONT}`;
  g.fillText(fit(g, trip.name || TripWord(trip), W - 2 * PAD), PAD, y);
  y += 48;
  g.font = `400 28px ${FONT}`;
  g.fillStyle = MUTED;
  g.fillText(fit(g, [when(trip), `${people.length} people`, `${bills.length} bill${bills.length === 1 ? '' : 's'}`].filter(Boolean).join(' · '), W - 2 * PAD), PAD, y);
  y += 64;
  g.fillStyle = INK;
  g.font = `800 40px ${FONT}`;
  g.fillText(`Total ${npr(settlement.total)}`, PAD, y);
  g.textAlign = 'right';
  g.font = `400 28px ${FONT}`;
  g.fillStyle = MUTED;
  g.fillText(people.length ? `${npr(settlement.total / people.length)} a head on average` : '', W - PAD, y);
  g.textAlign = 'left';
  y += 34;

  // Who pays whom: the part everyone looks for.
  const section = (title) => {
    y += 66;
    g.fillStyle = INK;
    g.font = `800 34px ${FONT}`;
    g.fillText(title, PAD, y);
    y += 24;
  };
  section('Who pays whom');
  if (!transfers.length) {
    g.fillStyle = SOFT;
    g.fillRect(PAD, y, W - 2 * PAD, 80);
    g.fillStyle = LEAF;
    g.font = `700 32px ${FONT}`;
    g.fillText('Everyone is even. Nothing to pay.', PAD + 28, y + 52);
    y += 96;
  }
  for (const t of transfers) {
    const done = Boolean(trip.paidTransfers?.[transferKey(t)]);
    g.fillStyle = done ? '#f0fdf4' : SOFT;
    g.fillRect(PAD, y, W - 2 * PAD, 80);
    face(g, byId[t.fromMemberId], PAD + 16, y + 12, 56);
    g.fillStyle = INK;
    g.font = `700 32px ${FONT}`;
    const from = fit(g, nameOf(t.fromMemberId), 230);
    g.fillText(from, PAD + 88, y + 51);
    const fromW = g.measureText(from).width;
    g.fillStyle = MUTED;
    g.font = `400 30px ${FONT}`;
    g.fillText('pays', PAD + 100 + fromW, y + 51);
    const toX = PAD + 100 + fromW + g.measureText('pays').width + 14;
    face(g, byId[t.toMemberId], toX, y + 12, 56);
    g.fillStyle = INK;
    g.font = `700 32px ${FONT}`;
    g.fillText(fit(g, nameOf(t.toMemberId), W - PAD - 260 - toX - 72), toX + 72, y + 51);
    g.textAlign = 'right';
    g.fillStyle = done ? LEAF : BRAND;
    g.font = `800 34px ${FONT}`;
    g.fillText(done ? `${npr(t.amount)} ✓ paid` : npr(t.amount), W - PAD - 24, y + 52);
    g.textAlign = 'left';
    y += 96;
  }

  // Everyone: what they paid, what was theirs, and where they stand.
  section('Everyone');
  for (const m of people) {
    face(g, byId[m.memberId], PAD, y + 6, 64);
    g.fillStyle = INK;
    g.font = `700 32px ${FONT}`;
    g.fillText(fit(g, nameOf(m.memberId), 420), PAD + 84, y + 34);
    g.fillStyle = MUTED;
    g.font = `400 26px ${FONT}`;
    g.fillText(`paid ${npr(m.totalPaid)} · share ${npr(m.totalConsumed)}`, PAD + 84, y + 70);
    g.textAlign = 'right';
    const b = m.netBalance;
    g.fillStyle = b > 0.5 ? LEAF : b < -0.5 ? BRAND : MUTED;
    g.font = `800 30px ${FONT}`;
    g.fillText(b > 0.5 ? `gets ${npr(b)}` : b < -0.5 ? `owes ${npr(-b)}` : 'even', W - PAD, y + 50);
    g.textAlign = 'left';
    y += 92;
  }

  // The bills.
  if (shown.length) {
    section('Bills');
    g.font = `400 28px ${FONT}`;
    for (const e of shown) {
      y += 46;
      const who = entryPayers(e).map((p) => nameOf(p.memberId)).join(' + ');
      g.fillStyle = INK;
      g.fillText(fit(g, e.title || 'Expense', 520), PAD, y);
      g.fillStyle = MUTED;
      g.fillText(fit(g, `paid by ${who}`, 300), PAD + 540, y);
      g.textAlign = 'right';
      g.fillStyle = INK;
      g.fillText(npr(e.totalAmount), W - PAD, y);
      g.textAlign = 'left';
      y += 12;
    }
    if (bills.length > BILLS_SHOWN) {
      y += 44;
      g.fillStyle = MUTED;
      g.fillText(`and ${bills.length - BILLS_SHOWN} more`, PAD, y);
    }
  }

  g.fillStyle = MUTED;
  g.font = `400 22px ${FONT}`;
  g.fillText('Made with BillKhata · expense.sagunpradhan.com.np', PAD, H - 36);
  return new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.92));
}

export const tripImageName = (trip) => `${(trip.kind === 'outing' ? 'outing' : 'trip')}_${(trip.name || 'summary').replace(/[^\w\u0900-\u097f]+/g, '_').slice(0, 30)}.jpg`;

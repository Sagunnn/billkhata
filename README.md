# BillKhata

Local-first receipt scanner, daily expense tracker and Nepal IRD lucky draw helper.
Live at **https://expense.sagunpradhan.com.np**, deployed to GitHub Pages by
`.github/workflows/deploy.yml` on every push to `main` (`public/CNAME` sets the domain).

Everything runs in the browser. There is no backend: bills and photos live in IndexedDB,
the profile and settings in localStorage, and API keys never leave the device except to
the OCR provider the user picked.

```sh
npm install
npm run dev       # http://localhost:5173
npm test          # dates, parser, IRD rules, duplicates, winners, OCR, splitter, trips, QR, voucher codes + PDF, helper, bank
npm run build     # writes dist/
```

The first visit loads seven sample bills (one is an eligible cash bill ready for
"Apply to IRD Lucky Draw") and a demo profile, and opens the welcome (see First visit). Saving your
own details in Settings removes the sample bills unless you chose to keep them; Settings → Backup &
restore can load them again on purpose.

## Layout

| Path | What it is |
|---|---|
| `src/lib/nepaliDate.js` | BS ⇄ AD conversion and the fortnightly draw window. Uses `bsCalendar.js`, the same month table prize.ird.gov.np ships (BS 2000–2090). |
| `src/lib/ird.js` | Eligibility engine, IRD status, and the portal fill script / bookmarklet. |
| `src/lib/ocr/` | `paddle.worker.js` + `local.js` run PaddleOCR on the device; `rows.js` turns its boxes into rows; `parse.js` turns text into fields; `vision.js` calls Gemini, OpenAI or Claude with the user's key; `index.js` picks the engine. |
| `src/lib/image.js` | Canvas compression to under 300 KB for storage, plus a sharper copy for OCR. |
| `src/lib/db.js`, `profile.js` | IndexedDB (via `idb`) and localStorage. |
| `src/lib/backup.js`, `pdf.js` | JSON backup/restore with validation; jsPDF report with a receipt appendix. |
| `src/lib/sample.js` | Demo bills with canvas-drawn receipts. |
| `src/lib/bank/` | Bank statements (`statement.js`, `pdfText.js`, `sheet.js` for spreadsheets), payment screenshots (`payment.js`), matching (`reconcile.js`); `importers.js` is the browser side. |
| `src/lib/money.js` | Accounts (cash, each bank and wallet), money in, moves, quick cash out, and what's left in each. |
| `src/lib/paperEdge.js` | Finds the bill in a camera frame (bright sheet on a darker table) for the live scanner. |
| `src/lib/theme.js`, `src/index.css` | Light / dark theme and the design tokens (see Design below). |
| `src/views/`, `src/components/` | Home, Ledger, Scan, Split, Trips, Money, Reports, Settings; bill form, bill cards, IRD sheet, money sheets, camera. |

## Design

**Dark glass** (since 3.6): dark first, near-black (`#09090c`) with soft crimson, indigo and orange
light fixed behind frosted cards; the main action (Scan, Save, primary buttons, the logo) is a
crimson-to-orange gradient with a slight glow. Light is the same look in cool white. Indigo still
marks "read from the bill", amber the lucky draw. Fonts: Geist for English and numbers, Noto Sans
Devanagari for Nepali (and रु), Geist Mono for codes, all self-hosted with fontsource.

- **Tokens** live in `src/index.css` as CSS variables (`--bk-canvas`, `--bk-ink`, `--bk-brand`…),
  light under `:root`, dark under `[data-theme="dark"]`. Tailwind's slate / white / emerald /
  amber / red / blue colours point at the same variables, so older screens follow the theme too
  (so `text-white` is the card colour, not white: text on the gradient comes from `.bg-brand-grad`,
  on indigo from `text-on-navy`).
- **Glass:** `.card` is a see-through fill (`--bk-glass`) with a light edge and a faint shine, but
  no backdrop blur (long lists stay fast; the light behind is fixed). Real blur only where content
  scrolls underneath: the bottom tabs and sidebar (`.glass-bar`) and the dimmed page behind sheets.
  Sheets themselves are solid (`--bk-raised`) so forms stay readable.
- **Theme:** Settings → Appearance (Dark, Light, System). Dark is the default; people still on the
  old default (System) were moved to Dark once (`glassTheme` in settings), and a choice made after
  that sticks. An inline script in `index.html` applies it before the first paint, so there's no flash.
- **Shared pieces** (`src/components/ui.jsx`): Button (primary, outline, tonal, ghost, danger),
  Badge, Notice, Chip, ActionChip, Segmented, Toggle, Tooltip, Kbd and the bottom sheet (Modal).
- **Navigation:** phones have five tabs (Home, Ledger, Scan raised in the middle, Split, Money);
  Trips sit inside Split, Reports inside Ledger, Settings in the Home header. Desktop has a sidebar
  with Scan a bill / Quick expense, counts beside each item, and the backup card.
- **Keyboard (desktop):** S scan, Q quick expense, / search, J / K / ↵ through
  bills, ? the list of shortcuts.

## First visit

A first visit (the demo profile and only the sample bills) opens a short welcome
(`src/components/Welcome.jsx`): **your details** (name, mobile, address: they fill the IRD form),
**your money** (optional: cash in hand and each bank or wallet), a six-card **how it works**, and
the **sample bills**: start fresh or keep them for now. *Look around with sample bills first*
skips it; Home then shows *You're looking at N sample bills* with **Set up my account** and
**Remove samples**. It's shown once (`billkhata_welcome`), never to someone with their own bills.

## Offline and installing

Bills, money, trips and settings always live on the device (IndexedDB and localStorage), so nothing
needs a server. The app itself works offline too:

- **Service worker** (`src/sw-template.js`, written into `dist/sw.js` by `offlinePlugin` in
  `vite.config.js` with this build's files): pages are network-first with the saved app as the
  fallback, so updates arrive when online; `/assets/*` (hashed) are cache-first and kept once
  fetched. The app's core (entry JS and CSS, fonts, icons) is saved on the first visit, so it opens
  with no connection from then on. A new version waits in the background; the app shows **A new
  version is ready · Reload**.
- **Settings → Use offline** shows what works offline and **Download for offline use** saves the
  rest: statement and PDF reading, reports, the OCR engine, and the bill reader's models (kept in
  their own cache by the OCR worker; the Nepali models too when that's on). The reader also comes
  with the first scan.
- **Offline:** the Home pill says *Offline · all here*; a vision-model scan reads on the device
  instead; a scan before the reader is downloaded says so and leaves the form to fill in by hand.
  Only the IRD website and vision AI need the internet.
- **Install:** `manifest.webmanifest` with PNG and maskable icons (`public/icons`) and shortcuts
  (Scan a bill, Quick expense → `/#/?quick`). **Add to home screen** (a card on Home on phones,
  Settings → Use offline, and the end of the welcome) uses the browser's own **Install app** where
  it offers one, else shows the steps for that phone and browser (`src/lib/install.js`): Safari's
  Share button on iPhone, Chrome's ⋮ menu on Android, Brave (found by `navigator.brave`, as it
  says it's Chrome; its menu is at the bottom), Samsung Internet, and for Instagram,
  Messenger, Facebook and other in-app browsers, which can't install, how to open it in Safari or
  Chrome first.

## Mobile, trust and first load

- **Thumb reach:** the raised Scan button in the bottom bar; on the review screen Save is a wide
  button in a one-row bar just above it, and the bill editor puts Save full width on top. Every
  button is at least 44 × 44 px on touch screens (`.tap`).
- **Safe areas:** `viewport-fit=cover` with `env(safe-area-inset-*)` on the header, bottom bar,
  sticky bars, toasts and bottom sheets (sized with `dvh`), so nothing hides behind the notch, the
  home bar or the browser's toolbars.
- **Live camera:** on a phone the Scan tab opens the back camera in the app. Each preview frame is
  checked for the bill (`paperEdge.js`) so the corner brackets follow it; you take the photo with
  the shutter (never by itself, as the camera may not have focused yet) and it's cropped to the
  paper. The photo is then checked for blur (`focusScore`: edge strength over contrast, measured
  inside the paper); a blurry one asks to be taken again, or used anyway. Photos from the phone's
  camera app or an upload get the same check, as a warning on Check the details. Flash where the phone allows it. Without camera
  access, **Use phone camera** opens the phone's own camera app. Photo, PDF or photo file, Upload
  and Try a sample sit under the shutter.
- **Checking a scan ("Check the details"):** each field says where its value came from: **Read
  from bill** (dashed navy box), **Edited**, **Checked** (the total and VAT when subtotal + 13% =
  total) or **Not sure** (a PAN with fewer than 9 digits). Notices above the form say what was
  checked and what to fix. The bill photo (pinch, double-tap, drag; Ctrl + scroll and +/− on
  desktop) sticks to the top on phones and folds away; on desktop it stays beside the form. The
  save bar is Split, IRD (greyed with the reason, e.g. "Complete the 9-digit PAN to apply") and
  Save bill. "Write KT1-07 on bill" shows the voucher code to copy onto the paper.
- **One part at a time on phones:** Check the details is four steps, **Shop**, **Bill**, **Amount**
  and **More**. The photo above zooms to the part of the bill each step is about and boxes the
  fields read there (the PAN line, the total row), or the one field being edited. The boxes come
  from the OCR word positions (`src/lib/ocr/locate.js`, turned back onto the photo after
  straightening); a photo without them (a vision read, an attached photo) zooms to the usual area.
  Save works from any step; a Save error opens its step. On desktop, clicking a field boxes it.
- **Typing on a phone:** while a text field has focus, the Save bar, the bottom tabs and long
  sheets' footers step aside and the photo shrinks, so nothing covers the field being fixed.
- **Quick expense** (Home, Ledger, Money, the sidebar, or Q): spending with no bill, an amount, what
  it was for, a note and the day. It's a Ledger expense marked **No bill**, in spending and
  categories, never in the IRD draw; with accounts set up it comes off the one picked.
- **Adding a bill:** scan it and fix what the reader got wrong (if it reads nothing, the same form
  is there to fill in), or **Quick expense** for spending with no bill. There is no separate "type a
  bill in" any more: scanning and correcting is quicker. Upload takes a photo or a **PDF e-bill**: page 1 becomes the bill's photo and, when the
  PDF has a text layer, its exact text goes through the receipt parser instead of OCR
  (`extractBillFromText`). Drop a photo or PDF anywhere on the Scan page, a statement on the Bank
  page's statement box, or several screenshots on its screenshots box; a file dropped anywhere else
  is ignored instead of making the browser leave the app.
- **Shop suggestions:** the shop field lists shops from your saved bills as you type (by name or PAN
  digits; your most-used ones when it's empty). Picking one fills its PAN and category.
- **Medicine** category: pharmacies, medical halls, clinics, hospitals and labs are guessed as
  Medicine. It counts for the IRD draw like any other shop bill.
- **Numbers line up:** tabular figures on amounts, dates, PANs and invoice numbers; each bill row
  is shop and amount on top, then date · BS date · category, then invoice and PAN, in a muted line.
- **IRD copy:** the portal fields in a monospaced box with one Copy button (✓ and a toast), plus
  each field on its own.
- **Saved on this device:** a pill in the Home header on phones and a card in the sidebar show where bills
  live and when the last backup was downloaded; an amber dot after 14 days without one. Settings has
  JSON backup / restore and a CSV export for spreadsheets (no photos, not restorable). A backup
  holds bills, photos, trips, bank data and money, plus `extras` (`backupExtras` in
  `src/lib/profile.js`): settings (never API keys), your payment QR, saved friends and groups,
  splits friends sent, and deleted trips. Merge adds friends and groups and keeps this device's
  settings and QR; overwrite replaces them (keeping this device's API keys).
- **First load:** `index.html` carries a CSS-only skeleton of the app inside `#root`, so there is
  no blank page while the JavaScript loads; React replaces it. With no bills, the Dashboard and
  Ledger offer Scan, Quick expense and Load sample bills.

## IRD rules

Checked against prize.ird.gov.np's own code (October 2026):

- Manual entry is for **cash** bills only. QR and card payments are entered automatically by the
  bank or wallet; entering them again breaks the program rules. BillKhata shows a badge instead of
  the Apply button for `Digital QR / Card`. `CBMS Big Mart` bills are treated like cash.
- Amount must be **at least Rs. 100** (`>= 100`, as the portal validates). Change `IRD_MIN_AMOUNT`
  in `src/lib/constants.js` if the rule changes. A bill of exactly Rs. 100 gets a soft warning:
  Section 4(1) of the Operating Procedure says "एक पटकमा रु. १०० भन्दा बढी" (more than Rs. 100),
  so it may fail at claim time even though the portal accepts it.
- Seller PAN must be 9 digits. Business purchases, government bodies, phone/internet/electricity,
  transport and air tickets are excluded.
- Bills dated outside the current fortnight (1–15 or 16–end of the Nepali month) get a warning,
  not a block.

Rules are cited from the signed *करदाता प्रोत्साहन उपहार कार्यक्रम सञ्चालन कार्यविधि, २०८३*
([ird.gov.np](https://ird.gov.np/content/13584/taxpayer-incentive-gift-program-operating-procedures--2083/)).

## Voucher codes and the cross-referenced PDF

Every bill gets a short **voucher code** (`src/lib/billCode.js`), shown on the bill form, in the
ledger (searchable) and in the PDF, so it can be written on the paper bill:

- `KT1-03` = Kartik (two-letter BS month: BA JE AS SA BH AW KT MG PS MA FA CH), first fortnight
  (`1` = days 1–15, `2` = 16–end), third bill. Trip bills use the trip's initials: `NW-02` for
  "Nagarkot Weekend".
- Codes are assigned once on save and stored, so a code written on paper stays valid. A bill only
  gets a new code if it moves to another fortnight or into/out of a trip, or if a restore brings in
  a clashing code. Existing bills are coded oldest-first on first load.

The **Expense & Voucher Report** (`buildReportPdf`) puts `Code / Ref` in the first column. With the
receipt appendix on:

- The appendix starts on a new page with up to 4 cards per page (2 × 2). Each card's header shows
  `[KT1-03] - Table ref: page 1, row #4`, then shop · PAN · invoice · amount, and the IRD coupon if
  any. The header links back to the table page.
- After the appendix is drawn, each `Code / Ref` cell gets `-> See p.N` and a link to its card, or
  `No Photo` in grey. Cells are located with autoTable's `didDrawCell`; rows never split across pages.
- `Page X of Y` footers are stamped last, so cross-reference numbers match the visible page numbers.
- Standard PDF fonts have no arrow glyphs, so references use `->` and the card header reads
  "Table ref" instead of `↑`.

## Duplicate & cross-reference engine

`src/lib/dedupe.js` (tests in `src/lib/dedupe.test.js`) checks each bill against every saved bill
in three independent layers, so a torn, cropped or misread scan is still caught:

1. **Bill number.** `normalizeInvoiceStrict` (Nepali digits → ASCII, prefixes like `Bill No` /
   `INV` / `#` removed, separators dropped, leading zeros removed: `00452`, `INV-452` and `०४५२`
   are all `452`). Same number + same seller PAN, or same number + same total when a PAN is
   missing, is an **exact duplicate**. `normalizeInvoiceOCRCanonical` folds OCR look-alikes
   (O/Q/D→0, I/L/|→1, Z→2, S→5, B→8). A look-alike or a one-character difference on the same PAN
   and total is an **OCR look-alike**; the one-character case also needs the same date, because
   consecutive bills from one shop differ by one character too.
2. **Ordered line items** (`buildItemSequenceFingerprints`, 2+ items): the same names and amounts
   top to bottom (`I:momo:180>chilly:250>…`), or the same price sequence (`P:180>250>65>420`)
   with the same total, even when the bill number and PAN are missing.
3. **Photo** (`imageHash` in `image.js`): a 64-bit dHash from a 9 × 8 grayscale grid, compared by
   Hamming distance (≤ 4). Receipts look alike at that size (2 of 78 pairs of *different* test
   receipts were within 4 bits), so a photo match only counts with the same total. Hashes are
   computed on scan and save, and backfilled for older photos.

4. **Same shop, same total, same day** (same PAN, or the same shop name when a PAN is missing),
   only when at least one of the two has no bill number. Two different bill numbers mean two
   real bills. This catches a bill typed in twice, or scanned twice when nothing else read the same.

`crossReferenceBill` returns every match, strongest first. It runs on the Scan screen, the bill
editor (ledger "Add manually" included) and the trip expense form, where it also compares with
the trip's own bills paid by friends, which aren't in your ledger. The bill form shows a
**Cross-Reference Alert Card** ("Already logged as [KT1-07] on 2083-07-13", the reasons, a
side-by-side comparison with both photos) with **View existing bill**, **Discard duplicate scan**
and **Save Anyway (Override)**. Saving is held back until one is chosen; an override is stored on
the bill (`duplicateOverride`). Only the *later* copy is flagged as a copy; from the original, the
card just notes the later copy.

The program allows each bill into the draw once (Operating Procedure 2083, Section 4(6)), so
`findDuplicateBill` (an earlier bill with the same PAN + bill number) keeps IRD auto-fill and
"Save & apply" blocked for the copy, even after an override. The original stays enterable.

## Winning coupons and the 15-day claim

Winners are drawn on the 1st and 16th of each Nepali month (Section 6): one per day plus a
fortnightly bumper. Prizes are Rs. 1,33,334 (Rs. 1,00,000 after the 25% windfall tax under
Section 88A of the Income Tax Act, 2058) and Rs. 10,00,000 (Rs. 7,50,000 net) (Section 8).

**Dashboard → Check winning coupons**: paste the text of prize.ird.gov.np's विजेता सूची
(Winners list) or an IRD notice. `matchWinningCoupons(text, bills)` converts Nepali digits and
finds every 12-digit number (`007 315 254 493`, `007315254493`, `0073-1525-4493`; longer digit runs
such as account numbers are skipped), then compares them with saved coupons
(`normalizeCouponCode`). A match is stored on the bill as `irdWin` (announcement date, claim-by
date, checklist ticks), so it is kept in backups and shows as a banner on the dashboard.

Section 9(1): claim **within 15 days of the announcement** at the nearest Inland Revenue Office,
in person or through a representative, with the **original paper bill**, a copy of an ID
(national ID, citizenship, passport or driving licence), bank account details and your PAN.
Unclaimed prizes go to the Prime Minister's Disaster Relief Fund (Section 9(5)). The portal also
has an online claim form and shows each winner's exact "Claim available until" date, which
BillKhata tells the user to trust over its own estimate (announcement date + 15 days).

## OCR: on-device PaddleOCR, VAT check, Vision fallback, merchant memory

- **Engine:** PaddleOCR (PP-OCRv6 tiny, `ppu-paddle-ocr/web` on ONNX Runtime Web) in a Web Worker,
  so reading never freezes the page. Nothing loads with the app: opening the Scan page starts the
  one-time download in the background (skipped with Data Saver on), with a progress bar on the
  first scan. The models (~6.4 MB; the Devanagari model, ~12.7 MB, only with "Read Nepali bills")
  are kept in Cache Storage. ONNX Runtime is its CPU build (`onnxruntime-web/wasm`, aliased in
  `vite.config.js`): a 3.8 MB download instead of 7.1 MB for the WebGPU build, which read bills no
  faster (about 1.5 s a read either way on a Mac). Its `.wasm` is served from this site, and the
  service worker keeps it: ppu-paddle-ocr points ONNX Runtime at cdn.jsdelivr.net, so the worker
  clears `ort.env.wasm.wasmPaths`. Reads are queued: one ONNX session can't run two at once.
- **Preparing the photo** (`prepareForOcr`): tilt measured and straightened (`estimateSkew`: the angle
  at which rows of dark pixels line up most sharply; ppu-ocv's deskew needs OpenCV.js, ~10 MB), no
  side over 2000 px (a 12 MP photo would exhaust a phone's memory; small photos enlarged up to 2×).
  Two copies: `color`, read first and sent to vision models, and `enhanced`
  (`contrastStretchPixels`: grayscale, darkest 5% → black, brightest 15% → white, so faded thermal
  print stands out from grey, shadowed paper). The stored photo is never altered.
- **Boxes → rows** (`rows.js`): Paddle returns one box per run of text with a confidence. The worker
  trims each box to its ink (Paddle pads boxes by about half a line) and measures where each word
  of a multi-word box is (`splitByInk`), because one box can span two table columns. `cleanBoxes`
  drops CJK characters (the multilingual model reads dashed rule lines as 一 三), rule lines and
  boxes under 45% confidence, except plain numbers above 30%. `buildRows` groups boxes whose
  vertical centres are within 0.7 × the text height (a curled bill's amount sits lower than its
  label) and reads each row left to right.
- **Curled bills** (`straightenStrips` in the worker): straightening the whole photo can't fix a
  header that curls at its own angle. Long lines read under 90% confidence whose ink slopes (the
  ink's height in the left third against the right third) are grouped into strips; each strip is
  read again rotated by its own tilt and kept when it reads better. The re-read boxes sit straight
  where the strip is, so a label and its value stay one row.
- **Reading a bill:** one read of the colour copy is accepted when it has a printed total and its
  items add up to it (directly, or with 10% service charge and/or 13% VAT). Otherwise the
  contrast-stretched copy is read too, both are also rebuilt from word positions
  (`src/lib/ocr/layout.js`: names and numbers grouped into rows separately, then paired in order),
  and the reads are combined.
- **13% VAT check** (`vatTriplet`): among the amounts in the bottom 60% of the bill, a subtotal, VAT
  and total with subtotal × 13% ≈ VAT and subtotal + VAT ≈ total (within 0.2% of the subtotal, at
  least 10 paisa and at most रु 1.5; a subtotal under रु 20 is a stray footer number, not a VAT bill). When it matches
  the bill's total the Scan screen says "Total checked: … + 13% VAT … = …"; a missing or guessed
  total takes the checked one. Totals skip Cash, Tender, Change, Return and Rounding lines.
- **Discounts:** "Gross 540 · Discount 5 · Net Amount 535" keeps the 540 item; items match a total
  less the printed discount (`sumMatches(sum, total, discount)`), and the form says "Add up to
  रु 540 · रु 5 discount". With no total line or words read, Tender − Change is the total, then
  items − discount (as a guess).
- **Amount in words** (`amountInWords`) reads numbers the way they're spoken, so "Three hundred
  sixty-one and thirty-five paisa" is 361.35: a tens word after "sixty-one" starts a new number,
  and one followed by paisa is paisa. A PAN never starts with 0 (the "01-5921365" landline under
  the PAN line isn't one), and a name with Pvt. Ltd., Mart, Store… above the PAN line is the shop,
  even under the footer of the receipt printed before it.
- **Thermal-print slips** (`fixOcrDigits`): O, Q, D → 0; I, l, | → 1; S → 5; B → 8; Z → 2, only inside a
  number with at least three digits ("6O1234567", "S00.00"), never in a word ("SOUP", "B12").
  Devanagari digits become ASCII first.
- `src/lib/ocr/consensus.js` combines the reads. Totals vote (amount in words 2, a "Grand / Invoice
  Total" line 1.5, a guessed total 0.2). Item rows are matched across reads by amount, name and
  position (a misread "189" joins the "180" row it sits in). The set of rows that adds up to a
  voted total and is backed by the most reads wins. Each row takes the name most reads back, and
  bill number, shop and dates are voted on too. Reading stops early once two reads print the same
  total and every row was seen at least twice.
- Misread digits are fixed with the row's own arithmetic: "90.00 189.09" is 2 × 90 = 180.00,
  "1 200.00 209" is 200. This only happens when the fix is within two characters and 15% of what
  was read.
- Total of a single read: from the "Grand / Net / Invoice Total" line, the **amount in words** ("Six hundred and
  thirty rupees only" → 630, lakh and crore supported) and the sum of the items. A value two of
  them agree on wins, and the amount in words beats a lone total line, because OCR reads words on a
  crumpled bill far better than "630.00". Items larger than the total are dropped. When no total
  is found, the items' sum is used but flagged as a guess (`totalGuessed`): the Scan screen says so
  and offers the Vision re-scan, so a missed item can't hide behind a "matching" total.
- Dates: when a bill's AD date and BS miti disagree (OCR read 2083 as 2073), the one closest to
  today (and not in the future) is kept and the other is derived from it.
- Item rows survive crumpled-bill noise: specks before a name ("EB Chinese Soup Momo") and after the
  amount ("250.00 250.0 7"), qty and rate read as one number ("1200.00 200" = 1 × 200), a price that
  slipped onto the next line ("Coke" / "ol EE 180.00"), and header lines like "Contact No.: 2" or
  "ward 2", and misspelt summary rows ("DisCaunt", "Invoig"). The bill form warns when the items
  don't add up to the total and says by how much. Real reads of a crumpled estimate slip are test
  fixtures (`tests/fixtures/kotheys-*`), including word positions from a tilted copy.
- Estimates ("Estimate", "THIS IS NOT A VALID BILL", "only for accounting purpose", proforma) are
  flagged `isEstimate`. They are saved as expenses but can't enter the IRD draw: the form says to
  ask the shop for its PAN/VAT bill. A missing PAN on an estimate doesn't trigger the Vision prompt.
- Bill numbers: `Bill No.:- 2083/84-1052`, `Invoice # INV-77`, `Inv. No.: KTM/0091`, `बिल नं: ४५७`,
  OCR slips (`lnvoice`, `Bil1`, `N0`) and a number on the next line. The items read from a bill are
  shown, editable, on the bill form.
- After an on-device read with no 9-digit PAN, no total, items that don't add up, or confidence
  below 60, the Scan screen
  offers **Re-scan with Vision AI** if any vision API key is saved. It reuses the same image, so there
  is no re-upload.
- `src/lib/merchants.js` remembers shops from earlier bills. A known PAN fills the name and the
  category picked last time, a known name fills the PAN, and the shop field autocompletes.

## Cash vs digital

The dashboard shows this month's cash spend (enter on the portal yourself; CBMS counted here),
digital QR/card spend (entered automatically) and total VAT paid on bills with VAT recorded.

## Split Khata (bill splitter)

`#/split` lists splits and bills to split; `#/split-bill/<billId>` is the editor. All logic is in
`src/lib/splitter.js` (pure, unit-tested).

The editor is three steps, built for phones, with Back / Next pinned above the bottom bar:
**1. Bill**: the bill (photo, code, total), then its items as a tidy list; tap an item to edit it.
No items? One tap splits equally. **2. People**: "By what each had" or "Split equally", a − / +
counter, and one line per person: their pixel face (tap for a new look), name (tap to rename),
**Not here?** and Male / Female under the name, and in by-items mode a Veg/Non-veg pill and a
drinks button. Groups are chips at the top ("Add a group"); saved friends sit behind a disclosure.
**3. Shares**: your share, to collect and how many have paid back, then each person's share with
their Veg / Non-veg and Drinks pills (tap one and the shares are worked out again; a note says how
many changed and the old amount is struck through), **Collect रु X** (the QR) and **Mark paid**
(dated). Pinned below: **Send summary image** and **Copy text summary**, plain text with each
share and "Pay Sagun on eSewa 98…" from Settings → Receive payments (no link). **Fine-tune who had what** opens its own window: pick a person from a dropdown (only people
in the split), see the items grouped Veg / Non-veg / Drinks / Shared (a vegetarian's non-veg and a
non-drinker's drinks are folded away), tick what they had, set ×2 for a shared multi-quantity item,
and see who else is on each item. The VAT/service-charge choice is there too. Reopening a split with people
starts on Shares.

- **Line items** come from the scan: `parseLineItemsFromText` for on-device OCR text
  ("Chicken Momo 2 250 500", "Tuborg 2 x 450 900", "3 Masala Tea 150"; totals/VAT rows skipped)
  and a `lineItems` array in the Vision schema. Items can be added, edited, deleted, pasted as text
  or read again from the stored photo.
- **`classifyFoodItem`** tags each item `veg`, `non-veg`, `alcohol` or `shared` from Nepali menu
  words (sekuwa, choila, sukuti, kukhurako, khasi, buff…; Tuborg, Gorkha, Barasinghe, Khukuri,
  aila, chhyang…; English and Devanagari). Word boundaries keep "drumstick", "ginger", "eggplant"
  and "buffet" out of the wrong bucket. Unknown food is veg.
- **People** have Veg/Non-veg and Drinks toggles, and **Not here** (a person not here
  stays listed with Rs. 0, e.g. the payer treating friends). Friends and groups are remembered in
  localStorage. Auto-ticks: veg and shared items to everyone, non-veg to non-veg eaters, alcohol to
  drinkers. Any tick can be changed; an item can switch to **By units (1x, 2x)**.
- **Shares**: **By items**: each item divides among its ticks by weight; the gap to the bill total
  (VAT, service charge, discount) is spread **proportionally** (`subtotal × total / items subtotal`)
  or **equally**. **Split equally**: total ÷ people in the split. Rounded to the paisa
  (largest remainder) so shares add up exactly; unassigned items are reported, never charged.
- **Ledger**: the bill keeps its full amount (for the IRD draw); `expense.split` stores the state,
  `myShare`, `recoverable` and `outstanding` (unpaid friends). Reports and the PDF show them.
- **Payment QR** (Settings): an eSewa personal QR built from the profile
  (`{"eSewa_id":"…","name":"…"}`; eSewa doesn't publish its format, so check it with the eSewa app),
  or an uploaded bank / Fonepay / eSewa / Khalti QR, cropped, kept under 100 KB and read with jsQR.
- **Amounts aren't put into the QR.** eSewa and Nepali banking apps ignored an amount added to a
  personal QR when tested (real fixed-amount QRs are issued by Fonepay / NEPALPAY servers), so each
  person's **QR** button and the summary image show the payer's QR **exactly as uploaded**, with the
  amount large and a copy button. `src/lib/emvqr.js` parses and checks NepalQR / EMVCo codes
  (CRC-16/CCITT-FALSE, verified against the EMVCo specification's worked example) to flag a misread
  QR.
- **Sharing is local only.** The summary PNG (canvas) is made on the device and goes wherever the user
  sends it. **Split links are switched off**: a page on this domain would show whatever payment QR a
  `#/split/<token>` link carried, and a link can't prove who made it, so a forged one could show
  someone else's QR. Old or crafted links land on a "links are turned off" notice that shows nothing
  from the link, and points to **Send to friends who use BillKhata** (a file) instead.

## Money: your accounts (what you have left)

The **Money** tab (`#/money`; `src/lib/money.js`, `src/views/Money.jsx`, `src/components/MoneySheets.jsx`).
You set what's in each account once: **Cash in hand** and each bank or wallet (eSewa, Khalti,
Laxmi Sunrise…), with one of them the **main** account. From then on:

- every bill saved after that moment comes off an account: cash bills off Cash in hand; QR / card
  bills off the account picked under **Paid from** on the bill (the main one unless you choose).
  Bills dated earlier are already in the amounts; trip bills count as your share.
- **Money in** (with where it came from: Salary, Family, Friend paid back…) goes into the account
  you pick. **Move** is an ATM withdrawal or a deposit between accounts. **Quick cash out** (Q on
  desktop) is a fare or a tip with no bill: it's saved as a ledger expense (counted in spending and
  categories, never in the IRD draw) and comes off the account you pick.
- **Fixing a mistake:** the Money page shows the last few money in and moves, and **History** lists
  everything with the bills. Tap one to edit it (amount, date, account, where it came from, note) or
  delete it; a bill opens in the bill editor. Money in that was really your own cash deposited can
  be changed into a move. One counted from a statement row keeps the statement's amount and date,
  and its new title shows on the row too; deleting it puts the row back to "not counted yet".
  Adding, deleting and counting a statement row all show **Undo** for a few seconds (only the newest
  Undo stays).
- **Editing your accounts never starts over** (`editAccounts` in money.js). Renaming keeps
  everything; a new account starts at the amount given (and says when it was added); typing a
  different amount than the one shown adds a **Correction** for today (the difference, + or −,
  listed in History, deletable with Undo); a removed account that has bills or entries is closed
  (hidden, but its own bills stay on it so no other account jumps), otherwise dropped; a new main
  account applies from today (`defaults` remembers the earlier one, so older QR bills stay where
  they were). So fixing an old bill always moves the balance. **Start over from today** is still
  there, behind a confirmation.

Home shows the total, each account (cash and banks together on phones), and what's been spent since
you set them. Data from before the redesign (one "Bank & wallets" total) becomes the first bank
account. Kept in localStorage (`billkhata_money`) and in backups.

**Bank rows** on the same page: each statement row has one status, **Missing bill**, **Unmatched ·
2 bills fit**, **Money in · not counted yet**, **Matched · KT1-06**, **Not a bill** or **Moved to
cash**, and the action that fits: **Attach bill** (a new bill filled from the row), **Match
invoice**, **Not a bill** (a transfer, top-up or fee; it leaves Need a look), **Moved to cash** for
an ATM withdrawal, or **Add to Money** for a credit, which goes into the statement's own account
(matched by name) or the main one. Each credit can be titled with where it came from; "Cash deposit"
moves cash into the account instead of counting as new money. **Need a look** gathers the rows that
want something; matched ones are listed under it.

**Transfers between your own accounts** (`src/lib/bank/transfer.js`): a bank loading a linked
wallet ("ESEWA LOAD …"), a wallet credited from its linked bank and then debited for the payment
("Load Fund from … Bank"), or money sent back to the bank. These rows are neither spending nor money
in: they never ask for a bill, aren't in the credited totals, and with both statements uploaded the
two sides are paired (same amount, within two days). The payment from the wallet stays the one
expense. **Count as move** moves the amount between the two accounts in Money; **Not a transfer**
undoes the guess, and any other row can be marked as one by hand.

## Bank: spending from statements, payment screenshots, one merged table

On the Money page (**Upload statement**; `#/money?upload` opens it straight away, `#/bank` still works).
Home points to it (a card while no statement is added, then a monthly nudge once the latest is
three or more weeks old, and a **Bank statement** chip); the Scan page links to it and hands over a
spreadsheet dropped there; the upload sheet says where to get a statement. Nothing is uploaded: the PDF
and the screenshots are read in the browser and kept in IndexedDB (`statements`, `payments`, DB
version 3), and they're in backups.

- **Statement → ledger** (`parseStatementPages`). pdf.js (the *legacy* build: the modern one needs
  `Uint8Array.toHex`, which older phones lack) gives each text item with its position. Words are
  grouped into lines left to right, following a slight tilt. The column header is found by name
  (`classifyHeader`: Txn/Tran Date, Value Date, Particulars/Narration/Description, Cheque/Ref,
  Withdrawal/Debit, Deposit/Credit, Amount + Dr/Cr, Balance), including two-line headers ("Debit /
  Amount") and names pdf.js glued into one item ("Value Date Particulars", split by
  `splitHeaderCell`). Text belongs to the column it starts in; an amount to the column its right edge
  is in, so right-aligned, centred and left-aligned amounts all land correctly. A row starts at a
  date; lines without one continue the narration. Dates: `29/10/2026`, `29-Oct-26`, `Oct 29, 2026`,
  ISO, with a time, and BS (`2083/07/12` → AD). Day-first unless the statement's own dates say
  otherwise. Without a header (a rough scan), a date starts a row and the last amount is the balance.
- **The balance checks every row**: previous − debit + credit = balance. A debit printed under
  Credit is swapped back, one Amount column gets its side from the balance change, newest-first
  statements are checked oldest-first, and rows that still don't add up are flagged.
- **Locked PDFs** ask for the password (used once, not saved). **Scanned PDFs** (a page with no
  text) are drawn at 2.2× and read with on-device OCR, then go through the same parser. An amount
  under a money column's header belongs to it, and one that mostly lies before the next column's
  header belongs to the column before (right-aligned under a narrow "Dr.").
  **CSV** exports use the same header logic, and so do **spreadsheets** (`.xlsx`, `.xls`, `.ods`,
  and HTML tables saved as `.xls`): SheetJS (from cdn.sheetjs.com, loaded only when a spreadsheet
  is opened) gives each cell's text, date cells are written as `YYYY-MM-DD HH:MM` so day and month
  are never guessed, and the sheet with the most transactions wins (`sheet.js`). Wallet exports
  (eSewa-style: a filter block, `Reference Code | Date Time | Description | Dr. | Cr. | Status |
  Balance | Channel`, a Total row and status counts) work as they are: Status and Channel stay out
  of the description, and failed, cancelled or pending rows are left out with a note.
  A **screenshot** of a statement is read with OCR like a scanned page: two-line headers are
  stacked line by line, a date with a reference in front of it in one cell is still found, and a row
  whose date is cut off is reported instead of guessed. When the header itself is garbled (thick
  borders), each line with a date and amounts is still read: reference before the date, words up to
  the first amount as the description, then Dr / Cr / Balance, with status words set aside. Numbers
  OCR reads with low confidence are kept if they are plainly numbers.
- **Bank or wallet name:** files often don't say whose they are, so the preview asks (eSewa,
  Khalti, Laxmi Sunrise Bank… or anything typed; names used before come first), and a statement
  can be renamed later. The name shows on statement chips, Bank rows, the bill form's match card
  and the ledger tag ("In eSewa · 1 Nov"). Wallet names are only detected near the top of a file,
  so an "ESEWA LOAD" payment doesn't label a bank statement. Only the last 4 digits of the account number are kept.
- **Overlapping statements count once** (`src/lib/bank/overlap.js`). Uploading a statement whose
  dates overlap one already saved for the same account (matched by the last 4 digits and the bank or
  wallet name), or the same transactions in another format (the PDF, then the Excel export, then a
  screenshot), never adds a transaction twice. Rows are compared like a person would, not as text
  (one export cuts the description short, another has no balance): same amount and direction and
  the same transaction ID; or the same day with the same balance after it; or the same day when one
  side has no balance; or up to 2 days apart (transaction vs value date) with exactly the same
  balance. Rows whose balances both exist and differ are never merged, and each saved row matches at
  most one new row, so two real रु 100 payments on one day stay two. The preview says how many rows
  are already saved and from which statement; the merged table applies the same rule to everything
  saved, so duplicates uploaded before this check are counted once too. Removing the earlier
  statement brings the later one's rows back.
- **Payment screenshots** (`parsePaymentText`): Fonepay, eSewa, Khalti, IME Pay, connectIPS and bank
  apps. Label then value on one line or the next: amount (a total beats an amount before a fee;
  balances, charges and cashback are ignored), date and time (12- or 24-hour), paid to, transaction /
  trace ID, remarks, failed or successful, paid or received. Dark-mode screens are inverted first
  (`prepareScreenshot`). The same screenshot twice (photo hash, ID, or amount + date + time) is skipped.
- **Matching** (`reconcile`):
  - bank row ↔ screenshot: same amount and direction, the bank date 1 day before to 4 days after
    the payment (posting delay); the transaction ID in the narration (+60), same day (+20), same
    time (+15) and the shop name in the narration (up to +20, cut-off names like "KOTHEYS PIM" count)
    rank the pairs; strongest first, each used once. Two equal payments the same day with no ID to
    tell them apart are flagged as unsure.
  - a saved bill ↔ that pair (or a lone row/screenshot): same total, or within रु 1 when the shop
    rounded off; same or next day; similar shop name; paid digitally. Money in never gets a bill.
  - **Unlink** and **Link** (to anything with the same amount within a week) are stored as
    `reconOverrides` and always win.
- **The table** shows each payment once with where it was found (Bank / Screenshot / Bill), the
  balance, and why a row needs a look: no bill or screenshot for a bank payment, a screenshot that's
  not on the statement, an unsure pair, a balance that doesn't add up, a screenshot that wasn't fully
  read. **Add bill** opens the bill form filled from the row (shop from the screenshot or narration,
  amount, date, digital), and the new bill joins the row. **Export CSV** writes the merged table.
- **Bills scanned anywhere are cross-referenced** (`bankMatchFor`, `BankMatchCard` on the bill form):
  as soon as a scan has a total and a date it's matched against the statements and screenshots
  (against everything except itself, so a fresh scan and the saved bill get the same answer):
  - found → "Found in your bank statement" with the row and screenshot, and a one-click
    "Paid by: Digital QR / Card" if it was left as Cash;
  - the row already has a **photo-less bill added from the Money page** → "Use this scan for
    [code]" puts the scan's photo, items, PAN, bill number and dates onto that bill (code, split,
    trip and IRD state kept), so there's one bill, not two; the duplicate warning for that same bill
    is folded into this card, with "Keep both" for a different purchase;
  - a digital bill inside a statement's dates that isn't on it → a quiet note.
  Ledger rows show **In bank · screenshot** for bills that matched (`reconcileAll`, worked out once
  in the store and shared with the Money page).

## Photos are stored apart from bills

A bill's full receipt photo lives in its own IndexedDB store, `photos` (database version 4), keyed by
the bill's id. The bill keeps `hasPhoto`, `photoBytes` and a small `thumb` (about 5 KB, made when a
photo is saved, or in the background for older ones). Loading the bills never loads the photos, so
memory doesn't grow with history: with 200 photo bills (54 MB of photos) the app holds about 11 MB
instead of 60 MB.

- **Writing** (`splitPhoto` in db.js): a bill saved with `receiptImage` (a new photo) moves it to the
  photos store; `receiptImage: null` removes it; no `receiptImage` at all keeps the stored one. So an
  edit that doesn't touch the photo never loses it. Deleting or clearing bills deletes their photos.
- **Reading**: lists use `thumb`; screens that show the full photo use `usePhoto(bill)` (viewer, bill
  editor, duplicate check, winner card, trip expense); the PDF appendix, backups and trip files
  read photos in one at a time (`withPhotos`), only when they need them.
- **Upgrading**: on the first start after the update, photos still inside bills move to the photos
  store, one bill per transaction (quick: no image work; safe to stop halfway). Thumbnails and any
  missing duplicate-check hashes are then made in the background. A tab still open on the old
  version closes its database connection and reloads, so the upgrade can't hang.
- **Backups** carry photos back on each bill as before; a bill only says it has a photo if the file
  carries it.
- **Ledger** shows 80 bills at a time ("Show 80 more").

## Keeping your bills safe

Bills live only on this device, so the app guards them (`src/lib/storageSafety.js`,
`src/components/LocalFirst.jsx`):

- **Persistent storage**: once you have bills of your own, BillKhata asks the browser to keep its
  data (`navigator.storage.persist()`, at most once a day). Chrome and Safari decide quietly;
  Firefox asks once. Settings → Backup shows whether it's kept, the space used, and the one fix:
  **Keep my bills safe**, or on iPhone Safari **Add to Home Screen** (Safari deletes a site's data
  after 7 days without a visit; Home Screen apps are exempt).
- **Reminders by risk**: "Backed up 7 days ago · 3 bills since". A Home card appears when 5+ bills
  were never backed up, 10+ changed since the last backup, or 14 days passed with something new
  (Later hides it for 3 days). The amber dot on "On this device" also shows when the browser may
  clear data and there's something not backed up.
- **Backup without photos**: when photos make the file large, Settings offers a small one (bills,
  trips, money and settings, no pictures; marked `photos: false`). Overwriting from it warns that
  the photos here would be gone.
- Sizes come from the photo lengths (`backupSize`), not from building the whole backup on every
  render.

## When something goes wrong

- **Unfinished scans are kept** (`src/lib/scanDraft.js`): while you check a scan, the draft (fields,
  photo, what the reader found, trip/split) is saved to a small database of its own,
  `billkhata-drafts`. If the phone closes the app, Home and the Scan page offer "Finish your bill
  from 2 min ago" (Continue / Discard it). Saving or discarding the bill clears it; drafts older
  than a week are ignored. With one waiting, the Scan page shows it instead of opening the camera.
- **No blank screens** (`src/components/ErrorBoundary.jsx`): a page that hits a bug shows "Something
  went wrong on this page" with Try again, Back to Home and **Download all my data**, and the
  bottom bar keeps working. A sheet that hits one closes; anything worse shows the same card over
  the whole app. "Download all my data" (`src/lib/emergency.js`) reads straight from the device,
  not from the app's state, and makes a normal backup file. A page file missing after an update
  reloads the app once (at most once a minute).

## Going out (movies, dinner, a day out)

Between one bill (a split) and a trip (days away): an evening where tickets, popcorn and dinner are
each paid by someone different. **Going out** on the Split page, on a group card ("Go out"), or on
Trips & outings starts one; the sheet switches between Going out and Trip. It is a trip with
`kind: 'outing'` (`makeTrip`, `tripWord` in trips.js), so it has everything a trip has: quick
expenses and scanned bills, several payers, who had what, settle up in the fewest payments, send to
friends, PDF. Only the words change ("End outing", "Outing: Movies (my share)", "No bill: tickets,
popcorn, a round of drinks…"), with quick names (Movies, Dinner, Lunch, Cafe, Party, Futsal, Day
out, Shopping); an outing left unnamed is called "Outing · 8 Poush". Home shows "Out · Movies ·
Today", and from the next day "Since 8 Poush · settle up?".

## A picture for the group chat

**Share picture** on a trip or outing (`src/lib/tripImage.js`) draws one JPEG for WhatsApp, Viber,
Messenger or Instagram: the name, dates (BS), people, bills and total; **Who pays whom** first, each
payment with both people's pixel faces (paid ones marked ✓ paid); then everyone's paid / share and
"gets" / "owes"; then the bills (who paid each; first 8, "and N more"). It opens the phone's share
sheet, or downloads where there is none. A split's **Send summary image** is a JPEG too now. Drawn
on the phone; nothing is uploaded.

## Task tracker (hidden until turned on)

Settings → Appearance → **Task tracker** (off by default; while it's off there's no Home card or
menu entry, and `#/tasks` just offers to turn it on). For things you do some days a week, like
teaching tuition 5 days a week (`src/lib/tasks.js`, `src/views/Tasks.jsx`):

- **A task**: a name and days a week (1–7, "Every day"). Weeks run Sunday to Saturday.
- **Ticking**: each task shows this week as 7 days (Nepali day numbers); tap one to tick or untick it,
  never a future day. Home has a **Today** card with one tap per task and "2 of 5 this week".
- **Counts**: "3 of 5 this week" with a bar ("Done for this week" once met), days in this Nepali
  month ("14 days in Mangsir"), and weeks in a row the target was met (this week counts once met;
  one still going doesn't break the streak). **Calendar** shows a Nepali month to tick days you
  forgot, with earlier months.
- **Paid work**: a task can have **pay per day** (optional), like tuition paid by the days you
  taught. Each ticked day earns that pay; the card shows "रु 1,300 to get · 3 days", what you
  earned and got, and the first day still pending. Money you got is taken off the oldest days first,
  so the later days are the pending ones. **Got paid** takes part of it (shows what's left after
  it, with "1 day", "5 days" picks) or **Paid all**; more than pending counts as paid ahead. With
  Money set up it can also be added as money in (from the task's name, into an account you pick);
  removing the payment (with Undo) removes that too. The Tasks header and the Home card show
  what's still to get.
- **A new pay**: when the pay changes and days are already ticked, choose **From today on**
  (earlier days keep the old pay) or **For all days** (to fix a typo). Stored as
  `rates: [{ from, amount }]`.
- **End task**: no more ticking after that day (never before the last ticked day). It moves under
  **Ended** on the Tasks page, off the Home card, and stays there with its pending money until you
  delete it; **Start again** opens it back up.
- Edit (name, days a week, pay) and delete (with Undo, payments too). Stored in `billkhata_tasks`
  (`tasks`, `done`, `paid`), kept when the tracker is turned off, and in backups (merge adds tasks,
  ticked days and payments; overwrite replaces).

## Nepali calendar: tithi, the moon, holidays

`#/calendar` (sidebar on wide screens; on phones, Home's date card opens it). Everything is worked
out on the device; the sun and moon maths (`astronomy-engine`, about 26 KB gzipped) loads only with
this page or after Home is up.

- **Month view**: a BS month, Sunday first, with the AD day, the moon as it looks, and the tithi in
  Nepali on each day. Saturdays and public holidays are red; dots mark public holidays (red),
  holidays for some people or places (blue: women, Kathmandu Valley, Terai or hill districts, a
  community) and festivals that aren't days off (yellow, can be hidden).
- **A day**: its tithi named as a patro does ("Bhadra Krishna Ashtami", also in Nepali), when it
  changes ("Saptami until 08:44, then Ashtami"), the moon's phase and how much is lit, sunrise and
  sunset in Kathmandu, and that day's holidays with who gets them off.
- **Tithi** (`src/lib/panchang.js`): each 12° the moon gains on the sun; the day's tithi is the
  one at sunrise in Kathmandu. Months run new moon to new moon and are named by the sidereal sign
  (Lahiri) the sun is in when one starts; the Krishna half takes the next month's name, as in Nepal.
- **Malmas (adhik maas)**: a lunar month the sun doesn't change sign in. It's named like the month
  after it ("Adhik Jestha", both halves), festivals skip it, and the month shows a note with its
  span (17 May – 15 Jun 2026). Checked against 2020, 2023, 2026 and 2029.
- **Holiday database** (`src/lib/holidays.js`): every public holiday and the main festivals once,
  with who gets it off and a rule: a BS date (Constitution Day, Asoj 3), an AD date (Christmas), a
  tithi in a lunar month with the moment it must be running (sunrise; midday for the Dashain days;
  the evening for Laxmi Puja, Chhath and the hill Holi; midnight for Shivaratri), or an Islamic date.
  `OFFICIAL` holds the Ministry of Home Affairs lists for 2081, 2082 and 2083 by BS date (including
  one-offs: elections, mourning days, Bhoto Jatra).
- **Which days** (`src/lib/calendar.js`): a year with a government list uses it (holidays it left
  for later, like Eid, come from the rule, marked expected); other years are worked out, with the
  Dashain holiday (Fulpati to Dwadashi) and the Tihar holiday (Laxmi Puja to the day after Bhai
  Tika) filled in. Moon-based days are marked **expected** until the government's list is out;
  Eid may move a day (set when the moon is seen).
- **Checked**: the rules give the same day as the government for every lunar and fixed holiday in
  2081–2083; Eid is within a day (`tests/holidays.test.js`, `tests/panchang.test.js`). Gaura and
  Bhoto Jatra don't follow one rule, so they come only from the lists.

## When more than one person paid

A bill paid by two or more people, equally or not (70 and 50), split among everyone
(`src/lib/payers.js`, `src/components/PaidBy.jsx`):

- **Who paid**: under "Paid by" (a trip expense, a trip quick expense) or the people of a split,
  **Someone else paid part of it too** adds rows: who, and how much. Whoever has the bill pays the
  rest, shown as it's typed; **Paid equally** shares the payment evenly. What the others paid must
  be less than the bill. Stored as `alsoPaid: [{ memberId, amount }]` on the trip expense or the split.
- **Trips**: each payer is credited what they paid, so settle-up's fewest-payments list just works.
  The expense reads "paid by Ram रु 70 + Hari रु 50" (and in the trip PDF).
- **Splits**: shares are as before; then who pays whom in as few payments as possible
  (`simplifyDebts`). Payments to you get **Collect** (your QR) and **Mark paid**; one to a friend who
  paid part shows "Pays Hari रु 20 directly" with Mark paid (kept as `paid["from>to"]`). Cards say
  "You paid रु 70", "Paid रु 50 of the bill · Gets रु 20 back". To collect counts only what comes
  back to you. The text summary, summary image and the file sent to friends list who pays whom, and
  a friend opening it sees what they pay, and to whom.
- **Money**: only what you paid comes off your account (रु 70, not the whole bill).

## Trip drinks and payment QRs from friends' files

- **Soft drinks are for everyone**: trip items have five types, Veg, Non-veg, **Soft drink** (tea,
  coffee, juice, lassi, cola, mocktails: everyone here shares them), **Alcohol** (only people with
  Drinks on) and Shared. "No drinks" means no alcohol, the same as in Split. The trip classifier
  uses Split's food word lists (`NON_VEG`, `ALCOHOL`, `EXPLICIT_VEG` exported from splitter.js), so
  a dish is sorted the same in both. Trip bills already saved keep the people they had.
- **A file never swaps a payment QR**: when a friend's trip file has a different QR for someone you
  already have one for, the merge keeps yours in use and holds the new one as `pendingQr` (with who
  sent the file). The merge sheet and toast say so, and the trip's People card asks: "Hari's payment
  QR changed in a file from Bikash", showing who each QR pays (the name inside a NepalQR / Fonepay
  code, tag 59, or an eSewa QR's name; `qrPayee` in emvqr.js) but not the new code itself, with
  **Keep the old one** / **Use the new one**. Settle up shows who the QR pays. A first QR for someone,
  or a new person, is taken as sent. Pending decisions never leave your phone in a file you send.

## Friend groups, Not here, Pass the phone and pixel faces

- **Groups** (`src/lib/groups.js`, `src/components/Groups.jsx`): **Your groups** on the Split page.
  Make a group once (name, people, each with Veg/Non-veg, Drinks and Male/Female); each group card
  has **Split a bill** (scan one, pick a saved one, or no bill: the split then opens with the
  group's people, remembered for 30 minutes in sessionStorage) and **Start a trip**. Starting a
  trip (from a group, "Or start with a group", or the plain Start a trip button) opens one sheet:
  the trip name and **Coming**, a list with each person's face, Male / Female, Veg / Non-veg,
  Drinks and × to remove them, then **Add a person** (a name left typed in the box counts too) and
  quick picks: other groups, saved friends, and anyone removed from the group. A trip's People
  card can add a group's missing people later. A split's people can be saved as a group. Groups
  are optional: adding people one by one works as before. Stored in `billkhata_groups`, in backups.
- **Not here**: on a split, someone who wasn't there stays listed and pays nothing (the payer's
  version is "Not sharing"). On a trip, a person marked **Not here** (left early, joining later)
  is left out of new expenses' defaults (`hereMembers` in trips.js) until they're back; expenses
  already added don't change, and they can still be ticked by hand.
- **Pass the phone** (`src/components/PassAround.jsx`): in a by-items split, the phone goes round
  like a party game. "Hand the phone to Hari" → Hari taps **I'm Hari**, sees every item ticked by
  his veg / drinks choices, unticks what he didn't have (+ for more than one), sees his share, and
  passes it on. "Hari wasn't here" marks him Not here. At the end: everyone's share, and anything
  nobody claimed with **Share it** (back to the default ticks). Ticks save as they're made.
- **Pixel faces** (`src/lib/pixelAvatar.js`, `src/components/PixelAvatar.jsx`): a 12×12 face drawn
  from the name (the same name looks the same in groups, splits and trips), with hair and face
  styles by gender: short, spiky, side part, buzz, curly or a cap, with a moustache or beard
  sometimes; long, bun, bob, ponytail, braids or fringe, with earrings sometimes. Not set: one of
  the two, from the name. Tap a face for a new look (`look`, saved on the person). Your own face
  (`billkhata_my_avatar`, in backups) is the same in every split and trip.

## Sending trips and splits to friends

No server, so trips and splits travel as files (`src/lib/share.js`, `src/components/ShareFiles.jsx`):

- **Send to friends** on a trip (with or without bill photos) or on a split's shares makes a small
  `billkhata-…json` file and hands it to the phone's share sheet (AirDrop, WhatsApp, Nearby Share…),
  or downloads it.
- **Open a file from a friend** (Split, and Trips): a trip already here is **merged**: for each
  expense and person the newer copy wins (`updatedAt`, stamped on every save by `stampTrip`), an
  expense deleted on either phone stays deleted (`trip.deleted`), payments marked done on either
  count, and nothing is counted twice; the sheet shows *N new, N updated, N removed* first. A trip
  that isn't here asks **Which one are you?** (`isMe` never travels in a file; each phone knows it).
  A split goes under **Shared with you** with your share, where to pay, and **Add my share to my
  ledger**.
- Bills a friend paid come in without ledger links; your own bills keep theirs (their photo stays in
  your ledger).

## Trip Khata (group trips, many payers)

**On a trip:** a trip is *on now* until you press **End trip**. While it's on, Home shows it (day,
people, the total so far and your part) with **Scan a bill**, which runs the normal camera and
Check the details and then adds the bill to the trip as one you paid (in your ledger for the IRD
draw, not counted as spending), and **Quick expense**, for cash with no bill: how much, what, who paid
and who it's split between. The everyday Quick expense offers the trip too. **End trip** can log your
share to your ledger in the same step; the trip then shows *Ended · settle up* until it's marked
settled, and can be reopened.

`#/trips` lists trips; `#/trip/<id>` is one trip. Logic is in `src/lib/trips.js` (pure, unit-tested).
Trips live in their own IndexedDB store (`trips`, added in DB version 2). The upgrade only creates
what's missing, so existing bills are kept.

- **Expenses** are either a bill (scan/upload: shop, PAN, invoice, total, VAT and items are read) or
  a no-bill cash payment (taxi, fuel, snacks, tickets), each with **who paid**. A no-bill expense is
  one line; any expense can be split into items. Bills can also be added from the ledger.
- **`classifyTripItem`**: `shared` (taxi, Pathao, fuel, hotel/room, tickets, toll, parking, water),
  `non-veg` (sekuwa, choila, sukuti, pangra, egg…), `drink` (beer, rum, coke, tea, coffee, lassi,
  juice…) or `veg`. **`getDefaultAssignedMembers`** ticks non-veg for non-vegetarians, drinks for
  people with Drinks on, veg and shared for everyone (or "Veg members only"). Any tick can change.
- **Shares** (`entryShares`): each item split equally among its ticks (nobody ticked → everyone,
  with a warning); VAT / service charge / discount spread in proportion to each person's items;
  rounded to the paisa so each expense adds up exactly. Per person: veg, non-veg, drinks, shared,
  tax.
- **Settlement** (`calculateTripSettlement`, `simplifyDebts`): paid − consumed = balance; the largest
  debtor pays the largest creditor until done (balances within Rs. 0.50 count as even). At most
  N − 1 payments. Each payment shows the receiver's own QR (theirs, uploaded or pasted, or yours from
  Settings) with the amount and a copy button, and can be marked paid.
- **Ledger / IRD**: a bill *you* paid is also saved in your ledger (so you can enter it in the IRD
  draw) with `excludeFromSpend`, so it isn't counted as spending. **Log My Final Trip Share** adds
  your real consumption as one ledger expense (`trip-share-<tripId>`, updatable). A bill someone
  else paid stays only in the trip; they hold the paper bill.
- **Trip PDF** (who pays whom, each person's breakdown, every expense with its items) and trips in the
  JSON **backup / restore** (merge by id, or overwrite).
- **Deleted stays deleted:** a deleted trip's id is remembered (`billkhata_deleted_trips`, also in
  backups). An older copy can't bring it back by itself: another tab or the home-screen app still
  showing it, or a backup merged in. Opening a friend's trip file brings it back on purpose
  (`saveTrip(trip, { revive: true })`), and restoring over everything brings back the backup's trips.
- No trip share links, for the same reason as Split Khata.

## IRD portal helper (Tampermonkey userscript + bookmarklet)

`src/ird-helper/helper.js` is one plain-JS file that `vite.config.js` builds two ways:

- **`/billkhata-ird.user.js`**: a Tampermonkey userscript (`@match https://prize.ird.gov.np/*`),
  installed from Settings or the Quick-Apply modal. Updates itself from the same URL; bump
  `version` in `package.json` when the helper changes.
- **A bookmarklet** (minified, via the `virtual:ird-helper` module) and a per-bill console script.
- **On a phone** (`src/lib/phoneFill.js`, tests in `tests/phoneFill.test.js`): phone browsers
  mostly can't run Tampermonkey, but they run a bookmark whose address is the bookmarklet. The
  Quick-Apply sheet and Settings show **Set up auto-fill on this phone**: Copy, add a bookmark
  named "BillKhata fill", paste the copy as its address. Then, on the IRD form: Safari, Brave and
  Samsung Internet run it from the bookmarks menu; Chrome on Android runs it when you type
  "billkhata" in the address bar and tap the starred suggestion. Firefox for Android gets
  Tampermonkey (it runs add-ons); Chrome/Firefox/Edge on iPhone and in-app browsers are told to use
  Safari or Chrome, or copy the fields. From the home-screen app the bookmark is added in the
  browser (the app has no browser buttons) and the portal is moved there (the app's own window has
  no bookmarks). An iPhone home-screen app keeps its bills apart from Safari, so its portal link
  carries `inApp` and the helper offers **Copy** and "paste it in the app" instead of
  **Save to BillKhata** (which would save into Safari's copy). Done is remembered per helper version
  (`billkhata_phone_fill`), so a changed helper asks for the bookmark to be updated.

Flow: **Open portal & auto-fill** opens `https://prize.ird.gov.np/#billkhata=<base64url bill>`.
The fragment never reaches the server, and the helper removes it from the address bar at once.
One click on **Fill the form** (or on the bookmark) fills all 8 fields: Cash, bill number,
seller PAN, bill date, amount, name, mobile, address. The bill date is a custom calendar with
no input, so the helper opens it, sets the year and month dropdowns, and clicks the day. That
works in the portal's Nepali (BS) and English (AD) modes. Bill numbers are cleaned the way the
portal cleans them (letters, digits, `. / _ -`, upper case; Nepali digits converted). Each field
is checked afterwards and re-filled if it came out empty.

After the user passes the security check and submits, the helper spots the coupon
(`.prize-coupon-card .coupon-numerals`): a MutationObserver, plus a 400 ms poll for 5 s after the
form's `submit` event in case a slow animation slips past it. It offers
**Save 208 307 123 456 to BillKhata**, which opens `#/coupon/<billId>/<12 digits>` in the app
for confirmation. Field values go through the native `value` setter followed by `input`, `change`
and `blur` events (sent by hand when a background tab can't take focus).

It never touches the hidden `company_website` honeypot, the Turnstile check or the submit
button, and it refuses to fill Fonepay/QR/card bills, which the bank or wallet has already entered.

The portal's CSP is `script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'`.
Tampermonkey, the console and bookmarklets in Chrome, Edge and Firefox are not affected. Safari
may block bookmarklets there, so Tampermonkey (or the Userscripts app) is the route on Safari.

### Fonepay / QR / card bills

Bills paid by Fonepay, eSewa, Khalti, mobile-banking QR or card are entered in the draw by the
payment provider. BillKhata shows **Add coupon** for them: a coupon-only screen explaining where
to find the number in the banking or wallet app. The scanner marks a bill as digital when it
sees Fonepay, eSewa, Khalti, IME Pay, connectIPS or "paid by QR/card".

## Portal form fields

The portal's enrollment form uses `bill_number`, `seller_pan_no`, `billed_total_amount`, `name`,
`mobile_number` and `address` inputs, a Cash / Electronic radio group, and a `.nepali-date-trigger`
calendar for `bill_date` (stored as an AD date). If the portal changes these, update
`src/ird-helper/helper.js` and test it on the live portal without submitting.

# QR Code Generation and Scanning System — prototype

A front-end-only prototype for generating product QR labels and scanning them, for spice extracts, oleoresins and natural colours.

There is **no backend**. All data is dummy data held in the browser and saved to `localStorage`, so it survives a refresh. Admin → Settings → **Reset demo data** puts everything back to the start.

## Run it

You need Node.js 18 or newer.

```bash
npm install
npm run dev          # http://localhost:5173
```

Other scripts:

| Command | What it does |
|---|---|
| `npm run build` | Type-checks and builds a static site into `dist/` |
| `npm run preview` | Serves the built `dist/` folder locally |
| `npm run dev:https` | Dev server over HTTPS on your network, so you can test the camera on a phone (see below) |

## Demo accounts

The password for every account is **`demo123`**. On the login page, tap an account to fill in the form.

| Email | Role | Can use |
|---|---|---|
| `admin@demo.com` | Admin | Everything: Generate, Scan and all Admin screens |
| `gen@demo.com` | Operator | Generate only |
| `scan@demo.com` | Warehouse | Scan only |
| `qc@demo.com` | QC | Generate and Scan |

Each user sees only the home cards and menu items their role allows. If they type the URL of another screen (for example `/admin` or `/scan`), they get an "access denied" page.

## Things to try

### As `gen@demo.com` (Generate)
1. Open **Generate QR Code** and type `ros`. Pick **Rosemary / Powder**.
2. Check the details: category, initial code, final code `RSP-0142-Y26`, year code `Y26`.
3. Change **Code year** to 2025 to see that year's code (`RSP-0102-Y25`). A warning shows that 2025 is not the active year.
4. Press **Generate QR**. The QR code and a 75 × 50 mm label preview appear.
5. Set **Copies**, choose a printer and press **Print**. Only the labels print, one per page at label size. For **Office Printer – A4 sheets**, the labels are tiled on A4 pages.
6. Use **Download PNG** to get a roughly 300 dpi label image.
7. **Recent generations** lists earlier labels. **Reprint** prints one again with its original date.

### As `scan@demo.com` (Scan)
- **Handheld scanner** tab (the default on desktop). The input is focused and ready. A USB or Bluetooth 2D scanner in keyboard mode types the QR text and presses Enter. You can test without a scanner by typing a code such as `RSP-0142-Y26` and pressing Enter.
- **Camera** tab (the default on phones). Press **Start camera**, choose a camera and point it at a label. You can scan the label preview straight off another screen.
- **Manual entry** tab. Paste the QR text, or use the **Demo: try a sample** buttons:
  - *2026 label*: a green "Current 2026 code" result.
  - *2025 label (old code)*: an amber badge, e.g. "2025 code – current code is RSL-0141-Y26".
  - *Invalid code*: a friendly error.

Every scan, whether it succeeds or fails, is written to the activity log with the device used.

### As `admin@demo.com` (Admin)
- **Master Data**: items and their codes in one screen.
  - Each year has its own tab. The table shows each item's initial code, final code, year code and source (Uploaded or Generated). You can search, filter by category or by whether an item has a code for that year, and **Export** the year to Excel. The export uses the template columns, so you can edit it and upload it again.
  - The template (inside **Add items / upload codes**) has these columns: Product Category, Category Code, Product Name, Product Name Code, Description, Description Code, Final Code (optional) and Year (optional). Each name has its own initial code, e.g. Spice Extracts `SPE`, Rosemary `REY`, Liquid `LIQ`. A blank Year means the active code year. A name that already exists must keep the code it already has.
  - **Add items / upload codes** opens the bulk upload:
    1. Click **Sample file for 2027** to download a pre-filled sheet. Its final codes are blank, and it includes one new product (Cinnamon `CIN`).
    2. Upload the file. A preview table shows each row's status: New item, New code, Update or No change. Any problems are listed per row.
    3. The dialog says *"Final codes were not provided for X items. Do you want the system to generate them?"* Choose **Yes**. The generated codes are highlighted.
    4. **Save**. New items, categories, product names and descriptions are added, and a 2027 tab appears. 2025 and 2026 are not changed.
  - Each row can still be edited or deactivated.
- **Code Key**: one key per year, giving each letter A–Z a unique number from 10 to 99. You can edit the numbers, create a key for a new year (random, or copied from another year), and test a code in the "Try it" box. Uploading for a year that has no key gives a clear error.
- **Settings → General**: once 2027 exists, you can make it the **active code year**. 2026 labels will then scan as old codes.
- **Settings → Users & Roles**: **Add user** asks for a name and email, and has tick boxes for *QR Code Generation*, *QR Code Scanning* (tick one or both) or *Administrator*. The matching role is chosen automatically, or created if none matches.
  - The system generates a **temporary password** and shows it once, with a Copy button. When that user signs in, they must set their own password before they can continue.
  - **Reset password** on any user generates a new temporary password.
  - Anyone can change their own password from **Password** at the bottom of the sidebar.
- **Settings → Devices**: simulated printers and scanners. You can set the default printer and each printer's label size (50×25, 75×50 or 100×50 mm). The printer you choose only changes the label size and print layout. Real printer integration comes with the backend.
- **Activity Log**: filter by action, user, date or text, then **Export to Excel**.

## Key rules in the prototype

- **Year code**: `Y` plus the last two digits of the year. 2026 is `Y26`.
- **Initial code**: the item's initial code is its category, product name and description codes joined together, e.g. `SPE-REY-LIQ`.
- **Final code** (generated only when the upload leaves it blank): each letter is converted to its two-digit number from that year's **code key**, and the year code is added. With R = 11, E = 12 and Y = 21, `REY` becomes `111221`, so Rosemary / Liquid in 2026 is `412612-111221-177791-Y26`. Each year has its own key, so each year gets a different set of final codes. Admins view and edit the keys under **Admin → Code Key**, which also has a "Try it" box. The rule lives in `generateFinalCode` in [src/lib/codes.ts](src/lib/codes.ts), so the client's exact rule can replace it there.
- **QR payload** is plain text, separated by pipes: `MK|<FINAL CODE>|<YEAR>|<ITEM ID>|<GENERATED DATE ISO>`. See [src/lib/payload.ts](src/lib/payload.ts). The scanner also accepts a bare final code.
- **Years are kept separately.** An upload creates or updates only the years in the file. Older years are never overwritten.

## Project structure

```
src/
  mock/api.ts        ← the only module screens use for data (async, with small delays)
  mock/db.ts         ← in-memory state + localStorage persistence
  mock/seed.ts       ← dummy data: 5 categories, 25 items, 2025 + 2026 code sets, users, devices, log
  lib/codes.ts       ← yearCodeFor, generateFinalCode (replace with the real logic)
  lib/payload.ts     ← QR payload build/parse
  lib/excel.ts       ← template download, upload parsing + validation, exports (SheetJS)
  lib/label.ts       ← QR image + PNG label rendering
  context/           ← auth/roles, toasts and confirm dialogs
  components/        ← layout and route guards, label preview + print, camera scanner, UI bits
  pages/             ← Login, Home, Generate, Scan, admin/*
```

### Connecting a real backend later
All data access goes through [src/mock/api.ts](src/mock/api.ts). Each function there returns a promise. To connect a backend, rewrite those functions to call your API and keep the same names and return types. The screens should not need to change. The module tracks the signed-in user with `setActor`; a real backend would get the user from the auth token instead.

## Notes and limitations

- **Camera access needs a secure page.** Browsers only allow the camera on `https://` or `localhost`. To test on a phone, run `npm run dev:https`, open the "Network" URL it prints on the phone (both devices must be on the same network) and accept the self-signed certificate warning.
- **Handheld scanners** must be set to keyboard mode and send Enter at the end of each scan, which is the factory default on most models. Check that the scanner's keyboard layout matches the computer's layout. If they differ, the `|` character can come through as a different character.
- **Printing** uses the browser's print dialog. For label printers, set margins to **None** and scale to **100%**, and choose the printer's label stock as the paper size.
- **Data is per browser.** Data is not shared between browsers or devices, and clearing site data resets it. Passwords are stored in plain text because this is a mock.
- **Hosting.** This is a single-page app. On static hosting, send unknown paths to `index.html` so deep links such as `/admin/code-sets` work.

# SLGT – Parts Inventory CRM (React + Node + SQLite)

Google Sheets ki jagah ek simple web app: parts ka **Stock In**, **Stock Out**, current stock, search aur CSV export.

**Stack:** React (Vite) + Node.js/Express + **SQLite** (`better-sqlite3`)

SQLite ka faida: **koi database install nahi karna, koi server nahi, koi password nahi.** Saara data ek file mein save hota hai: `server/data/inventory.db`

---

## 1. Pehle ye install karein

Sirf **Node.js** (LTS version): https://nodejs.org

Check karne ke liye terminal mein (ek ek command, ek baar mein):

```
node -v
npm -v
```

---

## 2. Project chalane ke steps

Do terminals kholein (ek backend ke liye, ek frontend ke liye).

**Terminal 1 – Backend**

```
cd parts-inventory-sqlite/server
npm install
npm run dev
```

Ye aana chahiye:

```
Server running on http://localhost:5000
```

**Terminal 2 – Frontend**

```
cd parts-inventory-sqlite/client
npm install
npm run dev
```

Phir browser mein kholein: **http://localhost:5173**

Pehli baar chalane par `server/data/inventory.db` file **khud ban jati hai** aur tables bhi khud ban jate hain.

---

## 3. Folder structure

```
parts-inventory-sqlite/
├── server/
│   ├── index.js              ← Express server
│   ├── db.js                 ← SQLite connection + tables (CREATE TABLE yahin hai)
│   ├── .env                  ← PORT
│   ├── data/inventory.db     ← aapka saara data (khud banti hai)
│   └── routes/
│       ├── parts.js          ← Parts list, details, edit, delete, photo upload
│       ├── images.js         ← Photo dikhana / delete karna
│       ├── activity.js       ← Calendar aur daily activity (transaction record)
│       ├── oil.js            ← Oil: stock receive, issue, return, crane report
│       ├── stockIn.js        ← Stock In
│       ├── stockOut.js       ← Stock Out
│       └── dashboard.js      ← Dashboard ke numbers
└── client/
    └── src/
        ├── App.jsx           ← Sidebar + routes
        ├── api.js            ← fetch ka helper
        ├── public/favicon.svg ← browser tab ka SLGT icon
        ├── components/       ← Logo (SLGT), PartEditModal, FormModal (oil ka edit popup)
        └── pages/            ← Dashboard, Parts, PartDetails, StockIn, StockOut, Activity
            └── oil/          ← OilLayout (tabs), OilRegister, OilIssue, OilReturn,
                                OilReceive, OilByCrane
```

---

## 4. Database ke tables

Parts ke tables aur oil ke tables `..._id` (jaise `part_id`, `oil_id`, `issue_id`) se ek dusre se jude hue hain:

```
parts       (id, part_number, part_name, category, used_for, note, quantity,
             description, location, supplier)
part_images (id, part_id → parts.id, mime, data)   ← photos (BLOB)

stock_in   (id, part_id → parts.id, quantity, used_for, note, date)
stock_out  (id, part_id → parts.id, quantity, date, issued_to, issued_for)

oils          (id, name, sort_order)      ← 6 oils: Engine, Hydraulic, Gear, Brake, ATF, Coolant
oil_stock_in  (id, oil_id → oils.id, quantity_ml, date, entered_by, supplier, note)
oil_issues    (id, oil_id → oils.id, category, quantity_ml, date, approved_by,
               issued_for, issued_to, issued_by, note)
oil_returns   (id, issue_id → oil_issues.id, quantity_ml, date, received_by, note)
oil_edit_log  (id, record_type, record_id, changes, changed_at)   ← har edit ka record
(oil_issues, oil_returns, oil_stock_in mein `updated_at` bhi hai: entry kab edit hui)
```

- **Part ID** (`PART-0001`) `parts.id` se banti hai: id 1 → `PART-0001`, id 25 → `PART-0025`.
- Part ka naam, number aur category sirf `parts` table mein ek jagah save hote hain. Stock In / Out history mein ye `JOIN` se aate hain.
- `quantity` par `CHECK (quantity >= 0)` laga hai, to stock kabhi minus nahi ja sakta.
- **Oil ki quantity millilitre (poore number) mein save hoti hai** (2.5 L = 2500 ml), taake decimal ka hisaab kabhi na bigde (0.1 + 0.2 bilkul 0.3 hi aata hai). Screen par litres dikhte hain.

---

## 5. App kaise kaam karti hai

### Stock In
Fields: **Part Number, Part Name, Category, Quantity, Date, Used For, Note**

- **Naya part number** aaye to naya part banta hai aur Part ID khud generate hoti hai.
- **Pehle se maujood part number** ho to usi part ka quantity add ho jata hai. Part number likhte hi baaki fields khud bhar jati hain.
- Part number hamesha UPPERCASE mein save hota hai (`hb-m8` aur `HB-M8` ek hi part hain).
- Stock add karna aur history likhna ek **transaction** mein hota hai: ya dono honge, ya koi nahi.

### Stock Out
Fields: **Part (dropdown), Quantity, Date, Issued To, Issued For**

- Part chunte hi Name, Number, Category khud aa jate hain.
- Stock se zyada nikalne par error aata hai.
- Jis part ka stock 0 hai wo dropdown mein disabled hai.
- Aapki list mein quantity ka column nahi tha, maine **Quantity** add ki hai, kyunke uske bina stock kam nahi ho sakta.

### Part Details page (photos + poori details)
Parts list mein kisi part ka **Part ID / Name** ya **Details** button dabayein (Stock In/Out history aur Dashboard ke low-stock list mein bhi Part ID par click kar sakte hain).

Is page par:
- **Photos:** ek se zyada photos add kar sakte hain (max 10). Photo upload se pehle browser usay chhota (max 1200px) kar deta hai, to database bhari nahi hota. Pehli photo Parts list mein thumbnail ke taur par dikhti hai. Thumbnail par click se badi photo, **×** se photo delete.
- **Details:** Part ID, Part Number, Category, Used For, **Location** (rack/bin), **Supplier**, **Description**, Note, aur kab add hua.
- **Stock numbers:** Current Stock, Total Stock In, Total Stock Out.
- **History:** sirf is part ki Stock In aur Stock Out entries.
- Edit aur Delete buttons bhi isi page par hain.

Location, Supplier aur Description **Edit** popup se bharte hain (Stock In form simple rakha gaya hai).

**Purana database:** agar aap ke paas pehle se `inventory.db` hai, to naya code chalate hi wo **khud upgrade** ho jata hai, aap ka data safe rehta hai.

### Activity (daily transaction record + calendar)
Sidebar mein **Activity** tab. Yahan se pata chalta hai ke kis din kya hua.

- **Calendar:** mahine ka calendar (Monday se shuru). Jis din transaction hui us din ke khane mein **In 2 / Out 1** jaisi chhoti tags dikhti hain (transactions ki ginti), aur jitni zyada activity utna gehra neela rang. Aaj ka din gol nishan se dikhta hai.
- **Din chunna:** kisi bhi din par click karein, ya upar date picker se koi bhi date chunein, ya **Today** dabayein. ‹ › se mahina badalein.
- **Us din ki list:** Transactions ki ginti, Stock In qty, Stock Out qty, aur har transaction ka time, IN/OUT, part (click karke Part Details), quantity, kisko issue hua, kis liye, note.
- **back-dated tag:** agar kisi entry par date us din ki hai jis din wo daali nahi gayi (jaise kal ki entry aaj daali), to us par chhota "back-dated" tag aata hai. Time column mein entry daalne ka asal time hota hai.
- **Export:** **Export day CSV** (chuna hua din) aur **Export month CSV** (poora mahina), Excel / Google Sheets mein kholne ke liye.

> Activity ki tareekh wahi hoti hai jo Stock In / Stock Out form mein **Date** mein likhi gayi. Maine tareekh ka ek masla bhi theek kiya hai: pehle "aaj" UTC time se banta tha, to raat 12 se subah 4 baje (UAE time) ki entry pichhle din ki ho sakti thi. Ab computer ka local time use hota hai.

### Oil management (sidebar mein **Oil**)
6 oils pehle se bane hue hain: **Engine Oil, Hydraulic Oil, Gear Oil, Brake Oil, ATF Oil, Coolant**. Quantity hamesha **litres** mein hai (2.5 L jaisi decimal bhi chalti hai). Oil page ke andar 5 tabs hain:

**1. Register** – poora hisaab ek jagah.
- Upar 5 cards: har oil ka **maujooda stock**, aur kitna issue hua / wapis aaya.
- Neeche **register** (aap ki table jaisi): `Date, Oil, Category, Quantity, Approved By, Issued For, Issued To, Issued By`, aur saath mein **Returned** aur **Net Used** (= issue − wapis).
- **Shuru mein sirf AAJ ki date ke records dikhte hain** (sab ek saath nahi), taake data bahut zyada ho jaye tab bhi page tez khule. Neeche total aur **Export CSV** bhi sirf dikhne wale records ka hota hai.
- **Purane records dekhne ke liye date filter** (table ke upar):
  - **Date** box se koi bhi ek date chunein, to sirf usi date ke records aate hain.
  - **Aaj** / **Kal** buttons se ek click mein aaj ya kal.
  - **‹ ›** arrow buttons se **din-ba-din** pichhli ya agli date par jayein (aur table sirf us din ka dikhta hai). Keyboard ke **← →** keys bhi yahi karti hain, jab aap kisi box mein likh nahi rahe aur koi popup khula nahi. **›** aaj se aage nahi jata. **Saari dates** chuni ho to arrows band rehte hain.
  - **Range** chuni ho to arrows poori range ko khisakate hain (jaise 7 din ki range ho to pichhle 7 din / agle 7 din).
  - **Range** dabane par **From** aur **To** aate hain (jaise pura hafta). **Ek date** se wapis ek date par.
  - **Saari dates** se sab dikhte hain (zyada se zyada taaza 1,000), jab kisi naam ya crane ko saari dates mein dhoondna ho.
  - Table ke upar likha hota hai abhi kaun si date dikh rahi hai, jaise `Date: 10/12/2026 (Aaj)`.
  - Oil, search (crane / naam / category / issue no.) aur **Reset (Aaj)** bhi hain.
- **Crane baaki** button saari dates mein dhoondta hai (purane issues chhup nahi jate), aur band karne par wapis aaj par aa jata hai.
- Agar aap **pichhli date ki entry** daalein (jaise kal ki), to Issue Oil ke success message ka **Register dekhein** link seedha usi date par khulta hai.
- Kisi issue ke saamne **Return** button dabane se seedha Return page khulta hai usi issue ke saath.

**2. Issue Oil** – jab kisi ko oil dein:
`Date, Oil, Category, Quantity, Approved By, Issued For (Crane), Issued To, Issued By, Note`
- **Issued By** = jis ne oil diya, **Approved By** = jis ne manzoori di, **Issued To** = jis ko mila, **Issued For** = kis crane ke liye. Ye sab har entry mein save hota hai.
- **Issued For (Crane) optional hai.** Kayi baar oil dete waqt crane nahi bataya jata. Tab usay **khali chhod dein** aur oil issue kar dein. Crane baad mein daalne ka tareeqa neeche "Crane baad mein daalna" mein hai.
- **Issued By** aap ke browser mein yaad rehta hai (har baar dobara nahi likhna). **Approved By** jaan-boojh kar khali rehta hai taake har baar soch kar bharein.
- Naam, crane aur category pehli baar likhein, phir agli baar suggestion mein aa jate hain.
- **Category** optional hai. Maine ise grade / brand (jaise 15W-40, ISO 68) ke taur par rakha hai.
- Stock se zyada oil issue nahi ho sakta. Har issue ko number milta hai (`ISS-0001`).

**3. Return Oil** – jab koi bacha hua oil wapis kare (neeche **Return History** bhi shuru mein sirf aaj ki date ki hoti hai, upar wahi date filter hai):
- Pehle us **issue ko chunein** jis se oil gaya tha. Us ki poori details (oil, kis ko, kis crane ke liye, kitna) khud dikh jati hain.
- Phir **quantity, date aur Received By** (kis ne wapis liya) likhein. **Poora** button se bacha hua saara oil ek click mein wapis ho jata hai.
- Ek issue ka oil **kayi baar thora thora** wapis ho sakta hai, lekin kul return issue ki quantity se zyada nahi ho sakta, aur return ki date issue ki date se pehle nahi ho sakti.
- Return hote hi wo oil stock mein wapis jud jata hai aur us issue ka **Net Used** kam ho jata hai.
- Jis issue ka oil poora wapis aa jaye wo dropdown se hat jata hai.

**4. Receive Stock** – oil kharid kar aaye to yahan add karein: `Date, Oil, Quantity, Received By, Supplier, Note`. Neeche **Receive History** bhi shuru mein sirf aaj ki date ki hoti hai (date filter ke saath).
> **Zaroori:** stock = received − issued + returned. Pehli baar shuru karte waqt **pehle apna maujooda stock yahan add karein** (opening stock), warna Issue Oil mein "stock kam hai" ka error aayega.

**5. By Crane** – har crane ke liye kis oil ka kitna **Net Used** laga (ek table, Total ke saath). Date range filter aur CSV export hai. "Crane 3" aur "crane 3" ek hi gine jate hain.

**Dashboard** par bhi **Oil Stock** ka chhota table dikhta hai.

**Crane baad mein daalna (jab issue ke baad pata chale):**
1. Issue karte waqt Issued For khali chhod dein. Entry save ho jati hai.
2. Register mein wo row **peele rang** ki hoti hai aur Issued For ki jagah **+ Crane daalein** button dikhta hai. Upar **Crane baaki (3)** button batata hai ke kitne issues mein crane abhi baaki hai. Us par click karein to sirf wahi rows dikhti hain.
3. **+ Crane daalein** dabayein, popup mein cursor seedha Issued For par aata hai. Crane likh kar **Save** karein. Bas.
4. **Dashboard** par bhi ek peela alert aata hai jab tak koi issue crane ke baghair ho, aur uske link se seedha wahi rows khul jati hain.
5. **By Crane** report mein crane-baaki wale issues **(Crane baaki)** ki alag row mein dikhte hain, to unka hisaab chhootta nahi.

**Edit (update) karna:** Register, Return Oil aur Receive Stock teeno mein har row ke saamne **Edit** button hai.
- **Issue edit:** date, oil, category, quantity, approved by, issued for, issued to, issued by, note, sab badal sakte hain.
- **Return edit:** date, quantity, received by, note.
- **Receive Stock edit:** date, oil, quantity, received by, supplier, note.
- Edit ke baad stock ka hisaab khud theek ho jata hai. **Safety checks:** edit tab nahi hota jab (1) kisi oil ka stock **minus** ho jaye, (2) issue ki quantity wapis aaye oil se kam ho jaye, (3) return ki date issue ki date se pehle ho, ya issue ki date apne pehle return ke baad ho jaye. Wajah popup mein likhi aati hai aur kuch bhi nahi badalta.
- **Edit ka record:** jis entry ko edit kiya jaye us par **edited** ka chhota nishan aata hai (mouse rakhein to waqt dikhta hai). Edit popup ke neeche **Pehle ke badlav** mein dikhta hai kab kya badla (jaise `Issued For: (khali) → Crane 3`, `Approved By: Boss → Manager`). Ye record `oil_edit_log` table mein save hota hai, taake koi cheez chupke se badal na sake.

**Delete (galti hatana):** Register / Return / Receive Stock teeno mein **Delete** button hai.
- **Issue delete** karne par us ke returns bhi delete ho jate hain (confirm poochta hai), aur stock sahi ho jata hai.
- **Return delete** ya **Receive Stock delete** tab nahi hota jab us se stock minus ho jaye (yaani wo oil pehle hi issue ho chuka ho). Message mein wajah likhi aati hai.
- Chhoti galti (jaise crane ya naam) ke liye delete nahi, **Edit** use karein.

**Naya oil type jodna:** `server/db.js` kholein, `OIL_NAMES` list ke aakhir mein naya naam likhein (jaise `'Grease'`), save karein aur server dobara chalayein. Naya oil sab jagah (Issue, Return, Receive Stock, Register cards, By Crane, Dashboard) khud aa jata hai, aur purana data nahi chhedta. Pehle se maujood oil ka naam list mein badalne se wo rename nahi hota, naya oil ban jata hai, isliye naam badalna ho to mujhe bata dein.

**Pichhla oil version chalaya tha?** Naya code usi database par chalta hai, aap ka purana oil data **safe** rehta hai (naye tables ya migration ki zarurat nahi). Purane Oil Stock / Oil Issue / Oil Return pages ab in 5 tabs mein shamil hain. Agar purane project folder mein `client/src/pages/OilStock.jsx`, `OilIssue.jsx`, `OilReturn.jsx` bachi hon to unhein delete kar sakte hain, ab wo use nahi hotin.

Oil ka data bhi usi `inventory.db` mein hai, to backup mein saath hi aa jata hai.

### Parts Stock
Current stock, search (ID / name / number / category / used for), category filter, **Export CSV**.

**Edit:** Har part ke saamne **Edit** button hai. Isse Part Number, Part Name, Category, Used For, Location, Supplier, Description aur Note badal sakte hain.
- Quantity yahan se **nahi** badalti. Stock badalne ke liye Stock In / Stock Out use karein, taake history sahi rahe.
- Agar naya Part Number kisi aur part ka pehle se hai, to error aata hai.
- Naam badalne par Stock In / Out history mein bhi naya naam dikhta hai (kyunke naam sirf `parts` table mein hai).

**Delete:** **Delete** button dabane par confirm poochta hai.
- Part ke saath uski **photos aur poori Stock In / Stock Out history bhi delete** ho jati hai, aur ye wapis nahi aa sakta. Is se Dashboard ke numbers bhi badal jate hain.
- Delete kiya hua Part ID (`PART-0001`) dobara kisi naye part ko nahi milta.
- Delete se pehle `inventory.db` ka backup copy kar lena achi aadat hai.

### Dashboard
Total parts, total quantity, low stock (5 ya kam), recent Stock In / Out.
Limit badalni ho to `server/routes/dashboard.js` mein `LOW_STOCK_LIMIT` aur `client/src/pages/Parts.jsx` mein `LOW` badlein.

---

## 6. Backup aur data dekhna

- **Backup:** `server/data/inventory.db` file copy kar lein (server band ho tab copy karna sab se safe hai). **Photos bhi isi file ke andar hain**, to alag se kuch copy nahi karna. Roz ya hafte mein USB / Google Drive pe rakh sakte hain.
- **Restore:** server band karein, purani file wapis `server/data/` mein rakh dein.
- **Data ko dekhna:** free tool **DB Browser for SQLite** (https://sqlitebrowser.org) se `inventory.db` khol kar tables dekh sakte hain.
- **Naya shuru karna:** server band karke `inventory.db` delete kar dein. Agli baar khali database ban jayega.

---

## 7. API endpoints

| Method | URL | Kaam |
|---|---|---|
| GET | `/api/parts?search=&category=` | Parts ki list |
| GET | `/api/parts/categories` | Saari categories |
| GET | `/api/parts/PART-0001` | Part ki poori details + photos + history |
| POST | `/api/parts/PART-0001/images` | Photo upload (body = image file) |
| GET | `/api/images/12` | Photo dikhana |
| DELETE | `/api/images/12` | Photo delete karna |
| PUT | `/api/parts/PART-0001` | Part ki details edit karna |
| DELETE | `/api/parts/PART-0001` | Part aur uski history delete karna |
| GET | `/api/stock-in` | Stock In history |
| POST | `/api/stock-in` | Naya stock in |
| GET | `/api/stock-out` | Stock Out history |
| POST | `/api/stock-out` | Part issue karna |
| GET | `/api/dashboard` | Dashboard data |
| GET | `/api/activity/calendar?month=2026-12` | Mahine ke har din ka summary |
| GET | `/api/activity?from=2026-12-05&to=2026-12-05` | Din (ya date range) ki saari transactions |
| GET | `/api/oil/types` | Saare oils aur unka stock / issued / returned |
| GET / POST | `/api/oil/stock-in` | Oil stock receive karna / history |
| GET / POST | `/api/oil/issues` | Oil issue karna / register (filters: from, to, oilId, search, open=1) |
| GET / POST | `/api/oil/returns` | Oil return add karna / history |
| GET | `/api/oil/by-crane?from=&to=` | Crane ke hisaab se net used |
| GET | `/api/oil/suggestions` | Naam, crane, category, supplier ki suggestions |
| PUT | `/api/oil/issues/1`, `/returns/1`, `/stock-in/1` | Entry edit karna (sirf badli hui fields bhejein) |
| GET | `/api/oil/log?type=issue&id=1` | Us entry mein kab kya badla (type: issue / return / stockin) |
| DELETE | `/api/oil/issues/1`, `/returns/1`, `/stock-in/1` | Galat entry delete karna |

---

## 8. Aam masail

| Masla | Hal |
|---|---|
| `npm install` mein `better-sqlite3` ka error | Node.js **LTS** version use karein (Node 20 ya 22). Bohat naya ya bohat purana version ho to ye masla aata hai. |
| Frontend pe "Failed to fetch" | Backend (Terminal 1) chal raha hai ya nahi dekhein |
| Port 5000 busy | `server/.env` mein `PORT=5001` karein aur `client/vite.config.js` ke proxy mein bhi 5001 likhein |
| `database is locked` | Ek hi waqt mein DB Browser aur server dono se data likhne se bachein |
| Photo upload nahi ho rahi | Sirf JPG / PNG / WEBP use karein. iPhone ki HEIC photo browser nahi kholta, usay pehle JPG mein badal lein. Ek part ki max 10 photos. |
| Data gayab | Check karein ke aap wahi `server` folder se chala rahe hain jahan `data/inventory.db` hai |

---

## 9. Ye sirf ek computer ke liye hai

SQLite ek computer pe app chalane ke liye perfect hai. Agar kayi log alag computers se ek saath use karenge, ya online deploy karna ho, to PostgreSQL pe jana behtar hoga. Wo baad ka step hai.

## 10. Kitna data store ho sakta hai?

**Chhota jawab:** aap ke kaam ke liye itna ke **disk ki jagah khatam hone se pehle app ki koi hadd nahi aati**. SQLite ki apni hadd lagbhag 281 TB hai, jo koi computer nahi bharta.

Maine is app ke asli tables mein nakli (test) data daal kar naapa hai:

| Data | File ka size | Har screen ki raftar |
|---|---|---|
| **Workshop jaisa:** 5,000 parts, 20,000 Stock In + 20,000 Stock Out, 5,000 oil issues, 500 photos | lagbhag **100 MB** (is mein se ~100 MB sirf photos) | sab kuch 0.1 second se kam |
| **Bahut bada:** 1,00,000 parts, 6,00,000 Stock In/Out, 1,00,000 oil issues, 30,000 oil returns, 3,000 photos | lagbhag **680 MB** (photos ~590 MB, baaki sab milakar ~90 MB) | sab 1 second se kam (Parts page ~0.5 second) |

**Andaza (rough):**
- Ek **part** ka record lagbhag 250 bytes, ek **Stock In / Out / Oil** entry lagbhag 100 bytes. Yaani **10 lakh entries bhi sirf ~100 MB** hoti hain.
- Asal jagah **photos** leti hain: ek photo lagbhag **100 – 300 KB** (upload se pehle 1200px tak chhoti ho jati hai). 1,000 photos ≈ 200 MB, 5,000 photos ≈ 1 GB.
- Roz 50 entries bhi hon to **saal mein ~18,000 entries = ~2 MB**. Yaani entries ki wajah se kabhi masla nahi hoga, sirf photos ka dhyan rakhein.

**App ki apni hadein (jo storage ki nahi, design ki hain):**
- Ek part ki **max 10 photos**, ek photo upload **max 4 MB**.
- Stock In / Stock Out ke history pages **sirf taaza 200 entries** dikhate hain. Purani entries Activity calendar se (din / mahina chun kar) milti hain.
- Oil Register, Return History aur Receive History **shuru mein sirf aaj ki date** dikhate hain. Purani date date filter se dekhein. "Saari dates" chunne par bhi ek baar mein zyada se zyada **taaza 1,000 records** aate hain.
- Parts page **saare parts ek saath** dikhata hai (pages mein nahi baantta). Hazaron parts tak bilkul theek hai. Agar kabhi parts **20,000 se zyada** ho jayein to browser mein page bhari lag sakta hai, tab usme "pages" (pagination) add kar denge.

**Dhyan rakhne wali baatein:**
- Poora data **ek hi file** (`inventory.db`) mein hai, to uska **backup lena** zaroori hai (file copy kar ke).
- Disk mein file ke size jitni jagah hamesha khali rakhein (aur backup ke liye alag).
- Index (9) database mein khud lag jate hain, jo bade data par bhi screens ko tez rakhte hain. Purane database par bhi bina data chhede lag jate hain.

## 11. Agle steps (baad mein)

- Google Sheets ka purana data **CSV import** se laana
- Login (admin / user)
- Galat Stock In / Stock Out (parts) entry ki correction (undo)
- Oil ki entries ko Activity calendar mein dikhana
- Date range / part ke hisaab se detailed reports

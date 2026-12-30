# APIForge

Web-based API client (Postman analogi), Firebase backend.

## Buyruqlar

```bash
npm run dev              # vite dev server (mode=development, .env.development)
npm run build            # tsc -b && vite build (mode=production, .env.production)
npm run build:dev        # dev muhiti uchun build
npm run lint             # oxlint
npm run emulators        # auth 9099, firestore 8080
npm run deploy:dev       # build:dev + hosting va firestore:rules -> apiforge-dev
npm run deploy:prod      # build + hosting va firestore:rules -> apiforge-prod
```

Muhitlar `.env.development` / `.env.production` orqali ajratiladi, project alias'lari
`.firebaserc` da (`dev`, `prod`; `default` = dev, ya'ni tasodifiy deploy prod'ga tushmaydi).

Build tekshiruvsiz o'zgarish qo'shilmasin — `npm run build` typecheck'ni ham bajaradi.

## Konvensiyalar

- **Kod izohlari yozilmaydi.** Tushuntirish chatda beriladi.
- Import alias: `@/*` → `src/*`
- Fayl nomlari: kebab-case (`request-panel.tsx`, `tabs-store.ts`)
- Komponentlar: named export, `PascalCase`
- Feature-first + clean architecture — pastdagi "Arxitektura" bo'limiga qarang
- Zustand store'lar: selector bilan o'qiladi (`useTabsStore((s) => s.tabs)`), butun store emas
- Tailwind: semantik tokenlar (`bg-card`, `text-muted-foreground`, `text-method-get`),
  hardcode rang yo'q. Tokenlar `src/index.css` da, `@theme inline` blokida.

## Arxitektura

Feature-first, har bir feature ichida clean architecture qatlamlari.

```
src/
  app/          ilova qobig'i — main, router, providerlar
  core/         yadro: domen primitivlari, config, utilitalar (feature'larga bog'liq emas)
  shared/       qayta ishlatiladigan "soqov" UI
  features/
    auth/         domain → application → infrastructure → presentation
    workspaces/   ish maydonlari, a'zolar
    organizations/ maydon ichidagi guruhlar va ularning to'plamlari
    collections/  API to'plamlari va endpointlar
    users/        email → uid katalogi (a'zo qo'shish uchun)
    request/      so'rov yuborish
    profile/ tabs/ environments/
```

**Bog'liqlik qoidasi — ichkariga qarab:**

```
presentation ─┐
              ├──> application ──> domain
infrastructure┘
```

- `domain/` — tiplar, entity'lar, interfeyslar. Hech qanday framework, hech qanday I/O.
- `application/` — use case'lar va sof mantiq. `domain` ga tayanadi, `infrastructure` ga **yo'q**.
- `infrastructure/` — tashqi dunyo (fetch, Firestore). `domain` dagi interfeysni amalga oshiradi.
- `presentation/` — React komponentlar va store'lar.

`core/` va `shared/` hech qachon `features/` ga bog'lanmaydi. Feature'lar bir-birining
faqat ochiq API'siga (`features/<nom>/index.ts`) yoki `domain/` iga murojaat qiladi.

**Asosiy seam — transport almashtirish.** `features/request` shunday bo'lingan:

| Fayl | Vazifa |
|---|---|
| `domain/request-gateway.ts` | `RequestGateway` interfeysi + `HttpCall` |
| `application/build-http-call.ts` | `RequestDef` + scope → `HttpCall` (sof, I/O yo'q) |
| `application/send-request.ts` | use case: build → gateway → timeout/xato xaritalash |
| `infrastructure/fetch-request-gateway.ts` | brauzer `fetch` implementatsiyasi |
| `index.ts` | kompozitsiya: `createSendRequest(fetchRequestGateway)` |

Cloud Function proxy qo'shilganda **yangi gateway yoziladi va `index.ts` da bitta qator
almashadi** — `build-http-call`, use case va butun UI tegilmaydi.

## Auth

`features/auth` xuddi `request` kabi tuzilgan: `AuthGateway` interfeysi domain'da,
`firebaseAuthGateway` infrastructure'da, `createAuthService(gateway)` esa validatsiyani
qo'shib beradi. Kompozitsiya `features/auth/composition.ts` da (index.ts da emas —
`auth-store` uni import qilgani uchun sikl hosil bo'lardi).

Validatsiya zod sxemalari `application/schemas.ts` da. Formalar react-hook-form +
`zodResolver` orqali o'sha sxemalarni ishlatadi, ya'ni qoidalar bir joyda.

Firebase xato kodlari (`auth/invalid-credential` va h.k.) gateway ichida
`AuthErrorKind` ga xaritalanadi — UI hech qachon Firebase kodini ko'rmaydi.

**Marshrut himoyasi:** `RequireAuth` komponenti `status` ga qaraydi va `anonymous`
bo'lsa `/login` ga yo'naltiradi. Router `beforeLoad` ishlatilmaydi, chunki auth holati
Firebase'dan asinxron keladi.

**5 soniyalik timeout.** `auth-store.init` obunani qo'yadi va taymer ishga tushiradi;
Firebase 5s ichida javob bermasa status `anonymous` ga o'tadi. Sababi: Firebase Auth
IndexedDB'ga tayanadi va u bloklangan muhitlarda (private rejim, ba'zi ichki brauzerlar,
headless Chrome) na xato, na javob qaytaradi — bunda ilova abadiy spinnerda qolardi.
Kechikkan javob kelsa status o'zi to'g'rilanadi.

## Rollar

Ikki daraja, bir-biridan mustaqil:

| Daraja | Qayerda | Qiymatlar |
|---|---|---|
| Ish maydoni | `workspaces/{wid}/members/{uid}.role` | `owner`, `admin`, `member` |
| Tashkilot | `workspaces/{wid}/organizations/{oid}.members[uid]` | `lead`, `member` |
| To'plam | `collections/{cid}.access['user:…' \| 'org:…']` | `viewer`, `editor`, `admin` |

`Organization.members` — **map** (`uid → rol`), massiv emas: massiv + alohida rollar
ikki manba bo'lib, bir-biridan uzilib ketardi.

**Qoidalar** (`firestore.rules`), UI emas, haqiqiy chegara:

- tashkilot yaratish/o'chirish — `owner` yoki `admin`
- tashkilotni tahrirlash va a'zolarini boshqarish — `owner`, `admin` yoki o'sha
  tashkilotning `lead`i
- tashkilot a'zolari **ish maydoni a'zosi bo'lishi shart** (`members` kalitlari
  `memberIds` ichida bo'lishi tekshiriladi), aks holda chiqarilgan odam
  tashkilot orqali qaytib kirardi
- a'zo qo'shish/chiqarish (ish maydoni) — `owner` yoki `admin`
- **rolni o'zgartirish — faqat `owner`**
- o'z rolini o'zi o'zgartira olmaydi (aks holda oxirgi admin o'zini tushirib,
  ish maydonini boshqaruvsiz qoldirardi)
- `owner` roli boshqaga berilmaydi va o'chirilmaydi
- **`memberIds` ni faqat `owner`/`admin` o'zgartiradi** — ilgari har qanday a'zo uni
  qayta yozib, owner'ni ham ro'yxatdan chiqarib yuborishi mumkin edi (keyin owner
  o'z ish maydonini ham o'qiy olmay qolardi). Boshqa maydonlar (nom, hujjat) a'zoga
  ochiq, chunki `memberIds` o'zgarmagan update ruxsat etiladi.
- a'zolar hamma narsani o'qiy oladi

**To'plam rejimi (`permissions`, `visibility`) — faqat maydon admini.** `strict` shoxida
`modeUnchanged` tekshiriladi, `legacy` shoxida esa ikkala maydon `guardedFieldsUnchanged`
ro'yxatida. Ilgari `strict` shoxi faqat `collectionRole >= 3` ga qarardi, ya'ni to'plam
admini (maydon admini bo'lmasa ham) `permissions` ni `legacy` ga qaytarib, butun
cheklovni bir yozuvda bekor qila olardi. `visibility` ham shu sababdan qo'shildi:
`legacy` da u umuman qo'riqlanmagan edi.

**`allow list` — `readers` massivi orqali.** Ilgari ro'yxat so'rovi umuman
qo'riqlanmas edi. Sabab: `list` bahosida `resource.data` **bo'sh**, shuning uchun
`resource.data.get('visibility', 'all')` doim standart qiymatni qaytaradi va
tekshiruv hech narsani to'smaydi — emulyatorda qayta sinaldi, filtr qo'yilmagan
so'rov `restricted` to'plamni ham qaytarib berdi.

Ishlaydigan yagona mexanizm — **so'rovning o'ziga majburiy filtr**. Shuning uchun
har bir to'plam hujjatida denormalizatsiya qilingan `readers` massivi turadi:
cheklanmagan to'plamda `['all']`, cheklanganda esa `user:<uid>` tokenlari (ochiq
grantlar + tashkilot a'zolari). Qoida:

```
allow list: if isMemberOf(wid)
  && (isAdminOf(wid) || resource.data.readers.hasAny(['all', 'user:' + uid]));
```

Klient (`firestore-collection-gateway.list`) avval `members/{uid}` dan rolni
o'qiydi: `owner`/`admin` bo'lsa filtrsiz so'raydi (shu yo'lda eski hujjatlarga
`readers` ni **backfill** qiladi, xuddi `accessIndex` kabi), aks holda
`where('readers', 'array-contains-any', ['all', 'user:<uid>'])`. Rolni oldindan
o'qish ataylab: filtrsiz so'rovni "sinab ko'rish" har bir oddiy a'zoga har safar
403 beradi.

**Eski ma'lumot haqida ogohlantirish:** `readers` yo'q hujjat hech kimning
filtrlangan so'roviga tushmaydi. Ular maydon admini ilovani bir marta ochganda
backfill bo'ladi; shu bo'lgunga qadar oddiy a'zo ularni ro'yxatda ko'rmaydi.
Migratsiya skripti shu sababdan yozilmagan.

`readers` ham `orgId` ham `guardedFieldsUnchanged` ro'yxatida: `legacy` shoxida
ularni har qanday a'zo qayta yozib, cheklangan to'plamni ro'yxatga chiqarib
yuborardi.

`users/{uid}` ga yozishda `email` **auth tokenidagi email bilan mos** kelishi shart.
Aks holda foydalanuvchi o'z hujjatiga begona email yozib qo'yishi mumkin edi, va
o'sha odamni taklif qilgan admin `findByEmail` orqali hujumchining `uid` ini olib,
uni ish maydoniga qo'shib yuborardi.

## Tashkilotlar — nega ish maydoni **ichida**

Tashkilot (`workspaces/{wid}/organizations/{oid}`) — odamlarning bir qismi va ular
ishlaydigan to'plamlar. Maqsad bitta: ish maydonining hamma a'zosi hamma to'plamni
ko'rmasin.

Ilgari `organizations/` aynan ish maydoni **ustida** turgan va `bf4d4eb` da olib
tashlangan, chunki u maydonning nusxasi edi: o'sha `name`, `ownerId`, `memberIds`
va o'sha `owner | admin | member` rollari. Ichkarida esa u yangi tushuncha —
na nomlar, na rollar takrorlanmaydi (`lead | member`), va u faqat to'plamlarni
qamraydi.

**Bitta to'plam — ko'pi bilan bitta tashkilot** (`ApiCollection.orgId`). Shu sababli
qoidalar org rolini **bitta `get()`** bilan oladi (`orgRole(wid, col.orgId)`);
agar to'plam bir nechta tashkilotga tegishli bo'lsa, qoida ularni aylanib chiqa
olmasdi. `access` dagi `org:<oid>` yozuvi esa o'sha tashkilotning darajasini
(`viewer|editor|admin`) saqlaydi va UI'da ko'rinadi; `lead` har doim `admin`.

Tashkilot ichida yaratilgan to'plam darhol `permissions: 'strict'` va
`visibility: 'restricted'` bilan yoziladi — aks holda maydonlar hujjatda turardi-yu,
hech qachon yozilmagani uchun hech narsani to'smasdi (ilgari aynan shunday edi).

Eski `teamId` maydoni va `team:<id>` grant kalitlari o'qishda `orgId` va `org:<id>`
ga o'giriladi, migratsiya skripti kerak emas. Jamoalar (teams) feature'i esa
umuman yo'q — undan faqat shu ikki qoldiq qolgan edi.

**Denormalizatsiya qayerda yangilanadi.** `readers` ikki narsadan yig'iladi:
to'plamning `access` kaliti va tashkilot a'zolari. Shuning uchun u
to'plam yaratilganda, `setAccess` da, `setOrg` da va **tashkilot a'zosi
o'zgarganda** qayta hisoblanadi. Oxirgisi `organizations` feature'idan
`OrgCollectionsPort` (`refreshReaders` / `detachOrg`) orqali chaqiriladi, to'plam
id'lari esa allaqachon yuklangan ro'yxatdan keladi — `where('orgId', '==', …)`
so'rovini tashkilot `lead`i baribir bajara olmasdi, chunki `list` `readers`
filtrini talab qiladi.

Tashkilot o'chirilganda uning to'plamlari **ochilmaydi**: `orgId` tozalanadi,
lekin `visibility` `restricted` bo'lib qoladi va `readers` faqat ochiq
grantlardan yig'iladi — ya'ni ular maydon adminlariga ko'rinadi. Fail-closed.

## Ma'lumot modeli

```
users/{uid}                                              email → uid katalogi
workspaces/{wid}                                         name, ownerId, memberIds[]
workspaces/{wid}/members/{uid}                           email, displayName, role
workspaces/{wid}/organizations/{oid}                     name, icon, color, members{uid: lead|member}
workspaces/{wid}/collections/{cid}                       name, baseUrl, headers, auth, variables,
                                                         orgId, access, accessIndex, readers,
                                                         visibility, permissions
workspaces/{wid}/collections/{cid}/folders/{fid}         parentId, name, order
workspaces/{wid}/collections/{cid}/endpoints/{eid}       RequestDef (folderId bilan)
```

**Papkalar daraxti tekis saqlanadi.** Har bir papkada faqat `parentId` bor, ichma-ich
hujjat yo'q — shuning uchun ixtiyoriy chuqurlik bepul chiqadi va bitta `getDocs` butun
daraxtni oladi. Daraxt `application/tree.ts` da xotirada quriladi.

`buildTree` ikki xil buzuq holatga chidamli: **sikl** (a→b→a) va **yetim** (mavjud
bo'lmagan `parentId`). Ikkalasida ham tegishli tugun ildizga chiqariladi, ya'ni
ma'lumot ko'rinmay qolmaydi va rekursiya cheksizlikka ketmaydi. Papkani o'z avlodiga
ko'chirish `moveFolder` da rad etiladi.

**Tartib — `order` maydoni.** Papkalar va endpointlar bitta ota ichida alohida
ketma-ketlikda turadi (daraxtda avval papkalar, keyin endpointlar), shuning uchun
`order` har bir tur uchun 0 dan qayta sanaladi. `application/reorder.ts` sof
funksiya: ro'yxatlar + sudralgan tugun + nishon + joylashuv
(`before` / `after` / `inside`) → **faqat o'zgargan** hujjatlar. Papkani o'z avlodiga
yoki o'ziga tashlash jimgina rad etiladi (`isDescendant`), aks holda daraxtdan
butun shox uzilib qolardi.

Yozuv `writeBatch` bilan va 400 talik bo'laklarda (Firestore chegarasi 500): tartib
yo butunlay o'zgaradi, yo umuman o'zgarmaydi. Faqat `order` va ota maydoni yoziladi —
to'liq hujjat emas, aks holda sudrab tashlash boshqa joyda tahrirlangan endpointni
eski holatiga qaytarib yuborardi. Store optimistik yangilanadi va xatoda eski
ro'yxatni tiklaydi, chunki drag-and-drop tarmoq kechikishini ko'tarmaydi.

Interfeys **HTML5 drag-and-drop**, kutubxonasiz. Qatorning yuqori/quyi cheti —
`before`/`after`, papkaning o'rta qismi — `inside`; daraxtdan tashqaridagi bo'sh
joyga tashlash to'plam ildiziga ko'chiradi.

Chap panel yig'iladi: `Panel` ning `collapsible` va `collapsedSize="40px"` i bilan,
ya'ni yopilganda ham 40px lik tasma qoladi va undagi tugma uni qaytaradi. Panel
umuman olib tashlanmaydi, chunki `react-resizable-panels` da Group bolalari faqat
Panel bo'lishi kerak — tasma shu Panel ichida yashaydi.

## To'plam konfiguratsiyasining merosi

To'plamning `baseUrl`, `headers` va `auth` sozlamalari endpointga **nusxalanmaydi** —
so'rov yuborilayotganda qo'llanadi. Shuning uchun `baseUrl` o'zgarsa, barcha endpointlar
darhol yangi manzilga qaraydi.

`InheritedConfig` tab ichida saqlanadi (`Tab.inherited`) va `sendRequest` ga
`options.inherited` bo'lib uzatiladi. `collection-page` to'plam o'zgarganda
`syncInherited` orqali ochiq tablarni yangilaydi.

`build-http-call` da qoidalar:

- **URL** — `joinUrl(baseUrl, request.url)`. Absolyut URL (`https://…`) base'ni
  butunlay e'tiborsiz qoldiradi, nisbiy yo'l esa unga ulanadi. Slashlar ikkilanmaydi.
- **Headerlar** — avval to'plamniki, keyin endpointniki. Bir xil nom bo'lsa
  endpoint g'olib.
- **Auth** — faqat `mode === 'inherit'` bo'lganda meros olinadi. `none` aynan
  "auth yo'q" degani, meros emas.

Yangi endpointlar `auth: { mode: 'inherit' }` va bo'sh `url` bilan yaratiladi.
URL maydonida base prefiks sifatida ko'rinadi, lekin tahrirlanmaydi.

Papkani o'chirish kaskadli: `descendantFolderIds` butun ostki daraxtni yig'adi,
undagi endpointlar ham o'chadi. Bu mantiq application qatlamida, gateway esa faqat
berilgan id'lar ro'yxatini o'chiradi.

`memberIds` massivi workspace hujjatining o'zida turadi, chunki `firestore.rules`
a'zolikni aynan shundan tekshiradi (`request.auth.uid in workspace.data.memberIds`).
Subkolleksiyalarga ruxsat bitta `match /{document=**}` qoidasi orqali beriladi.

**`users/` katalogi nega kerak.** Odamni ish maydoniga biriktirish uchun email'dan `uid`
topish kerak, Firebase Auth esa buni klientdan bermaydi (faqat Admin SDK). Shuning
uchun har kirishda `users/{uid}` yangilanadi va qoidalar uni har qanday tizimga
kirgan foydalanuvchiga o'qishga ruxsat beradi. Bu ataylab qilingan yon berish:
katalogda faqat email, ism va avatar bor.

`workspaces` ro'yxati `memberIds array-contains` + `createdAt desc` bo'yicha
so'raladi — bu kompozit indeks talab qiladi, u `firestore.indexes.json` da.
Emulyator indekssiz ham ishlaydi, real Firestore esa yo'q.

## Body turlari va fayllar

Qo'llab-quvvatlanadi: `none`, `json`, `raw` (json/xml/html/text tanlanadi),
`urlencoded`, `form-data` (matn va fayl maydonlari), `binary`.

**Fayllar `RequestDef` da saqlanmaydi.** Brauzerdagi `File` obyektini Firestore'ga
yozib bo'lmaydi, shuning uchun hujjatda faqat maydon nomi va `fileName` qoladi;
faylning o'zi `Tab.files` da, ya'ni sessiyada yashaydi. Sahifa yangilangach
foydalanuvchi qayta tanlaydi — UI buni ochiq aytadi (`body.fileHint`,
«qayta tanlang» belgisi).

`buildHttpCall` fayllarni to'rtinchi argument sifatida oladi (`files`), ular
`SendOptions.files` orqali `tabs-store` dan keladi. Binary fayl `BINARY_FILE_KEY`
kaliti bilan, form-data fayllari esa maydon `id` si bilan saqlanadi.

Fayl tanlanmagan `file` maydoni **jimgina tushib qoladi** — bo'sh qiymat
yuborilmaydi, chunki bu serverda ko'pincha validatsiya xatosiga aylanadi.

`form-data` da `Content-Type` ataylab o'chiriladi: boundary'ni brauzer o'zi
qo'yadi. `binary` da esa fayl turidan olinadi, agar qo'lda yozilmagan bo'lsa.

## MCP — Claude'ni ulash

Foydalanuvchi profilida token yaratadi va uni Claude Code'ga beradi; Claude shundan
keyin uning to'plamlari va endpointlarini **o'qiydi va yozadi**.

| Fayl | Vazifa |
|---|---|
| `api/mcp.ts` | Streamable HTTP MCP endpointi (JSON-RPC: initialize, tools/list, tools/call) |
| `api/mcp-token.ts` | Ulanish tokenini beradi (ID token bilan himoyalangan) |
| `api/_mcp-auth.ts` | Tokenni shifrlash/ochish va refresh → ID token almashuvi |
| `api/_firestore.ts` | Firestore REST klienti va tipli qiymat konvertori |
| `api/_mcp-tools.ts` | Tool ta'riflari va ularning bajarilishi |

**Admin SDK ataylab ishlatilmaydi.** Funksiya Firestore'ga **REST orqali, aynan
o'sha foydalanuvchining ID tokeni bilan** murojaat qiladi — ya'ni `firestore.rules`
o'zgarishsiz kuchda qoladi. Admin SDK qo'yilganda funksiya qoidalarni butunlay
chetlab o'tardi va a'zolik tekshiruvini noldan qayta yozishga to'g'ri kelardi;
bitta e'tiborsizlik butun ma'lumotni ochib qo'yardi. Shunga qaramay har bir tool
`assertMember` bilan ish maydoni a'zoligini ham tekshiradi — qoidalar ishlamay
qolsa ikkinchi to'siq bo'lsin uchun.

**Sessiya qanday uzaytiriladi.** ID token bir soatda tugaydi, MCP ulanishi esa
undan uzoq yashaydi. Shuning uchun ulanish tokeni ichida foydalanuvchining
**refresh tokeni** turadi (AES-256-GCM, `APIFORGE_MCP_SECRET` kaliti bilan), server
uni `securetoken.googleapis.com` orqali ID tokenga almashtirib, 2 daqiqa zaxira
bilan keshlaydi. Token stateless — hech qanday yangi kolleksiya yoki jadval
kerak emas.

**Bekor qilish — zaif joy:** token faqat foydalanuvchi barcha qurilmalardan
chiqqanida (refresh token almashganida) kuchini yo'qotadi. UI shuni ochiq aytadi.

**O'chirish tool'i yo'q.** `create_*` va `update_*` bor, `delete_*` yo'q — agent
noto'g'ri qadam tashlasa ma'lumot yo'qolmasin uchun.

Vercel'da ikkita env kerak: `APIFORGE_MCP_SECRET` (ixtiyoriy uzun satr) va
`APIFORGE_FIREBASE_API_KEY` (o'sha project'ning web API kaliti). Dev server'da
`vite.config.ts` dagi `apiforge-dev-api` plagini `api/*.ts` ni o'zi mount qiladi
va ikkala qiymatni lokal standart bilan to'ldiradi, ya'ni deploy qilmasdan
sinash mumkin.

## Konfiguratsiya qayerda turadi

Firebase web konfiguratsiyasi `core/config/firebase-config.ts` da, `.env` faqat
ustidan yozadi. Sabab: Vercel repodagi `.env.*` fayllarini build'ga bermaydi,
faqat dashboard'dagi o'zgaruvchilarni beradi — bo'sh `apiKey` esa
`auth/invalid-api-key` bilan butun ilovani ishga tushirmay qo'yadi.

Bu qiymatlar maxfiy emas: ular baribir klient bundle'iga tushadi, himoya esa
`firestore.rules` va Auth orqali. Shu sababli ularni kodda saqlash xavf emas,
lekin deploy'ni bitta tashqi sozlamaga bog'liqlikdan xalos qiladi.

Xuddi shunday, `VITE_PROXY_PATH` berilmasa production build `/api/proxy` ni
ishlatadi.

## Proxy

Ikki implementatsiya, bitta shartnoma (`?target=…`, xato `x-apiforge-proxy-error`
va `x-apiforge-error-code` bilan):

| Muhit | Yo'l | Qayerda |
|---|---|---|
| dev server | `/__apiforge_proxy` | `vite.config.ts` plagini |
| Vercel | `/api/proxy` | `api/proxy.ts` serverless funksiya |

Tanlovni `VITE_PROXY_PATH` qiladi; bo'sh bo'lsa to'g'ridan-to'g'ri `fetch`.

**Lokal manzillar proxy'dan chetlab o'tadi.** Deploy qilingan ilovada target
`localhost`, `*.localhost`, `*.internal` yoki private IP bo'lsa (`core/domain/host.ts`
dagi `isLocalHost`), so'rov proxy'siz, to'g'ridan-to'g'ri brauzerdan yuboriladi.
Sababi oddiy: Vercel'dagi funksiya foydalanuvchining mashinasidagi `localhost` ga
baribir yeta olmaydi — u faqat o'z konteyneridagi loopback'ni ko'rardi, shuning
uchun guard uni bloklaydi. Brauzer esa aynan o'sha mashinada. Bunda shart faqat
bitta: lokal server CORS sarlavhalarini qaytarsin — bo'lmasa `error.*.local`
xatosi shuni aytadi. Dev server'da bu chetlab o'tish yo'q, chunki vite plagini
lokal manzilga o'zi yetib boradi va CORS umuman kerak bo'lmaydi.

**Vercel proxy'sida SSRF himoyasi shart**, chunki u ochiq internetda turadi.
`api/_guard.ts` sof funksiya — shuning uchun sinaladi. Ikki qatlam: URL tekshiruvi
(protokol, `localhost`, private IP literal) va DNS'dan keyin **yechilgan IP**
tekshiruvi — ommaviy domen private manzilga ishora qilishi mumkin. DNS xato bersa
manzil **rad etiladi** (fail-closed). Redirect'lar qo'lda kuzatiladi va har bir hop
qayta tekshiriladi; aks holda ochiq redirect butun himoyani bir qadamda chetlab
o'tardi. Method 303/POST-redirect'da GET'ga tushganda body va `content-type`
tashlab yuboriladi — aks holda `fetch` "GET cannot have body" deb yiqilardi.

**Javob hech qachon brauzerda render qilinmaydi.** Target'ning `content-type` i
`x-apiforge-content-type` ga ko'chiriladi, o'rniga `application/octet-stream` +
`nosniff` + `content-security-policy: sandbox` qo'yiladi. Sababi: `/api/proxy?target=…`
ga to'g'ridan-to'g'ri o'tish mumkin, va target HTML qaytarsa u **apiforge.uz origin'ida**
ishga tushardi — ya'ni Firebase tokeni va localStorage hujumchi qo'lida bo'lardi.
Klient haqiqiy turni `x-apiforge-content-type` dan tiklaydi.

Javob paneli esa HTML javobni **Ko'rinishi** (Preview) tabida ko'rsatadi —
`<iframe sandbox="allow-scripts" srcDoc={body}>`. Bu yuqoridagi qoidaga zid emas:
`allow-same-origin` berilmagani uchun iframe **opaque origin** oladi, ya'ni
ichidagi skript bizning `localStorage`, cookie va DOM'imizga yeta olmaydi;
`allow-top-navigation` va `allow-forms` ham yo'q. Xavfli kombinatsiya
`allow-scripts` + `allow-same-origin` — aynan shu berilmaydi. Skriptga umuman
ruxsat berilishining sababi: PHP `dd()`/`dump()` natijasi (Symfony var-dumper)
ochib-yopish uchun inline JS ishlatadi, usiz dump o'qib bo'lmaydigan devor
bo'lib qoladi. HTML javobda Preview birinchi bo'lib ochiladi, chunki bunday
javobning xom matni odatda foydasiz.

Shu sababdan `set-cookie`, `strict-transport-security`, `clear-site-data` va
`content-security-policy` ham uzatilmaydi: ular target'niki bo'lsa ham **bizning
domenimizga** ta'sir qilardi.

**Proxy anonim emas.** Klient `x-apiforge-token` da Firebase ID tokenini yuboradi,
`api/_auth.ts` esa uni Google'ning JWKS'i orqali tekshiradi (RS256, `aud` = project id,
`iss`, `exp`). Tokensiz so'rov 401 va `x-apiforge-error-code: UNAUTHORIZED` oladi.
Sababi: aks holda apiforge.uz istalgan odam uchun ochiq relay bo'lardi. Token faqat
proxy yo'liga yuboriladi — to'g'ridan-to'g'ri `fetch` da hech qachon, aks holda u
begona serverga sizib ketardi. Dev server plagini token talab qilmaydi (u localhost).
Ruxsat etilgan project id'lar `APIFORGE_PROJECT_IDS` env'ida, standarti
`apiforge-prod,apiforge-dev`.


Dev server'da so'rov `vite.config.ts` dagi `apiforge-dev-proxy` plagini orqali o'tadi
(`/__apiforge_proxy?target=…`), shuning uchun CORS to'sqinlik qilmaydi. Yo'nalishni
`resolveTarget` tanlaydi.

Bayroq — `__DEV_PROXY__`, uni plagin `command === 'serve'` bo'lgandagina `true` qilib
`define` qiladi. `import.meta.env.DEV` **ishlatilmaydi**: u `vite build --mode development`
da ham `true` bo'lib qoladi va deploy qilingan ilova mavjud bo'lmagan proxy yo'liga
murojaat qilardi. Ya'ni proxy har qanday build'da o'chiq, faqat dev server'da yoqiq.

Proxy xatolari `x-apiforge-proxy-error` header'i bilan belgilanadi va `HttpRequestFailure`
ga aylantiriladi — ular target'ning javobi emas, shuning uchun response sifatida ko'rsatilmaydi.

## Javobdan o'zgaruvchiga olish (capture)

Postman'ning test skriptlari o'rnini bosadi. `RequestDef.captures` — qoidalar
ro'yxati: javob body'sining JSON yo'li yoki header nomi → to'plam o'zgaruvchisi.

`application/apply-captures.ts` sof funksiya: qoidalar + javob → olingan
qiymatlar va **sabablari bilan** o'tkazib yuborilganlar. Jimgina muvaffaqiyatsizlik
yo'q — javob JSON bo'lmasa yoki yo'l topilmasa, javob panelida ko'rinadi.

Oqim: `tabs-store.send` javobdan qiymatlarni ajratadi va tabga yozadi →
`collection-page` ularni `captureVariables` orqali to'plam o'zgaruvchilariga
saqlaydi → `clearCaptures` bilan tozalaydi. Shu sababli tabs feature'i
collections'ga bog'lanmaydi, aksincha collections tabs'dan o'qiydi.

Yo'l sintaksisi: `access_token`, `data.tokens.0.access`, `data.tokens[1].access`,
`$.` prefiksi ham qabul qilinadi.

## Javobdan keyingi skript

Capture deklarativ va shartsiz — shart, hisob-kitob yoki formatlash kerak bo'lganda
`RequestDef.script` ishlatiladi: javob kelgandan keyin ishlaydigan JS.

| Fayl | Vazifa |
|---|---|
| `domain/script.ts` | `ScriptRunner` porti, `ScriptInput` / `ScriptOutcome` |
| `application/run-script.ts` | use case: kod bo'sh bo'lsa umuman ishga tushmaydi |
| `infrastructure/script-worker.ts` | sandbox — skript aynan shu yerda bajariladi |
| `infrastructure/worker-script-runner.ts` | Worker'ni yaratadi, timeout'da terminate qiladi |

**Sandbox — Web Worker, har safar yangisi.** Sababi ikkita. Birinchisi, worker'da DOM
yo'q: `document`, `localStorage`, `window` umuman ko'rinmaydi. Ikkinchisi, worker'ni
**to'xtatib bo'ladi** — cheksiz sikl yozilsa 2 soniyadan keyin `terminate()` qiladi,
asosiy oqim esa muzlab qolmaydi (shuning uchun `eval` yoki `iframe` emas).

Worker ishga tushishi bilan `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`,
`importScripts`, `indexedDB`, `caches`, `Worker`, `BroadcastChannel` **o'chiriladi**.
Oddiy `scope[name] = undefined` yetmaydi: `indexedDB` kabilar prototipda getter
bo'lgani uchun strict rejimda tayinlash xato beradi — shuning uchun `strip()` prototip
zanjirini yurib `Reflect.deleteProperty` qiladi. Nega muhim: Firebase auth tokeni
IndexedDB'da yotadi, skriptlar esa import qilingan kolleksiya bilan **birovdan**
kelishi mumkin — o'qish ham, jo'natish ham yopiladi.

Skript ko'radigan yuza ataylab kichik: `af.response` (status, ok, body, `json()`,
`header()`, durationMs), `af.request`, `af.vars.get/set` va `console`. Kod
`AsyncFunction` bilan chaqiriladi, ya'ni `await` ishlaydi.

Natija — `ScriptOutcome`: yozilgan o'zgaruvchilar, loglar, xato va `timedOut`.
Xato bo'lganda **undan oldin yozilganlar saqlanib qoladi** (Postman ham shunday),
xato esa javob panelida ko'rinadi — jimgina yo'qolish yo'q.

`tabs-store.send` skript o'zgaruvchilarini capture natijasining **ustiga** qo'shadi,
shuning uchun ikkalasi ham bitta yo'ldan (`captureVariables`) to'plam o'zgaruvchilariga
yoziladi va nomlar to'qnashsa skriptniki g'olib bo'ladi.

Postman import'i skriptlarni hamon ogohlantirish bilan tashlab yuboradi: ular `pm.*`
API'siga yozilgan, bizniki esa `af.*` — jimgina ko'chirish ishlamaydigan kod hosil
qilardi.

## Ochilish bo'limi va avtomatik saqlash

Endpoint ochilganda so'rov paneli metodga qarab bo'lim tanlaydi: tanasi bo'lishi
mumkin bo'lgan metodlarda **Body**, GET va HEAD da **Params**. Qoida bitta joyda —
`core/domain/http.ts` dagi `carriesBody`, uni `build-http-call` ham ishlatadi, ya'ni
"GET da body yo'q" mantig'i ikki nusxada yurmaydi. Almashish faqat **boshqa tab
ochilganda** bo'ladi (render paytida `tab.id` solishtiriladi, effekt emas —
ortiqcha chizish yo'q); metod qo'lda o'zgartirilganda bo'lim joyida qoladi, aks
holda yozib turgan odamni panel tashlab ketardi.

Endpoint tahrirlanganda 800ms tinchlikdan keyin o'zi saqlanadi. Qo'lda "Saqlash"
tugmasi yo'q, o'rniga holat ko'rsatiladi: Saqlanmagan → Saqlanmoqda → Saqlandi.

**`Tab.revision` nima uchun kerak.** Saqlash tugagach `dirty` ni tozalash uchun
"o'shandan beri yana yozildimi?" degan savolga javob kerak. Buni `updatedAt`
bilan solishtirish **noto'g'ri**: u `Date.now()` dan olinadi, ikki tez tahrir
bir xil millisekundga tushadi va eski saqlash yangi o'zgarishni "saqlangan"
deb belgilab yuboradi — matn jimgina yo'qoladi. Shuning uchun har `patchRequest`
da monoton `revision` oshiriladi va `markSaved(tabId, revision)` faqat raqam
mos kelgandagina tozalaydi.

`autoSave` umumiy `pending` bayrog'iga tegmaydi — aks holda fon saqlashi
boshqa tugmalarni "yuklanmoqda" holatiga tushirardi va `run()` ichidagi
`pending` tekshiruvi saqlashni bloklardi.

`beforeunload` saqlanmagan tab bo'lsa sahifani yopishdan ogohlantiradi.

Collection bosh sahifasi bundan mustasno — u ochiq tahrir rejimiga
(Saqlash/Bekor) ega, ya'ni foydalanuvchi ataylab kiradi va chiqadi.

**To'plam sozlamalari — modal emas, alohida sahifa:**
`/workspace/$workspaceId/collection/$collectionId/settings`. Fayl nomidagi pastki
chiziq (`$collectionId_.settings.tsx`) TanStack'ga "ichma-ich qilma" deydi — aks
holda sahifa collection sahifasining ichiga `Outlet` bo'lib tushardi. Sabab:
sozlamalarda to'rtta blok bor (asosiy, auth, o'zgaruvchilar, headerlar) va ular
modal ichida 70vh ga siqilib, o'zgaruvchilar jadvali ikki qatorga qisilardi.
Sahifada har blok karta, maydonlar keng, Saqlash/Bekor esa pastda yopishib turadi.
Saqlangach `navigate` to'plam sahifasiga qaytaradi.

`KeyValueEditor` endi **doim bitta bo'sh qator** ko'rsatadi (ilgari oxirgi qator
to'lgandagina qo'shilardi — ya'ni saqlangan ro'yxatga yangi qator qo'shish uchun
avval borini tahrirlash kerak edi). Bo'sh qatorning `id` si `useRef` da turadi va
faqat u ro'yxatga qo'shilganda yangilanadi, aks holda har render'da yangi `id`
chiqib, yozayotgan input fokusdan ketardi.

## Tillar

`core/i18n` — uch til: `uz` (asos), `ru`, `en`. Kutubxona ishlatilmagan:
lug'atlar oddiy obyekt, `translate` sof funksiya, React qatlami esa kichik
provider. Tanlov `localStorage` da, boshlang'ich qiymat `navigator.languages`
dan aniqlanadi.

**To'liqlikni kompilyator tekshiradi:** `ru` va `en` `typeof uz` deb
tiplangan, ya'ni yetishmagan yoki xato yozilgan kalit runtime'da emas,
build'da yiqiladi.

React'dan tashqarida hosil bo'ladigan xabarlar (Firebase auth kodlari,
Firestore xatolari, zod sxemalari, tarmoq xatolari) **kalit** saqlaydi va
ko'rsatilayotgan joyda tarjima qilinadi. `RequestError` va `DataErrorDetail`
da `params` bor — host, email yoki davomiylik istalgan tilda o'rniga qo'yiladi.

Noma'lum kalit o'zini qaytaradi, shuning uchun oddiy jumla ham `t()` dan
o'tkazilsa buzilmaydi.

## Hujjatlar

Uch daraja, hammasi markdown:

| Qayerda | Maydon | Ko'rinishi |
|---|---|---|
| To'plam | `ApiCollection.docs` | Collection bosh sahifasi — to'plam ochilganda birinchi shu chiqadi |
| Endpoint | `RequestDef.docs` | **Docs** tugmasi — alohida to'liq sahifa |
| Status kod | `RequestDef.responseDocs[]` | **Javoblar** tugmasi — Docs yonida, alohida to'liq sahifa |

`responseDocs` da `status` **matn**, chunki `4xx` kabi guruhlar ham yoziladi.

Misol tanasi **xom JSON** sifatida saqlanadi va CodeMirror JSON muharririda
tahrirlanadi — sintaksis bo'yash, tartiblash tugmasi va buzuq JSON haqida
ogohlantirish bilan (ogohlantirish saqlashga to'sqinlik qilmaydi, chunki javob
har doim ham to'g'ri JSON bo'lavermaydi).

Eski yozuvlar markdown ``` bloklari ichida edi; `stripFence` ularni o'qishda
ochib beradi, ya'ni migratsiya kerak emas.

Misollar **Javoblar** sahifasida (`endpoint-responses.tsx`), endpoint sarlavhasidagi
tugma ostida. Ilgari ular javob panelining tepasidagi tor chiziqda edi: har bir
misolni ochib-yopib ko'rish kerak edi, javobning o'ziga esa joy qolmasdi.
Sahifada har bir misol — karta: status, sarlavha va JSON tanasi **bevosita
tahrirlanadi**, edit rejimi yo'q (saqlash avtomatik). Javob kelgan bo'lsa
«Javobni saqlash» tugmasi uni o'sha status kodli misolga aylantiradi, mos
keladigan karta esa ramka bilan ajratiladi.

Endpoint hujjati esa **Docs** tugmasi ostida alohida to'liq sahifada: nomi, metodi,
hal qilingan manzili, markdown matn va pastda barcha javob misollari birga.

Markdown `react-markdown` bilan render qilinadi — u React element yasaydi,
`dangerouslySetInnerHTML` ishlatmaydi, ya'ni foydalanuvchi yozgan matn XSS
manbasi bo'lolmaydi. Sanitizatsiya kutubxonasi shu sababli kerak emas.

Postman import'da `item.description` → endpoint docs, `response[]` misollari →
`responseDocs` (body ```json blokka o'raladi). Bular ilgari tashlab
yuborilardi.

MCP ham shu misollarni yozadi: `create_endpoint` va `update_endpoint` dagi
`responseDocs` maydoni `{status, title, body}` ro'yxatini oladi va mavjud
ro'yxatni **butunlay almashtiradi** (`id` serverda beriladi). Ya'ni agent avval
`get_endpoint` bilan borini o'qib, keyin to'liq ro'yxatni yuborishi kerak;
maydon berilmasa ro'yxat tegilmaydi, `[]` esa uni tozalaydi.

## Endpoint va papka havolasi

Endpoint ham, papka ham havola bilan ulashiladi:
`/workspace/{wid}/collection/{cid}?endpoint={eid}` va `…?folder={fid}`. Havola
**ochiq emas** — uni ochgan odam tizimga kirgan va ish maydoni a'zosi bo'lishi
shart. Shu sababli `firestore.rules` tegilmagan va hech narsa tashqariga chiqmaydi.

Papkada ochiladigan sahifa yo'q, shuning uchun papka havolasi butun zanjirni
yozadi va papkani 2.5 soniya ramka bilan ajratadi — aks holda havola bosilganda
ko'zga ko'rinadigan hech narsa o'zgarmasdi.

Link qo'llanilgach **URL dan o'chiriladi** (`search: {}`, `replace: true`): aks holda
foydalanuvchi boshqa endpointga o'tgandan keyin ham manzil qatorida eski `endpoint`
turardi va undan nusxa olgan odam noto'g'ri havolani ulashardi. Nusxalash uchun
alohida tugma bor — endpoint sarlavhasida va qator menyusida; `endpointLink` sof
funksiya, qismlar `encodeURIComponent` dan o'tadi.

Havola ochilganda endpointning barcha ota papkalari yoziladi (`ancestorFolderIds`),
aks holda tab ochilsa ham daraxtda yopiq papka ichida ko'rinmay qolardi.

**Kirmagan odam uchun `?next=`.** `RequireAuth` `/login` ga yo'naltirganda joriy
manzilni `next` da olib ketadi, `LoginPage` esa kirgandan keyin o'sha yerga qaytaradi —
bo'lmasa ulashilgan havola aynan o'zi kerak bo'lgan odamda, kirish sahifasida uzilib
qolardi. `features/auth/application/next-path.ts` dagi `safeNextPath` faqat bitta `/`
bilan boshlanadigan ichki yo'lni o'tkazadi: `//evil.com` va `/\evil.com` protokolga
nisbiy manzil bo'lib ochiq redirect hosil qilardi, `/login` va `/register` esa siklga
olib kelardi.

## Postman import

`features/import` — Postman Collection v2.x JSON'ini o'qiydi.
`application/parse-postman.ts` sof funksiya: JSON matnini `ImportPlan` ga aylantiradi,
hech narsani saqlamaydi. `application/import-service.ts` esa rejani `ImportSink`
porti orqali yozadi; portni `composition.ts` da collections gateway'i qondiradi.

Format juda mos tushadi: Postman'ning ichma-ich `item` daraxti bizning
`parentId` papkalarimizga, `{{variable}}` sintaksisi esa `interpolate.ts` ga
**aynan** to'g'ri keladi. Collection darajasidagi auth/header/variable — bizning
`InheritedConfig` merosimizga.

Mos kelmaydigan joylar ogohlantirish sifatida qaytariladi, jimgina tashlab
ketilmaydi: pre-request/test skriptlari (bizda JS ijro etuvchi yo'q), OAuth2/AWS/
NTLM/Digest auth, fayl body'lari va form-data ichidagi fayl maydonlari. GraphQL
body JSON'ga o'giriladi (bu ham ogohlantiriladi).

Parser buzuq ma'lumotda yiqilmaydi: notanish metod GET ga, notanish auth `none` ga
tushadi, `info` yo'q fayl esa aniq xato bilan rad etiladi.

## Postman eksporti

Teskari yo'nalish `application/build-postman.ts` da, o'sha feature ichida — Postman
formatini biladigan kod bitta joyda tursin uchun. Sof funksiya: tekis papka va
endpoint ro'yxati → v2.1 kolleksiya obyekti. Nimani eksport qilishni
`collections/application/export-scope.ts` tanlaydi: `folderScope` butun ostki
daraxtni oladi va bevosita bolalarni ildizga ko'taradi, `endpointScope` esa bitta
so'rovni. Ikkalasida ham hosil bo'lgan kolleksiya o'sha papka yoki endpoint nomi
bilan ataladi.

**Meros eksportda yoyiladi.** APIForge'da `baseUrl`, headerlar va auth to'plam
darajasida turadi va so'rov yuborilayotganda qo'llanadi; Postman'da bunday meros
yo'q. Shuning uchun to'plam headerlari har bir so'rovga **ko'chiriladi** (nom
to'qnashsa endpoint g'olib — `build-http-call` dagi qoidaning o'zi), `baseUrl` esa
`{{baseUrl}}` o'zgaruvchisiga aylanadi va nisbiy manzillarga prefiks bo'ladi.
Absolyut manzil tegilmaydi. Aks holda bitta papkani eksport qilgan odam Postman'da
ishlamaydigan so'rovlar to'plamini olardi.

`responseDocs` → `response[]`. `status` matn bo'lgani uchun `code` ni to'g'ridan
`parseInt` qilib bo'lmaydi: `4xx` dan `4` chiqardi. Shuning uchun faqat uch xonali
raqam o'zi olinadi, `Nxx` guruhi `N*100` ga aylanadi, qolgani `200`; asl matn
`status` da saqlanib qoladi.

Eksport qilinmaydigan narsalar: `captures` va `script` (ular `af.*` da, Postman
esa `pm.*` kutadi) hamda `binary` body (fayl baribir saqlanmaydi).

## Xatolarni tasniflash

`RequestError` da `kind`, `title`, `message` va ixtiyoriy `hint` bor. Foydalanuvchi
hech qachon xom tizim xatosini ko'rmaydi (`getaddrinfo ENOTFOUND …` kabi).

Proxy tarmoq xatosi yuz berganda kodni `x-apiforge-error-code` header'ida qaytaradi
(`ENOTFOUND`, `ECONNREFUSED`, `CERT_HAS_EXPIRED` va h.k.).
`application/describe-error.ts` uni o'qiladigan xabarga aylantiradi. Bu sof funksiya —
tarmoqqa ham, React'ga ham bog'liq emas.

Notanish kod uchraganda funksiya yiqilmaydi: `network` turiga tushadi va baribir
host nomi bilan ma'noli xabar beradi. Proxy ishlatilmayotgan bo'lsa (production build),
brauzerning `Failed to fetch` xatosi `cors` deb tasniflanadi — sababi deyarli har doim
shu.

`features/request/application/interpolate.ts` — `{{variable}}` almashtirish. URL, header,
param, body — hammasida ishlatiladi, `build-http-call` ichida chaqiriladi.

**Almashtirish rekursiv.** O'zgaruvchi qiymatining ichidagi `{{...}}` ham ochiladi
(`base_url = https://{{domain}}/api`). Ilgari bitta o'tishda ishlangani uchun qiymat
ichidagi havola xom holida qolib, `{{domain}}` host bo'lib proxy'ga ketardi va u
"manzil bloklandi" deb rad etardi. Sikl (`a → {{b}} → {{a}}`) `resolving` to'plami
bilan to'xtatiladi: shu shoxda takrorlangan nom xom matn bo'lib qoladi, rekursiya
cheksizlikka ketmaydi. `findUnresolved` ham xuddi shunday chuqur yuradi — qiymat
ichidagi topilmagan nom ham, sikl ham "hal qilinmagan" deb qaytariladi.

Hozircha `scope` faqat to'plam o'zgaruvchilaridan yig'iladi (`send-request` ni
`options.inherited.variables` bilan). Environment feature'i qo'shilganda ustiga
`options.scope` qo'shiladi.

## Identifikatsiya (ikonka va rang)

Ish maydoni, tashkilot va to'plamda `icon` (kalit, masalan `server`) va `color`
(`orange|blue|violet|emerald|rose|amber|cyan|slate`) maydonlari bor. Eski hujjatlarda
ular yo'q — `readAppearance` standart qiymat beradi (maydon layers/orange, tashkilot
users/violet, to'plam folder/blue), migratsiya kerak emas.

Ranglar `index.css` da `--entity-*` tokenlari; `shared/ui/entity-tone.ts` ularni
Tailwind sinflariga (to'liq literal, shuning uchun purge buzilmaydi) xaritalaydi.
`EntityTile` — rangli plitka, `IconColorPicker` — tanlash, `EntityFormDialog` —
uchala turdagi yaratish/tahrirlash oynasi. Ikonka kaliti `shared/ui/entity-icons.ts`
dagi reestrda; noma'lum kalit `folder` ga tushadi.

Ish maydoni sahifasi `workspace.$workspaceId._tabs.*` marshrutlari (pathless layout):
Umumiy / To'plamlar / Tashkilotlar / A'zolar / Hujjatlar tablari alohida URL.

Ish maydoni sozlamalari alohida sahifada (`workspace.$workspaceId.settings.tsx`). O'chirish faqat u yerda, egaga, nomni yozib tasdiqlagandan keyin: gateway avval a'zolar, muhitlar, tashkilotlar, so'ng har bir to'plamning endpoint va papkalarini, keyin to'plamlarni va oxirida maydon hujjatini o'chiradi. Ega a'zo hujjatini o'chirishga `firestore.rules` ruxsat beradi.

Avatar rangi hujjatda saqlanmaydi: `localStorage` da (qurilma bo'yicha), boshqalar uchun
id'dan hisoblanadi.

## Keyingi qadamlar

1. **Firebase konsolida Authentication'ni yoqish** — `apiforge-dev` da xizmat hali
   provisioning qilinmagan (`CONFIGURATION_NOT_FOUND`). Email/parol usuli yoqilmaguncha
   login va register real project'da ishlamaydi; emulyatorda ishlaydi.
2. Firestore persistence: collection'lar, environment'lar, history
3. Cloud Function proxy (SSRF himoyasi bilan) — README'dagi cheklovlarga qarang
4. Environment tanlash UI + `{{var}}` autocomplete
5. Auth muharriri UI (so'rov auth'i), form-data body
6. cURL import/export

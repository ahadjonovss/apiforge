# apiforge-dev → apiforge-prod ko'chirish

Live sayt (www.apiforge.uz) shu paytgacha `apiforge-dev` ga ulangan edi. Bu qadamlar
foydalanuvchilarni (`uid` va parollari bilan) va butun Firestore'ni prod'ga ko'chiradi.
`uid` saqlanishi shart: `memberIds`, `ownerId` va `members/{uid}` aynan unga bog'langan.

Hammasi ikkala loyihaga huquqi bor akkaunt bilan, **service account kalitisiz**:

```bash
npx firebase login:add                          # loyiha egasi akkaunti
npx firebase login:use <email>
gcloud auth login <email> --no-activate         # boshqa gcloud sozlamalariga tegmaydi
```

Barcha buyruqlar shu papkada (`scripts/migrate-to-prod`).

## 1. Qoidalar

Prod'ga repodagi `firestore.rules` emas, **dev'da hozir ishlayotgan** qoidalar qo'yiladi —
live sayt aynan ular bilan ishlaydi. Ular Rules API orqali o'qiladi (`live/firestore.rules`)
va yangi ruleset sifatida `cloud.firestore` release'iga bog'lanadi. `firebase deploy`
bu akkauntda Service Usage API ruxsatida to'xtaydi, shuning uchun REST ishlatiladi.

Indeks (`workspaces`: `memberIds` + `createdAt desc`) prod'da allaqachon bor.

## 2. Foydalanuvchilar

```bash
npx firebase auth:export auth-export.json --format=json -P apiforge-dev
```

Dev'ning scrypt parametrlari Identity Toolkit `admin/v2/projects/apiforge-dev/config`
dan (`signIn.hashConfig`) `hash-config.json` ga olinadi, keyin:

```bash
npx firebase auth:import auth-export.json -P apiforge-prod --hash-algo=SCRYPT \
  --hash-key=<signerKey> --salt-separator=<saltSeparator> --rounds=<rounds> --mem-cost=<memoryCost>
```

Hamma eski paroli bilan kiradi. Prod eksportida xeshlar ko'rinmaydi — bu normal,
`accounts:lookup` da `passwordHash` bor.

## 3. Firestore

```bash
node copy-firestore.mjs --account=<email>                    # dry run
node copy-firestore.mjs --write --force --account=<email>    # yozish
```

Skript Firestore REST bilan ishlaydi: qiymatlar (Timestamp, reference va h.k.) o'zgarishsiz
ko'chadi, `referenceValue` prod yo'liga almashtiriladi. Qayta ishga tushirish xavfsiz —
bir xil hujjatlar qayta yoziladi. Dev'da o'chirilgan hujjat prod'dan o'chmaydi.

## 4. O'tish

1. Deploy'dan oldin 2- va 3-qadamni bir marta qayta ishga tushiring (o'rtada dev'ga
   yozilganlar uchun).
2. Vercel → Environment Variables (Production):
   - `VITE_FIREBASE_*` — o'chiring, endi o'qilmaydi.
   - `APIFORGE_FIREBASE_API_KEY` — prod web API kaliti (`AIzaSyBtacav…`).
3. `firebase-config.ts` o'zgarishini `main` ga qo'shib, deploy qiling.
4. Prod Authentication → Settings → Authorized domains: `www.apiforge.uz` ni qo'shing.

## 5. Keyin

- Hamma bir marta qayta kiradi, parol o'sha.
- Eski MCP tokenlari ishlamaydi — profilda yangisini yaratish kerak.
- `auth-export.json` va `hash-config.json` ni o'chiring: ularda parol xeshlari va kalit bor.

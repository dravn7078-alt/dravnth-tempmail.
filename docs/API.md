# Dravnth Temp Mail API

Base URL: `https://dravnth.my.id` (di-host di Netlify)

Cleanup inbox kedaluwarsa berjalan otomatis tiap 15 menit lewat Netlify Scheduled Function (`netlify/functions/cleanup.mts`).

## Autentikasi
- Bot WhatsApp: header `Authorization: Bearer <TEMPMAIL_API_KEY>` (hanya di server bot).
- Akses inbox oleh pemilik: header `Authorization: Bearer <token inbox>` yang didapat saat membuat akun.

## POST /api/accounts
Buat email random (body kosong `{}`) atau custom (`{"username":"fandra"}`). Tidak perlu API key, dibatasi 20 per jam per IP.

Response 201:
```json
{ "id": "uuid", "address": "fandra@dravnth.my.id", "token": "...", "createdAt": "...", "expiresAt": "..." }
```
Error: `400` username tidak valid, `409` username sudah dipakai, `429` rate limit.

## POST /api/accounts/bulk
Bot dengan header Bearer API key: `count` 1 sampai 50.
Tanpa API key (website): `count` 1 sampai 5, dibatasi 3 kali per jam per IP.
Response 201:
```json
{ "requested": 3, "succeeded": 2, "failed": 1, "results": [
  { "status": "created", "id": "...", "address": "...", "token": "...", "createdAt": "...", "expiresAt": "..." },
  { "status": "failed", "error": "Database error" }
]}
```

## GET /api/accounts
Header Bearer API key. Mengembalikan daftar inbox aktif.

## GET /api/accounts/:id/inbox
Header Bearer token inbox atau API key. Response berisi `address`, `expiresAt`, dan `emails` (id, sender, subject, receivedAt).

## GET /api/emails/:id
Header Bearer token inbox atau API key. Response: `id, sender, recipient, subject, receivedAt, html` (sudah disanitasi), `text`.

## DELETE /api/emails/:id
## DELETE /api/accounts/:id
Header Bearer token inbox atau API key.

Semua ID inbox yang salah atau token yang salah dijawab `404` dengan pesan yang sama.


## URL inbox berbagi (tanpa token)
Setiap inbox aktif dapat dibuka dengan URL `https://dravnth.my.id/{alamat-email}`. Contoh: `https://dravnth.my.id/demo@dravnth.my.id`. Karena URL ini tidak meminta token, siapa pun yang mengetahui alamat dapat melihat pesan masuk. Jangan gunakan alamat ini untuk OTP atau informasi sensitif.

## Hapus semua inbox milik browser
Website menyimpan identitas browser acak dan mengirimkannya melalui header `x-dravnth-owner`. Endpoint `DELETE /api/accounts/owned` menghapus inbox yang dibuat dari browser tersebut. Identitas ini bukan akun lintas perangkat; menghapus data browser berarti kehilangan kemampuan untuk mengelompokkan inbox lama sebagai milik browser itu.

## Panel admin
Ketuk area kosong website 10 kali untuk membuka dialog admin. Kredensial diverifikasi di server. Atur `ADMIN_USERNAME`, `ADMIN_PASSWORD`, dan `ADMIN_SESSION_SECRET` di environment Netlify. `ADMIN_SESSION_SECRET` wajib acak dan minimal 32 karakter. Panel menampilkan 500 inbox terbaru, IP yang diterima dari header Netlify, user-agent perangkat, waktu, dan sumber. Tombol hapus semua inbox menghapus seluruh inbox dan pesan terkait (foreign key cascade).

## Catatan privasi
IP dan user-agent dicatat untuk audit penyalahgunaan. User-agent hanya indikasi perangkat/browser dan tidak selalu dapat mengidentifikasi model perangkat secara akurat. Inbox berbasis URL publik dapat dibaca siapa pun yang mengetahui alamatnya.

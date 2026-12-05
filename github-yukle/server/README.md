# RTFLauncher Sohbet Sunucusu

Arkadaşlık sistemi ve sohbet bu sunucu üzerinden çalışır. Herkesin birbirini görebilmesi için
sunucunun internette açık olması gerekir.

## Ücretsiz internete koyma (Render.com)
1. Bu `server` klasörünü bir GitHub deposuna yükle.
2. https://render.com → New → Web Service → depoyu seç.
3. Build Command: `npm install`   Start Command: `npm start`
4. Açılan adres örn. `https://rtf-sohbet.onrender.com` olur.
5. Launcher'daki `config.js` içinde: `chatServer: 'wss://rtf-sohbet.onrender.com'`

## Kendi bilgisayarında deneme
`sunucu-baslat.bat` dosyasına çift tıkla. Launcher varsayılan olarak `ws://localhost:8787` adresine bağlanır.

Veriler `data.json` dosyasında tutulur (kullanıcılar, arkadaşlıklar, RC bakiyeleri, mağaza, son 100 mesaj).

## Admin
Sunucuya **ilk bağlanan hesap sahip (admin) olur**. Sahibi elle belirlemek istersen `ADMINS`
ortam değişkenini ayarla (örn. Render'da Environment → `ADMINS=kaanbartu19,arkadasim`).
Sahip, launcher'daki Admin Paneli'nden başka kullanıcıları da admin yapabilir.

Not: Launcher'da sunucu adresi `ws://localhost:...` ise launcher bu sunucuyu kendi içinde
otomatik başlatır; ayrıca bir şey çalıştırmana gerek yok.

## RC
- Yeni hesap: 100 RC, her gün ilk girişte +25 RC
- Oyun oynadıkça dakika başına 1 RC (günde en fazla 120)
- Arkadaşlar arası RC gönderme, admin panelinden RC ekleme/düşme

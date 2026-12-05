// Launcher ayarları: haberleri, linkleri ve güncelleme kartını buradan düzenle.
module.exports = {
  name: 'RTFLauncher',
  slogan: 'Daha fazlasını keşfet.',

  // Otomatik güncelleme adresi (boş bırakılırsa sohbet sunucusunun /updates klasörü kullanılır)
  updateUrl: '',

  news: [
    {
      title: 'RTFLauncher v0.9.3 Yayınlandı!',
      text: 'Daha iyi performans, yeni özellikler\nve daha stabil bir deneyim.',
      date: '29 Kasım 2026',
      image: 'assets/news.jpg'
    },
    {
      title: 'Fabric desteği geldi',
      text: 'Sürüm menüsünden Fabric seçip\ntek tıkla modlu oynayabilirsin.',
      date: '20 Kasım 2026',
      image: 'assets/news.jpg'
    },
    {
      title: 'Discord sunucumuza katıl',
      text: 'Duyurular, etkinlikler ve destek için\ntopluluğumuza katıl.',
      date: '10 Kasım 2026',
      image: 'assets/news.jpg'
    }
  ],

  // Arkadaşlık + sohbet sunucusunun adresi (server klasöründeki sunucu).
  // Kendi bilgisayarında denemek için: ws://localhost:8787
  // İnternete koyunca: wss://senin-sunucun.onrender.com gibi
  chatServer: 'ws://localhost:8787',

  links: {
    discord: 'https://discord.gg/',
    youtube: 'https://youtube.com/',
    website: 'https://example.com/'
  }
};

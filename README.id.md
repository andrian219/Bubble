<p align="center"><a href="README.md">English</a> | <a href="README.id.md">Bahasa Indonesia</a></p>

<p align="center"><a href="README.md">Bahasa Indonesia</a> | <a href="README.en.md">English</a></p>

<p align="center">
  <img src="logo.png" alt="Logo BubbleTL" width="140">
</p>

# BubbleTL — Penerjemah Manga & Komik AI

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/Lisensi-MIT-blue.svg" alt="Lisensi MIT"></a>
</p>

<p align="center">
  <a href="https://bubble.riellabs.web.id"><img src="https://img.shields.io/badge/Buka_Aplikasi-Langsung-1DB954?style=for-the-badge" alt="Buka aplikasi" height="40"></a>
</p>

BubbleTL adalah alat penerjemah komik, manga, manhwa, dan webtoon dengan AI yang berjalan **sepenuhnya di browser**. Tidak ada pendaftaran, tidak ada login, dan tidak ada server: setiap pengguna memakai **kunci API AI miliknya sendiri**, sehingga kuota yang terpakai adalah kuota masing-masing.

**Alamat penggunaan:** https://bubble.riellabs.web.id

## Cara Kerja

1. Buka situsnya, klik **Kunci API**, lalu tambahkan kunci API milik Anda: cukup tuliskan **nama bebas** dan **kuncinya** (maksimal 5 kunci seluruhnya, dari penyedia AI apa pun).
2. Unggah halaman komik (gambar JPG/PNG/WebP, dapat diunggah banyak sekaligus) atau satu berkas PDF (maksimal 60 halaman).
3. Pilih bahasa sumber dan bahasa hasil — **Indonesia atau Inggris** — lalu klik **Terjemahkan**.
4. BubbleTL mendeteksi balon dialog, menerjemahkannya, dan menempatkan teks hasil langsung di atas gambar. Kotak dialog dapat digeser dan diubah ukurannya, dan diatur gayanya satu per satu.
5. Unduh hasilnya sebagai gambar PNG per halaman atau satu berkas PDF utuh.

## Memperoleh Kunci API Gratis

- **Gemini (utama):** buat kunci gratis di [Google AI Studio](https://aistudio.google.com/apikey) — tanpa kartu kredit. Jatah gratisnya sekitar 20 permintaan per hari untuk tiap model; satu halaman komik adalah satu permintaan.
- **Groq (cadangan):** buat kunci gratis di [Groq Console](https://console.groq.com/keys).

Penyedia dikenali otomatis dari bentuk kunci (kunci Gemini diawali `AIza`, kunci Groq diawali `gsk_`) atau dari nama yang Anda tulis — misalnya tulis "OpenRouter" pada nama kunci untuk kunci OpenRouter (model `openai/gpt-4o-mini`), atau "OpenAI" untuk kunci OpenAI (model `gpt-4o-mini`). Apabila satu kunci mencapai batas harian, BubbleTL otomatis mencoba kunci berikutnya mengikuti urutan daftar. Kunci tersimpan **hanya di browser perangkat Anda** dan hanya dikirim ke penyedia AI yang bersangkutan.

## Fitur

- Deteksi balon dialog, balon pikiran, dan kotak narasi secara otomatis
- Bahasa tujuan Indonesia atau Inggris dengan gaya dialog yang alami
- Tampilan situs dalam bahasa Inggris (bawaan) atau Indonesia
- Editor kanvas sentuh: geser dan ubah ukuran kotak, cubit untuk zoom, penghapus tulisan manual dengan contoh warna otomatis
- Pengaturan typesetting umum maupun per dialog (jenis huruf, skala, area hapus, kehalusan pinggir, garis tepi)
- Impor PDF dan ekspor PNG/PDF; catatan pemakaian AI harian tersimpan lokal di perangkat Anda

## Menjalankan Secara Mandiri

- **Salinan di perangkat:** unduh `index.html` dan `app.js` dari repositori ini, lalu buka `index.html` di browser modern. Keduanya harus berada di folder yang sama.
- **Pasang di hosting sendiri:** unggah kedua berkas itu ke hosting statis mana pun (GitHub Pages, Cloudflare Pages, Netlify, dan sebagainya).

Perlu dicatat bahwa halaman ini memuat pustaka bantu (pembaca PDF dan pembuat PDF) dari CDN, sehingga koneksi internet diperlukan saat halaman dibuka. Berkas komik Anda tetap diproses secara lokal di perangkat Anda; yang dikirim ke penyedia AI hanyalah halaman yang sedang diterjemahkan, dengan kunci milik Anda sendiri.

---

BubbleTL dibuat oleh **Riel Labs** dan merupakan versi publik dari RielTL.

## Lisensi

Proyek ini dilisensikan di bawah Lisensi MIT. Lihat berkas [LICENSE](LICENSE) untuk keterangan lengkap.

## Dukung

<p align="center"><a href="https://trakteer.id/riel283"><img src="https://img.shields.io/badge/Dukung_di-Trakteer-BF1E2E?style=for-the-badge" alt="Dukung di Trakteer" height="40"></a></p>

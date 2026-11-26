<p align="center"><a href="README.md">Bahasa Indonesia</a> | <a href="README.en.md">English</a></p>

# BubbleTL — Penerjemah Manga & Komik AI

BubbleTL adalah alat penerjemah komik, manga, manhwa, dan webtoon dengan AI yang berjalan **sepenuhnya di browser**. Tidak ada pendaftaran, tidak ada login, dan tidak ada server: setiap pengguna memakai **kunci API AI miliknya sendiri**, sehingga kuota yang terpakai adalah kuota masing-masing.

**Langsung pakai:** https://bubble.riellabs.web.id

## Cara kerja

1. Buka situsnya, klik **Kunci API**, lalu tambahkan kunci API milikmu: cukup tulis **nama bebas** dan **kuncinya** (maksimal 5 kunci seluruhnya, dari penyedia AI apa pun).
2. Unggah halaman komik (gambar JPG/PNG/WebP, bisa banyak sekaligus) atau satu berkas PDF (maksimal 60 halaman).
3. Pilih bahasa sumber dan bahasa hasil — **Indonesia atau Inggris** — lalu klik **Terjemahkan**.
4. BubbleTL mendeteksi balon dialog, menerjemahkannya, dan menempatkan teks hasil langsung di atas gambar. Kotak dialog dapat digeser, diubah ukurannya, dan diatur gayanya satu per satu.
5. Unduh hasilnya sebagai gambar PNG per halaman atau satu berkas PDF utuh.

## Mendapatkan kunci API gratis

- **Gemini (utama):** buat kunci gratis di [Google AI Studio](https://aistudio.google.com/apikey) — tanpa kartu kredit. Jatah gratisnya kira-kira 20 permintaan per hari untuk tiap model; satu halaman komik adalah satu permintaan.
- **Groq (cadangan):** buat kunci gratis di [Groq Console](https://console.groq.com/keys).

Penyedia dikenali otomatis dari bentuk kunci (kunci Gemini diawali `AIza`, kunci Groq diawali `gsk_`) atau dari nama yang kamu tulis — misalnya tulis "OpenRouter" pada nama kunci untuk kunci OpenRouter (model `openai/gpt-4o-mini`), atau "OpenAI" untuk kunci OpenAI (model `gpt-4o-mini`). Apabila satu kunci kena batas harian, BubbleTL otomatis mencoba kunci berikutnya mengikuti urutan daftar. Kunci tersimpan **hanya di browser perangkatmu** dan hanya dikirim ke penyedia AI yang bersangkutan.

## Fitur

- Deteksi balon dialog, balon pikiran, dan kotak narasi secara otomatis
- Bahasa tujuan Indonesia atau Inggris dengan gaya dialog yang alami
- Tampilan situs dalam bahasa Inggris (bawaan) atau Indonesia
- Editor kanvas sentuh: geser dan ubah ukuran kotak, cubit untuk zoom, penghapus tulisan manual dengan contoh warna otomatis
- Pengaturan typesetting umum maupun per dialog (jenis huruf, skala, area hapus, kehalusan pinggir, garis tepi)
- Impor PDF dan ekspor PNG/PDF; catatan pemakaian AI harian tersimpan lokal di perangkatmu

## Menjalankan sendiri

- **Salinan di perangkat:** unduh `index.html` dan `app.js` dari repositori ini, lalu buka `index.html` di browser modern. Keduanya harus berada di folder yang sama.
- **Pasang di hosting sendiri:** unggah kedua berkas itu ke hosting statis mana pun (GitHub Pages, Cloudflare Pages, Netlify, dan sebagainya).

Satu catatan: halaman ini memuat pustaka bantu (pembaca PDF dan pembuat PDF) dari CDN, jadi perlu internet saat dibuka. Berkas komikmu tetap diproses secara lokal di perangkatmu; yang dikirim ke penyedia AI hanyalah halaman yang sedang diterjemahkan, dengan kunci milikmu sendiri.

---

BubbleTL dibuat oleh **Riel Labs** dan merupakan versi publik dari RielTL.

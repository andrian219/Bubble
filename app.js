const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const statusText = document.getElementById('statusText');

let pages = [];
let currentIdx = -1;
let selectedBubbleIdx = -1;

let dragMode = null;
let dragStart = { x: 0, y: 0 };
let origBox = null;
let dragAktif = false;
let rafGeser = false;

// ===== Penghapus tulisan manual =====
let modeHapus = false;
let ukuranKuas = 30;
let sedangMenghapus = false;
let goresanAktif = null;
let posisiKuas = null;

// Akun lewat Worker bubble-api; panggilan AI langsung ke penyedia memakai kunci pengguna.

// ===== Akun pengguna (login + API key) =====
const API_BASE = "https://bubble-api.riel.workers.dev";
let bubbleToken = localStorage.getItem("bubble_token") || "";

function tampilkanGerbang() {
    document.getElementById('authView').style.display = 'flex';
    document.getElementById('appView').style.display = 'none';
}
function tampilkanAplikasi() {
    document.getElementById('authView').style.display = 'none';
    document.getElementById('appView').style.display = 'flex';
}
function bukaAuth() { tampilkanGerbang(); }
function tutupAuth() { if (bubbleToken) tampilkanAplikasi(); }
function tampilGalatAuth(pesan) {
    const el = document.getElementById('authError');
    el.textContent = pesan;
    el.style.display = 'block';
}

async function muatAkun() {
    const area = document.getElementById('accountArea');
    if (!bubbleToken) { tampilkanGerbang(); return; }
    try {
        const res = await fetch(`${API_BASE}/auth/me`, { headers: { 'Authorization': 'Bearer ' + bubbleToken } });
        const me = await res.json();
        if (!res.ok) throw new Error(me.error ? me.error.message : 'Sesi berakhir');
        if (area) {
            area.innerHTML = `<span class="email">${me.email}</span>
            <button class="btn-sec" onclick="bukaPanelKunciSendiri()">Kunci API</button>
            <button class="btn-sec" onclick="keluar()">Keluar</button>`;
        }
        tampilkanAplikasi();
    } catch (e) {
        bubbleToken = "";
        localStorage.removeItem("bubble_token");
        tampilkanGerbang();
    }
}

async function kirimAuth(jalur) {
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;
    try {
        const res = await fetch(`${API_BASE}${jalur}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ? data.error.message : 'Gagal');
        bubbleToken = data.token;
        localStorage.setItem("bubble_token", bubbleToken);
        tutupAuth();
        await muatAkun();
        setStatus(`Masuk sebagai ${data.email}. Silakan unggah halaman dan terjemahkan.`);
    } catch (e) {
        tampilGalatAuth(e.message);
    }
}
function kirimLogin() { kirimAuth('/auth/login'); }
function kirimDaftar() { kirimAuth('/auth/register'); }

async function keluar() {
    try {
        await fetch(`${API_BASE}/auth/logout`, { method: 'POST', headers: { 'Authorization': 'Bearer ' + bubbleToken } });
    } catch (e) {}
    bubbleToken = "";
    localStorage.removeItem("bubble_token");
    await muatAkun();
    setStatus('Kamu sudah keluar.');
}

function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function formatTanggal(v) {
    if (!v) return '-';
    const t = typeof v === 'number' ? v : Date.parse(v);
    if (!t || isNaN(t)) return '-';
    return new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}
muatAkun();

function setStatus(msg) {
    statusText.textContent = msg;
}

let namaDokumen = 'Bubble';

document.getElementById('fileInput').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    setStatus(`Memuat ${files.length} berkas...`);
    pages = [];
    namaDokumen = files[0].name.replace(/\.[^/.]+$/, "") || 'Bubble';

    try {
        for (const file of files) {
            const adalahPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
            if (adalahPdf) {
                const hasil = await pdfKeHalaman(file);
                pages.push(...hasil);
            } else {
                const dataUrl = await readFileAsDataURL(file);
                const img = await loadImage(dataUrl);
                pages.push({
                    name: file.name,
                    img: img,
                    base64: dataUrl.split(',')[1],
                    mime: file.type || 'image/jpeg',
                    bubbles: [],
                    hapus: []
                });
            }
        }
    } catch (err) {
        alert(err.message);
        setStatus(`Error: ${err.message}`);
        if (!pages.length) { e.target.value = ''; return; }
    }
    e.target.value = '';

    currentIdx = 0;
    selectedBubbleIdx = -1;
    document.getElementById('emptyState').style.display = 'none';
    canvas.style.display = 'block';
    document.getElementById('pageNav').style.display = pages.length > 1 ? 'flex' : 'none';

    updateToolbarState();
    loadPage(0);
    setStatus(`${pages.length} halaman siap diterjemahkan.`);
});

function readFileAsDataURL(file) {
    return new Promise((res) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.readAsDataURL(file);
    });
}

function loadImage(src) {
    return new Promise((res) => {
        const img = new Image();
        img.onload = () => res(img);
        img.src = src;
    });
}

// ===== Impor PDF: tiap halaman PDF menjadi halaman gambar =====
if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

async function pdfKeHalaman(file) {
    if (!window.pdfjsLib) throw new Error('Pustaka PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.');
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
    const maksHalaman = 60;
    const total = Math.min(pdf.numPages, maksHalaman);
    const base = file.name.replace(/\.[^/.]+$/, "");
    const hasil = [];
    for (let i = 1; i <= total; i++) {
        setStatus(`Membuka PDF ${file.name}: halaman ${i} dari ${pdf.numPages}...`);
        const page = await pdf.getPage(i);
        const vp1 = page.getViewport({ scale: 1 });
        const scale = Math.min(3, Math.max(0.5, 1000 / vp1.width));
        const vp = page.getViewport({ scale });
        const cv = document.createElement('canvas');
        cv.width = Math.floor(vp.width);
        cv.height = Math.floor(vp.height);
        await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        const dataUrl = cv.toDataURL('image/jpeg', 0.9);
        const img = await loadImage(dataUrl);
        hasil.push({
            name: `${base}-halaman-${i}.jpg`,
            img: img,
            base64: dataUrl.split(',')[1],
            mime: 'image/jpeg',
            bubbles: [],
            hapus: []
        });
        page.cleanup();
    }
    if (pdf.numPages > maksHalaman) {
        alert(`PDF ini punya ${pdf.numPages} halaman; yang dimuat ${maksHalaman} halaman pertama supaya HP tidak berat.`);
    }
    return hasil;
}

function updateToolbarState() {
    const hasPage = currentIdx >= 0 && pages.length > 0;
    document.getElementById('btnTranslate').disabled = !hasPage;
    document.getElementById('btnBatch').disabled = pages.length <= 1;
    document.getElementById('btnAddBox').disabled = !hasPage;
    document.getElementById('btnDownload').disabled = !hasPage;
    document.getElementById('btnDownloadJpg').disabled = !hasPage;
    document.getElementById('btnPdf').disabled = !hasPage;
    document.getElementById('btnHapusAi').disabled = !hasPage;
    if (hasPage) {
        document.getElementById('pageIndicator').textContent = `${currentIdx + 1} / ${pages.length}`;
    }
}

function changePage(delta) {
    const next = currentIdx + delta;
    if (next >= 0 && next < pages.length) {
        loadPage(next);
    }
}

function loadPage(idx) {
    currentIdx = idx;
    selectedBubbleIdx = -1;
    const page = pages[currentIdx];
    canvas.width = page.img.width;
    canvas.height = page.img.height;
    resetZoom();
    updateToolbarState();
    renderSidebar();
    segarkanWarnaBubbles();
    render();
    segarkanKontrolGaya();
    perbaruiTombolUrung();
}

// Prompt terjemahan bersama: dipakai jalur server, batch, dan kunci sendiri
// (isinya persis gaya bahasa yang disetujui Riel, sama seperti di APK).
function bangunPrompt(lang) {
    return `You are a professional manga/comic scanlation OCR and translator.
Detect ALL speech bubbles, thought bubbles, narration boxes, and dialogue text on this page (Source language: ${lang}).
ALSO detect free-floating text that is NOT inside any bubble: handwritten side notes, tilted or vertical writing, and text printed on objects in the scene (signs, books, phone screens, shirts, labels). Handwritten notes that carry meaning count as free text; pure sound-effect lettering (SFX) is still skipped.
For each detected text:
1. "box_2d": normalized [ymin, xmin, ymax, xmax] (0 to 1000) tightly enclosing the original text itself.
2. "original": exact original text.
3. "translated": the Indonesian translation, following the TRANSLATION STYLE below.
4. "bg_color": hex color of the bubble background (e.g. "#FFFFFF" or "#000000"). For free text, use the dominant color of the artwork directly behind the text.
5. "text_color": contrasting hex text color ("#000000" or "#FFFFFF").
6. "type": "bubble" when the text sits inside a speech/thought bubble or a narration box; "free" when the text floats freely on the artwork.

TRANSLATION STYLE (mandatory):
- Write natural, casual everyday Indonesian, the way young Indonesians actually talk. Never stiff, formal, or textbook-like.
- Always use "aku" and "kamu" for first and second person. Never "saya", "Anda", "gue", "lu", or "kau".
- Match the register to the character: school kids and teenagers speak relaxed everyday talk; adults, teachers, or formal scenes may sound a bit more neutral and tidy, but still never textbook-stiff.
- Prefer everyday words over formal ones: "kenapa" not "mengapa"; avoid "hendak" and stiff phrasing when a simpler everyday word works.
- In relaxed dialogue, everyday spoken forms are welcome: "gak" or "nggak" instead of "tidak", "udah", "banget", "gimana", "bilang gitu", and colloquial "-in" verb endings ("bantuin", "lupain", "selesain") where they sound natural.
- Never translate word for word. Rephrase into how Indonesians actually say it: never "Aku tidak pikir mereka akan melakukan itu"; write "Kurasa mereka nggak bakal gitu" instead.
- Do not leave stray English words behind (no "typical", "simple", "please", "LOL") unless the word is an established term or a name.
- Spelling must be clean: write "cewek" and "cowok" in full; the suffixes "-ku", "-mu", "-nya" always attach to the word (never "akses nya" or "PR ku"); "berisiko" not "beresiko"; never use "dimana" as a conjunction.
- Preserve the original emotion, tone, jokes, and teasing exactly. If a line is playful, embarrassed, or angry, the translation must sound that way too.
- Laughter is written "HAHAHA" or "HEH HEH", never "wkwk".
- Keep Japanese honorifics and suffixes (-san, -kun, -chan, senpai, sensei) and all character names untranslated.
- Keep lines short and punchy so they fit speech bubbles. Never drop meaning; rephrase more concisely instead.
- Indonesian chat particles like "sih", "kok", "deh", "dong", "nih", "kan" may be used sparingly to make dialogue sound alive.
- Sound effects (SFX lettering) are not translated.

Return ONLY a valid JSON array.`;
}


// Gambar yang dikirim ke AI diperkecil dulu (sisi terpanjang maks 1100 px,
// JPEG 82) — sama seperti APK: hemat kuota unggah dan anti waktu habis.
// Gambar asli di halaman tidak berubah; hanya salinan kirimnya yang kecil.
function gambarKirimBase64(pageObj) {
    const img = pageObj.img;
    const skala = Math.min(1, 1100 / Math.max(img.width, img.height));
    if (skala >= 1 && pageObj.mime === 'image/jpeg') return pageObj.base64;
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(img.width * skala));
    cv.height = Math.max(1, Math.round(img.height * skala));
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', 0.82).split(',')[1];
}

// Memetakan array hasil AI (format box_2d 0-1000) menjadi dialog halaman.
function terapkanHasil(pageObj, parsed) {
    pageObj.bubbles = parsed.map(b => {
        const [ymin, xmin, ymax, xmax] = b.box_2d;
        return {
            x: (xmin / 1000) * pageObj.img.width,
            y: (ymin / 1000) * pageObj.img.height,
            w: ((xmax - xmin) / 1000) * pageObj.img.width,
            h: ((ymax - ymin) / 1000) * pageObj.img.height,
            original: b.original || "",
            translated: b.translated || "",
            bg_color: b.bg_color || "#FFFFFF",
            text_color: b.text_color || "#000000",
            jenis: b.type === "free" ? "bebas" : "balon",
            sudahHapus: false
        };
    });
}

// Mengurai teks jawaban AI (untuk panggilan langsung) menjadi array dialog.
function uraiJawabanTeks(teks) {
    const bersih = String(teks || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    const arr = JSON.parse(bersih);
    if (!Array.isArray(arr)) throw new Error('Jawaban AI tidak bisa dibaca.');
    return arr;
}

// ===== Kunci API pengguna (maks 5, hanya tersimpan di peramban ini) =====
// Kunci dicoba satu per satu langsung ke penyedianya; Bubble tidak
// menyediakan kunci server.
let kunciSendiri = [];
try { kunciSendiri = JSON.parse(localStorage.getItem('bubble_kunci_sendiri') || '[]'); } catch (e) { kunciSendiri = []; }
if (!Array.isArray(kunciSendiri)) kunciSendiri = [];

function simpanKunciSendiriWeb() {
    localStorage.setItem('bubble_kunci_sendiri', JSON.stringify(kunciSendiri));
}

function deteksiPenyedia(nama, kunci) {
    const n = String(nama || '').toLowerCase();
    const k = String(kunci || '');
    if (k.startsWith('AIza')) return 'gemini';
    if (k.startsWith('gsk_')) return 'groq';
    if (n.includes('openrouter')) return 'openrouter';
    if (n.includes('openai') || n.includes('gpt') || k.startsWith('sk-')) return 'openai';
    if (n.includes('gemini') || n.includes('google')) return 'gemini';
    if (n.includes('groq')) return 'groq';
    return null;
}

function labelPenyedia(p) {
    return { gemini: 'Gemini', groq: 'Groq', openai: 'OpenAI', openrouter: 'OpenRouter' }[p] || p;
}

async function panggilGeminiLangsung(prompt, b64, modelDipilih, kunci) {
    const model = String(modelDipilih || '').startsWith('gemini') ? modelDipilih : 'gemini-3-flash-preview';
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': kunci },
        body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: 'image/jpeg', data: b64 } }] }],
            generationConfig: { response_mime_type: 'application/json', temperature: 0.5 }
        })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error((data && data.error && data.error.message) || `Gemini menolak (${res.status})`);
    return data.candidates[0].content.parts.map(p => p.text || '').join('');
}

async function panggilOpenAiCompat(prompt, b64, penyedia, kunci) {
    const tujuan = {
        groq: ['https://api.groq.com/openai/v1', 'qwen/qwen3.8-27b'],
        openrouter: ['https://openrouter.ai/api/v1', 'openai/gpt-4o-mini'],
        openai: ['https://api.openai.com/v1', 'gpt-4o-mini']
    }[penyedia];
    const res = await fetch(tujuan[0] + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + kunci },
        body: JSON.stringify({
            model: tujuan[1],
            messages: [{ role: 'user', content: [
                { type: 'text', text: prompt + '\n\nReturn ONLY the JSON array, with no markdown fences and no other text.' },
                { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + b64 } }
            ] }],
            temperature: 0.5
        })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error((data && data.error && data.error.message) || `Penyedia menolak (${res.status})`);
    return data.choices[0].message.content;
}

async function terjemahkanLangsung(pageObj, entri) {
    const penyedia = deteksiPenyedia(entri.nama, entri.kunci);
    if (!penyedia) throw new Error('Penyedia kunci tidak dikenal.');
    const lang = document.getElementById('langSelect').value;
    const model = document.getElementById('modelSelect').value;
    const prompt = bangunPrompt(lang);
    const b64 = gambarKirimBase64(pageObj);
    const teks = penyedia === 'gemini'
        ? await panggilGeminiLangsung(prompt, b64, model, entri.kunci)
        : await panggilOpenAiCompat(prompt, b64, penyedia, entri.kunci);
    terapkanHasil(pageObj, uraiJawabanTeks(teks));
}

function bukaPanelKunciSendiri() {
    document.getElementById('ownKeyPanel').style.display = 'flex';
    muatDaftarKunciSendiri();
}

function muatDaftarKunciSendiri() {
    const box = document.getElementById('daftarKunciSendiri');
    if (!kunciSendiri.length) {
        box.innerHTML = '<p>Belum ada kunci sendiri. Tambahkan di bawah; kunci dipakai lebih dulu, server jadi cadangan.</p>';
        return;
    }
    box.innerHTML = kunciSendiri.map((k, i) => {
        const p = deteksiPenyedia(k.nama, k.kunci);
        return `<div class="kunci-item">
            <div class="kunci-nama"><span>${escapeHtml(k.nama)}</span><button class="btn-hapus" onclick="hapusKunciSendiri(${i})">Hapus</button></div>
            <div class="kunci-meta">${p ? labelPenyedia(p) : 'Penyedia tidak dikenal'} · ${escapeHtml(String(k.kunci).slice(0, 6))}••••</div>
        </div>`;
    }).join('');
}

function tambahKunciSendiri() {
    const namaEl = document.getElementById('namaKunciSendiri');
    const nilaiEl = document.getElementById('nilaiKunciSendiri');
    const nilai = nilaiEl.value.trim();
    if (!nilai) { alert('Isi dulu kunci API-nya.'); return; }
    if (kunciSendiri.length >= 5) { alert('Maksimal 5 kunci. Hapus satu dulu.'); return; }
    const nama = namaEl.value.trim() || ('Kunci ' + (kunciSendiri.length + 1));
    kunciSendiri.push({ nama, kunci: nilai });
    simpanKunciSendiriWeb();
    namaEl.value = '';
    nilaiEl.value = '';
    muatDaftarKunciSendiri();
}

function hapusKunciSendiri(i) {
    if (!confirm('Hapus kunci sendiri ini dari peramban?')) return;
    kunciSendiri.splice(i, 1);
    simpanKunciSendiriWeb();
    muatDaftarKunciSendiri();
}

async function processPageWithAI(pageObj) {
    if (!bubbleToken) { bukaAuth(); throw new Error("Silakan masuk dulu untuk menerjemahkan."); }
    if (!kunciSendiri.length) throw new Error("Bubble memakai kunci API milikmu. Tambahkan dulu lewat tombol Kunci API (maksimal 5 kunci).");
    let galatTerakhir = null;
    for (const entri of kunciSendiri) {
        if (!deteksiPenyedia(entri.nama, entri.kunci)) continue;
        try {
            await terjemahkanLangsung(pageObj, entri);
            return 'kunci "' + entri.nama + '"';
        } catch (e) { galatTerakhir = e; }
    }
    throw new Error(galatTerakhir ? galatTerakhir.message : "Tidak ada kunci yang dikenal. Periksa nama dan jenis kuncimu.");
}

async function translateCurrent() {
    if (currentIdx < 0) return;
    const btn = document.getElementById('btnTranslate');
    btn.disabled = true;
    setStatus(`Menerjemahkan halaman ${currentIdx + 1}...`);

    try {
        const jalur = await processPageWithAI(pages[currentIdx]);
        renderSidebar();
        segarkanWarnaBubbles();
        render();
        segarkanKontrolGaya();
        setStatus(`Halaman ${currentIdx + 1} selesai (${pages[currentIdx].bubbles.length} dialog) — lewat ${jalur}.`);
    } catch (err) {
        alert(err.message);
        setStatus(`Error: ${err.message}`);
    } finally {
        btn.disabled = false;
    }
}

// ===== Terjemahkan Semua: pemilih halaman + kirim satu per satu + Berhenti =====
// Halaman dipilih dulu lewat centang, lalu dikirim satu per satu memakai
// kunci pengguna, dan bisa dihentikan di tengah jalan.
let massalJalan = false;
let berhentiDiminta = false;
let ukuranBatch = parseInt(localStorage.getItem('bubble_ukuran_batch') || '2');
if (![1, 2, 3, 4].includes(ukuranBatch)) ukuranBatch = 2;

function klikBatch() {
    if (massalJalan) {
        berhentiDiminta = true;
        setStatus('Berhenti diminta — menyelesaikan panggilan yang sedang berjalan dulu…');
        return;
    }
    bukaPemilih();
}

function bukaPemilih() {
    if (!pages.length) return;
    const box = document.getElementById('pemilihDaftar');
    box.innerHTML = pages.map((p, i) => `
        <label class="pemilih-item">
            <input type="checkbox" data-i="${i}" checked onchange="pemilihBerubah()">
            <span>Halaman ${i + 1} — ${escapeHtml(p.name)}</span>
        </label>`).join('');
    segarkanChipUkuran();
    pemilihBerubah();
    document.getElementById('pickerPanel').style.display = 'flex';
}

function pemilihSemua(centang) {
    document.querySelectorAll('#pemilihDaftar input[type="checkbox"]').forEach(c => { c.checked = centang; });
    pemilihBerubah();
}

function pemilihBerubah() {
    const n = document.querySelectorAll('#pemilihDaftar input[type="checkbox"]:checked').length;
    const btn = document.getElementById('btnMulaiMassal');
    btn.textContent = `Mulai Terjemahkan (${n})`;
    btn.disabled = n === 0;
}

function segarkanChipUkuran() {
    document.querySelectorAll('#chipUkuran .chip').forEach(c => {
        c.classList.toggle('aktif', parseInt(c.dataset.u) === ukuranBatch);
    });
}

function aturUkuranBatch(n) {
    ukuranBatch = n;
    localStorage.setItem('bubble_ukuran_batch', String(n));
    segarkanChipUkuran();
}

async function mulaiMassal() {
    const terpilih = Array.from(document.querySelectorAll('#pemilihDaftar input[type="checkbox"]:checked')).map(c => parseInt(c.dataset.i));
    if (!terpilih.length) return;
    document.getElementById('pickerPanel').style.display = 'none';
    massalJalan = true;
    berhentiDiminta = false;
    const btn = document.getElementById('btnBatch');
    btn.disabled = false;
    btn.textContent = 'Berhenti';
    btn.style.background = 'var(--danger)';
    btn.style.borderColor = 'var(--danger)';
    const total = terpilih.length;
    let selesai = 0;
    try {
        if (!kunciSendiri.length) {
            alert('Bubble memakai kunci API milikmu. Tambahkan dulu lewat tombol Kunci API (maksimal 5 kunci).');
            bukaPanelKunciSendiri();
            massalJalan = false;
            btn.textContent = 'Semua halaman';
            btn.style.background = '';
            btn.style.borderColor = '';
            return;
        }
        if (kunciSendiri.length) {
            for (const i of terpilih) {
                if (berhentiDiminta) break;
                setStatus(`Memproses: halaman ${i + 1} (${selesai + 1} dari ${total} pilihan)...`);
                await processPageWithAI(pages[i]);
                selesai++;
                if (i === currentIdx) { renderSidebar(); segarkanWarnaBubbles(); render(); }
            }
        }
        if (berhentiDiminta) setStatus(`Dihentikan — ${selesai} dari ${total} halaman pilihan selesai.`);
        else setStatus(`Semua ${total} halaman pilihan selesai diterjemahkan!`);
    } catch (err) {
        if (!kunciSendiri.length) {
            setStatus(`Maaf, AI tidak merespons. ${selesai} dari ${total} halaman pilihan sudah selesai.`);
        } else {
            alert(err.message);
            setStatus(`Terhenti: ${err.message}`);
        }
    } finally {
        massalJalan = false;
        berhentiDiminta = false;
        btn.textContent = 'Semua halaman';
        btn.style.background = '';
        btn.style.borderColor = '';
        if (currentIdx >= 0) loadPage(currentIdx);
    }
}

function sampleBubbleColor(x, y, w, h, fallback) {
    try {
        // 9 titik sampel ditarik ke dalam kotak (inset ±14%, maks 8px dari tepi)
        // supaya tidak menyentuh garis hitam pinggir balon atau rambut/pakaian.
        const insetX = Math.max(0, Math.min(w * 0.14, 8, w / 2 - 1));
        const insetY = Math.max(0, Math.min(h * 0.14, 8, h / 2 - 1));
        const xs = [x + insetX, x + w / 2, x + w - insetX];
        const ys = [y + insetY, y + h / 2, y + h - insetY];
        const sampel = [];
        for (const py of ys) {
            for (const px of xs) {
                const cx = Math.max(0, Math.min(canvas.width - 1, Math.round(px)));
                const cy = Math.max(0, Math.min(canvas.height - 1, Math.round(py)));
                const d = ctx.getImageData(cx, cy, 1, 1).data;
                const lum = (d[0] * 299 + d[1] * 587 + d[2] * 114) / 1000;
                sampel.push({ r: d[0], g: d[1], b: d[2], lum });
            }
        }
        const terang = sampel.filter(s => s.lum >= 175);
        const gelap = sampel.filter(s => s.lum < 85);
        let pakai = null;
        if (terang.length >= 3) pakai = terang;       // mayoritas isi balon: abaikan titik gelap/hitam
        else if (gelap.length >= 5) pakai = gelap;    // balon memang gelap (mis. balon pikiran hitam)
        else pakai = sampel;
        if (pakai.length) {
            const r = Math.round(pakai.reduce((a, s) => a + s.r, 0) / pakai.length);
            const g = Math.round(pakai.reduce((a, s) => a + s.g, 0) / pakai.length);
            const b = Math.round(pakai.reduce((a, s) => a + s.b, 0) / pakai.length);
            if (pakai === terang && (r + g + b) / 3 > 225) return "#FFFFFF";
            return `rgb(${r}, ${g}, ${b})`;
        }
    } catch (e) {}
    return fallback || "#FFFFFF";
}

// Hitung (atau hitung ulang) warna latar semua dialog pada halaman aktif,
// lalu simpan sebagai cache b._warna. Kanvas digambar bersih dulu (gambar
// asli + goresan hapus, tanpa elips dialog) supaya sampel tidak tercemar
// isian dialog lain. Dipanggil hanya pada momen diskret: halaman dimuat,
// terjemahan selesai, kotak ditambah, dan setelah geser/resize/penghapus
// selesai (pointerup) — BUKAN di setiap render/geseran.
function segarkanWarnaBubbles() {
    if (currentIdx < 0) return;
    const page = pages[currentIdx];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(page.img, 0, 0);
    for (const s of (page.hapus || [])) gambarGoresan(s);
    const pad = gayaUmum.pad;
    for (const b of page.bubbles) {
        const g = b.gaya || {};
        const bPad = g.pad !== undefined ? g.pad : pad;
        const bx = b.x - bPad;
        const by = b.y - bPad;
        const bw = Math.max(20, b.w + bPad * 2);
        const bh = Math.max(20, b.h + bPad * 2);
        b._warna = sampleBubbleColor(bx, by, bw, bh, b.bg_color);
    }
}

// ===== Gaya: aturan umum + aturan khusus per dialog =====
// Dialog yang tidak punya gaya sendiri selalu mengikuti gayaUmum.
const gayaUmum = {
    fontFamily: "'Comic Neue', sans-serif",
    pad: 5,
    fontScale: 100,
    blur: 3,
    outline: true,
    angle: 0
};

function targetDialog() {
    if (currentIdx < 0 || selectedBubbleIdx < 0) return null;
    return pages[currentIdx].bubbles[selectedBubbleIdx] || null;
}

function ubahGaya(kunci) {
    const nilai = {
        fontFamily: document.getElementById('fontFamily').value,
        pad: parseInt(document.getElementById('padRange').value) || 0,
        fontScale: parseInt(document.getElementById('fontScale').value) || 100,
        blur: parseInt(document.getElementById('blurRange').value) || 0,
        outline: document.getElementById('useOutline').checked,
        angle: parseInt(document.getElementById('angleRange').value) || 0
    }[kunci];
    const b = targetDialog();
    if (b) {
        if (!b.gaya) b.gaya = {};
        b.gaya[kunci] = nilai;
    } else {
        gayaUmum[kunci] = nilai;
    }
    if (kunci === 'pad') segarkanWarnaBubbles();
    if (kunci === 'angle') document.getElementById('angleVal').textContent = nilai + '°';
    perbaruiLabelGaya();
    render();
}

function segarkanKontrolGaya() {
    const b = targetDialog();
    const g = b && b.gaya ? b.gaya : {};
    const ambil = (k) => g[k] !== undefined ? g[k] : gayaUmum[k];
    document.getElementById('fontFamily').value = ambil('fontFamily');
    document.getElementById('padRange').value = ambil('pad');
    document.getElementById('fontScale').value = ambil('fontScale');
    document.getElementById('blurRange').value = ambil('blur');
    document.getElementById('useOutline').checked = ambil('outline');
    document.getElementById('angleRange').value = ambil('angle');
    document.getElementById('angleVal').textContent = ambil('angle') + '°';
    perbaruiLabelGaya();
}

function perbaruiLabelGaya() {
    const label = document.getElementById('gayaTarget');
    const btn = document.getElementById('btnGayaReset');
    if (!label || !btn) return;
    const b = targetDialog();
    if (!b) {
        label.textContent = 'Mengatur: Semua dialog';
        btn.style.display = 'none';
    } else {
        label.textContent = `Mengatur: Dialog #${selectedBubbleIdx + 1} saja`;
        btn.style.display = (b.gaya && Object.keys(b.gaya).length) ? 'inline-flex' : 'none';
    }
}

function resetGayaDialog() {
    const b = targetDialog();
    if (!b) return;
    delete b.gaya;
    segarkanKontrolGaya();
    render();
}

function gambarGoresan(s) {
    if (!s.titik || !s.titik.length) return;
    ctx.save();
    ctx.strokeStyle = s.warna;
    ctx.fillStyle = s.warna;
    ctx.lineWidth = s.ukuran;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(s.titik[0][0], s.titik[0][1]);
    for (let i = 1; i < s.titik.length; i++) ctx.lineTo(s.titik[i][0], s.titik[i][1]);
    ctx.stroke();
    ctx.restore();
}

function render(forExport = false) {
    if (currentIdx < 0) return;
    const page = pages[currentIdx];

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(page.img, 0, 0);

    // Hapusan manual menimpa gambar asli, di bawah kotak dialog.
    for (const s of (page.hapus || [])) gambarGoresan(s);
    if (goresanAktif) gambarGoresan(goresanAktif);

    const pad = gayaUmum.pad;
    const fontScale = gayaUmum.fontScale / 100;
    const blurPx = gayaUmum.blur;
    const fontFamily = gayaUmum.fontFamily;
    const useOutline = gayaUmum.outline;
    const showGuides = !forExport && document.getElementById('showGuides').checked;

    page.bubbles.forEach((b, idx) => {
        const g = b.gaya || {};
        const bPad = g.pad !== undefined ? g.pad : pad;
        const bBlur = g.blur !== undefined ? g.blur : blurPx;
        const bFont = g.fontFamily !== undefined ? g.fontFamily : fontFamily;
        const bScale = (g.fontScale !== undefined ? g.fontScale : gayaUmum.fontScale) / 100;
        const bOutline = g.outline !== undefined ? g.outline : useOutline;
        const bx = b.x - bPad;
        const by = b.y - bPad;
        const bw = Math.max(20, b.w + bPad * 2);
        const bh = Math.max(20, b.h + bPad * 2);

        // Warna latar selalu dari cache b._warna (diisi segarkanWarnaBubbles);
        // render tidak lagi memanggil getImageData sama sekali.
        const bgColor = b._warna || b.bg_color;

        // Miring: putar isian + teks mengelilingi pusat kotak dialog.
        const bAngle = (g.angle !== undefined ? g.angle : gayaUmum.angle) || 0;
        if (bAngle !== 0) {
            ctx.save();
            ctx.translate(bx + bw / 2, by + bh / 2);
            ctx.rotate(bAngle * Math.PI / 180);
            ctx.translate(-(bx + bw / 2), -(by + bh / 2));
        }

        // Teks bebas yang teks aslinya sudah dihapus Penghapus AI: gambar
        // di bawahnya sudah bersih, jadi tidak perlu ditimpa isian elips.
        const bebasTerhapus = b.jenis === 'bebas' && b.sudahHapus;
        if (!bebasTerhapus) {
            ctx.save();
            if (bBlur > 0 && !dragAktif) ctx.filter = `blur(${bBlur}px)`;
            ctx.fillStyle = bgColor;
            ctx.beginPath();
            ctx.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        const text = b.translated.toUpperCase();
        const isDarkBg = isColorDark(bgColor);
        const textColor = isDarkBg ? "#FFFFFF" : "#000000";
        const strokeColor = isDarkBg ? "#000000" : "#FFFFFF";

        let fontSize = Math.max(12, Math.min(bw / 4.8, bh / 2.2, 42)) * bScale;
        let lines = [];

        while (fontSize >= 10) {
            ctx.font = `700 ${fontSize}px ${bFont}`;
            lines = wrapText(ctx, text, bw * 0.88);
            if (lines.length * (fontSize * 1.15) <= bh * 0.9) break;
            fontSize -= 1;
        }

        ctx.font = `700 ${fontSize}px ${bFont}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const lineHeight = fontSize * 1.15;
        const totalH = lines.length * lineHeight;
        let startY = by + (bh - totalH) / 2 + lineHeight / 2;

        lines.forEach((line, i) => {
            const tx = bx + bw / 2;
            const ty = startY + i * lineHeight;
            if (bOutline) {
                ctx.lineWidth = Math.max(2, fontSize * 0.14);
                ctx.strokeStyle = strokeColor;
                ctx.lineJoin = "round";
                ctx.strokeText(line, tx, ty);
            }
            ctx.fillStyle = textColor;
            ctx.fillText(line, tx, ty);
        });

        if (bAngle !== 0) ctx.restore();

        if (showGuides) {
            const isSel = idx === selectedBubbleIdx;
            ctx.save();
            ctx.strokeStyle = isSel ? "#3b82f6" : "rgba(59, 130, 246, 0.45)";
            ctx.lineWidth = isSel ? 2.5 : 1.5;
            ctx.setLineDash([5, 4]);
            ctx.strokeRect(b.x, b.y, b.w, b.h);

            ctx.fillStyle = isSel ? "#3b82f6" : "#64748b";
            ctx.setLineDash([]);
            ctx.fillRect(b.x + b.w - 12, b.y + b.h - 12, 12, 12);
            ctx.restore();
        }
    });

    // Pratinjau lingkaran kuas penghapus (hanya di editor).
    if (!forExport && modeHapus && posisiKuas) {
        ctx.save();
        ctx.strokeStyle = "#BC3B2A";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(posisiKuas.x, posisiKuas.y, ukuranKuas / 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }
}

function isColorDark(rgbStr) {
    const m = rgbStr.match(/\d+/g);
    if (!m) return false;
    const brightness = (parseInt(m[0]) * 299 + parseInt(m[1]) * 587 + parseInt(m[2]) * 114) / 1000;
    return brightness < 128;
}

function wrapText(context, text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let line = words[0] || '';
    for (let i = 1; i < words.length; i++) {
        const test = line + ' ' + words[i];
        if (context.measureText(test).width <= maxWidth) {
            line = test;
        } else {
            lines.push(line);
            line = words[i];
        }
    }
    lines.push(line);
    return lines;
}

function renderSidebar() {
    const list = document.getElementById('bubbleList');
    list.innerHTML = '';
    if (currentIdx < 0) return;

    const bubbles = pages[currentIdx].bubbles;
    document.getElementById('bubbleCount').textContent = bubbles.length;

    bubbles.forEach((b, idx) => {
        const card = document.createElement('div');
        card.className = 'b-card' + (idx === selectedBubbleIdx ? ' active' : '');
        card.onclick = () => { selectedBubbleIdx = idx; tandaiKartuAktif(); segarkanKontrolGaya(); render(); };

        card.innerHTML = `
            <div class="b-header">
                <span>Dialog #${idx + 1}</span>
                <button class="btn-del" onclick="deleteBubble(event, ${idx})">Hapus</button>
            </div>
            ${b.original ? `<div class="b-orig">${b.original}</div>` : ''}
            <textarea oninput="editBubbleText(${idx}, this.value)">${b.translated}</textarea>
        `;
        list.appendChild(card);
    });
}

// Tandai kartu aktif tanpa membangun ulang daftar, supaya kolom teks
// yang sedang diketik tidak kehilangan fokus.
function tandaiKartuAktif() {
    const list = document.getElementById('bubbleList');
    Array.from(list.children).forEach((el, i) => {
        el.classList.toggle('active', i === selectedBubbleIdx);
    });
}

function editBubbleText(idx, val) {
    pages[currentIdx].bubbles[idx].translated = val;
    render();
}

function deleteBubble(e, idx) {
    e.stopPropagation();
    pages[currentIdx].bubbles.splice(idx, 1);
    selectedBubbleIdx = -1;
    renderSidebar();
    render();
    segarkanKontrolGaya();
}

function addManualBubble() {
    if (currentIdx < 0) return;
    const page = pages[currentIdx];
    page.bubbles.push({
        x: page.img.width * 0.35,
        y: page.img.height * 0.35,
        w: Math.max(120, page.img.width * 0.25),
        h: Math.max(80, page.img.height * 0.12),
        original: "(Kotak Manual)",
        translated: "TEKS BARU",
        bg_color: "#FFFFFF",
        text_color: "#000000"
    });
    selectedBubbleIdx = page.bubbles.length - 1;
    renderSidebar();
    segarkanWarnaBubbles();
    render();
    segarkanKontrolGaya();
}

function getCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
        x: (clientX - rect.left) * (canvas.width / rect.width),
        y: (clientY - rect.top) * (canvas.height / rect.height)
    };
}

// ===== Zoom & pan kanvas =====
// Zoom/pan adalah transform CSS pada elemen canvas; bitmap kanvas tetap
// resolusi gambar asli, jadi ekspor PNG/PDF tidak berubah. Koordinat tetap
// akurat karena getCanvasCoords membaca getBoundingClientRect, yang sudah
// mencerminkan transform.
let zoomKanvas = 1;
let panKanvas = { x: 0, y: 0 };
const ZOOM_MIN = 1, ZOOM_MAX = 4;
const penunjukAktif = new Map();
let pinchTerakhir = null;

function terapkanZoom() {
    canvas.style.transform = `translate(${panKanvas.x}px, ${panKanvas.y}px) scale(${zoomKanvas})`;
    const btn = document.getElementById('btnResetZoom');
    if (btn) btn.style.display = (zoomKanvas > 1.05 && currentIdx >= 0) ? 'block' : 'none';
}

function resetZoom() {
    zoomKanvas = 1;
    panKanvas = { x: 0, y: 0 };
    terapkanZoom();
}

function batasiPan() {
    const wrap = canvas.parentElement;
    if (!wrap) return;
    const r = wrap.getBoundingClientRect();
    panKanvas.x = Math.max(-r.width, Math.min(r.width, panKanvas.x));
    panKanvas.y = Math.max(-r.height, Math.min(r.height, panKanvas.y));
}

function zoomKeTitik(clientX, clientY, zoomBaru) {
    zoomBaru = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoomBaru));
    if (Math.abs(zoomBaru - zoomKanvas) < 0.001) { batasiPan(); terapkanZoom(); return; }
    // Titik gambar di bawah kursor/jari harus tetap di bawah kursor/jari.
    const sebelum = getCanvasCoords({ clientX, clientY });
    zoomKanvas = zoomBaru;
    terapkanZoom();
    const rect = canvas.getBoundingClientRect();
    const layarX = rect.left + (sebelum.x / canvas.width) * rect.width;
    const layarY = rect.top + (sebelum.y / canvas.height) * rect.height;
    panKanvas.x += clientX - layarX;
    panKanvas.y += clientY - layarY;
    batasiPan();
    terapkanZoom();
}

canvas.addEventListener('wheel', (e) => {
    if (currentIdx < 0) return;
    e.preventDefault();
    const faktor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    zoomKeTitik(e.clientX, e.clientY, zoomKanvas * faktor);
}, { passive: false });

function onPointerDown(e) {
    if (currentIdx < 0) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    penunjukAktif.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (penunjukAktif.size === 2) {
        // Jari kedua menyentuh: mulai gestur cubit. Batalkan drag/penghapus
        // yang sedang berjalan supaya kotak tidak ikut bergeser.
        if (dragAktif && origBox && selectedBubbleIdx >= 0) {
            const b = pages[currentIdx].bubbles[selectedBubbleIdx];
            if (b) { b.x = origBox.x; b.y = origBox.y; b.w = origBox.w; b.h = origBox.h; }
        }
        dragMode = null;
        dragAktif = false;
        if (sedangMenghapus) { sedangMenghapus = false; goresanAktif = null; }
        const dua = [...penunjukAktif.values()];
        pinchTerakhir = {
            jarak: Math.hypot(dua[0].x - dua[1].x, dua[0].y - dua[1].y),
            tengah: { x: (dua[0].x + dua[1].x) / 2, y: (dua[0].y + dua[1].y) / 2 }
        };
        render();
        return;
    }
    if (penunjukAktif.size > 2) return;
    const pos = getCanvasCoords(e);
    if (modeHapus) {
        sedangMenghapus = true;
        posisiKuas = pos;
        const warna = sampleBubbleColor(pos.x - ukuranKuas / 2, pos.y - ukuranKuas / 2, ukuranKuas, ukuranKuas, '#ffffff');
        goresanAktif = { titik: [[pos.x, pos.y]], ukuran: ukuranKuas, warna };
        render();
        return;
    }
    const bubbles = pages[currentIdx].bubbles;

    // Toleransi tangkap handle resize diperbesar dan mengikuti skala layar
    // (px gambar per px layar), supaya mudah ditarik dengan jari di HP.
    const rectKanvas = canvas.getBoundingClientRect();
    const perLayar = rectKanvas.width > 0 ? canvas.width / rectKanvas.width : 1;
    const tol = Math.max(30, 24 * perLayar);

    for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        if (pos.x >= b.x + b.w - tol && pos.x <= b.x + b.w + tol * 0.6 &&
            pos.y >= b.y + b.h - tol && pos.y <= b.y + b.h + tol * 0.6) {
            selectedBubbleIdx = i;
            dragMode = 'resize';
            dragAktif = true;
            dragStart = pos;
            origBox = { ...b };
            renderSidebar();
            render();
            segarkanKontrolGaya();
            return;
        }
        if (pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
            selectedBubbleIdx = i;
            dragMode = 'move';
            dragAktif = true;
            dragStart = pos;
            origBox = { ...b };
            renderSidebar();
            render();
            segarkanKontrolGaya();
            return;
        }
    }
    selectedBubbleIdx = -1;
    renderSidebar();
    render();
    segarkanKontrolGaya();
}

function onPointerMove(e) {
    if (penunjukAktif.has(e.pointerId)) penunjukAktif.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinchTerakhir && penunjukAktif.size >= 2) {
        e.preventDefault();
        const dua = [...penunjukAktif.values()];
        const jarak = Math.hypot(dua[0].x - dua[1].x, dua[0].y - dua[1].y);
        const tengah = { x: (dua[0].x + dua[1].x) / 2, y: (dua[0].y + dua[1].y) / 2 };
        panKanvas.x += tengah.x - pinchTerakhir.tengah.x;
        panKanvas.y += tengah.y - pinchTerakhir.tengah.y;
        if (pinchTerakhir.jarak > 0) zoomKeTitik(tengah.x, tengah.y, zoomKanvas * (jarak / pinchTerakhir.jarak));
        else terapkanZoom();
        pinchTerakhir = { jarak, tengah };
        return;
    }
    if (modeHapus && currentIdx >= 0) {
        const pos = getCanvasCoords(e);
        posisiKuas = pos;
        if (sedangMenghapus && goresanAktif) {
            e.preventDefault();
            goresanAktif.titik.push([pos.x, pos.y]);
        }
        jadwalRenderGeser();
        return;
    }
    if (!dragMode || selectedBubbleIdx < 0) return;
    e.preventDefault();
    const pos = getCanvasCoords(e);
    const dx = pos.x - dragStart.x;
    const dy = pos.y - dragStart.y;
    const b = pages[currentIdx].bubbles[selectedBubbleIdx];

    if (dragMode === 'move') {
        b.x = origBox.x + dx;
        b.y = origBox.y + dy;
    } else if (dragMode === 'resize') {
        b.w = Math.max(30, origBox.w + dx);
        b.h = Math.max(25, origBox.h + dy);
    }
    jadwalRenderGeser();
}

function jadwalRenderGeser() {
    if (rafGeser) return;
    rafGeser = true;
    requestAnimationFrame(() => { rafGeser = false; render(); });
}

function onPointerUp(e) {
    if (e && e.pointerId !== undefined) penunjukAktif.delete(e.pointerId);
    if (pinchTerakhir) {
        if (penunjukAktif.size < 2) pinchTerakhir = null;
        return;
    }
    if (sedangMenghapus) {
        if (goresanAktif && currentIdx >= 0) {
            const p = pages[currentIdx];
            if (!p.hapus) p.hapus = [];
            p.hapus.push(goresanAktif);
        }
        goresanAktif = null;
        sedangMenghapus = false;
        perbaruiTombolUrung();
        segarkanWarnaBubbles();
        render();
        return;
    }
    if (!dragMode) return;
    dragMode = null;
    dragAktif = false;
    // Kotak selesai digeser/diubah ukuran: hitung ulang warna latarnya sekali.
    segarkanWarnaBubbles();
    render();
}

canvas.addEventListener('pointerdown', onPointerDown);
canvas.addEventListener('pointermove', onPointerMove);
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', onPointerUp);
canvas.addEventListener('pointerleave', () => {
    if (posisiKuas) { posisiKuas = null; if (modeHapus) render(); }
});

// ===== Kendali penghapus =====
function alihModeHapus() {
    modeHapus = !modeHapus;
    const btn = document.getElementById('btnModeHapus');
    btn.classList.toggle('btn-aktif', modeHapus);
    btn.textContent = modeHapus ? 'Penghapus: Nyala' : 'Penghapus: Mati';
    canvas.style.cursor = modeHapus ? 'crosshair' : 'default';
    if (!modeHapus) { posisiKuas = null; sedangMenghapus = false; goresanAktif = null; }
    render();
}

function ubahUkuranKuas(v) {
    ukuranKuas = parseInt(v) || 30;
    document.getElementById('ukuranKuasVal').textContent = ukuranKuas;
    if (modeHapus) render();
}

function urungkanHapusan() {
    if (currentIdx < 0) return;
    const p = pages[currentIdx];
    if (p.hapus && p.hapus.length) {
        p.hapus.pop();
        perbaruiTombolUrung();
        segarkanWarnaBubbles();
        render();
    }
}

function perbaruiTombolUrung() {
    const btn = document.getElementById('btnUrungHapus');
    if (!btn) return;
    const n = currentIdx >= 0 && pages[currentIdx].hapus ? pages[currentIdx].hapus.length : 0;
    btn.disabled = n === 0;
}



// ===== Unduh hasil: tingkat ukuran ditanyakan tepat sebelum mengunduh =====
// Maksimal = kualitas tertinggi (JPG 0.95 / PDF memakai PNG tanpa susut).
// Standar = perilaku biasa (JPG 0.92). Minimal = gambar diperkecil 0.6x
// dan JPG 0.7, berkas jauh lebih kecil. PNG selalu tanpa susut.
let formatUnduhMenunggu = null;
function mintaUnduh(format) {
    if (format === 'pdf' ? !pages.length : currentIdx < 0) return;
    formatUnduhMenunggu = format;
    document.getElementById('unduhPanel').style.display = 'flex';
}
function batalUnduh() {
    formatUnduhMenunggu = null;
    document.getElementById('unduhPanel').style.display = 'none';
}
function jalankanUnduh(tingkat) {
    const format = formatUnduhMenunggu;
    batalUnduh();
    if (format === 'png') downloadCurrent(tingkat);
    else if (format === 'jpg') downloadJpg(tingkat);
    else if (format === 'pdf') downloadPdf(tingkat);
}
function kanvasPadaTingkat(tingkat) {
    if (tingkat !== 'minimal') return canvas;
    const kecil = document.createElement('canvas');
    kecil.width = Math.max(1, Math.round(canvas.width * 0.6));
    kecil.height = Math.max(1, Math.round(canvas.height * 0.6));
    kecil.getContext('2d').drawImage(canvas, 0, 0, kecil.width, kecil.height);
    return kecil;
}

function downloadCurrent(tingkat) {
    if (currentIdx < 0) return;
    render(true);
    const link = document.createElement('a');
    const cleanName = pages[currentIdx].name.replace(/\.[^/.]+$/, "");
    link.download = `${cleanName}_Bubble.png`;
    link.href = kanvasPadaTingkat(tingkat).toDataURL('image/png');
    link.click();
    render(false);
}

// ===== Unduh JPG: halaman aktif sebagai satu berkas JPG =====
function downloadJpg(tingkat) {
    if (currentIdx < 0) return;
    render(true);
    const link = document.createElement('a');
    const cleanName = pages[currentIdx].name.replace(/\.[^/.]+$/, "");
    link.download = `${cleanName}_Bubble.jpg`;
    const kualitas = tingkat === 'maksimal' ? 0.95 : (tingkat === 'minimal' ? 0.7 : 0.92);
    link.href = kanvasPadaTingkat(tingkat).toDataURL('image/jpeg', kualitas);
    link.click();
    render(false);
}

// ===== Unduh PDF: semua halaman hasil edit disusun jadi satu PDF =====
async function downloadPdf(tingkat) {
    if (!pages.length) return;
    if (!window.jspdf) { alert('Pustaka pembuat PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.'); return; }
    const btn = document.getElementById('btnPdf');
    btn.disabled = true;
    const idxAwal = currentIdx;
    try {
        const { jsPDF } = window.jspdf;
        let pdf = null;
        for (let i = 0; i < pages.length; i++) {
            setStatus(`Menyusun PDF: halaman ${i + 1} dari ${pages.length}...`);
            currentIdx = i;
            selectedBubbleIdx = -1;
            canvas.width = pages[i].img.width;
            canvas.height = pages[i].img.height;
            render(true);
            const sumber = kanvasPadaTingkat(tingkat);
            const dataUrl = tingkat === 'maksimal' ? sumber.toDataURL('image/png') : sumber.toDataURL('image/jpeg', tingkat === 'minimal' ? 0.7 : 0.92);
            const wmm = pages[i].img.width * 25.4 / 150;
            const hmm = pages[i].img.height * 25.4 / 150;
            const orient = wmm > hmm ? 'landscape' : 'portrait';
            if (!pdf) {
                pdf = new jsPDF({ unit: 'mm', format: [wmm, hmm], orientation: orient, compress: true });
            } else {
                pdf.addPage([wmm, hmm], orient);
            }
            pdf.addImage(dataUrl, tingkat === 'maksimal' ? 'PNG' : 'JPEG', 0, 0, wmm, hmm);
            await new Promise(r => setTimeout(r, 10));
        }
        pdf.save(`${namaDokumen}_Bubble.pdf`);
        setStatus(`PDF tersimpan: ${pages.length} halaman.`);
    } catch (err) {
        alert(err.message);
        setStatus(`Error: ${err.message}`);
    } finally {
        loadPage(idxAwal);
        btn.disabled = false;
    }
}

// ===== Penghapus AI (LaMa, jalan di browser; model Ringan / Besar) =====
// Menghapus teks asli yang menempel di gambar (tulisan tangan, teks miring,
// tulisan di benda) memakai model LaMa Ringan yang berjalan langsung di
// browser pengguna (ONNX Runtime Web). Model diunduh SEKALI dari
// model-penghapus.pages.dev (37 MB, diperiksa hash-nya), lalu disimpan di
// penyimpanan browser (Cache Storage) supaya kunjungan berikutnya langsung
// siap. Tanpa model pun semua fitur lain bekerja seperti biasa.
const PENGHAPUS_BASIS = 'https://model-penghapus.pages.dev';
// Dua model seperti di APK. Model TIDAK wajib diunduh: ia baru diunduh
// sekali saat penghapus pertama kali dipakai, lalu disimpan di peramban.
// Selama saklarnya mati, penghapus tidak mengunduh dan tidak memakai apa pun.
const MODEL_PENGHAPUS = {
    ringan: {
        potongan: ['ringan-00', 'ringan-01'],
        ukuran: 36931151,
        sha256: '4e3b78a253eb4abf21896811c928ffa91214b916e5d6ced24cecdd7999b4aaa1',
        cache: 'penghapus-lama-ringan-v1',
        label: 'Ringan (±37 MB)'
    },
    besar: {
        potongan: ['besar-00', 'besar-01', 'besar-02', 'besar-03', 'besar-04', 'besar-05', 'besar-06', 'besar-07', 'besar-08', 'besar-09'],
        ukuran: 208044816,
        sha256: '1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6',
        cache: 'penghapus-lama-besar-v1',
        label: 'Besar (±208 MB)'
    }
};
let modelPenghapus = localStorage.getItem('bubble_model_penghapus') === 'besar' ? 'besar' : 'ringan';
let penghapusAktif = localStorage.getItem('bubble_penghapus_aktif') !== '0';
const sesiPerModel = {};

function segarkanTombolPenghapus() {
    const b = document.getElementById('btnPenghapusAktif');
    if (b) b.textContent = penghapusAktif ? 'Penghapus AI: Nyala' : 'Penghapus AI: Mati';
    const sel = document.getElementById('penghapusModel');
    if (sel) sel.value = modelPenghapus;
}

function alihPenghapusAktif() {
    penghapusAktif = !penghapusAktif;
    localStorage.setItem('bubble_penghapus_aktif', penghapusAktif ? '1' : '0');
    segarkanTombolPenghapus();
    setStatus(penghapusAktif
        ? 'Penghapus AI dinyalakan.'
        : 'Penghapus AI dimatikan. Modelnya tidak akan diunduh atau dipakai selama mati.');
}

function ubahModelPenghapus(v) {
    modelPenghapus = v === 'besar' ? 'besar' : 'ringan';
    localStorage.setItem('bubble_model_penghapus', modelPenghapus);
    setStatus('Model penghapus: ' + MODEL_PENGHAPUS[modelPenghapus].label + '. Model diunduh sekali saja saat pertama kali dipakai.');
}
const ORT_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.0/dist/';

let sesiPenghapus = null;
let sedangHapusAi = false;

function muatSkripOrt() {
    if (window.ort) return Promise.resolve();
    return new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = ORT_CDN + 'ort.min.js';
        s.onload = () => {
            ort.env.wasm.wasmPaths = ORT_CDN;
            res();
        };
        s.onerror = () => rej(new Error('Pustaka mesin AI gagal dimuat. Periksa koneksi internet.'));
        document.head.appendChild(s);
    });
}

async function ambilBerkasModel(kunciModel) {
    const info = MODEL_PENGHAPUS[kunciModel];
    // Coba dari penyimpanan browser dulu (sudah pernah diunduh).
    try {
        const cache = await caches.open(info.cache);
        const cocok = await cache.match('model');
        if (cocok) {
            const buf = await cocok.arrayBuffer();
            if (buf.byteLength === info.ukuran) return new Uint8Array(buf);
        }
    } catch (e) {}
    // Unduh potongan demi potongan sambil melaporkan kemajuan.
    const potongan = [];
    let total = 0;
    for (const nama of info.potongan) {
        const res = await fetch(PENGHAPUS_BASIS + '/' + nama);
        if (!res.ok) throw new Error('Gagal mengunduh model (' + res.status + '). Periksa internet lalu coba lagi.');
        const buf = await res.arrayBuffer();
        potongan.push(new Uint8Array(buf));
        total += buf.byteLength;
        setStatus(`Mengunduh model penghapus ${kunciModel}... ${Math.round(total / 1048576)} dari ${Math.round(info.ukuran / 1048576)} MB (sekali saja)`);
    }
    const gabung = new Uint8Array(total);
    let off = 0;
    for (const p of potongan) { gabung.set(p, off); off += p.length; }
    const hashBuf = await crypto.subtle.digest('SHA-256', gabung);
    const hash = [...new Uint8Array(hashBuf)].map(b => b.toString(16).padStart(2, '0')).join('');
    if (total !== info.ukuran || hash !== info.sha256) {
        throw new Error('Berkas model tidak utuh. Silakan coba lagi.');
    }
    try {
        const cache = await caches.open(info.cache);
        await cache.put('model', new Response(gabung, { headers: { 'Content-Type': 'application/octet-stream' } }));
    } catch (e) {}
    return gabung;
}

async function siapkanPenghapus() {
    if (sesiPerModel[modelPenghapus]) { sesiPenghapus = sesiPerModel[modelPenghapus]; return; }
    await muatSkripOrt();
    const berkas = await ambilBerkasModel(modelPenghapus);
    setStatus('Menyiapkan penghapus AI...');
    sesiPerModel[modelPenghapus] = await ort.InferenceSession.create(berkas, { executionProviders: ['wasm'] });
    sesiPenghapus = sesiPerModel[modelPenghapus];
}

// Menghapus teks di dalam box (koordinat piksel gambar asli) dari kanvas
// sumber. Resepnya sama dengan versi APK: potong daerah + tepian, topeng
// dari piksel huruf, model menggambar ulang, tempel balik daerah bertopeng.
async function hapusTeksAi(sumber, box) {
    const W = sumber.width, H = sumber.height;
    const tepi = Math.max(28, Math.round(0.45 * Math.max(box.w, box.h)));
    const cx0 = Math.max(0, Math.floor(box.x - tepi)), cy0 = Math.max(0, Math.floor(box.y - tepi));
    const cx1 = Math.min(W, Math.ceil(box.x + box.w + tepi)), cy1 = Math.min(H, Math.ceil(box.y + box.h + tepi));
    const cw = cx1 - cx0, ch = cy1 - cy0;
    const crop = document.createElement('canvas'); crop.width = cw; crop.height = ch;
    const cctx = crop.getContext('2d', { willReadFrequently: true });
    cctx.drawImage(sumber, cx0, cy0, cw, ch, 0, 0, cw, ch);
    const imgData = cctx.getImageData(0, 0, cw, ch);
    const px = imgData.data;

    let mask = new Uint8Array(cw * ch);
    const kx = Math.round(box.x - cx0), ky = Math.round(box.y - cy0);
    const kw = Math.round(box.w), kh = Math.round(box.h);
    let gelap = 0, totalLum = 0;
    for (let j = 0; j < kh; j++) for (let i = 0; i < kw; i++) {
        const p = ((ky + j) * cw + (kx + i)) * 4;
        const lum = (px[p] * 299 + px[p + 1] * 587 + px[p + 2] * 114) / 1000;
        totalLum += lum; if (lum < 205) gelap++;
    }
    const rata = totalLum / (kw * kh);
    const hurufTerang = gelap < kw * kh * 0.02 && rata < 110;
    for (let j = 0; j < kh; j++) for (let i = 0; i < kw; i++) {
        const p = ((ky + j) * cw + (kx + i)) * 4;
        const lum = (px[p] * 299 + px[p + 1] * 587 + px[p + 2] * 114) / 1000;
        if (hurufTerang ? lum > 150 : lum < 205) mask[(ky + j) * cw + (kx + i)] = 1;
    }
    // Pilah bentuk huruf saja: buang gumpalan terlalu kecil (titik pola)
    // dan gumpalan raksasa (gambar latar), supaya yang terhapus hanya
    // hurufnya — gambar di luar huruf tidak disentuh sama sekali. Bila
    // pilahan kosong (mis. satu huruf raksasa), topeng awal dipakai lagi.
    {
        const luasKotak = kw * kh;
        const skalaHalaman = sumber.width / 900;
        const minLuas = Math.max(12, Math.round(25 * skalaHalaman * skalaHalaman));
        const maksLuas = luasKotak * 0.45;
        const label = new Int32Array(cw * ch).fill(-1);
        const hasil = new Uint8Array(cw * ch);
        const tumpukan = [];
        let nomor = 0;
        let terpakai = 0;
        for (let s = 0; s < cw * ch; s++) {
            if (!mask[s] || label[s] >= 0) continue;
            const anggota = [];
            tumpukan.length = 0;
            tumpukan.push(s);
            label[s] = nomor;
            while (tumpukan.length) {
                const p = tumpukan.pop();
                anggota.push(p);
                const px2 = p % cw, py2 = (p / cw) | 0;
                for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
                    if (dj === 0 && di === 0) continue;
                    const jj = py2 + dj, ii = px2 + di;
                    if (jj < 0 || jj >= ch || ii < 0 || ii >= cw) continue;
                    const q = jj * cw + ii;
                    if (mask[q] && label[q] < 0) { label[q] = nomor; tumpukan.push(q); }
                }
            }
            if (anggota.length >= minLuas && anggota.length <= maksLuas) {
                for (const p of anggota) hasil[p] = 1;
                terpakai += anggota.length;
            }
            nomor++;
        }
        if (terpakai >= luasKotak * 0.01) mask = hasil;
    }
    for (let t = 0; t < 2; t++) {
        const baru = new Uint8Array(mask);
        for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
            if (mask[j * cw + i]) continue;
            let kena = false;
            for (let dj = -1; dj <= 1 && !kena; dj++) for (let di = -1; di <= 1; di++) {
                const jj = j + dj, ii = i + di;
                if (jj >= 0 && jj < ch && ii >= 0 && ii < cw && mask[jj * cw + ii]) { kena = true; break; }
            }
            if (kena) baru[j * cw + i] = 1;
        }
        mask = baru;
    }

    const c512 = document.createElement('canvas'); c512.width = c512.height = 512;
    const x512 = c512.getContext('2d', { willReadFrequently: true });
    x512.drawImage(crop, 0, 0, 512, 512);
    const d512 = x512.getImageData(0, 0, 512, 512).data;
    const imgArr = new Float32Array(3 * 512 * 512);
    for (let i = 0; i < 512 * 512; i++) {
        imgArr[i] = d512[i * 4] / 255;
        imgArr[512 * 512 + i] = d512[i * 4 + 1] / 255;
        imgArr[2 * 512 * 512 + i] = d512[i * 4 + 2] / 255;
    }
    const mCanvas = document.createElement('canvas'); mCanvas.width = cw; mCanvas.height = ch;
    const mctx = mCanvas.getContext('2d', { willReadFrequently: true });
    const mImg = mctx.createImageData(cw, ch);
    for (let i = 0; i < cw * ch; i++) {
        const v = mask[i] ? 255 : 0;
        mImg.data[i * 4] = v; mImg.data[i * 4 + 1] = v; mImg.data[i * 4 + 2] = v; mImg.data[i * 4 + 3] = 255;
    }
    mctx.putImageData(mImg, 0, 0);
    const m512 = document.createElement('canvas'); m512.width = m512.height = 512;
    const mx = m512.getContext('2d', { willReadFrequently: true });
    mx.imageSmoothingEnabled = false;
    mx.drawImage(mCanvas, 0, 0, 512, 512);
    const dm = mx.getImageData(0, 0, 512, 512).data;
    const maskArr = new Float32Array(512 * 512);
    for (let i = 0; i < 512 * 512; i++) maskArr[i] = dm[i * 4] > 127 ? 1 : 0;

    const hasil = await sesiPenghapus.run({
        image: new ort.Tensor('float32', imgArr, [1, 3, 512, 512]),
        mask: new ort.Tensor('float32', maskArr, [1, 1, 512, 512])
    });
    const out = hasil[Object.keys(hasil)[0]].data;

    const oCanvas = document.createElement('canvas'); oCanvas.width = oCanvas.height = 512;
    const octx = oCanvas.getContext('2d', { willReadFrequently: true });
    const oImg = octx.createImageData(512, 512);
    for (let i = 0; i < 512 * 512; i++) {
        oImg.data[i * 4] = Math.max(0, Math.min(255, Math.round(out[i])));
        oImg.data[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(out[512 * 512 + i])));
        oImg.data[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(out[2 * 512 * 512 + i])));
        oImg.data[i * 4 + 3] = 255;
    }
    octx.putImageData(oImg, 0, 0);
    const rCanvas = document.createElement('canvas'); rCanvas.width = cw; rCanvas.height = ch;
    const rctx = rCanvas.getContext('2d', { willReadFrequently: true });
    rctx.drawImage(oCanvas, 0, 0, cw, ch);
    const resData = rctx.getImageData(0, 0, cw, ch).data;

    const aCanvas = document.createElement('canvas'); aCanvas.width = cw; aCanvas.height = ch;
    const actx = aCanvas.getContext('2d', { willReadFrequently: true });
    actx.filter = 'blur(2px)';
    actx.drawImage(mCanvas, 0, 0);
    actx.filter = 'none';
    const aData = actx.getImageData(0, 0, cw, ch).data;

    const outData = cctx.createImageData(cw, ch);
    for (let i = 0; i < cw * ch; i++) {
        const a = aData[i * 4] / 255;
        outData.data[i * 4] = px[i * 4] * (1 - a) + resData[i * 4] * a;
        outData.data[i * 4 + 1] = px[i * 4 + 1] * (1 - a) + resData[i * 4 + 1] * a;
        outData.data[i * 4 + 2] = px[i * 4 + 2] * (1 - a) + resData[i * 4 + 2] * a;
        outData.data[i * 4 + 3] = 255;
    }
    cctx.putImageData(outData, 0, 0);
    sumber.getContext('2d').drawImage(crop, cx0, cy0);
}

async function jalankanPenghapusAi() {
    if (currentIdx < 0 || sedangHapusAi) return;
    if (!penghapusAktif) {
        alert('Penghapus mati. Nyalakan dulu lewat tombol "Penghapus AI: Mati" di panel Penghapus tulisan.');
        setStatus('Penghapus AI sedang mati.');
        return;
    }
    const page = pages[currentIdx];
    const idx = selectedBubbleIdx;
    if (idx < 0 || !page.bubbles[idx]) {
        setStatus('Pilih dulu dialog atau teks bebas yang mau dihapus teks aslinya.');
        return;
    }
    const b = page.bubbles[idx];
    const btn = document.getElementById('btnHapusAi');
    sedangHapusAi = true;
    btn.disabled = true;
    btn.textContent = 'Menghapus...';
    try {
        await siapkanPenghapus();
        setStatus(`Menghapus teks asli dialog #${idx + 1} dengan AI... (bisa belasan detik, sabar ya)`);
        const kerja = document.createElement('canvas');
        kerja.width = page.img.width;
        kerja.height = page.img.height;
        kerja.getContext('2d').drawImage(page.img, 0, 0);
        await hapusTeksAi(kerja, { x: b.x, y: b.y, w: b.w, h: b.h });
        const dataUrl = kerja.toDataURL('image/png');
        page.img = await loadImage(dataUrl);
        page.base64 = dataUrl.split(',')[1];
        page.mime = 'image/png';
        b.sudahHapus = true;
        segarkanWarnaBubbles();
        render();
        setStatus(`Teks asli dialog #${idx + 1} terhapus. Tinggal terjemahannya di gambar yang bersih.`);
    } catch (e) {
        alert('Penghapus AI gagal: ' + e.message);
        setStatus('Penghapus AI gagal: ' + e.message);
    } finally {
        sedangHapusAi = false;
        btn.disabled = false;
        btn.textContent = 'Penghapus AI';
    }
}

// Samakan tampilan saklar + pilihan model penghapus dengan simpanan peramban
// (dijalankan paling akhir, sesudah semua deklarasi siap).
segarkanTombolPenghapus();

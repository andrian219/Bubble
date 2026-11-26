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

// BubbleTL: tanpa server; panggilan AI langsung dari browser memakai kunci pengguna.

// ===== Kunci API milik pengguna sendiri =====
// BubbleTL tidak punya server dan tidak ada login. Setiap pengguna memakai
// kunci API AI miliknya sendiri, dari penyedia apa pun: cukup tulis NAMA
// (bebas) dan KUNCI-nya. Maksimal 5 kunci seluruhnya. Kunci hanya tersimpan
// di browser ini (localStorage) dan hanya dikirim ke penyedia yang sesuai.
// Penyedia dikenali otomatis dari bentuk kunci (Gemini diawali "AIza",
// Groq diawali "gsk_") atau dari nama yang ditulis pengguna (mis. nama
// mengandung "OpenRouter" atau "OpenAI").
const MAKS_KUNCI = 5;
const MODEL_GEMINI_AUTO = ["gemini-3.6-flash", "gemini-3-flash-preview", "gemini-3.8-flash"];
const MODEL_GROQ = "qwen/qwen3.8-27b";
const MODEL_OPENAI = "gpt-4o-mini";
const MODEL_OPENROUTER = "openai/gpt-4o-mini";
const jedaMs = (ms) => new Promise(r => setTimeout(r, ms));

function daftarKunci() {
    try {
        const s = JSON.parse(localStorage.getItem('bubbletl_keys') || 'null');
        if (Array.isArray(s)) return s.filter(e => e && e.kunci).slice(0, MAKS_KUNCI);
        if (s && typeof s === 'object') {
            // Migrasi format lama (per penyedia) ke format daftar nama+kunci.
            const hasil = [];
            (s.gemini || []).forEach((k, i) => hasil.push({ nama: 'Gemini ' + (i + 1), kunci: k }));
            (s.groq || []).forEach((k, i) => hasil.push({ nama: 'Groq ' + (i + 1), kunci: k }));
            const potong = hasil.slice(0, MAKS_KUNCI);
            localStorage.setItem('bubbletl_keys', JSON.stringify(potong));
            return potong;
        }
    } catch (e) {}
    return [];
}
function simpanKunci(daftar) { localStorage.setItem('bubbletl_keys', JSON.stringify(daftar.slice(0, MAKS_KUNCI))); }
function samarkanKunci(k) { return k.length <= 10 ? '••••••' : k.slice(0, 6) + '••••' + k.slice(-4); }

function deteksiPenyedia(e) {
    const k = (e.kunci || '').trim();
    const n = (e.nama || '').toLowerCase();
    if (k.startsWith('AIza')) return 'gemini';
    if (k.startsWith('gsk_')) return 'groq';
    if (/openrouter/.test(n)) return 'openrouter';
    if (/openai|gpt/.test(n)) return 'openai';
    if (k.startsWith('sk-')) return 'openai';
    if (/gemini|google/.test(n)) return 'gemini';
    if (/groq/.test(n)) return 'groq';
    return '';
}
const LABEL_PENYEDIA = { gemini: 'Gemini', groq: 'Groq', openai: 'OpenAI', openrouter: 'OpenRouter', '': 'tidak dikenali' };

function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ===== Catatan pemakaian lokal (hanya di perangkat ini) =====
function ambilPemakaian() {
    const hari = new Date().toLocaleDateString('en-CA');
    let p = null;
    try { p = JSON.parse(localStorage.getItem('bubbletl_usage') || 'null'); } catch (e) {}
    if (!p || p.tanggal !== hari || typeof p.per !== 'object' || !p.per) p = { tanggal: hari, per: {} };
    return p;
}
function catatPemakaian(nama) {
    const p = ambilPemakaian();
    p.per[nama] = (p.per[nama] || 0) + 1;
    localStorage.setItem('bubbletl_usage', JSON.stringify(p));
    muatPanelPemakaian();
}
function muatPanelPemakaian() {
    const box = document.getElementById('panelLimitIsi');
    if (!box) return;
    const p = ambilPemakaian();
    const daftar = daftarKunci();
    if (!daftar.length) {
        box.innerHTML = '<p>Belum ada kunci tersimpan. Tambahkan lewat tombol "Kunci API" di atas.</p>';
        return;
    }
    box.innerHTML = daftar.map(e =>
        `<div class="limit-row"><span>${escapeHtml(e.nama)}</span><b>${p.per[e.nama] || 0} permintaan</b></div>`
    ).join('') + '<p style="color:var(--muted); font-size:0.75rem;">Catatan lokal di perangkat ini, terhitung sejak tengah malam. Sebagai patokan, jatah gratis Gemini kira-kira 20 permintaan per hari untuk tiap model pada tiap kunci; kalau satu kunci habis, BubbleTL otomatis mencoba kunci berikutnya.</p>';
}

// ===== Panel kunci API lokal =====
function bukaPanelKunci() {
    document.getElementById('keyPanel').style.display = 'flex';
    muatDaftarKunci();
}
function tutupPanelKunci() { document.getElementById('keyPanel').style.display = 'none'; }
function muatDaftarKunci() {
    const box = document.getElementById('daftarKunci');
    const daftar = daftarKunci();
    if (!daftar.length) { box.innerHTML = '<p>Belum ada kunci.</p>'; return; }
    box.innerHTML = `<p>${daftar.length} dari ${MAKS_KUNCI} kunci tersimpan</p>` + daftar.map((e, i) =>
        `<div class="kunci-item"><div class="kunci-nama"><span>${escapeHtml(e.nama)}</span><button class="btn-hapus" onclick="hapusKunciLokal(${i})">Hapus</button></div><div class="kunci-meta">${escapeHtml(samarkanKunci(e.kunci))} · Terdeteksi: ${LABEL_PENYEDIA[deteksiPenyedia(e)]}</div></div>`
    ).join('');
}
function tambahKunciDariForm() {
    const inputNama = document.getElementById('namaKunci');
    const input = document.getElementById('nilaiKunci');
    const nilai = input.value.trim();
    if (!nilai) { alert('Tempel dulu kunci API-nya.'); return; }
    const daftar = daftarKunci();
    if (daftar.some(e => e.kunci === nilai)) { alert('Kunci ini sudah tersimpan.'); return; }
    if (daftar.length >= MAKS_KUNCI) { alert(`Maksimal ${MAKS_KUNCI} kunci seluruhnya.`); return; }
    let nama = inputNama.value.trim();
    if (!nama) {
        const label = LABEL_PENYEDIA[deteksiPenyedia({ nama: '', kunci: nilai })];
        nama = (label === 'tidak dikenali' ? 'Kunci' : label) + ' ' + (daftar.length + 1);
    }
    daftar.push({ nama, kunci: nilai });
    simpanKunci(daftar);
    inputNama.value = '';
    input.value = '';
    muatDaftarKunci();
    muatPanelPemakaian();
    setStatus('Kunci API tersimpan di browser ini.');
}
function hapusKunciLokal(idx) {
    if (!confirm('Hapus kunci ini dari browser ini?')) return;
    const daftar = daftarKunci();
    daftar.splice(idx, 1);
    simpanKunci(daftar);
    muatDaftarKunci();
    muatPanelPemakaian();
}

// ===== Mesin AI: panggilan langsung dari browser ke penyedia =====
async function cobaGemini(kunci, model, contents, generationConfig) {
    let res, data;
    try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(kunci)}`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents, generationConfig })
        });
        data = await res.json().catch(() => null);
    } catch (e) {
        return { ok: false, overload: true, status: 502, pesan: 'Tidak bisa menghubungi server Google: ' + e.message };
    }
    if (res.ok && data && !data.error) return { ok: true, data };
    const pesan = (data && data.error && data.error.message) || `HTTP ${res.status}`;
    if (/location is not supported/i.test(pesan)) return { ok: false, overload: true, lokasiDitolak: true, status: res.status, pesan: 'Gemini menolak lokasi koneksimu: ' + pesan };
    if ((res.status === 400 && /api key not valid|API_KEY_INVALID/i.test(pesan)) || res.status === 401 || res.status === 403)
        return { ok: false, overload: true, kunciMati: true, status: res.status, pesan: 'Satu kunci Gemini ditolak (tidak sah / tidak ada izin): ' + pesan };
    if (res.status === 429 || res.status === 503 || res.status >= 500)
        return { ok: false, overload: true, status: res.status, pesan };
    return { ok: false, overload: false, status: res.status, pesan };
}

function geminiKeOpenAI(contents) {
    const parts = (contents && contents[0] && contents[0].parts) || [];
    const konten = [];
    for (const p of parts) {
        if (p.text) konten.push({ type: 'text', text: p.text });
        else if (p.inline_data) konten.push({ type: 'image_url', image_url: { url: `data:${p.inline_data.mime_type};base64,${p.inline_data.data}` } });
    }
    return [{ role: 'user', content: konten }];
}
function bungkusGemini(teks) {
    const bersih = (teks || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    return { candidates: [{ content: { role: 'model', parts: [{ text: bersih }] } }] };
}
// Untuk penyedia bergaya OpenAI (Groq, OpenAI, OpenRouter).
async function cobaKompatibel(kunci, url, model, contents, generationConfig, label) {
    const payload = { model, messages: geminiKeOpenAI(contents), max_tokens: 4096 };
    if (generationConfig && typeof generationConfig.temperature === 'number') payload.temperature = generationConfig.temperature;
    let res, data;
    try {
        res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + kunci },
            body: JSON.stringify(payload)
        });
        data = await res.json().catch(() => null);
    } catch (e) {
        return { ok: false, overload: true, status: 502, pesan: `Tidak bisa menghubungi server ${label}: ` + e.message };
    }
    if (res.ok && data && data.choices && data.choices[0] && data.choices[0].message)
        return { ok: true, data: bungkusGemini(data.choices[0].message.content) };
    const pesan = (data && data.error && (data.error.message || data.error)) || `HTTP ${res.status}`;
    return { ok: false, overload: res.status === 429 || res.status === 503 || res.status >= 500 || res.status === 401 || res.status === 403, status: res.status, pesan: `${label}: ` + pesan };
}

// Rantai pemanggilan: kunci dicoba satu per satu mengikuti urutan daftar.
// Kunci Gemini menjalankan rantai modelnya; kunci lain satu panggilan.
// Mengembalikan data berbentuk respons Gemini, sama seperti versi server dulu.
async function panggilAI(body) {
    const { contents, generationConfig } = body;
    const models = body.model && body.model !== 'auto' ? [body.model] : MODEL_GEMINI_AUTO;
    const daftar = daftarKunci();
    if (!daftar.length) {
        bukaPanelKunci();
        throw new Error('Belum ada kunci API. Tambahkan kunci API milikmu (dari penyedia AI apa pun) lewat tombol "Kunci API" di atas.');
    }
    let pesanTerakhir = '';
    let adaDikenali = false;
    let lokasiDitolak = false;
    for (const e of daftar) {
        const p = deteksiPenyedia(e);
        if (!p) continue;
        adaDikenali = true;
        if (p === 'gemini') {
            if (lokasiDitolak) continue;
            let kunciMati = false;
            for (const model of models) {
                if (kunciMati || lokasiDitolak) break;
                for (let coba = 1; coba <= 2; coba++) {
                    const r = await cobaGemini(e.kunci, model, contents, generationConfig);
                    if (r.ok) { catatPemakaian(e.nama); return r.data; }
                    pesanTerakhir = r.pesan;
                    if (r.lokasiDitolak) { lokasiDitolak = true; break; }
                    if (r.kunciMati) { kunciMati = true; break; }
                    if (!r.overload) throw new Error(r.pesan);
                    if (coba < 2) await jedaMs(2500);
                }
            }
        } else {
            const r = p === 'groq'
                ? await cobaKompatibel(e.kunci, 'https://api.groq.com/openai/v1/chat/completions', MODEL_GROQ, contents, generationConfig, 'Groq')
                : p === 'openai'
                ? await cobaKompatibel(e.kunci, 'https://api.openai.com/v1/chat/completions', MODEL_OPENAI, contents, generationConfig, 'OpenAI')
                : await cobaKompatibel(e.kunci, 'https://openrouter.ai/api/v1/chat/completions', MODEL_OPENROUTER, contents, generationConfig, 'OpenRouter');
            if (r.ok) { catatPemakaian(e.nama); return r.data; }
            pesanTerakhir = r.pesan;
            if (!r.overload) throw new Error(r.pesan);
        }
    }
    if (!adaDikenali) throw new Error('Penyedia AI tidak dikenali dari nama atau bentuk kuncimu. Tulis nama penyedianya pada nama kunci (mis. Gemini, Groq, OpenAI, atau OpenRouter).');
    throw new Error('Semua kunci sudah dicoba. Pesan terakhir: ' + (pesanTerakhir || 'tidak diketahui'));
}

muatPanelPemakaian();

function setStatus(msg) {
    statusText.textContent = msg;
}

let namaDokumen = 'BubbleTL';

document.getElementById('fileInput').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    setStatus(`Memuat ${files.length} berkas...`);
    pages = [];
    namaDokumen = files[0].name.replace(/\.[^/.]+$/, "") || 'BubbleTL';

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
    document.getElementById('btnPdf').disabled = !hasPage;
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

const GAYA_ID = `TRANSLATION STYLE (mandatory):
- Write natural, casual everyday Indonesian, the way young Indonesians actually talk. Never stiff, formal, or textbook-like.
- Always use "aku" and "kamu" for first and second person. Never "saya", "Anda", "gue", or "lu".
- Prefer everyday words over formal ones: "kenapa" not "mengapa"; avoid "hendak" and stiff phrasing when a simpler everyday word works.
- Preserve the original emotion, tone, jokes, and teasing exactly. If a line is playful, embarrassed, or angry, the translation must sound that way too.
- Laughter is written "HAHAHA" or "HEH HEH", never "wkwk".
- Keep Japanese honorifics and suffixes (-san, -kun, -chan, senpai, sensei) and all character names untranslated.
- Keep lines short and punchy so they fit speech bubbles. Never drop meaning; rephrase more concisely instead.
- Indonesian chat particles like "sih", "kok", "deh", "dong" may be used sparingly to make dialogue sound alive.
- Sound effects (SFX lettering) are not translated.`;

const GAYA_EN = `TRANSLATION STYLE (mandatory):
- Write natural, casual everyday English, the way native speakers actually talk in comics. Never stiff, formal, or textbook-like.
- Use contractions ("don't", "can't", "I'm") and plain everyday words whenever the original tone is casual.
- Preserve the original emotion, tone, jokes, and teasing exactly. If a line is playful, embarrassed, or angry, the translation must sound that way too.
- Laughter is written "HAHAHA" or "HEH HEH".
- Keep Japanese honorifics and suffixes (-san, -kun, -chan, senpai, sensei) and all character names untranslated.
- Keep lines short and punchy so they fit speech bubbles. Never drop meaning; rephrase more concisely instead.
- Sound effects (SFX lettering) are not translated.`;

async function processPageWithAI(pageObj) {
    const lang = document.getElementById('langSelect').value;
    const selectedModel = document.getElementById('modelSelect').value;
    const targetEl = document.getElementById('targetSelect');
    const target = targetEl ? targetEl.value : 'id';
    try { localStorage.setItem('bubbletl_target', target); } catch (e) {}
    const namaTarget = target === 'en' ? 'English' : 'Indonesian';
    const gaya = target === 'en' ? GAYA_EN : GAYA_ID;
    const prompt = `You are a professional manga/comic scanlation OCR and translator.
Detect ALL speech bubbles, thought bubbles, narration boxes, and dialogue text on this page (Source language: ${lang}).
For each bubble:
1. "box_2d": normalized [ymin, xmin, ymax, xmax] (0 to 1000) tightly enclosing the original text inside the bubble.
2. "original": exact original text.
3. "translated": the ${namaTarget} translation, following the TRANSLATION STYLE below.
4. "bg_color": hex color of the bubble background (e.g. "#FFFFFF" or "#000000").
5. "text_color": contrasting hex text color ("#000000" or "#FFFFFF").

${gaya}

Return ONLY a valid JSON array.`;

    setStatus(`Memproses dengan AI...`);
    const data = await panggilAI({
        model: selectedModel,
        contents: [{
            parts: [
                { text: prompt },
                { inline_data: { mime_type: pageObj.mime, data: pageObj.base64 } }
            ]
        }],
        generationConfig: {
            response_mime_type: "application/json",
            temperature: 0.5
        }
    });

    const teksMentah = (data.candidates[0].content.parts || []).map(p => p.text || '').join('');
    const parsed = JSON.parse(teksMentah);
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
            text_color: b.text_color || "#000000"
        };
    });
}

async function translateCurrent() {
    if (currentIdx < 0) return;
    const btn = document.getElementById('btnTranslate');
    btn.disabled = true;
    setStatus(`Menerjemahkan halaman ${currentIdx + 1}...`);

    try {
        await processPageWithAI(pages[currentIdx]);
        renderSidebar();
        segarkanWarnaBubbles();
        render();
        segarkanKontrolGaya();
        setStatus(`Halaman ${currentIdx + 1} selesai (${pages[currentIdx].bubbles.length} dialog).`);
    } catch (err) {
        alert(err.message);
        setStatus(`Error: ${err.message}`);
    } finally {
        btn.disabled = false;
    }
}

async function translateAll() {
    const btn = document.getElementById('btnBatch');
    btn.disabled = true;
    try {
        for (let i = 0; i < pages.length; i++) {
            setStatus(`Memproses batch: halaman ${i + 1} dari ${pages.length}...`);
            await processPageWithAI(pages[i]);
            if (i === currentIdx) {
                renderSidebar();
                segarkanWarnaBubbles();
                render();
            }
        }
        loadPage(currentIdx);
        setStatus(`Semua ${pages.length} halaman selesai diterjemahkan!`);
    } catch (err) {
        alert(err.message);
        setStatus(`Terhenti: ${err.message}`);
    } finally {
        btn.disabled = false;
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
    outline: true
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
        outline: document.getElementById('useOutline').checked
    }[kunci];
    const b = targetDialog();
    if (b) {
        if (!b.gaya) b.gaya = {};
        b.gaya[kunci] = nilai;
    } else {
        gayaUmum[kunci] = nilai;
    }
    if (kunci === 'pad') segarkanWarnaBubbles();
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

        ctx.save();
        if (bBlur > 0 && !dragAktif) ctx.filter = `blur(${bBlur}px)`;
        ctx.fillStyle = bgColor;
        ctx.beginPath();
        ctx.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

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

// ===== Kendali penghapus + panel keterangan limit =====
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


function downloadCurrent() {
    if (currentIdx < 0) return;
    render(true);
    const link = document.createElement('a');
    const cleanName = pages[currentIdx].name.replace(/\.[^/.]+$/, "");
    link.download = `${cleanName}_BubbleTL.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    render(false);
}

// ===== Unduh PDF: semua halaman hasil edit disusun jadi satu PDF =====
async function downloadPdf() {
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
            const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
            const wmm = pages[i].img.width * 25.4 / 150;
            const hmm = pages[i].img.height * 25.4 / 150;
            const orient = wmm > hmm ? 'landscape' : 'portrait';
            if (!pdf) {
                pdf = new jsPDF({ unit: 'mm', format: [wmm, hmm], orientation: orient, compress: true });
            } else {
                pdf.addPage([wmm, hmm], orient);
            }
            pdf.addImage(dataUrl, 'JPEG', 0, 0, wmm, hmm);
            await new Promise(r => setTimeout(r, 10));
        }
        pdf.save(`${namaDokumen}_BubbleTL.pdf`);
        setStatus(`PDF tersimpan: ${pages.length} halaman.`);
    } catch (err) {
        alert(err.message);
        setStatus(`Error: ${err.message}`);
    } finally {
        loadPage(idxAwal);
        btn.disabled = false;
    }
}
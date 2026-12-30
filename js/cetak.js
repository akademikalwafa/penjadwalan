/* =====================================================================
   PENJADWALAN AL WAFA — cetak.js
   Mesin pratinjau & cetak: satu dokumen = satu lembar A4 (huruf mengecil
   otomatis), pratinjau wajib, Cetak (browser), Unduh PDF (dari tampilan
   pratinjau → identik), simpan otomatis ke Drive, QR verifikasi.
   Berisi juga pembuat semua dokumen cetak (Doc.*).
   ===================================================================== */
'use strict';
const Cetak = {
  st: null,
  kode(prefix) { return (prefix || 'DOK') + '-' + uid(10); },
  logo() { const l = DB.raw.Aset && DB.raw.Aset.logo; return l ? '<img src="' + l + '" alt="Logo">' : LOGO_SVG; },
  qr(kode) { return '<img class="qr" data-qr="' + attr(Dom.urlVerif(kode)) + '" alt="QR verifikasi">'; },
  halaman(isi, land, kelas, o) { o = o || {};
    /* (v1.9) kop satu halaman penuh: gambar kop menjadi latar tepi-ke-tepi, isi dokumen di antara kepala & hiasan bawah */
    let latar = '', gaya = '';
    const mk = /<i class="kop-hal" data-a="([\d.]+)" data-b="([\d.]+)" data-s="([\d.]+)"><\/i>/.exec(isi), src = mk && (DB.raw.Aset || {}).kophal;
    if (src) {
      const a = +mk[1], b = +mk[2], sm = +mk[3];
      if (land) { latar = '<div class="kop-latar land" style="background-image:url(&quot;' + src + '&quot;)"></div>'; gaya = ' style="inset:' + (a * 297 / 210).toFixed(1) + 'mm ' + sm + 'mm 9mm"'; }
      else { latar = '<img class="kop-latar" src="' + src + '" alt="">'; gaya = ' style="inset:' + a + 'mm ' + sm + 'mm ' + b + 'mm"'; }
    }
    return '<div class="a4 ' + (land ? 'land ' : '') + (kelas || '') + (src ? ' kop-penuh' : '') + '" data-fs="' + (o.fs || 11) + '" data-min="' + (o.min || 6) + '">' + latar + '<div class="a4-in"' + gaya + '>' + isi + '</div>' + (o.luar || '') + (o.draf ? '<div class="draf-mark">DRAF</div>' : '') + '</div>'; },
  async isiQr(root) {
    const imgs = $$('img[data-qr]', root).filter(i => !i.getAttribute('src'));
    if (!imgs.length) return;
    try { await Lib.qr(); } catch (e) { return; }
    const cache = {};
    imgs.forEach(img => {
      const t = img.dataset.qr;
      if (!cache[t]) { const q = qrcode(0, 'M'); q.addData(t); q.make(); cache[t] = q.createDataURL(4, 2); }
      img.src = cache[t];
    });
  },
  async tungguGambar(root) {
    try { await document.fonts.ready; } catch (e) {}
    await Promise.all($$('img', root).map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })));
  },
  /** Kecilkan huruf sampai isi pas satu lembar (pencarian biner). */
  fit(pg) {
    const inn = pg.querySelector('.a4-in'), base = num(pg.dataset.fs, 11), min = num(pg.dataset.min, 6);
    const vOk = () => inn.scrollHeight <= inn.clientHeight + 1, hOk = () => inn.scrollWidth <= inn.clientWidth + 2;
    inn.style.setProperty('--fs', base + 'px');
    if (vOk() && hOk()) return { fs: base, ok: true };
    /* bila di huruf terkecil pun lebar tetap meluap, luapan itu bukan soal ukuran huruf → abaikan lebar */
    inn.style.setProperty('--fs', min + 'px');
    const pakaiH = hOk(), muat = () => vOk() && (!pakaiH || hOk());
    let lo = min, hi = base;
    for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; inn.style.setProperty('--fs', mid + 'px'); if (muat()) lo = mid; else hi = mid; }
    inn.style.setProperty('--fs', lo + 'px');
    return { fs: Math.round(lo * 10) / 10, ok: muat() };
  },


  /* ---------------- pratinjau ---------------- */
  async buka(o) {
    this.st = { o, orient: o.orientasi || 'auto', zoom: 0, docs: [], kode: o.simpan === 'per' ? null : this.kode(o.prefix || 'DOK'), tata: o.tata ? Tata.nilai(o.tata, o.tataUbah, o.tataMenu) : null };
    const pv = $('#preview');
    pv.innerHTML = '<div class="pv-bar"><button class="btn btn-ghost btn-icon" data-pv="tutup" title="Tutup">' + ic('arrowl') + '</button><div style="min-width:0;flex:1 1 220px"><h3>' + esc(o.judul || 'Pratinjau Cetak') + '</h3><div class="sub" id="pv-sub">' + esc(o.sub || '') + '</div></div>' +
      (o.bisaOrientasi !== false ? '<div class="seg" id="pv-or">' + ['auto', 'portrait', 'landscape'].map(v => '<button data-pv="or" data-v="' + v + '" class="' + (this.st.orient === v ? 'on' : '') + '">' + { auto: 'Otomatis', portrait: 'Portrait', landscape: 'Landscape' }[v] + '</button>').join('') + '</div>' : '') +
      '<div class="row gap-s"><button class="btn btn-sm btn-icon" data-pv="zout" title="Perkecil">' + ic('minus', 'ic-sm') + '</button><span class="mono" id="pv-zoom" style="min-width:46px;text-align:center">100%</span><button class="btn btn-sm btn-icon" data-pv="zin" title="Perbesar">' + ic('plus', 'ic-sm') + '</button><button class="btn btn-sm" data-pv="fit">Pas</button></div>' +
      '<span class="muted" id="pv-hal"></span>' +
      (o.tata ? '<button class="btn" data-pv="tata" id="pv-tata-btn">' + ic('layers') + 'Tata Letak</button>' : '') +
      '<span id="pv-zipw"></span><button class="btn btn-soft" data-pv="unduh">' + ic('download') + 'Unduh PDF</button><button class="btn btn-accent" data-pv="cetak">' + ic('printer') + 'Cetak</button><button class="btn" data-pv="tutup">Tutup</button></div>' +
      '<div class="pv-main"><div class="pv-body" id="pv-body"><div class="pv-pages" id="pv-pages"><div class="splash-in" style="color:#fff;padding:60px"><div class="spin"></div>Menyusun dokumen…</div></div></div>' +
      (o.tata ? '<aside class="pv-tata hidden" id="pv-tata"></aside>' : '') + '</div>' +
      '<div class="pv-foot" id="pv-foot"></div>';
    pv.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    pv.onclick = (e) => { const b = e.target.closest('[data-pv]'); if (!b) return; this.aksi(b.dataset.pv, b); };
    await this.render();
  },
  tutup() { const pv = $('#preview'); pv.classList.add('hidden'); pv.innerHTML = ''; document.body.style.overflow = ''; if (this.st && this.st.o.onTutup) this.st.o.onTutup(); this.st = null; },
  async render() {
    const st = this.st; if (!st) return;
    let docs;
    try { docs = await st.o.buat({ orient: st.orient, kode: st.kode, tata: st.tata }); }
    catch (e) { console.error(e); toast('Gagal menyusun dokumen: ' + e.message, 'err'); return; }
    st.docs = docs || [];
    const stage = $('#print-stage');
    stage.innerHTML = st.docs.map((d, i) => d.halaman.map(h => h.replace('class="a4 ', 'data-doc="' + i + '" class="a4 ')).join('')).join('');
    await this.isiQr(stage);
    await this.tungguGambar(stage);
    const info = $$('.a4', stage).map(pg => this.fit(pg));
    const pages = $('#pv-pages');
    if (!pages) return;
    pages.innerHTML = $$('.a4', stage).map(pg => '<div class="pv-page-wrap">' + pg.outerHTML + '</div>').join('') || '<div class="empty" style="color:#fff">' + ic('info') + '<div>Tidak ada dokumen untuk dicetak.</div></div>';
    $('#pv-hal').textContent = info.length + ' lembar A4';
    /* (v1.12) beberapa dokumen → bisa diunduh terpisah (satu PDF per dokumen dalam satu ZIP) */
    const zw = $('#pv-zipw'); if (zw) zw.innerHTML = st.docs.length > 1 ? '<button class="btn" data-pv="zip" title="Satu PDF per dokumen (mis. per dosen), dikemas dalam satu berkas ZIP">' + ic('files') + 'Unduh Terpisah (' + st.docs.length + ' PDF · ZIP)</button>' : '';
    const minFs = info.length ? Math.min.apply(null, info.map(x => x.fs)) : 0, semuaOk = info.every(x => x.ok);
    $('#pv-foot').innerHTML = '<span class="badge ' + (semuaOk ? 'ok' : 'warn') + '">' + ic(semuaOk ? 'okc' : 'alert', 'ic-sm') + (semuaOk ? 'Setiap halaman muat 1 lembar A4' : 'Ada lembar yang isinya terlalu padat — huruf sudah di batas bawah') + '</span>' +
      '<span>Huruf terkecil ±' + (minFs * 0.75).toFixed(1) + ' pt</span><span>Margin 10 mm</span><span id="pv-drive" class="sp"></span>' +
      '<span class="faint">PDF disimpan otomatis ke Drive: ' + esc(Dom.perLabel(st.o.periode)) + ' / ' + esc(st.o.folder || 'Jadwal') + '</span>';
    if (!st.zoom) this.zoomPas(); else this.terapZoom();
  },
  zoomPas() {
    const body = $('#pv-body'), pg = $('#pv-pages .a4'); if (!body || !pg) return;
    this.st.zoom = Math.max(0.3, Math.min(1.25, (body.clientWidth - 40) / pg.offsetWidth));
    this.terapZoom();
  },
  terapZoom() { const p = $('#pv-pages'); if (!p) return; p.style.zoom = this.st.zoom; $('#pv-zoom').textContent = Math.round(this.st.zoom * 100) + '%'; },
  async aksi(a, btn) {
    const st = this.st; if (!st) return;
    if (a === 'tutup') return this.tutup();
    if (a === 'tata') { const p = $('#pv-tata'); if (!p) return; const buka = p.classList.contains('hidden'); p.classList.toggle('hidden', !buka); btn.classList.toggle('btn-primary', buka); if (buka) Tata.panel(); setTimeout(() => this.zoomPas(), 30); return; }
    /* (v1.10) tata letak disimpan per menu (Jadwal kelas/dosen/seluruh, Daftar Hadir mahasiswa/dosen) — menu lain tidak ikut berubah */
    if (a === 'tataSimpan') { const r = await denganSibuk(btn, 'Menyimpan…', () => api('cetak.tata', { jenis: Tata.kunci(st.o.tata, st.o.tataMenu), nilai: Tata.untukSimpan(st.o.tata, st.tata, st.o.tataMenu) })); if (r.success) toast(r.message); return; }
    if (a === 'tataReset') { if (!(await konfirmasi('Kembalikan tata letak <b>' + esc(Tata.judul(st.o.tata, st.o.tataMenu)) + '</b> ke bawaan aplikasi untuk semua pengguna?' + (Tata.MENU[st.o.tata] ? '<br><span class="faint">Hanya menu ini; menu cetak lain tidak berubah.</span>' : ''), { ok: 'Kembalikan' }))) return; const r = await denganSibuk(btn, '', () => api('cetak.tata', { jenis: Tata.kunci(st.o.tata, st.o.tataMenu), nilai: Tata.nilaiReset(st.o.tata, st.o.tataMenu) })); if (r.success) { st.tata = Tata.nilai(st.o.tata, null, st.o.tataMenu); Tata.panel(); toast(r.message); await this.render(); } return; }
    if (a === 'zin') { st.zoom = Math.min(2, st.zoom + 0.1); return this.terapZoom(); }
    if (a === 'zout') { st.zoom = Math.max(0.25, st.zoom - 0.1); return this.terapZoom(); }
    if (a === 'fit') return this.zoomPas();
    if (a === 'or') { st.orient = btn.dataset.v; $$('#pv-or button').forEach(b => b.classList.toggle('on', b === btn)); return this.render(); }
    if (a === 'cetak' || a === 'unduh') {
      if (!st.docs.length) return;
      if (st.o.sebelum) {
        const r = await denganSibuk(btn, 'Menyiapkan…', () => st.o.sebelum(st.docs));
        if (r === false) return;
        if (r && r.rebuild) await this.render();
      }
      if (a === 'cetak') { window.print(); this.simpanLatar(false); }
      else await denganSibuk(btn, 'Membuat PDF…', () => this.simpanLatar(true));
    }
    if (a === 'zip') {
      if (st.docs.length < 2) return;
      if (st.o.sebelum) { const r = await denganSibuk(btn, 'Menyiapkan…', () => st.o.sebelum(st.docs)); if (r === false) return; if (r && r.rebuild) await this.render(); }
      await denganSibuk(btn, 'Membuat PDF…', () => this.unduhZip());
    }
  },
  /** (v1.12) Satu PDF per dokumen → ZIP diunduh; bila mode simpan per dokumen, tiap PDF juga disimpan ke Drive. */
  async unduhZip() {
    const st = this.st; if (!st) return;
    const o = st.o, stage = $('#print-stage'), semua = $$('.a4', stage), drv = $('#pv-drive'), berkas = [];
    const tulis = (t) => { const el = $('#pv-drive'); if (el) el.innerHTML = t; };
    try {
      for (let i = 0; i < st.docs.length; i++) {
        tulis('<span class="spin spin-sm"></span> Membuat PDF ' + (i + 1) + '/' + st.docs.length + '…');
        const pg = semua.filter(p => p.dataset.doc === String(i)); if (!pg.length) continue;
        berkas.push({ d: st.docs[i], nama: (st.docs[i].nama || st.docs[i].judul || 'Dokumen ' + (i + 1)) + '.pdf', blob: await this.pdfDari(pg) });
      }
      const zip = await Zip.buat(berkas);
      unduhBlob(zip, (o.namaFile || o.judul || 'Dokumen').replace(/^Pratinjau — /, '') + ' (' + berkas.length + ' PDF).zip');
      this._zipTerakhir = berkas.map(b => b.nama);
      if (o.tanpaDrive || o.simpan !== 'per') { tulis(''); toast(berkas.length + ' PDF terpisah diunduh dalam satu ZIP.'); return; }
      let ok = 0;
      for (let i = 0; i < berkas.length; i++) {
        tulis('<span class="spin spin-sm"></span> Menyimpan ke Drive ' + (i + 1) + '/' + berkas.length + '…');
        const b = berkas[i], r = await api('pdf.simpan', { periode: o.periode, sub: o.folder, nama: b.d.nama, berkas64: await blobKeDataUrl(b.blob), dok: b.d.dok, stId: b.d.stId }, { silent: true });
        if (r.success) ok++; if (o.setelahSimpan) o.setelahSimpan(b.d, r);
      }
      tulis(ok === berkas.length ? ic('cloud', 'ic-sm') + ' Tersimpan di Drive' : ic('alert', 'ic-sm') + ' ' + (berkas.length - ok) + ' berkas gagal disimpan');
      toast(berkas.length + ' PDF terpisah diunduh (ZIP)' + (ok ? ' dan tersimpan di Drive' : '') + '.');
    } catch (e) { console.error(e); tulis(''); toast('Gagal membuat ZIP: ' + e.message, 'err'); }
  },
  /** Buat PDF dari halaman pratinjau (html2canvas + jsPDF). */
  async pdfDari(pages) {
    await Lib.pdf();
    const { jsPDF } = window.jspdf;
    let doc = null;
    for (const pg of pages) {
      const land = pg.classList.contains('land');
      const canvas = await html2canvas(pg, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false,
        onclone: (d) => { const s = d.getElementById('print-stage'); if (s) { s.style.left = '0px'; s.style.top = '0px'; s.style.position = 'absolute'; } } });
      const img = canvas.toDataURL('image/jpeg', 0.9);
      if (!doc) doc = new jsPDF({ orientation: land ? 'landscape' : 'portrait', unit: 'mm', format: 'a4', compress: true });
      else doc.addPage('a4', land ? 'landscape' : 'portrait');
      doc.addImage(img, 'JPEG', 0, 0, land ? 297 : 210, land ? 210 : 297, undefined, 'FAST');
    }
    return doc ? doc.output('blob') : null;
  },
  async simpanLatar(unduh) {
    const st = this.st; if (!st) return;
    const o = st.o, stage = $('#print-stage'), drv = () => $('#pv-drive');
    const tulis = (t) => { const el = drv(); if (el) el.innerHTML = t; };
    try {
      tulis('<span class="spin spin-sm"></span> Membuat PDF…');
      const semua = $$('.a4', stage);
      let gabung = null;
      if (unduh || o.simpan !== 'per') gabung = await this.pdfDari(semua);
      if (unduh && gabung) unduhBlob(gabung, (o.namaFile || 'Dokumen') + '.pdf');
      if (o.tanpaDrive) { tulis(''); return; }
      const hasil = [];
      if (o.simpan === 'per') {
        for (let i = 0; i < st.docs.length; i++) {
          const d = st.docs[i];
          tulis('<span class="spin spin-sm"></span> Menyimpan ke Drive ' + (i + 1) + '/' + st.docs.length + '…');
          const blob = st.docs.length === 1 && gabung ? gabung : await this.pdfDari(semua.filter(p => p.dataset.doc === String(i)));
          const r = await api('pdf.simpan', { periode: o.periode, sub: o.folder, nama: d.nama, berkas64: await blobKeDataUrl(blob), dok: d.dok, stId: d.stId }, { silent: true });
          hasil.push(r); if (o.setelahSimpan) o.setelahSimpan(d, r);
        }
      } else {
        tulis('<span class="spin spin-sm"></span> Menyimpan ke Drive…');
        const d0 = st.docs[0] || {};
        const dok = Object.assign({ kode: st.kode, jenis: o.jenis || 'DOKUMEN', judul: o.namaFile }, o.dok || {}, d0.dokGabung || {});
        dok.kode = st.kode;
        const r = await api('pdf.simpan', { periode: o.periode, sub: o.folder, nama: o.namaFile, berkas64: await blobKeDataUrl(gabung), dok }, { silent: true });
        hasil.push(r); if (o.setelahSimpan) o.setelahSimpan(d0, r);
      }
      const ok = hasil.filter(r => r.success).length;
      if (ok === hasil.length) { tulis(ic('cloud', 'ic-sm') + ' Tersimpan di Drive'); toast('Tersimpan di Drive: ' + (hasil.length === 1 ? hasil[0].data.folder + ' / ' + hasil[0].data.nama : hasil.length + ' berkas di ' + Dom.perLabel(o.periode) + ' / ' + o.folder)); }
      else { tulis(ic('alert', 'ic-sm') + ' ' + (hasil.length - ok) + ' berkas gagal disimpan'); toast('Sebagian PDF gagal disimpan ke Drive: ' + (hasil.find(r => !r.success) || {}).message, 'err'); }
    } catch (e) { console.error(e); tulis(''); toast('Gagal membuat/menyimpan PDF: ' + e.message, 'err'); }
  }
};

/* =====================================================================
   TATA LETAK CETAK (v1.1) — lebar kolom, tinggi baris, kop per jenis dokumen.
   Nilai bawaan aplikasi ← disimpan bersama (Pengaturan TATA_CETAK) ← ubahan sesi pratinjau.
   ===================================================================== */
const Tata = {
  SPEC: {
    DAFTAR_HADIR: { judul: 'Daftar Hadir', kolom: [['no', 'No', 7], ['nama', 'Nama Lengkap', 43], ['ttd', 'Tanda Tangan', 50]],
      opsi: [['kop', 'Tampilkan kop surat', 'cek', false], ['isi', 'Baris mengisi penuh halaman', 'cek', true], ['baris', 'Tinggi baris minimum', 'angka', 1.9, 1.2, 4, 0.1, '× huruf'], ['kapital', 'Nama huruf kapital', 'cek', true], ['kosong', 'Baris kosong tambahan', 'angka', 4, 0, 10, 1, 'baris'], ['catatan', 'Catatan pelaksanaan acara', 'cek', true], ['kaki', 'Tanda tangan penanggung jawab', 'cek', true], ['qr', 'QR verifikasi', 'cek', false]] },
    ABSENSI: { judul: 'Absensi Mahasiswa', kolom: [['no', 'No', 4], ['nama', 'Nama Mahasiswa', 28], ['ket', 'Ket (L/P)', 4], ['pertemuan', 'Semua kolom pertemuan', 64]],
      opsi: [['kop', 'Tampilkan kop surat', 'cek', false], ['baris', 'Tinggi baris', 'angka', 1.75, 1.2, 4, 0.05, '× huruf'], ['kosong', 'Baris kosong tambahan', 'angka', 4, 0, 10, 1, 'baris']] },
    PENERIMA_KITAB: { judul: 'Penerima Kitab', kolom: [['no', 'No', 5], ['nama', 'Nama Mahasiswa', 30], ['kitab', 'Semua kolom kitab', 65]],
      opsi: [['kop', 'Tampilkan kop surat', 'cek', true], ['baris', 'Tinggi baris', 'angka', 1.95, 1.2, 4, 0.05, '× huruf'], ['kosong', 'Baris kosong tambahan', 'angka', 4, 0, 10, 1, 'baris']] },
    HADIR_DOSEN: { judul: 'Kehadiran Dosen', kolom: [['no', 'No', 3], ['nama', 'Nama', 17], ['prodi', 'Prodi', 7], ['sks', 'Sks', 3.6], ['mk', 'Mata Kuliah', 20], ['hari', 'Kolom hari (Senin–Sabtu)', 42], ['total', 'Total', 3.7], ['ket', 'Ket', 3.7]],
      opsi: [['kop', 'Tampilkan kop surat', 'cek', false], ['centang', 'Centang otomatis sesuai jadwal', 'cek', true], ['baris', 'Tinggi baris', 'angka', 2.3, 1.4, 5, 0.1, '× huruf'], ['sel', 'Kotak per hari (Senin–Jumat)', 'angka', 6, 2, 12, 1, 'kotak'], ['selSabtu', 'Kotak hari Sabtu', 'angka', 4, 0, 12, 1, 'kotak'], ['kosong', 'Baris kosong tambahan', 'angka', 1, 0, 10, 1, 'baris']] },
    SURAT_TUGAS: { judul: 'Surat Tugas', kolom: [['no', 'No', 5], ['mk', 'Mata Kuliah', 31], ['sks', 'SKS', 6], ['smt', 'Smt', 6], ['prodi', 'Prodi', 19], ['program', 'Program', 14], ['jadwal', 'Jadwal', 19]],
      opsi: [['kop', 'Tampilkan kop surat', 'cek', true], ['jadwal', 'Tampilkan kolom jadwal', 'cek', true],
        /* (v1.12) lampiran ikut dalam PDF surat tugas (juga saat dikirim lewat Blast WA) */
        ['lampJadwal', 'Lampirkan jadwal mengajar dosen', 'cek', true], ['lampKalender', 'Lampirkan kalender akademik', 'cek', true],
        /* (v1.13) isi surat: huruf, margin kiri-kanan, ukuran & posisi cap/tanda tangan, QR */
        ['huruf', 'Ukuran huruf isi surat (Berdasarkan … s.d. tanda tangan)', 'angka', 11.5, 8, 16, 0.5, 'px'],
        ['tepiKiri', 'Margin kiri isi surat (dari tepi kertas)', 'angka', 10, 10, 40, 1, 'mm'], ['tepiKanan', 'Margin kanan isi surat (dari tepi kertas)', 'angka', 10, 10, 40, 1, 'mm'],
        ['stempel', 'Ukuran cap / stempel', 'angka', 26, 10, 60, 1, 'mm'], ['stempelX', 'Posisi cap (geser kiri − / kanan +)', 'angka', 0, -30, 40, 1, 'mm'],
        ['ttd', 'Ukuran tanda tangan', 'angka', 22, 8, 50, 1, 'mm'], ['ttdX', 'Posisi tanda tangan (geser kiri − / kanan +)', 'angka', 0, -30, 40, 1, 'mm'],
        ['qr', 'QR verifikasi', 'cek', false]] },
    PDDIKTI: { judul: 'Daftar MK PDDIKTI', kolom: [['no', 'No', 5], ['kode', 'Kode', 13], ['mk', 'Mata Kuliah', 36], ['sks', 'SKS PDDIKTI', 9], ['dosen', 'Dosen Pengampu', 37]],
      opsi: [['kop', 'Tampilkan kop surat', 'cek', true], ['baris', 'Tinggi baris', 'angka', 1.7, 1.2, 4, 0.05, '× huruf'], ['rekap', 'Halaman rekap SKS dosen', 'cek', true]] },
    NILAI_TAHFIDZ: { judul: 'Penilaian Tahfidz', kolom: [['no', 'No', 8], ['nama', 'Nama Mahasiswa', 38], ['nilai', 'Semua kolom nilai', 54]],
      opsi: [['kop', 'Tampilkan kop surat', 'cek', true], ['baris', 'Tinggi baris', 'angka', 1.75, 1.2, 4, 0.05, '× huruf'], ['kosong', 'Baris kosong bernomor', 'angka', 2, 0, 10, 1, 'baris'], ['polos', 'Baris kosong tanpa nomor', 'angka', 2, 0, 10, 1, 'baris'], ['putus', 'Garis antarbaris putus-putus', 'cek', true], ['qr', 'QR verifikasi', 'cek', true]] },
    /* (v1.10) jam ujian selalu tampil di bawah tanggal; kolom hanya untuk sesi yang ada ujiannya; kolom INFO khusus kelas Hybrid */
    HADIR_UJIAN: { judul: 'Kehadiran Ujian', kolom: [['no', 'No', 3.5], ['nama', 'Nama', 22], ['info', 'Info (khusus kelas Hybrid)', 8], ['ujian', 'Semua kolom ujian', 66], ['ket', 'Keterangan', 8.5]],
      opsi: [['kop', 'Tampilkan kop surat', 'cek', false], ['baris', 'Tinggi baris', 'angka', 2.2, 1.4, 5, 0.1, '× huruf'], ['isi', 'Baris mengisi penuh halaman', 'cek', true], ['info', 'Kolom INFO setelah Nama (khusus kelas Hybrid)', 'cek', true],
        ['hariKosong', 'Tampilkan juga hari tanpa ujian (1 kolom kosong)', 'cek', false], ['sabtu', 'Hari tanpa ujian: sertakan Sabtu (Reguler)', 'cek', true],
        ['arab', "Ma'had Aly: hari, tanggal, jam, MK & dosen berbahasa Arab", 'cek', true],
        ['kosong', 'Baris kosong bernomor', 'angka', 2, 0, 10, 1, 'baris'], ['polos', 'Baris kosong tanpa nomor', 'angka', 2, 0, 10, 1, 'baris'], ['paraf', 'Baris paraf pengawas', 'cek', true], ['qr', 'QR verifikasi', 'cek', true]] },
    /* (v1.7) Jadwal per kelas / per dosen / seluruh jadwal */
    JADWAL: { judul: 'Jadwal Perkuliahan', kolom: [['hari', 'Kolom Hari (atau Sesi/Jam pada Hybrid)', 13], ['isi', 'Semua kolom sesi', 87]],
      opsi: [['penuh', 'Tabel mengisi penuh halaman (tinggi baris sama)', 'cek', true], ['huruf', 'Ukuran huruf maksimum', 'angka', 13, 9, 20, 0.5, 'px'], ['qr', 'QR verifikasi', 'cek', false], ['kutipan', 'Kutipan di kaki halaman', 'cek', true],
        ['perLembar', 'Seluruh Jadwal: kelas per lembar', 'angka', 6, 2, 40, 1, 'kelas'], ['arab', "Ma'had Aly: format Arab (kanan ke kiri)", 'cek', true]] },
    /* (v1.12) Jadwal ujian per kelas (untuk dibagikan ke grup kelas) */
    UJIAN_KELAS: { judul: 'Jadwal Ujian Per Kelas', kolom: [['no', 'No', 5], ['hari', 'Hari & Tanggal', 19], ['jam', 'Waktu', 15], ['mk', 'Mata Kuliah', 30], ['penguji', 'Dosen Penguji', 18], ['pengawas', 'Pengawas', 13]],
      opsi: [['mendatar', 'Kertas mendatar (landscape)', 'cek', false], ['arab', "Ma'had Aly: format Arab (kanan ke kiri)", 'cek', true], ['tanggal', 'Tampilkan tanggal', 'cek', true], ['penguji', 'Kolom dosen penguji', 'cek', true], ['pengawas', 'Kolom pengawas', 'cek', true],
        ['penuh', 'Tabel mengisi penuh halaman', 'cek', false], ['huruf', 'Ukuran huruf maksimum', 'angka', 13, 9, 20, 0.5, 'px'], ['qr', 'QR verifikasi', 'cek', false], ['kutipan', 'Kutipan di kaki halaman', 'cek', true]] }
  },
  bawaan(jenis, menu) {
    const sp = this.SPEC[jenis], v = { kolom: {} };
    sp.kolom.forEach(k => { v.kolom[k[0]] = k[2]; });
    sp.opsi.forEach(o => { v[o[0]] = o[3]; });
    const bm = menu ? this.BAWAAN_MENU[this.kunci(jenis, menu)] : null;   /* (v1.18) bawaan khusus menu */
    if (bm) Object.keys(bm).forEach(k => { if (k === 'kolom') Object.assign(v.kolom, bm.kolom); else v[k] = bm[k]; });
    return v;
  },
  /* (v1.10) Menu yang memakai jenis dokumen sama → tata letak disimpan terpisah per menu (kunci "JENIS@menu").
     Urutan nilai: bawaan aplikasi ← tersimpan bersama (lama, sebelum v1.10) ← tersimpan untuk menu ini ← ubahan sesi pratinjau.
     Menu yang di-reset menyimpan {_bawaan:true} sehingga nilai bersama lama tidak ikut terpakai. */
  MENU: { JADWAL: [['kelas', 'Per Kelas'], ['dosen', 'Per Dosen'], ['seluruh', 'Seluruh Jadwal'], ['ujian', 'Jadwal Ujian (Generate Ujian)']], DAFTAR_HADIR: [['mhs', 'Mahasiswa'], ['dosen', 'Dosen']] },
  /** (v1.18) Bawaan khusus menu. Seluruh Jadwal: kolom pertama 12 % (seperti sebelumnya). Jadwal Ujian: seperti tampilan
   *  sebelumnya (satu lembar per pola, huruf 10 px, QR & kutipan tampil) + tabel mengisi halaman agar baris terakhir tidak terpotong. */
  BAWAAN_MENU: { 'JADWAL@seluruh': { kolom: { hari: 12, isi: 88 } }, 'JADWAL@ujian': { kolom: { hari: 12, isi: 88 }, penuh: true, huruf: 11, qr: true, kutipan: true, perLembar: 40 } },
  /** (v1.18) Menu yang tidak mewarisi tata letak bersama lama (sebelum v1.10). */
  MANDIRI: ['JADWAL@ujian'],
  /** (v1.18) Label kolom khusus menu. */
  LABEL: { 'JADWAL@seluruh': { hari: 'Kolom Prodi · Smt · Kelas' }, 'JADWAL@ujian': { hari: 'Kolom Prodi · Smt · Kelas' } },
  /** Isian yang tetap dipakai bersama semua menu (bukan tata letak), mis. judul Arab kelas Ma'had Aly. */
  BERSAMA: { JADWAL: ['judulArab'] },
  /** Pilihan yang tidak berlaku pada menu tertentu → disembunyikan dari panel. */
  SEMBUNYI: { 'JADWAL@kelas': ['perLembar'], 'JADWAL@dosen': ['perLembar', 'arab'], 'JADWAL@seluruh': ['arab'], 'JADWAL@ujian': ['arab'] },
  kunci(jenis, menu) { return menu && this.MENU[jenis] ? jenis + '@' + menu : jenis; },
  pisah(k) { const x = String(k || '').split('@'); return { jenis: x[0], menu: x[1] || '' }; },
  judul(jenis, menu) { const j = this.JUDUL_MENU[this.kunci(jenis, menu)]; if (j) return j; const m = (this.MENU[jenis] || []).find(x => x[0] === menu); return this.SPEC[jenis].judul + (m ? ' — ' + m[1] : ''); },
  JUDUL_MENU: { 'JADWAL@ujian': 'Jadwal Ujian — Cetak A4 (Generate Ujian)' },
  semuaTersimpan() { return Dom.setJson('TATA_CETAK', {}) || {}; },
  tanpa(o, buang) { const r = {}; Object.keys(o || {}).forEach(k => { if (!buang.includes(k)) r[k] = o[k]; }); return r; },
  /** Nilai bersama lama (tanpa isian bersama) — dipakai menu yang belum punya tata letak sendiri. */
  umum(jenis) { return this.tanpa(this.semuaTersimpan()[jenis], this.BERSAMA[jenis] || []); },
  /** 'menu' = disesuaikan khusus menu ini · 'bersama' = memakai penyesuaian lama bersama · 'bawaan' = bawaan aplikasi */
  status(jenis, menu) {
    const all = this.semuaTersimpan();
    if (!menu || !this.MENU[jenis]) return all[jenis] && Object.keys(all[jenis]).length ? 'menu' : 'bawaan';
    const v = all[jenis + '@' + menu];
    if (v && Object.keys(this.tanpa(v, ['_bawaan'])).length) return 'menu';
    if ((v && v._bawaan) || this.MANDIRI.includes(jenis + '@' + menu)) return 'bawaan';
    return Object.keys(this.umum(jenis)).length ? 'bersama' : 'bawaan';
  },
  untukSimpan(jenis, t, menu) { return menu && this.MENU[jenis] ? this.tanpa(t, this.BERSAMA[jenis] || []) : t; },
  nilaiReset(jenis, menu) { return menu && this.MENU[jenis] && !this.MANDIRI.includes(jenis + '@' + menu) && Object.keys(this.umum(jenis)).length ? { _bawaan: true } : null; },
  nilai(jenis, ubah, menu) {
    const mn = menu && this.MENU[jenis] ? menu : '', v = this.bawaan(jenis, mn), all = this.semuaTersimpan(), sim = all[jenis] || {}, bs = this.BERSAMA[jenis] || [];
    const vr = mn ? all[jenis + '@' + mn] : null, lapis = [];
    if ((vr && vr._bawaan) || (mn && this.MANDIRI.includes(jenis + '@' + mn))) { const o = {}; bs.forEach(k => { if (k in sim) o[k] = sim[k]; }); lapis.push(o); } else lapis.push(sim);
    if (vr) lapis.push(this.tanpa(vr, bs.concat(['_bawaan'])));
    lapis.push(ubah || {});
    lapis.forEach(src => { Object.keys(src).forEach(k => { if (k === 'kolom' && src.kolom && typeof src.kolom === 'object') Object.keys(src.kolom).forEach(c => { if (c in v.kolom && num(src.kolom[c], 0) > 0) v.kolom[c] = num(src.kolom[c]); }); else if (src[k] !== null && src[k] !== undefined) v[k] = src[k]; }); });
    return v;
  },
  /** Komponen nilai tahfidz (label boleh huruf Arab) — bawaan sesuai format kampus. */
  komponenTahfidz(t) { const k = t && Array.isArray(t.komponen) ? t.komponen.filter(x => x && String(x.label || '').trim()) : []; return k.length ? k : [{ label: 'حفظ', bobot: 75 }, { label: 'تلاوة و تجويد', bobot: 12.5 }, { label: 'حضور', bobot: 12.5 }]; },
  ttdHadirBawaan() { return [{ jabatan: 'Kaprodi Ekonomi Syariah', nama: '' }, { jabatan: 'Kaprodi Hukum Ekonomi Syariah', nama: '' }, { jabatan: 'Puket 2 (Administrasi & Kepegawaian)', nama: '' }]; },
  /** Lebar kolom dalam persen (bobot dinormalkan ke 100%). */
  persen(t, kunci) { const tot = Object.values(t.kolom).reduce((a, b) => a + num(b, 0), 0) || 1; return (num(t.kolom[kunci], 0) / tot * 100); },
  panel() {
    const st = Cetak.st, el = $('#pv-tata'); if (!st || !el || !st.o.tata) return;
    const sp = this.SPEC[st.o.tata], t = st.tata, menu = st.o.tataMenu && this.MENU[st.o.tata] ? st.o.tataMenu : '', skip = this.SEMBUNYI[this.kunci(st.o.tata, menu)] || [], lbl = this.LABEL[this.kunci(st.o.tata, menu)] || {};
    el.innerHTML = '<div class="pv-tata-h"><b>' + ic('layers', 'ic-sm') + ' Tata Letak — ' + esc(this.judul(st.o.tata, menu)) + '</b><button class="icon-btn" data-pv="tata" title="Tutup">' + ic('x') + '</button></div>' +
      '<div class="pv-tata-b"><div class="lbl">Lebar kolom</div>' + sp.kolom.map(k => '<div class="tt-row"><label>' + esc(lbl[k[0]] || k[1]) + '</label><input type="range" min="1" max="80" step="0.5" value="' + attr(t.kolom[k[0]]) + '" data-tt="kolom" data-k="' + k[0] + '"><span class="mono" id="tt-p-' + k[0] + '">' + this.persen(t, k[0]).toFixed(0) + '%</span></div>').join('') +
      '<div class="help" style="margin:2px 0 12px">Geser untuk mengatur proporsi; total otomatis 100% lebar kertas.</div><div class="lbl">Pilihan</div>' +
      sp.opsi.filter(o => !skip.includes(o[0])).map(o => o[2] === 'cek' ? '<label class="tt-cek"><input type="checkbox" data-tt="opsi" data-k="' + o[0] + '" ' + (t[o[0]] ? 'checked' : '') + '> ' + esc(o[1]) + '</label>'
        : '<div class="tt-row"><label>' + esc(o[1]) + '</label><input type="range" min="' + o[4] + '" max="' + o[5] + '" step="' + o[6] + '" value="' + attr(t[o[0]]) + '" data-tt="opsi" data-k="' + o[0] + '"><span class="mono" id="tt-o-' + o[0] + '">' + esc(t[o[0]]) + ' ' + esc(o[7] || '') + '</span></div>').join('') +
      '<div class="alert info" style="margin:12px 0 0;font-size:12.5px">' + ic('info') + '<div>Perubahan langsung tampil di pratinjau. Tekan <b>Jadikan bawaan</b> agar dipakai untuk cetakan berikutnya' + (menu ? ' <b>di menu ini saja</b>' : '') + ' (semua pengguna).' + (menu ? ' Menu ' + esc(sp.judul) + ' lainnya tidak ikut berubah.' : '') + '</div></div></div>' +
      '<div class="pv-tata-f"><button class="btn btn-sm" data-pv="tataReset">' + ic('refresh', 'ic-sm') + 'Bawaan aplikasi</button><button class="btn btn-sm btn-primary" data-pv="tataSimpan">' + ic('save', 'ic-sm') + 'Jadikan bawaan</button></div>';
    el.oninput = el.onchange = (e) => {
      const i = e.target.closest('[data-tt]'); if (!i || !Cetak.st) return;
      const sp2 = this.SPEC[Cetak.st.o.tata], t2 = Cetak.st.tata, k = i.dataset.k;
      if (i.dataset.tt === 'kolom') { t2.kolom[k] = num(i.value, 1); sp2.kolom.forEach(c => { const x = $('#tt-p-' + c[0]); if (x) x.textContent = this.persen(t2, c[0]).toFixed(0) + '%'; }); }
      else { const o = sp2.opsi.find(x => x[0] === k); t2[k] = o[2] === 'cek' ? i.checked : num(i.value, o[3]); const x = $('#tt-o-' + k); if (x) x.textContent = t2[k] + ' ' + (o[7] || ''); }
      clearTimeout(this._t); this._t = setTimeout(() => Cetak.render(), e.type === 'change' ? 0 : 260);
    };
  }
};

/* =====================================================================
   PEMBUAT DOKUMEN
   ===================================================================== */
const Doc = {
  /* ---------- Kop surat (v1.1): bawaan tersusun atau gambar ---------- */
  kopBawaan() {
    return [{ teks: this.kampus().toUpperCase(), ukuran: 16, tebal: true, warna: '#1E3A8A' }, { teks: Dom.set('KAMPUS_NAMA_ARAB'), ukuran: 14, arab: true, warna: '#1F2937' }, { teks: Dom.set('KAMPUS_SK'), ukuran: 8, warna: '#374151' },
      { teks: this.alamat(), ukuran: 8.5, warna: '#374151' }, { teks: this.kontak(), ukuran: 8.5, warna: '#374151' }].filter(b => String(b.teks || '').trim());
  },
  kopBaris(src) {
    const js = src !== undefined ? src : Dom.setJson('KOP_BARIS', null);
    if (Array.isArray(js) && js.some(b => b && String(b.teks || '').trim())) return js.filter(b => b && String(b.teks || '').trim());
    return this.kopBawaan();
  },
  kopCfg() { return { mode: Dom.set('KOP_MODE', 'bawaan'), baris: this.kopBaris(), garis: Dom.set('KOP_GARIS', 'ganda'), logo: Dom.set('KOP_LOGO', 'kiri'), rata: Dom.set('KOP_RATA', 'tengah'), mm: num(Dom.set('KOP_LOGO_MM', '22'), 22), tinggi: num(Dom.set('KOP_TINGGI', '30'), 30),
    halAtas: num(Dom.set('KOP_HAL_ATAS', '42'), 42), halBawah: num(Dom.set('KOP_HAL_BAWAH', '22'), 22), halSamping: num(Dom.set('KOP_HAL_SAMPING', '18'), 18) }; },
  kop(tata, opsi) { if (tata && tata.kop === false) return ''; return this.kopDari(this.kopCfg(), opsi); },
  /** c: {mode, baris, garis, logo, rata, mm, tinggi} — dipakai juga oleh pratinjau di Pengaturan. */
  kopDari(c, opsi) {
    opsi = opsi || {};
    const aset = (DB.raw.Aset || {});
    if (c.mode === 'gambar' && aset.kop) return '<div class="kopx gb"><img src="' + aset.kop + '" alt="Kop surat" style="max-height:' + num(c.tinggi, 30) + 'mm"></div>';
    if (c.mode === 'halaman' && aset.kophal) return '<i class="kop-hal" data-a="' + Math.max(5, Math.min(150, num(c.halAtas, 42))) + '" data-b="' + Math.max(0, Math.min(100, num(c.halBawah, 22))) + '" data-s="' + Math.max(5, Math.min(40, num(c.halSamping, 18))) + '"></i>';
    const pos = c.logo || 'kiri', rata = c.rata || 'tengah', mm = Math.max(10, Math.min(40, num(c.mm, 22)));
    const lg = (img) => '<div class="lg" style="width:' + mm + 'mm;height:' + mm + 'mm">' + img + '</div>', kosong = '<div style="width:' + mm + 'mm;flex:none"></div>';
    const logo2 = aset.logo2 ? '<img src="' + aset.logo2 + '" alt="Logo">' : Cetak.logo();
    const kiri = pos === 'kiri' || pos === 'keduanya' ? lg(Cetak.logo()) : (pos === 'kanan' && rata === 'tengah' ? kosong : '');
    const kanan = pos === 'kanan' ? lg(Cetak.logo()) : pos === 'keduanya' ? lg(logo2) : (pos === 'kiri' && rata === 'tengah' ? kosong : '');
    const baris = (c.baris || []).filter(b => b && String(b.teks || '').trim()).map(b => '<div class="' + (b.arab ? 'arab' : '') + '"' + (b.arab ? ' dir="rtl"' : '') + ' style="font-size:' + Math.max(5, Math.min(40, num(b.ukuran, 10))) + 'pt;font-weight:' + (b.tebal ? 800 : 400) + ';' + (b.miring ? 'font-style:italic;' : '') + 'color:' + attr(/^#[0-9a-f]{6}$/i.test(b.warna) ? b.warna : '#111827') + '">' + esc(b.teks) + '</div>').join('');
    return '<div class="kopx g-' + attr(c.garis || 'ganda') + ' r-' + attr(rata) + (opsi.cls ? ' ' + opsi.cls : '') + '">' + kiri + '<div class="tx">' + baris + '</div>' + kanan + '</div>';
  },
  /** Nilai tata letak untuk dokumen (dari pratinjau, atau tersimpan bila dicetak di latar). */
  tata(jenis, ctx, menu) { return (ctx && ctx.tata) || Tata.nilai(jenis, null, menu); },
  colW(t, k, n) { return (Tata.persen(t, k) / (n || 1)).toFixed(3) + '%'; },

  kampus() { return Dom.set('KAMPUS_NAMA', 'Sekolah Tinggi Ilmu Syariah Al Wafa'); },
  alamat() { return Dom.set('KAMPUS_ALAMAT', ''); },
  kontak() { return [Dom.set('KAMPUS_TELP') ? 'Telp. ' + Dom.set('KAMPUS_TELP') : '', Dom.set('KAMPUS_WEB') ? 'Website: ' + Dom.set('KAMPUS_WEB') : '', Dom.set('KAMPUS_EMAIL') ? 'Email: ' + Dom.set('KAMPUS_EMAIL') : ''].filter(Boolean).join(' · '); },
  vbox(kode, ket) { return '<div class="vbox">' + Cetak.qr(kode) + '<div><b>Verifikasi dokumen</b>' + esc(ket || 'Pindai QR untuk memeriksa keaslian') + '<br><span class="mono">' + esc(kode) + '</span></div></div>'; },
  dicetak() { const d = new Date(); return 'Dicetak: ' + d.getDate() + ' ' + BLN3[d.getMonth()] + ' ' + d.getFullYear() + ', ' + fmtJam(d) + ' WIB'; },
  mkSel(u, mode) {
    if (!u) return '';
    const ar = u.kur.NamaArab ? '<span class="ar arab">' + esc(u.kur.NamaArab) + '</span>' : '';
    const ds = mode === 'dosen' ? esc(Dom.prodiNama(u.prodi)) + ' · ' + esc(u.kelas) + ' · Smt ' + u.smt : esc(Dom.dosenTeks(u));
    return '<span class="mk">' + esc(u.kur.NamaMK) + (u.gabung ? ' ⧉' : '') + '</span>' + ar + '<span class="ds">' + ds + '</span>';
  },
  /** Peta isi sel: kunci rombel#hari|sesi → [unit] dari entri {RealisasiID, Hari, Sesi}. */
  petaIsi(entri, um, kunciFn) { const m = new Map(); entri.forEach(j => { const u = um.get(j.RealisasiID); if (!u) return; const k = kunciFn(u) + '#' + j.Hari + '|' + j.Sesi; if (!m.has(k)) m.set(k, []); if (!m.get(k).includes(u)) m.get(k).push(u); }); return m; },
  bandJadwal(kode) { return '<div class="band"><div><b>' + esc(this.kampus().toUpperCase()) + '</b><small>' + esc(this.alamat()) + '</small></div><div class="fm">FORMULIR: AKAD-JADWAL<br>' + esc(kode) + '</div></div>'; },
  headJadwal(judul, sub) { return '<div class="head"><div class="lg">' + Cetak.logo() + '</div><div><h1>' + esc(judul) + '</h1><div class="sub">' + esc(sub || '') + '</div></div><div class="dt">' + this.dicetak() + '</div></div>'; },
  infoBox(items) { return '<div class="info" style="--ic:' + items.length + '">' + items.map(x => '<div><small>' + esc(x[0]) + '</small><b>' + esc(x[1]) + '</b></div>').join('') + '</div>'; },
  footJadwal(kode, t) {
    const qr = !t || t.qr !== false, kut = !t || t.kutipan !== false;   /* tanpa t (Jadwal Ujian) = perilaku lama */
    if (!qr && !kut) return '';
    return '<div class="foot">' + (kut ? '<div class="quote">“' + esc(Dom.set('JADWAL_KUTIPAN', 'Ilmu adalah cahaya, jadwal adalah kuncinya.')) + '”</div>' : '<div style="flex:1"></div>') + (qr ? this.vbox(kode, 'Jadwal resmi ' + this.kampus()) : '') + '</div>';
  },
  /* ---------- (v1.7) bantu format Arab (Ma'had Aly) ---------- */
  /* (v1.12) bantu teks Arab: tanggal Masehi, jam, nama MK & dosen */
  BULAN_AR: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
  tglAr(d) { return d ? this.angkaAr(d.getDate()) + ' ' + this.BULAN_AR[d.getMonth()] + ' ' + this.angkaAr(d.getFullYear()) : ''; },
  hariTglAr(h, d) { const x = Dom.hariUj(h); return (this.HARI_AR[x.base] || x.base) + (x.pekan > 1 && !d ? ' (الأسبوع ' + this.angkaAr(x.pekan) + ')' : '') + (d ? '، ' + this.tglAr(d) : ''); },
  jamAr(teks) { return this.angkaAr(String(teks || '').replace(/\./g, ':').replace('–', ' - ')); },
  mkAr(u) { return (u && u.kur && (u.kur.NamaArab || u.kur.NamaMK)) || ''; },
  dosenAr(id) { const d = DB.get('Dosen', 'ID', id); return d ? (d.NamaArab || d.Nama) : ''; },
  pengawasAr(v) { return DB.get('Dosen', 'ID', v) ? this.dosenAr(v) : String(v || ''); },
  /** (v1.12) Teks dalam tabel RTL: nama berhuruf Latin dibungkus <bdi dir="ltr"> agar tanda baca tidak terbalik. */
  arHtml(teks) { return String(teks || '').split(' و ').map(x => Dom.adaArab(x) ? esc(x) : '<bdi dir="ltr">' + esc(x) + '</bdi>').join(' و '); },
  HARI_AR: { Senin: 'الاثنين', Selasa: 'الثلاثاء', Rabu: 'الأربعاء', Kamis: 'الخميس', Jumat: 'الجمعة', Sabtu: 'السبت', Ahad: 'الأحد', Minggu: 'الأحد' },
  TINGKAT_AR: ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر', 'الثالث عشر', 'الرابع عشر'],
  angkaAr(x) { return String(x === undefined || x === null ? '' : x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); },
  mahad(kelas) { return /ma.?had/i.test(String(kelas || '')); },
  kunciKelas(kelas) { return String(Dom.kelasKode(kelas) || kelas || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 30) || 'K'; },
  judulArab(kelas, t) { const m = (t && t.judulArab) || {}; return String(m[this.kunciKelas(kelas)] || 'الفصل الدولي'); },
  baris2Arab(smt, perKey) { return 'المستوى ' + (this.TINGKAT_AR[smt] || this.angkaAr(smt)) + '، العام الدراسي ' + this.angkaAr(Dom.perObj(perKey).ta); },
  /** Jadwal satu kelas Ma'had Aly: berbahasa Arab, tabel kanan → kiri, baris المادة / المحاضر per hari. */
  jadwalArab(rb, perKey, ctx, sumber, t) {
    const um = Dom.unitMap(perKey), entri = (sumber || Dom.jadwal(perKey, rb.pola).filter(j => j.Posisi === 'GRID'));
    const peta = this.petaIsi(entri, um, u => u.rombel), kode = ctx.kode || Cetak.kode('JDW'), slots = Dom.slots(rb.pola), hari = [...new Set(slots.map(x => x.hari))];
    const terpakai = new Set(); peta.forEach((l, k) => { if (k.indexOf(rb.key + '#') === 0) terpakai.add(k.split('|').pop()); });
    const sesi = [...new Set(slots.map(x => x.sesi))].sort((a, b) => a - b).filter(sn => !terpakai.size || terpakai.has(String(sn)));
    const jam = (sn) => { const x = slots.find(y => y.sesi === sn); return x ? this.angkaAr(String(x.mulai).replace('.', ':')) + ' - ' + this.angkaAr(String(x.selesai).replace('.', ':')) : ''; };
    const mk = (u) => u.kur.NamaArab || u.kur.NamaMK, ds = (u) => u.dosen.map(id => { const d = DB.get('Dosen', 'ID', id) || {}; return d.NamaArab || d.Nama || ''; }).filter(Boolean).join(' و ');
    const smt = Dom.semMhs(rb.angkatan, perKey), lebar = Math.max(8, Math.min(24, Tata.persen(t, 'hari') * .85)).toFixed(1);
    const isi = (h, sn) => slots.some(x => x.hari === h && x.sesi === sn) ? (peta.get(rb.key + '#' + h + '|' + sn) || []) : null;
    const baris = hari.map(h => '<tr class="d1"><th class="hr" rowspan="2">' + esc(this.HARI_AR[h] || h) + '</th><th class="lb">المادة</th>' + sesi.map(sn => { const l = isi(h, sn); return l === null ? '<td class="na"></td>' : '<td class="mk">' + l.map(u => esc(mk(u))).join('<br>') + '</td>'; }).join('') + '</tr>' +
      '<tr class="d2"><th class="lb">المحاضر</th>' + sesi.map(sn => { const l = isi(h, sn); return l === null ? '<td class="na"></td>' : '<td class="ds">' + l.map(u => esc(ds(u))).join('<br>') + '</td>'; }).join('') + '</tr>').join('');
    const html = '<div class="ar-h" dir="rtl"><h1>' + esc(this.judulArab(rb.kelas, t)) + '</h1><h2>' + esc(this.baris2Arab(smt, perKey)) + '</h2></div>' +
      '<div class="grow' + (t.penuh ? ' penuh' : '') + '"><table class="ar-t" dir="rtl"><colgroup><col style="width:' + lebar + '%"><col style="width:' + lebar + '%">' + sesi.map(() => '<col>').join('') + '</colgroup><thead><tr><th colspan="2">اليوم</th>' + sesi.map(sn => '<th>' + jam(sn) + '</th>').join('') + '</tr></thead><tbody>' + baris + '</tbody></table></div>' +
      (t.qr ? '<div class="foot" dir="ltr"><div style="flex:1"></div>' + this.vbox(kode, 'Jadwal resmi ' + this.kampus()) + '</div>' : '');
    return { judul: Dom.rombelLabel(rb.prodi, rb.angkatan, rb.kelas, perKey) + ' (Arab)', nama: 'Jadwal ' + rb.prodi + ' Smt ' + smt + ' ' + rb.kelas + ' — ' + Dom.perLabel(perKey).replace('/', '-'),
      halaman: [Cetak.halaman(html, true, 'jd ma', { fs: Math.max(12, num(t.huruf, 13) + 2), min: 6.5 })], dok: { kode, jenis: 'JADWAL_KELAS', judul: 'Jadwal Perkuliahan ' + Dom.rombelLabel(rb.prodi, rb.angkatan, rb.kelas, perKey, true), ringkasan: { rombel: rb.key, rombel_label: Dom.rombelLabel(rb.prodi, rb.angkatan, rb.kelas, perKey, true), prodi: Dom.prodiNama(rb.prodi), kelas: rb.kelas, semester: smt, format: 'Arab' } } };
  },

  /** Tabel jadwal satu rombel/dosen untuk satu pola. isiFn(hari, sesi) → html sel. */
  tabelPola(pola, isiFn, ujian, t) {
    const slots = ujian ? Dom.ujianSlots(pola) : Dom.slots(pola), lb = t ? Tata.persen(t, 'hari') : 0;
    if (pola === 'Hybrid') {
      const hari = [...new Set(slots.map(s => s.hari))];
      return '<table class="g"><thead><tr><th style="width:' + (t ? Math.max(19, lb).toFixed(1) : 20) + '%">SESI / JAM</th>' + hari.map(h => '<th>' + h.toUpperCase() + '</th>').join('') + '</tr></thead><tbody>' +
        slots.map(s => '<tr' + (t && t.penuh ? ' style="height:' + (100 / Math.max(1, slots.length)).toFixed(3) + '%"' : '') + '><td class="hr">' + s.hari.toUpperCase() + ' · SESI ' + s.sesi + '<br><small style="font-weight:600">' + s.mulai + '–' + s.selesai + '</small></td>' +
          hari.map(h => h !== s.hari ? '<td class="na"></td>' : (() => { const v = isiFn(h, s.sesi); return v ? '<td>' + v + '</td>' : '<td class="kosong">—</td>'; })()).join('') + '</tr>').join('') + '</tbody></table>';
    }
    const hari = [...new Set(slots.map(s => s.hari))], sesi = [...new Set(slots.map(s => s.sesi))].sort((a, b) => a - b);
    const jam = (sn) => { const s = slots.find(x => x.sesi === sn); return s ? s.mulai + ' – ' + s.selesai : ''; };
    return '<table class="g"><thead><tr><th style="width:' + (t ? lb.toFixed(1) : 11) + '%">HARI</th>' + sesi.map(sn => '<th>SESI ' + sn + '<small>' + jam(sn) + '</small></th>').join('') + '</tr></thead><tbody>' +
      hari.map(h => '<tr' + (t && t.penuh ? ' style="height:' + (100 / Math.max(1, hari.length)).toFixed(3) + '%"' : '') + '><td class="hr">' + h.toUpperCase() + '</td>' + sesi.map(sn => { const v = isiFn(h, sn); return v ? '<td>' + v + '</td>' : '<td class="kosong">—</td>'; }).join('') + '</tr>').join('') + '</tbody></table>';
  },

  /* ---------- Jadwal Per Kelas ---------- */
  jadwalKelas(rb, perKey, ctx, sumber) {
    const t = this.tata('JADWAL', ctx, 'kelas');
    if (t.arab && this.mahad(rb.kelas)) return this.jadwalArab(rb, perKey, ctx, sumber, t);
    const um = Dom.unitMap(perKey), entri = (sumber || Dom.jadwal(perKey, rb.pola).filter(j => j.Posisi === 'GRID'));
    const peta = this.petaIsi(entri, um, u => u.rombel), kode = ctx.kode || Cetak.kode('JDW');
    const land = ctx.orient === 'landscape' || (ctx.orient === 'auto' && rb.pola !== 'Hybrid');
    const isi = (h, s) => (peta.get(rb.key + '#' + h + '|' + s) || []).map(u => this.mkSel(u)).join('<hr style="border:0;border-top:1px dashed #F6C898;margin:.25em 0">');
    const smt = Dom.semMhs(rb.angkatan, perKey);
    const html = this.bandJadwal(kode) + this.headJadwal('JADWAL PERKULIAHAN', 'Program Sarjana (S1) · ' + Dom.prodiNama(rb.prodi)) +
      this.infoBox([['PROGRAM STUDI', Dom.prodiNama(rb.prodi)], ['KELAS', rb.kelas], ['SEMESTER', 'SEMESTER ' + smt + (rb.pola === 'Smt7' ? ' (JUNI – AGUSTUS)' : '')], ['TAHUN AKADEMIK', Dom.perTA(perKey)]]) +
      '<div class="grow' + (t.penuh ? ' penuh' : '') + '">' + this.tabelPola(rb.pola, isi, false, t) + '</div>' + this.footJadwal(kode, t);
    return { judul: Dom.rombelLabel(rb.prodi, rb.angkatan, rb.kelas, perKey), nama: 'Jadwal ' + rb.prodi + ' Smt ' + smt + ' ' + rb.kelas + ' — ' + Dom.perLabel(perKey).replace('/', '-'),
      halaman: [Cetak.halaman(html, land, 'jd', { fs: num(t.huruf, 13), min: 6 })], dok: { kode, jenis: 'JADWAL_KELAS', judul: 'Jadwal Perkuliahan ' + Dom.rombelLabel(rb.prodi, rb.angkatan, rb.kelas, perKey, true), ringkasan: { rombel: rb.key, rombel_label: Dom.rombelLabel(rb.prodi, rb.angkatan, rb.kelas, perKey, true), prodi: Dom.prodiNama(rb.prodi), kelas: rb.kelas, semester: smt } } };
  },
  /* ---------- Jadwal Per Dosen (satu halaman per pola) ---------- */
  jadwalDosen(dosenId, perKey, ctx) {
    const d = DB.get('Dosen', 'ID', dosenId) || {}, um = Dom.unitMap(perKey), kode = ctx.kode || Cetak.kode('JDW'), t = this.tata('JADWAL', ctx, 'dosen');
    const entri = Dom.jadwal(perKey).filter(j => j.Posisi === 'GRID' && (um.get(j.RealisasiID) || { dosen: [] }).dosen.includes(dosenId));
    const pola = ['Reguler', 'Hybrid', 'Smt7'].filter(p => entri.some(j => j.Pola === p));
    const halaman = pola.map(p => {
      const peta = this.petaIsi(entri.filter(j => j.Pola === p), um, () => 'D');
      const isi = (h, s) => (peta.get('D#' + h + '|' + s) || []).map(u => this.mkSel(u, 'dosen')).join('<hr style="border:0;border-top:1px dashed #F6C898;margin:.25em 0">');
      const land = ctx.orient === 'landscape' || (ctx.orient === 'auto' && p !== 'Hybrid');
      const html = this.bandJadwal(kode) + this.headJadwal('JADWAL PERKULIAHAN', 'Jadwal Mengajar Dosen · ' + (p === 'Smt7' ? 'Semester 7 Reguler (Juni – Agustus)' : 'Pola ' + p)) +
        this.infoBox([['NAMA DOSEN', d.Nama || ''], ['NIDN', d.NIDN || '-'], ['POLA JAM', p === 'Hybrid' ? 'HYBRID (JUMAT & SABTU)' : p === 'Smt7' ? 'SEMESTER 7 (JUNI – AGUSTUS)' : 'REGULER (SENIN – JUMAT)'], ['TAHUN AKADEMIK', Dom.perTA(perKey)]]) +
        '<div class="grow' + (t.penuh ? ' penuh' : '') + '">' + this.tabelPola(p, isi, false, t) + '</div>' + this.footJadwal(kode, t);
      return Cetak.halaman(html, land, 'jd', { fs: num(t.huruf, 13), min: 6 });
    });
    return { judul: d.Nama, nama: 'Jadwal Dosen ' + (d.Nama || '') + ' — ' + Dom.perLabel(perKey).replace('/', '-'), halaman, dok: { kode, jenis: 'JADWAL_DOSEN', judul: 'Jadwal Mengajar ' + (d.Nama || ''), ringkasan: { dosen: d.Nama } } };
  },
  /* ---------- Seluruh Jadwal / Jadwal Ujian (satu lembar landscape per pola) ---------- */
  jadwalSeluruh(pola, perKey, ctx, opsi) {
    opsi = opsi || {};
    const ujian = !!opsi.ujian, um = Dom.unitMap(perKey), kode = ctx.kode || Cetak.kode(ujian ? 'UJN' : 'JDW'), t = this.tata('JADWAL', ctx, ujian ? 'ujian' : 'seluruh');   /* (v1.18) jadwal ujian juga bertata letak (bawaan = tampilan lama) */
    const entri = opsi.entri || (ujian ? DB.rows('Ujian').filter(j => j.TA + ' ' + j.Semester === perKey && j.Jenis === opsi.jenis && j.Pola === pola) : Dom.jadwal(perKey, pola).filter(j => j.Posisi === 'GRID'));
    const peta = this.petaIsi(entri, um, u => u.rombel), sifatU = new Map(entri.filter(j => j.Sifat).map(j => [j.RealisasiID, j.Sifat]));   /* (v1.15) sifat ujian */
    const rombel = [...new Map(entri.map(j => um.get(j.RealisasiID)).filter(Boolean).map(u => [u.rombel, { key: u.rombel, prodi: u.prodi, angkatan: u.angkatan, kelas: u.kelas }])).values()].sort(Dom.rombelUrut);
    const slots = ujian ? Dom.ujianSlotsPlus(pola, entri.map(j => j.Hari)) : Dom.slots(pola), hari = [...new Set(slots.map(s => s.hari))];   /* (v1.14) + hari ujian tambahan yang terisi */
    const judul = ujian ? 'JADWAL ' + (opsi.jenis === 'UAS' ? 'UJIAN AKHIR SEMESTER (UAS)' : 'UJIAN TENGAH SEMESTER (UTS)') : 'JADWAL PERKULIAHAN';
    const head = '<thead><tr><th rowspan="2" style="width:' + Tata.persen(t, 'hari').toFixed(1) + '%">PRODI · SMT · KELAS</th>' + hari.map(h => '<th colspan="' + slots.filter(s => s.hari === h).length + '">' + esc(Dom.hariLabel(h).toUpperCase()) + '</th>').join('') + '</tr><tr>' +
      slots.map(s => '<th>S' + s.sesi + '<small>' + s.mulai + '–' + s.selesai + '</small></th>').join('') + '</tr></thead>';
    const baris = rb => '<tr><td class="rh">' + esc(rb.prodi) + ' · Smt ' + Dom.semMhs(rb.angkatan, perKey) + '<br>' + esc(rb.kelas) + '</td>' + slots.map(s => {
      const l = peta.get(rb.key + '#' + s.hari + '|' + s.sesi) || [];
      return l.length ? '<td>' + l.map(u => '<span class="mk">' + esc(u.kur.NamaMK) + (ujian && sifatU.get(u.id) ? ' <em class="sf">(' + esc(Dom.sifatLabel(sifatU.get(u.id))) + ')</em>' : '') + '</span><span class="ds">' + esc(Dom.dosenTeks(u)) + '</span>').join('<hr style="border:0;border-top:1px dashed #F6C898;margin:.2em 0">') + '</td>' : '<td class="kosong"></td>';
    }).join('') + '</tr>';
    /* (v1.7) jadwal kuliah: dibagi beberapa lembar (per prodi, maks. t.perLembar kelas per lembar) agar semua kelas terbaca; jadwal ujian tetap satu lembar */
    const kelompok = [];
    if (t) {
      const maks = Math.max(1, Math.round(num(t.perLembar, 6))), perProdi = [];
      rombel.forEach(rb => { const g = perProdi[perProdi.length - 1]; if (g && g[0].prodi === rb.prodi) g.push(rb); else perProdi.push([rb]); });
      perProdi.forEach(g => { for (let i = 0; i < g.length; i += maks) { const pt = g.slice(i, i + maks), akhir = kelompok[kelompok.length - 1]; if (akhir && akhir.gabung && pt.length === g.length && akhir.l.length + pt.length <= maks) akhir.l.push(...pt); else kelompok.push({ l: pt.slice(), gabung: pt.length === g.length }); } });
    }
    const lembar = t && kelompok.length ? kelompok.map(x => x.l) : [rombel];
    const halaman = lembar.map((l, i) => {
      const prodiL = [...new Set(l.map(rb => rb.prodi))], sub = 'Seluruh Jadwal · ' + (pola === 'Smt7' ? 'Semester 7 Reguler (Juni – Agustus)' : 'Pola ' + pola + (pola === 'Hybrid' ? ' (Jumat & Sabtu)' : ' (Senin – Jumat)')) + (lembar.length > 1 ? ' · lembar ' + (i + 1) + '/' + lembar.length + ' · ' + prodiL.join(', ') : '');
      const html = this.bandJadwal(kode) + this.headJadwal(judul, sub) +
        this.infoBox([['POLA JAM', pola === 'Smt7' ? 'SEMESTER 7' : pola.toUpperCase()], ['JUMLAH KELAS', (lembar.length > 1 ? l.length + ' dari ' : '') + rombel.length + ' kelas'], ['TAHUN AKADEMIK', Dom.perTA(perKey)]]) +
        '<div class="grow' + (t && t.penuh ? ' penuh' : '') + '"><table class="g">' + head + '<tbody>' + (l.map(baris).join('') || '<tr><td colspan="' + (slots.length + 1) + '" class="kosong">Belum ada jadwal tersimpan untuk pola ini.</td></tr>') + '</tbody></table></div>' + this.footJadwal(kode, t);
      return Cetak.halaman(html, ctx.orient !== 'portrait', 'jd all', { fs: t ? Math.min(12, num(t.huruf, 13) - 1) : 10, min: 5.2 });
    });
    return { judul: (ujian ? opsi.jenis + ' ' : 'Seluruh Jadwal ') + pola, nama: (ujian ? 'Jadwal ' + opsi.jenis : 'Seluruh Jadwal') + ' ' + pola + ' — ' + Dom.perLabel(perKey).replace('/', '-'),
      halaman, dok: { kode, jenis: ujian ? 'UJIAN' : 'JADWAL_SELURUH', judul: (ujian ? 'Jadwal ' + opsi.jenis + ' ' : 'Seluruh Jadwal ') + pola, ringkasan: { pola, jumlah: rombel.length, jenis_ujian: opsi.jenis || '' } } };
  },

  /* ---------- Surat Tugas Mengajar ---------- */
  suratTugas(dosenId, perKey, st, tanggalPilih, ctx) {
    const t = this.tata('SURAT_TUGAS', ctx), d = DB.get('Dosen', 'ID', dosenId) || {}, p = Dom.perObj(perKey);
    const mk = (Dom.bebanDosen(perKey).get(dosenId) || []).slice().sort((a, b) => Dom.rombelUrut(a, b) || String(a.kur.KodeMK).localeCompare(b.kur.KodeMK));
    const totalSks = mk.reduce((a, u) => a + u.sks, 0), kode = st ? st.KodeVerif : 'BELUM-TERBIT';
    const tanggal = (st && !tanggalPilih ? st.Tanggal : tanggalPilih) || Dom.set('ST_TANGGAL') || isoTgl();
    const ganti = (x) => String(x || '').replace(/\{nomor_sk\}/g, Dom.set('ST_NOMOR_SK', '……')).replace(/\{semester\}/g, p.smt).replace(/\{tahun_akademik\}/g, p.ta).replace(/\{nama_dosen\}/g, d.Nama || '');
    const ketentuan = Dom.set('ST_KETENTUAN', '').split('\n').map(x => x.trim()).filter(Boolean);
    const aset = DB.raw.Aset || {};
    const kol = [['no', 'NO'], ['mk', 'MATA KULIAH'], ['sks', 'SKS'], ['smt', 'SMT'], ['prodi', 'PRODI'], ['program', 'PROGRAM']].concat(t.jadwal ? [['jadwal', 'JADWAL']] : []);
    const w = this.lebar(t, kol.map(k => k[0]));
    /* (v1.13) isi surat (Berdasarkan … s.d. tanda tangan): ukuran huruf & margin kiri-kanan dapat diatur; cap & tanda tangan dalam mm */
    const kopH = this.kop(t), mKop = /<i class="kop-hal" data-a="[\d.]+" data-b="[\d.]+" data-s="([\d.]+)"><\/i>/.exec(kopH), tepi0 = mKop && (DB.raw.Aset || {}).kophal ? num(mKop[1], 10) : 10;
    const jepit = (v, lo, hi, d) => Math.max(lo, Math.min(hi, num(v, d)));
    const hrf = jepit(t.huruf, 8, 16, 11.5), pL = Math.max(0, jepit(t.tepiKiri, 10, 40, 10) - tepi0), pR = Math.max(0, jepit(t.tepiKanan, 10, 40, 10) - tepi0);
    const stpH = jepit(t.stempel, 10, 60, 26), sigH = jepit(t.ttd, 8, 50, 22), stpX = jepit(t.stempelX, -30, 40, 0), sigX = jepit(t.ttdX, -30, 40, 0);
    const ruangH = Math.max(18, sigH + 4, stpH * 0.78);
    const html = kopH +
      '<h1>SURAT TUGAS MENGAJAR</h1><div class="no">Nomor: ' + esc(st ? st.Nomor : '(diterbitkan otomatis saat dicetak)') + '</div>' +
      '<div class="st-isi" style="font-size:' + (hrf / 11.5).toFixed(4) + 'em;padding:0 ' + pR + 'mm 0 ' + pL + 'mm">' +
      '<p>' + esc(ganti(Dom.set('ST_PEMBUKA'))) + '</p>' +
      '<table class="idt"><tr><td>Nama Dosen</td><td>:</td><td><b>' + esc(d.Nama || '') + '</b></td></tr><tr><td>NIDN</td><td>:</td><td>' + esc(d.NIDN || '-') + '</td></tr></table>' +
      '<p style="margin-bottom:.4em">Untuk mengampu mata kuliah pada Semester ' + esc(p.smt) + ' Tahun Akademik ' + esc(p.ta) + ' sebagai berikut:</p>' +
      '<table class="mk"><colgroup>' + kol.map(k => '<col style="width:' + w(k[0]) + '">').join('') + '</colgroup><thead><tr>' + kol.map(k => '<th>' + k[1] + '</th>').join('') + '</tr></thead><tbody>' +
      mk.map((u, i) => { const jw = t.jadwal ? Dom.hariJam(u.id, perKey, u.pola) : ''; return '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(u.kur.NamaMK) + (u.kur.NamaArab ? '<span class="ar arab">' + esc(u.kur.NamaArab) + '</span>' : '') + '</td><td class="c">' + u.sks + '</td><td class="c">' + u.smt + '</td><td>' + esc(Dom.prodiNama(u.prodi)) + '</td><td>' + esc(u.kelas) + '</td>' +
        (t.jadwal ? '<td class="jw">' + (jw ? jw.split('; ').map(esc).join('<br>') : '<span style="color:#94A3B8">—</span>') + '</td>' : '') + '</tr>'; }).join('') +
      '<tr class="tot"><td colspan="2" style="text-align:right">TOTAL BEBAN MENGAJAR</td><td class="c">' + totalSks + '</td><td colspan="' + (kol.length - 3) + '">' + mk.length + ' mata kuliah</td></tr></tbody></table>' +
      (ketentuan.length ? '<div style="margin-top:.9em"><b>Ketentuan:</b><ol>' + ketentuan.map(k => '<li>' + esc(ganti(k)) + '</li>').join('') + '</ol></div>' : '') +
      '<p style="margin-top:.7em">Demikian surat tugas ini dibuat untuk dilaksanakan dengan penuh amanah dan tanggung jawab.</p>' +
      '<div class="ttd">' + (t.qr === true ? this.vbox(kode, st ? 'Surat tugas sah & terdaftar' : 'Kode terbit saat dicetak') : '<div class="vkosong"></div>') +
      '<div class="kanan">' + esc(Dom.set('ST_TEMPAT', 'Bogor')) + ', ' + esc(fmtTgl(tanggal)) + '<br>' + esc(Dom.set('ST_JABATAN', 'Ketua')) +
      '<div class="ruang" style="height:' + ruangH.toFixed(1) + 'mm">' + (aset.stempel ? '<img class="stp" src="' + aset.stempel + '" alt="" style="height:' + stpH + 'mm;top:' + ((ruangH - stpH) / 2).toFixed(1) + 'mm;left:calc(' + stpX + 'mm - 1.2em)">' : '') +
        (aset.ttd ? '<img class="sig" src="' + aset.ttd + '" alt="" style="height:' + sigH + 'mm;top:' + ((ruangH - sigH) / 2 + 1).toFixed(1) + 'mm;left:calc(' + sigX + 'mm + 2.4em)">' : '') + '</div>' +
      '<div class="nm">' + esc(Dom.set('ST_PENANDATANGAN', '……………………………')) + '</div>' + (Dom.set('ST_NIDN_TTD') ? '<div>NIDN. ' + esc(Dom.set('ST_NIDN_TTD')) + '</div>' : '') + '</div></div></div>';
    /* (v1.12) lampiran: jadwal mengajar dosen & kalender akademik (halaman berikutnya dalam PDF yang sama) */
    const lamp = [];
    if (t.lampJadwal !== false) { try { lamp.push(...this.jadwalDosen(dosenId, perKey, { orient: 'auto', kode: kode }).halaman); } catch (e) { console.warn('lampiran jadwal', e); } }
    if (t.lampKalender !== false) { try { const kal = this.kalenderPeriode(perKey, kode); if (kal) lamp.push(...kal.halaman); } catch (e) { console.warn('lampiran kalender', e); } }
    return { judul: d.Nama, nama: 'Surat Tugas ' + (st ? st.NomorUrut + ' ' : '') + (d.Nama || '') + ' — ' + Dom.perLabel(perKey).replace('/', '-'), dosenId, stId: st ? st.ID : null, lampiran: lamp.length,
      halaman: [Cetak.halaman(html, false, 'st', { fs: 11.5, min: 7, draf: !st, luar: '<div class="ornA"></div><div class="ornB"></div><div class="ornC"></div><div class="ornD"></div>' })].concat(lamp),
      dok: { kode, jenis: 'SURAT_TUGAS', judul: 'Surat Tugas Mengajar — ' + (d.Nama || ''), nomor: st ? st.Nomor : '', ringkasan: { dosen: d.Nama, nidn: d.NIDN, jumlah: mk.length + ' MK / ' + totalSks + ' SKS' } } };
  },

  /** Lebar kolom (%) hanya di antara kolom yang tampil → fungsi kunci → '..%'. */
  lebar(t, kunci) {
    const tot = kunci.reduce((a, k) => a + num(t.kolom[k], 0), 0) || 1;
    return (k, n) => (num(t.kolom[k], 0) / tot * 100 / (n || 1)).toFixed(3) + '%';
  },
  kosongkan(n) { return Math.max(0, Math.min(10, Math.round(num(n, 0)))); },

  /* ---------- Absensi Mahasiswa (hitam putih) ---------- */
  absensi(u, perKey, o, ctx) {
    const t = this.tata('ABSENSI', ctx), n = Math.max(1, Math.min(32, num(o.pertemuan, 18))), mhs = Dom.mhsRombel(u.prodi, u.angkatan, u.kelas, o.jk || '');
    const nKos = this.kosongkan(t.kosong), rows = mhs.length + nKos, kode = (ctx && ctx.kode) || Cetak.kode('ABS');
    const land = o.orient === 'landscape' || (o.orient === 'auto' && n > 14 && rows <= 34);
    const jkTeks = o.jk === 'L' ? ' (Laki-laki)' : o.jk === 'P' ? ' (Perempuan)' : '';
    const w = this.lebar(t, ['no', 'nama', 'ket', 'pertemuan']);
    const th = Array.from({ length: n }, (_, i) => '<th>' + (i + 1) + '</th>').join(''), blank = Array.from({ length: n }, () => '<td></td>').join('');
    const html = this.kop(t) + '<div class="ttl"><h1>DAFTAR HADIR MAHASISWA/I</h1><h2>' + esc(this.kampus().toUpperCase()) + '</h2><h3>' + esc(Dom.prodiNama(u.prodi).toUpperCase() + ' - ' + u.kelas.toUpperCase()) + jkTeks + '</h3></div>' +
      '<div class="inf"><div><span>Mata Kuliah</span><span>:</span><b>' + esc(u.kur.KodeMK + ' — ' + u.kur.NamaMK + ' (' + u.sks + ' SKS)') + '</b></div><div><span>Semester</span><span>:</span><span>' + u.smt + ' · ' + esc(Dom.perLabel(perKey)) + '</span></div>' +
      '<div><span>Nama Dosen</span><span>:</span><span>' + esc(Dom.dosenTeks(u)) + '</span></div><div><span>Hari / Jam</span><span>:</span><span>' + esc(Dom.hariJam(u.id, perKey, u.pola) || '-') + '</span></div></div>' +
      '<div class="grow"><table class="t" style="--rh:' + num(t.baris, 1.75) + 'em"><colgroup><col style="width:' + w('no') + '"><col style="width:' + w('nama') + '"><col style="width:' + w('ket') + '">' + Array.from({ length: n }, () => '<col style="width:' + w('pertemuan', n) + '">').join('') + '</colgroup><thead>' +
      '<tr><th rowspan="2">No</th><th rowspan="2">Nama Mahasiswa</th><th rowspan="2">KET</th><th colspan="' + n + '">Tanggal Kuliah</th></tr><tr>' + Array.from({ length: n }, () => '<th style="height:2.3em"></th>').join('') + '</tr>' +
      '<tr><th colspan="3" style="text-align:right">Pekan ke:</th>' + th + '</tr></thead><tbody>' +
      mhs.map((m, i) => '<tr><td class="c">' + (i + 1) + '</td><td class="nm">' + esc(m.Nama) + '</td><td class="c">' + esc(m.JK) + '</td>' + blank + '</tr>').join('') +
      Array.from({ length: nKos }, (_, i) => '<tr class="kos"><td class="c">' + (mhs.length + i + 1) + '</td><td></td><td></td>' + blank + '</tr>').join('') + '</tbody></table></div>' +
      '<div class="ft">' + this.vbox(kode, 'Keterangan: H Hadir · S Sakit · I Izin · A Alpa') + '<div class="ttd">Dosen Pengampu,<div class="sp"></div><b>' + esc(Dom.dosenTeks(u, ' / ')) + '</b></div></div>';
    return { judul: u.kur.NamaMK + ' · ' + u.kelas, nama: 'Absensi ' + u.kur.KodeMK + ' ' + u.prodi + ' Smt ' + u.smt + ' ' + u.kelas + jkTeks, halaman: [Cetak.halaman(html, land, 'bw', { fs: 10.5, min: 5.5 })],
      dok: { kode, jenis: 'ABSENSI', judul: 'Absensi ' + u.kur.NamaMK + ' — ' + Dom.rombelLabel(u.prodi, u.angkatan, u.kelas, perKey), ringkasan: { dosen: Dom.dosenTeks(u), prodi: Dom.prodiNama(u.prodi), kelas: u.kelas, semester: u.smt, jumlah: mhs.length } } };
  },

  /* ---------- Daftar Hadir Mahasiswa / Dosen & Kegiatan (kotak tanda tangan berpasangan) ----------
     Kotak kiri memuat nomor ganjil di pojok kiri atas, kotak kanan nomor genap di pojok kiri bawah;
     tiap kotak setinggi dua baris nama. */
  daftarHadir(rb, perKey, f, ctx) {
    const t = this.tata('DAFTAR_HADIR', ctx, f.peserta === 'dosen' ? 'dosen' : 'mhs'), dosenMode = f.peserta === 'dosen', kode = (ctx && ctx.kode) || Cetak.kode('DH');
    /* (v1.9) mahasiswa lulus / angkatan diarsipkan ikut bila dipilih di halaman Cetak Daftar Hadir */
    const peserta = dosenMode ? (f.dosenIds || []).map(id => DB.get('Dosen', 'ID', id)).filter(Boolean).map(d => ({ Nama: d.Nama }))
      : this.pesertaDH(rb, f);
    const land = f.orient === 'landscape', smt = dosenMode ? '' : Dom.semMhs(rb.angkatan, perKey);
    let total = peserta.length + this.kosongkan(t.kosong); if (total % 2) total++;
    if (!total) total = 2;
    const nm = (s) => esc(t.kapital ? String(s || '').toLocaleUpperCase('id-ID') : s);
    const brs = (a, b) => Array.from({ length: b - a }, (_, k) => { const i = a + k, m = peserta[i], no = i + 1;
      const sig = no % 2 === 1 ? '<td rowspan="2" class="sg l">' + no + '</td><td rowspan="2" class="sg r">' + (no + 1) + '</td>' : '';
      return '<tr' + (m ? '' : ' class="kos"') + '><td class="c">' + no + '</td><td class="nm">' + (m ? nm(m.Nama) : '') + '</td>' + sig + '</tr>'; }).join('');
    /* (v1.10) daftar hadir dosen boleh dibagi rata ke 2 atau 3 lembar (nomor berlanjut; catatan & tanda tangan di lembar terakhir) */
    const pasang = total / 2, nLbr = dosenMode ? Math.max(1, Math.min(3, Math.round(num(f.lembar, 1)), pasang)) : 1;
    const potong = []; let mulai = 0;
    for (let i = 0; i < nLbr; i++) { const n = 2 * (Math.floor(pasang / nLbr) + (i < pasang % nLbr ? 1 : 0)); potong.push([mulai, mulai + n]); mulai += n; }
    const jkTeks = f.jk === 'L' ? ' (Laki-laki)' : f.jk === 'P' ? ' (Perempuan)' : '';
    const w = this.lebar(t, ['no', 'nama', 'ttd']), wLbl = (Tata.persen(t, 'no') + Tata.persen(t, 'nama')).toFixed(3) + '%';
    const info = [['Hari / Tanggal', fmtHariTgl(f.tanggal) || '……………………'], ['Program', f.program || (dosenMode ? '……………………' : rb.kelas)]]
      .concat(dosenMode ? (f.unit ? [['Unit / Bagian', f.unit]] : []) : rb.arsip || smt > 14 ? [['Prodi / Kelas / Angkatan', Dom.prodiNama(rb.prodi) + ' / Kelas ' + rb.kelas + ' / Angkatan ' + rb.angkatan]] : [['Prodi / Kelas / Semester', Dom.prodiNama(rb.prodi) + ' / Kelas ' + rb.kelas + ' / Semester ' + smt]])
      .concat([['Lokasi / Ruang', f.lokasi || '-'], ['Jumlah Peserta', peserta.length + (dosenMode ? ' dosen' : ' mahasiswa') + jkTeks]]);
    const lembarHtml = (ab, li) => { const akhir = li === nLbr - 1, inf = nLbr > 1 ? info.concat([['Lembar', (li + 1) + ' dari ' + nLbr + ' · nomor ' + (ab[0] + 1) + '–' + ab[1]]]) : info;
      return this.kop(t) +
      '<div class="ttl"><h1>LEMBAR DAFTAR HADIR ' + (dosenMode ? 'DOSEN' : 'MAHASISWA') + ' &amp; KEGIATAN AKADEMIK</h1><h2>' + esc(this.kampus().toUpperCase()) + '</h2>' + (f.judul ? '<div class="keg">' + esc(f.judul) + '</div>' : '') + '</div>' +
      '<table class="inf"><colgroup><col style="width:' + wLbl + '"><col></colgroup>' + inf.map(x => '<tr><td class="l">' + esc(x[0]) + '</td><td>: ' + esc(x[1]) + '</td></tr>').join('') + '</table>' +
      '<div class="grow"><table class="t" style="--rh:' + num(t.baris, 1.9) + 'em' + (t.isi ? ';height:100%' : '') + '"><colgroup><col style="width:' + w('no') + '"><col style="width:' + w('nama') + '"><col style="width:' + w('ttd', 2) + '"><col style="width:' + w('ttd', 2) + '"></colgroup>' +
      '<thead><tr><th>NO</th><th>NAMA LENGKAP</th><th colspan="2">TANDA TANGAN</th></tr></thead><tbody>' + brs(ab[0], ab[1]) + '</tbody></table></div>' +
      /* (v1.9) catatan & tanda tangan penanggung jawab sejajar di kaki halaman; QR verifikasi opsional (bawaan mati) */
      (akhir && (t.catatan || t.kaki) ? '<div class="bawah' + (t.catatan ? '' : ' tanpa-cat') + '">' + (t.catatan ? '<div class="cat"><h4>CATATAN PELAKSANAAN ACARA</h4><div>Total ' + (dosenMode ? 'Dosen' : 'Mahasiswa') + ' Hadir : …………… Orang</div><div>Waktu Sesi Dimulai : …………… WIB</div><div>Total ' + (dosenMode ? 'Dosen' : 'Mahasiswa') + ' Absen/Izin : …………… Orang</div><div>Waktu Sesi Berakhir : …………… WIB</div></div>' : '') +
        (t.kaki ? '<div class="ttd">' + esc(Dom.set('ST_TEMPAT', 'Bogor')) + ', ' + esc(fmtTgl(f.tanggal) || '……………') + '<br>Panitia / Penanggung Jawab,<div class="sp"></div>(……………………………)</div>' : '') + '</div>' : '') +
      (t.qr ? '<div class="ft">' + this.vbox(kode, 'Lembar presensi resmi') + '</div>' : ''); };
    const label = dosenMode ? 'Dosen' + (f.unit ? ' ' + f.unit : '') : Dom.rombelLabel(rb.prodi, rb.angkatan, rb.kelas, perKey);
    return { judul: label, nama: 'Daftar Hadir ' + (dosenMode ? 'Dosen' : rb.prodi + ' Smt ' + smt + ' ' + rb.kelas) + ' — ' + (f.judul || 'Kegiatan').slice(0, 50),
      halaman: potong.map((ab, li) => Cetak.halaman(lembarHtml(ab, li), land, 'dh', { fs: 11, min: 5.5 })), dok: { kode, jenis: 'DAFTAR_HADIR', judul: 'Daftar Hadir: ' + (f.judul || 'Kegiatan') + ' — ' + label,
        ringkasan: dosenMode ? { kegiatan: f.judul, tanggal: f.tanggal, peserta: 'Dosen', jumlah: peserta.length } : { kegiatan: f.judul, tanggal: f.tanggal, prodi: Dom.prodiNama(rb.prodi), kelas: rb.kelas, semester: smt, jumlah: peserta.length } } };
  },

  pesertaDH(rb, f) {
    const akt = rb.arsip ? [] : Dom.mhsRombel(rb.prodi, rb.angkatan, rb.kelas, f.jk || '');
    if (!f.sertakanArsip && !rb.arsip) return akt;
    const nim = new Set(akt.map(m => m.NIM)), tam = MhsArsip.mhsRombel(rb.prodi, rb.angkatan, rb.kelas, f.jk || '').filter(m => !nim.has(m.NIM));
    return akt.concat(tam).sort((a, b) => norm(a.Nama).localeCompare(norm(b.Nama)));
  },
  /* ---------- Absensi Penerima Kitab (kepala biru tua, Arab RTL) ---------- */
  kitab(rb, perKey, f, ctx) {
    const t = this.tata('PENERIMA_KITAB', ctx), mhs = Dom.mhsRombel(rb.prodi, rb.angkatan, rb.kelas, ''), kitab = f.kitab || [], kode = (ctx && ctx.kode) || Cetak.kode('KTB');
    const land = f.orient === 'landscape' || (f.orient === 'auto' && kitab.length >= 4), smt = Dom.semMhs(rb.angkatan, perKey), nKos = this.kosongkan(t.kosong);
    const w = this.lebar(t, ['no', 'nama', 'kitab']), nk = Math.max(1, kitab.length);
    const blank = kitab.map(() => '<td></td>').join('');
    const html = this.kop(t) +
      '<div class="ttl"><h1>LEMBAR KONTROL &amp; TANDA TANGAN PENERIMAAN KITAB</h1><h2>' + esc(this.kampus().toUpperCase()) + '</h2><h3>' + esc((Dom.prodiNama(rb.prodi) + ' - KELAS ' + rb.kelas + ' - SEMESTER ' + smt).toUpperCase()) + '</h3></div>' +
      '<div class="inf"><div><small>TANGGAL PENYERAHAN</small>' + esc(fmtHariTgl(f.tanggal) || '……………') + '</div><div><small>LOKASI / RUANG</small>' + esc(f.lokasi || '……………') + '</div><div><small>JUMLAH MAHASISWA</small>' + mhs.length + ' mahasiswa</div></div>' +
      '<div class="grow"><table class="t" style="--rh:' + num(t.baris, 1.95) + 'em"><colgroup><col style="width:' + w('no') + '"><col style="width:' + (kitab.length ? w('nama') : (Tata.persen(t, 'nama') + Tata.persen(t, 'kitab')).toFixed(3) + '%') + '">' + kitab.map(() => '<col style="width:' + w('kitab', nk) + '">').join('') + '</colgroup><thead><tr><th>No</th><th>Nama Mahasiswa</th>' +
      kitab.map(k => '<th class="' + (Dom.adaArab(k) ? 'arab' : '') + '"' + (Dom.adaArab(k) ? ' dir="rtl"' : '') + '>' + esc(k) + '</th>').join('') + '</tr></thead><tbody>' +
      mhs.map((m, i) => '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(m.Nama) + '</td>' + blank + '</tr>').join('') +
      Array.from({ length: nKos }, (_, i) => '<tr class="kos"><td class="c">' + (mhs.length + i + 1) + '</td><td></td>' + blank + '</tr>').join('') + '</tbody></table></div>' +
      '<div class="ft" style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:.8em;font-size:.9em">' + this.vbox(kode, 'Lembar serah terima kitab') + '<div style="text-align:center;width:15em">' + esc(Dom.set('ST_TEMPAT', 'Bogor')) + ', ' + esc(fmtTgl(f.tanggal) || '……………') + '<br>Petugas Penyerahan,<div style="height:4em"></div>(……………………………)</div></div>';
    return { judul: Dom.rombelLabel(rb.prodi, rb.angkatan, rb.kelas, perKey), nama: 'Penerima Kitab ' + rb.prodi + ' Smt ' + smt + ' ' + rb.kelas + ' — ' + (f.tanggal || ''),
      halaman: [Cetak.halaman(html, land, 'kb', { fs: 10.5, min: 5.5 })], dok: { kode, jenis: 'PENERIMA_KITAB', judul: 'Penerimaan Kitab — ' + Dom.rombelLabel(rb.prodi, rb.angkatan, rb.kelas, perKey), ringkasan: { prodi: Dom.prodiNama(rb.prodi), kelas: rb.kelas, semester: smt, tanggal: f.tanggal, jumlah: kitab.length + ' kitab' } } };
  },

  /* ---------- Kehadiran Dosen (mingguan, mengikuti format rekap Excel) ---------- */
  HADIR_HARI: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
  hadirPolaOk(pola, u) { return pola === 'Semua' || u.pola === pola; },
  /** Rekap per dosen dari jadwal tersimpan: SKS per hari (per slot; kelas gabungan dihitung sekali). */
  hadirData(perKey, f) {
    const um = Dom.unitMap(perKey), kelasSet = f.kelas && f.kelas.length ? new Set(f.kelas) : null, peta = new Map();
    Dom.jadwal(perKey).forEach(j => {
      if (j.Posisi !== 'GRID') return;
      const u = um.get(j.RealisasiID); if (!u || !this.hadirPolaOk(f.pola || 'Reguler', u) || (kelasSet && !kelasSet.has(u.kelas))) return;
      const b = Math.max(1, num(j.Bagian, 1)), sksBag = u.bagian > 1 ? (b < u.bagian || u.sks % 2 === 0 ? 2 : u.sks % 2) : u.sks;
      u.dosen.forEach(ds => {
        if (!peta.has(ds)) peta.set(ds, { id: ds, prodi: new Set(), mk: new Map(), slot: new Map() });
        const x = peta.get(ds); x.prodi.add(u.prodi); x.mk.set(norm(u.kur.NamaMK), u.kur.NamaMK);
        const k = u.pola + '|' + j.Hari + '|' + j.Sesi; x.slot.set(k, Math.max(x.slot.get(k) || 0, sksBag));
      });
    });
    const urutP = (a, b) => num((DB.get('Prodi', 'Kode', a) || {}).Urutan, 99) - num((DB.get('Prodi', 'Kode', b) || {}).Urutan, 99);
    return Dom.dosen().filter(d => peta.has(d.ID)).map(d => {
      const x = peta.get(d.ID), hari = {};
      x.slot.forEach((s, k) => { const h = k.split('|')[1]; hari[h] = (hari[h] || 0) + s; });
      return { id: d.ID, nama: d.Nama, prodi: [...x.prodi].sort(urutP), mk: [...x.mk.values()], hari, total: Object.values(hari).reduce((a, b) => a + b, 0) };
    }).filter(x => !(f.tanpa && f.tanpa.length) || !f.tanpa.includes(x.id));   /* (v1.12) dosen yang tidak dicentang dikeluarkan */
  },
  hadirDosen(perKey, f, ctx) {
    const t = this.tata('HADIR_DOSEN', ctx), p = Dom.perObj(perKey), kode = (ctx && ctx.kode) || Cetak.kode('HDS'), pola = f.pola || 'Reguler';
    const data = this.hadirData(perKey, f);
    const hariPola = pola === 'Hybrid' ? Dom.hariPola('Hybrid') : this.HADIR_HARI.filter(h => h !== 'Sabtu' || num(t.selSabtu, 4) > 0 || data.some(d => d.hari.Sabtu));
    const hari = this.HADIR_HARI.filter(h => hariPola.includes(h));
    const sel = {}; hari.forEach(h => { const dasar = h === 'Sabtu' && pola !== 'Hybrid' ? num(t.selSabtu, 4) : num(t.sel, 6); sel[h] = Math.max(1, dasar, ...data.map(d => d.hari[h] || 0)); });
    const nSel = hari.reduce((a, h) => a + sel[h], 0);
    const w = this.lebar(t, ['no', 'nama', 'prodi', 'sks', 'mk', 'hari', 'total', 'ket']);
    const ttd = (Array.isArray(t.ttd) && t.ttd.length ? t.ttd : Tata.ttdHadirBawaan()).filter(x => x && (x.jabatan || x.nama));
    const judul = String(t.judul || 'Daftar Kehadiran Dosen Tetap');
    const mulai = Doc.senin(f.mulai || isoTgl()), nMg = Math.max(1, Math.min(20, num(f.minggu, 1)));
    const head = '<thead><tr><th>No</th><th>Nama</th><th>Prodi</th><th>Sks</th><th>Mata kuliah</th>' + hari.map(h => '<th colspan="' + sel[h] + '" class="hr">' + h + '</th>').join('') + '<th>Total</th><th>ket</th></tr></thead>';
    const col = '<colgroup><col style="width:' + w('no') + '"><col style="width:' + w('nama') + '"><col style="width:' + w('prodi') + '"><col style="width:' + w('sks') + '"><col style="width:' + w('mk') + '">' +
      hari.map(h => Array.from({ length: sel[h] }, () => '<col style="width:' + w('hari', nSel) + '">').join('')).join('') + '<col style="width:' + w('total') + '"><col style="width:' + w('ket') + '"></colgroup>';
    const sel0 = (d) => hari.map(h => { const n = d ? (d.hari[h] || 0) : 0; return Array.from({ length: sel[h] }, (_, i) => '<td class="ck' + (i === 0 ? ' d0' : '') + '">' + (t.centang && i < n ? '✓' : '') + '</td>').join(''); }).join('');
    const nKos = this.kosongkan(t.kosong);
    const body = data.map((d, i) => '<tr><td class="c">' + (i + 1) + '</td><td class="nm">' + esc(d.nama) + '</td><td class="c pr">' + esc(d.prodi.join(',')) + '</td><td class="c">' + d.total + '</td><td class="mk">' + esc(d.mk.join(', ')) + '</td>' + sel0(d) + '<td class="c">' + d.total + '</td><td></td></tr>').join('') +
      Array.from({ length: nKos }, (_, i) => '<tr class="kos"><td class="c">' + (data.length + i + 1) + '</td><td></td><td></td><td></td><td></td>' + sel0(null) + '<td></td><td></td></tr>').join('');
    const kosongData = !data.length ? '<tr><td colspan="' + (7 + nSel) + '" class="c" style="padding:2em;color:#64748B">Belum ada jadwal tersimpan untuk pilihan ini.</td></tr>' : '';
    const halaman = Array.from({ length: nMg }, (_, m) => {
      const s0 = new Date(mulai.getTime() + m * 7 * 864e5), tglH = (h) => new Date(s0.getTime() + (this.HADIR_HARI.indexOf(h)) * 864e5);
      const rentang = fmtHariTgl(tglH(hari[0] || 'Senin')) + ' - ' + fmtHariTgl(tglH(hari[hari.length - 1] || 'Sabtu'));
      const html = (t.kop ? this.kop(t) : '') + '<div class="hd-h">' + (t.kop ? '' : '<div class="lg">' + Cetak.logo() + '</div>') + '<div class="tx">' + (t.kop ? '' : '<b>' + esc(this.kampus()) + '</b>') +
        '<b>' + esc(judul) + ' Semester ' + esc(p.smt) + ' Tahun Akademik ' + esc(p.ta) + (pola === 'Hybrid' ? ' (Kelas Hybrid)' : '') + '</b><b>' + esc(rentang) + '</b></div></div>' +
        '<table class="t" style="--rh:' + num(t.baris, 2.3) + 'em">' + col + head + '<tbody>' + (kosongData || body) + '</tbody></table>' +
        (ttd.length ? '<div class="hd-ttd" style="--n:' + ttd.length + '">' + ttd.map(x => '<div><b>' + esc(x.jabatan || '') + '</b><div class="sp"></div><b>' + esc(x.nama || '……………………………') + '</b></div>').join('') + '</div>' : '') +
        '<div class="hd-f">' + this.vbox(kode, 'Rekap kehadiran dosen · pekan ' + (m + 1)) + '</div>';
      return Cetak.halaman(html, true, 'hd', { fs: 10, min: 5 });
    });
    const nmPola = pola === 'Semua' ? 'Semua Kelas' : pola;
    return { judul: judul + ' · ' + nmPola, nama: 'Kehadiran Dosen ' + nmPola + ' — ' + Dom.perLabel(perKey).replace('/', '-') + ' — ' + isoTgl(mulai), halaman,
      dok: { kode, jenis: 'HADIR_DOSEN', judul: judul + ' — ' + nmPola + ' ' + Dom.perLabel(perKey), ringkasan: { pola: nmPola, jumlah: data.length + ' dosen', minggu: nMg + ' pekan mulai ' + fmtTgl(mulai) } } };
  },
  senin(s) { const d = tgl(s) || new Date(); const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const g = (x.getDay() + 6) % 7; x.setDate(x.getDate() - g); return x; },

  /* ---------- Daftar Mata Kuliah untuk PDDIKTI (per prodi, warna prodi) ---------- */
  campur(hex, rasio) {
    const h = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); if (!h) return '#EEF2FC';
    const n = parseInt(h[1], 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (255 - v) * rasio));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  },
  gelap(hex, rasio) { const h = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); if (!h) return '#172F6E'; const n = parseInt(h[1], 16); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v * (1 - rasio)).toString(16).padStart(2, '0')).join(''); },
  /** baris: [{Prodi, SmtMhs, KodePddikti, NamaMK, SKS, Dosen1, Dosen2, Status}] (sudah terurut). */
  pddikti(perKey, baris, ctx) {
    const t = this.tata('PDDIKTI', ctx), p = Dom.perObj(perKey), kode = (ctx && ctx.kode) || Cetak.kode('PDK');
    const nmD = (id) => (DB.get('Dosen', 'ID', id) || {}).Nama || '';
    const prodi = Dom.prodiSemua().filter(x => baris.some(b => b.Prodi === x.Kode));
    const halaman = prodi.map(pr => {
      const rows = baris.filter(b => b.Prodi === pr.Kode), smts = [...new Set(rows.map(b => num(b.SmtMhs)))].sort((a, b) => b - a);
      const ada2 = rows.some(b => b.Dosen2), w = this.lebar(t, ['no', 'kode', 'mk', 'sks', 'dosen']), wr = pr.Warna || '#1E3A8A';
      const gaya = '--pc:' + wr + ';--pc2:' + this.campur(wr, .78) + ';--pc3:' + this.campur(wr, .9) + ';--pcd:' + this.gelap(wr, .25);
      const semuaFinal = rows.length && rows.every(b => b.Status === 'FINAL'), sksProdi = rows.reduce((a, b) => a + num(b.SKS, 0), 0);
      const blok = smts.map(s => {
        const r = rows.filter(b => num(b.SmtMhs) === s), tot = r.reduce((a, b) => a + num(b.SKS, 0), 0);
        return '<div class="pk-b"><h3>SEMESTER ' + s + '</h3><table class="t" style="--rh:' + num(t.baris, 1.7) + 'em"><colgroup><col style="width:' + w('no') + '"><col style="width:' + w('kode') + '"><col style="width:' + w('mk') + '"><col style="width:' + w('sks') + '"><col style="width:' + w('dosen', ada2 ? 2 : 1) + '">' + (ada2 ? '<col style="width:' + w('dosen', 2) + '">' : '') + '</colgroup>' +
          '<thead><tr><th>NO</th><th>KODE</th><th>MATA KULIAH</th><th>SKS PDDIKTI</th><th' + (ada2 ? '' : '') + '>DOSEN PENGAMPU' + (ada2 ? ' 1' : '') + '</th>' + (ada2 ? '<th>DOSEN PENGAMPU 2</th>' : '') + '</tr></thead><tbody>' +
          r.map((b, i) => '<tr' + (i % 2 ? ' class="z"' : '') + '><td class="c">' + (i + 1) + '</td><td class="c mono">' + esc(b.KodePddikti || '') + '</td><td>' + esc(b.NamaMK || '') + '</td><td class="c">' + esc(b.SKS) + '</td><td class="c">' + (b.Dosen1 ? esc(nmD(b.Dosen1)) : '') + '</td>' + (ada2 ? '<td class="c">' + (b.Dosen2 ? esc(nmD(b.Dosen2)) : '') + '</td>' : '') + '</tr>').join('') +
          '<tr class="tot"><td colspan="3" style="text-align:right">JUMLAH SKS SEMESTER ' + s + '</td><td class="c">' + tot + '</td><td colspan="' + (ada2 ? 2 : 1) + '">' + r.length + ' mata kuliah</td></tr></tbody></table></div>';
      }).join('');
      const html = this.kop(t) + '<div class="pk-h" style="' + gaya + '"><div><h1>DAFTAR MATA KULIAH UNTUK PDDIKTI</h1><div class="sub">' + esc((pr.Jenjang || 'S1') + ' ' + pr.Nama) + ' · Semester ' + esc(p.smt) + ' Tahun Akademik ' + esc(p.ta) + '</div></div>' +
        '<div class="pk-s"><b>' + sksProdi + '</b><small>TOTAL SKS</small></div><div class="pk-s"><b>' + rows.length + '</b><small>MATA KULIAH</small></div><div class="pk-st ' + (semuaFinal ? 'ok' : '') + '">' + (semuaFinal ? '✓ FINAL' : 'DRAF') + '</div></div>' +
        '<div class="grow pk-g" style="' + gaya + '">' + (blok || '<div style="padding:2em;text-align:center;color:#64748B">Belum ada mata kuliah.</div>') + '</div>' +
        '<div class="pk-f">' + this.vbox(kode, 'Data pelaporan PDDIKTI ' + this.kampus()) + '<div class="faint">' + this.dicetak() + '</div></div>';
      return Cetak.halaman(html, ctx.orient === 'landscape', 'pk', { fs: 10.5, min: 5, draf: !semuaFinal });
    });
    if (t.rekap) {
      const rek = new Map();
      baris.forEach(b => [b.Dosen1, b.Dosen2].filter(Boolean).forEach(id => { if (!rek.has(id)) rek.set(id, {}); const x = rek.get(id); x[b.Prodi] = (x[b.Prodi] || 0) + num(b.SKS, 0); }));
      const dl = [...rek.keys()].map(id => DB.get('Dosen', 'ID', id) || { ID: id, Nama: id }).sort((a, b) => norm(a.Nama).localeCompare(norm(b.Nama)));
      const tot = (x) => Object.values(x).reduce((a, b) => a + b, 0);
      const html = this.kop(t) + '<div class="pk-h" style="--pc:#1E3A8A;--pc2:#DCE4F7;--pc3:#EEF2FC;--pcd:#172F6E"><div><h1>REKAP SKS DOSEN BER-NIDN</h1><div class="sub">Pelaporan PDDIKTI · Semester ' + esc(p.smt) + ' Tahun Akademik ' + esc(p.ta) + ' · seluruh prodi</div></div><div class="pk-s"><b>' + dl.length + '</b><small>DOSEN</small></div></div>' +
        '<div class="grow pk-g" style="--pc:#1E3A8A;--pc2:#DCE4F7;--pc3:#EEF2FC;--pcd:#172F6E"><table class="t rk" style="--rh:' + num(t.baris, 1.7) + 'em"><colgroup><col style="width:6%"><col><col style="width:14%">' + prodi.map(() => '<col style="width:' + (36 / Math.max(1, prodi.length)).toFixed(2) + '%">').join('') + '<col style="width:10%"></colgroup>' +
        '<thead><tr><th>NO</th><th>NAMA DOSEN</th><th>NIDN</th>' + prodi.map(x => '<th style="background:' + attr(x.Warna || '#1E3A8A') + '">' + esc(x.Kode) + '</th>').join('') + '<th>JUMLAH SKS</th></tr></thead><tbody>' +
        dl.map((d, i) => { const x = rek.get(d.ID); return '<tr' + (i % 2 ? ' class="z"' : '') + '><td class="c">' + (i + 1) + '</td><td>' + esc(d.Nama) + '</td><td class="c mono">' + esc(d.NIDN || '') + '</td>' + prodi.map(pr => '<td class="c">' + (x[pr.Kode] || '') + '</td>').join('') + '<td class="c"><b>' + tot(x) + '</b></td></tr>'; }).join('') +
        '<tr class="tot"><td colspan="3" style="text-align:right">JUMLAH</td>' + prodi.map(pr => '<td class="c">' + dl.reduce((a, d) => a + (rek.get(d.ID)[pr.Kode] || 0), 0) + '</td>').join('') + '<td class="c">' + dl.reduce((a, d) => a + tot(rek.get(d.ID)), 0) + '</td></tr></tbody></table></div>' +
        '<div class="pk-f">' + this.vbox(kode, 'SKS dihitung per penugasan (Dosen 1 & Dosen 2)') + '<div class="faint">' + this.dicetak() + '</div></div>';
      halaman.push(Cetak.halaman(html, false, 'pk', { fs: 10.5, min: 5 }));
    }
    return { judul: 'PDDIKTI ' + Dom.perLabel(perKey), nama: 'Daftar MK PDDIKTI — ' + Dom.perLabel(perKey).replace('/', '-'), halaman,
      dok: { kode, jenis: 'PDDIKTI', judul: 'Daftar Mata Kuliah PDDIKTI ' + Dom.perLabel(perKey), ringkasan: { prodi: prodi.map(x => x.Kode).join(', '), jumlah: baris.length + ' MK' } } };
  },

  /* ---------- Penilaian Tahfidz (v1.2): per prodi · angkatan, filter jenis kelamin ---------- */
  /** lb: {prodi, angkatan, smt, mhs:[{Nama}], dosen:'teks'} · f: {ujian:'UTS'|'UAS'} */
  nilaiTahfidz(lb, perKey, f, ctx) {
    const t = this.tata('NILAI_TAHFIDZ', ctx), p = Dom.perObj(perKey), kode = (ctx && ctx.kode) || Cetak.kode('NTH');
    const komp = Tata.komponenTahfidz(t), total = komp.reduce((a, k) => a + num(k.bobot, 0), 0), nK = komp.length + 1;
    const ujian = f.ujian === 'UAS' ? 'UAS' : 'UTS', pj = Object.assign({ jabatan: 'PJ Alquran', nama: '' }, t.pj || {});
    const judulMK = String(t.judulMK || 'Tahfidz Al Quran').trim() || 'Tahfidz Al Quran', labelTotal = String(t.labelTotal || 'مجموع');
    const w = this.lebar(t, ['no', 'nama', 'nilai']), angkaB = (v) => { const n = Math.round(num(v, 0) * 100) / 100; return String(n); };
    const th = (s) => '<th' + (Dom.adaArab(s) ? ' class="arab" dir="rtl"' : '') + '>' + esc(s) + '</th>';
    const kos = Array.from({ length: nK }, () => '<td></td>').join(''), nKos = this.kosongkan(t.kosong), nPolos = this.kosongkan(t.polos);
    const baris = lb.mhs.map((m, i) => '<tr><td class="c">' + (i + 1) + '</td><td class="nm">' + esc(m.Nama) + '</td>' + kos + '</tr>').join('') +
      Array.from({ length: nKos }, (_, i) => '<tr class="kos"><td class="c">' + (lb.mhs.length + i + 1) + '</td><td></td>' + kos + '</tr>').join('') +
      Array.from({ length: nPolos }, () => '<tr class="kos"><td></td><td></td>' + kos + '</tr>').join('');
    const html = this.kop(t) +
      '<div class="nt-ttl"><div>NILAI ' + (ujian === 'UAS' ? 'UJIAN AKHIR SEMESTER' : 'UJIAN TENGAH SEMESTER') + ' ' + esc(p.smt.toUpperCase()) + '</div><div>TAHUN AKADEMIK ' + esc(p.ta) + '</div>' +
        '<div>PRODI ' + esc(Dom.prodiNama(lb.prodi).toUpperCase()) + ' SEMESTER ' + lb.smt + ((lb.kelas || []).length ? ' - ' + esc(lb.kelas.join(' & ').toUpperCase()) : '') + '</div><div>MATA KULIAH ' + esc(judulMK.toUpperCase()) + '</div></div>' +
      '<div class="nt-ds">DOSEN PENGAMPU : ' + esc(lb.dosen || '……………………………………') + '</div>' +
      '<table class="t' + (t.putus === false ? ' solid' : '') + '" style="--rh:' + num(t.baris, 1.75) + 'em"><colgroup><col style="width:' + w('no') + '"><col style="width:' + w('nama') + '">' + Array.from({ length: nK }, () => '<col style="width:' + w('nilai', nK) + '">').join('') + '</colgroup>' +
        '<thead><tr><th rowspan="3">No</th><th rowspan="3">Nama Mahasiswa</th><th colspan="' + nK + '">' + ujian + '</th></tr><tr>' + komp.map(k => th(k.label)).join('') + th(labelTotal) + '</tr>' +
        '<tr class="bb">' + komp.map(k => '<th>' + esc(angkaB(k.bobot)) + '</th>').join('') + '<th>' + esc(angkaB(total)) + '</th></tr></thead><tbody>' + baris + '</tbody></table>' +
      '<div class="nt-ttd"><div>Dosen Pengampu,<div class="sp"></div>' + esc(lb.dosen || '(……………………………)') + '</div><div>' + esc(pj.jabatan || 'PJ Alquran') + ',<div class="sp"></div>' + esc(pj.nama || '(……………………………)') + '</div></div>' +
      (t.qr !== false ? '<div class="nt-f">' + this.vbox(kode, 'Lembar nilai ' + ujian + ' Tahfidz') + '</div>' : '');
    const jkT = f.jk === 'L' ? ' (Laki-laki)' : f.jk === 'P' ? ' (Perempuan)' : '';
    const klsT = (lb.kelas || []).length ? ' ' + lb.kelas.join('+') : '';
    return { judul: Dom.prodiNama(lb.prodi) + ' · Smt ' + lb.smt + klsT + jkT, nama: 'Nilai ' + ujian + ' Tahfidz ' + lb.prodi + ' Smt ' + lb.smt + klsT + ' Angkatan ' + lb.angkatan + jkT + ' — ' + Dom.perLabel(perKey).replace('/', '-'),
      halaman: [Cetak.halaman(html, f.orient === 'landscape', 'nt', { fs: 11.5, min: 6 })],
      dok: { kode, jenis: 'NILAI_TAHFIDZ', judul: 'Nilai ' + ujian + ' Tahfidz — ' + Dom.prodiNama(lb.prodi) + ' Semester ' + lb.smt + klsT + jkT, ringkasan: { prodi: Dom.prodiNama(lb.prodi), angkatan: lb.angkatan, semester: lb.smt, kelas: (lb.kelas || []).join(', '), dosen: lb.dosen, jumlah: lb.mhs.length + ' mahasiswa' + jkT } } };
  },

  /* ---------- (v1.11) Cover Form Nilai Tahfidz — A4 tegak berlatar penuh, satu halaman per dosen ---------- */
  /** Rentang tanggal: "22 – 26 Desember 2026", "28 November – 3 Desember 2026", "28 Desember 2026 – 1 Januari 2027". */
  rentangTgl(a, b) {
    const d1 = tgl(a), d2 = tgl(b), f = (d) => d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear();
    if (!d1 && !d2) return ''; if (!d1 || !d2 || +d1 === +d2) return f(d1 || d2);
    if (d1.getFullYear() === d2.getFullYear() && d1.getMonth() === d2.getMonth()) return d1.getDate() + ' – ' + f(d2);
    if (d1.getFullYear() === d2.getFullYear()) return d1.getDate() + ' ' + BULAN[d1.getMonth()] + ' – ' + f(d2);
    return f(d1) + ' – ' + f(d2);
  },
  /** Teks biasa dengan penanda **tebal**. */
  tebalkan(teks) { return esc(teks || '').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); },
  coverPola(ox, oy, arahX, arahY, jari) {
    let g = '';
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
      const dx = i * 10.5, dy = j * 10.5, d = Math.hypot(dx, dy); if (d > jari) continue;
      const cx = (ox + arahX * dx).toFixed(1), cy = (oy + arahY * dy).toFixed(1), r = 4.2, op = (0.6 * (1 - d / jari)).toFixed(2);
      g += '<g opacity="' + op + '"><rect x="' + (cx - r).toFixed(1) + '" y="' + (cy - r).toFixed(1) + '" width="8.4" height="8.4"/><rect x="' + (cx - r).toFixed(1) + '" y="' + (cy - r).toFixed(1) + '" width="8.4" height="8.4" transform="rotate(45 ' + cx + ' ' + cy + ')"/><circle cx="' + cx + '" cy="' + cy + '" r="1.6"/></g>';
    }
    return '<g fill="none" stroke="#D8C397" stroke-width=".32">' + g + '</g>';
  },
  /** Lapisan latar (di luar area isi): motif geometris, lengkung biru tua bergaris emas, siluet masjid & bulan sabit. */
  coverLatar() {
    const masjid = '<g transform="translate(146 56) scale(.31)" fill="#E6D1A2" opacity=".7"><path d="M70 120V80c0-18 13-29 30-41 17 12 30 23 30 41v40z"/><rect x="98.6" y="24" width="2.8" height="16"/><circle cx="100" cy="22" r="3.2"/>' +
      '<path d="M38 120V96c0-9 7-15 16-20 9 5 16 11 16 20v24zM130 120V96c0-9 7-15 16-20 9 5 16 11 16 20v24z"/><path d="M16 120V50h10v70zM15 50l6-22 6 22zM174 120V50h10v70zM173 50l6-22 6 22z"/><rect x="10" y="112" width="180" height="8"/></g>';
    return '<div class="cv-bg"><svg viewBox="0 0 210 297" width="100%" height="100%" preserveAspectRatio="none">' +
      this.coverPola(0, 0, 1, 1, 92) + this.coverPola(210, 297, -1, -1, 70) + masjid +
      '<path d="M180 47a6.5 6.5 0 1 0 6.5 9.4 5 5 0 1 1-6.5-9.4z" fill="#D9A441" opacity=".9"/>' +
      '<path d="M142 0H210V46C196 25 172 8 142 0Z" fill="#1B2B4B"/><path d="M133 0C167 8 193 27 210 53" fill="none" stroke="#D4A64A" stroke-width="1.2"/>' +
      '<path d="M0 244C12 268 36 288 70 297H0Z" fill="#1B2B4B"/><path d="M0 235C14 263 42 287 80 297" fill="none" stroke="#D4A64A" stroke-width="1.2"/></svg></div>';
  },
  ikonQuran() {
    const sinar = [-62, -31, 0, 31, 62].map(a => '<rect x="57.5" y="0" width="5" height="15" rx="2.5" transform="rotate(' + a + ' 60 46)"/>').join('');
    return '<svg class="cv-ikon" viewBox="0 0 120 86"><g fill="#D9A441">' + sinar + '</g><g fill="#FFFDF8" stroke="#1B2B4B" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round">' +
      '<path d="M60 36C48 28 31 26 15 30V72C31 68 48 70 60 78C72 70 89 68 105 72V30C89 26 72 28 60 36Z"/><path d="M60 36V78"/></g>' +
      '<g fill="none" stroke="#1B2B4B" stroke-width="2.6" stroke-linecap="round"><path d="M25 41C34 39 43 40 51 44M25 50C34 48 43 49 51 53M25 59C34 57 43 58 51 62M95 41C86 39 77 40 69 44M95 50C86 48 77 49 69 53M95 59C86 57 77 58 69 62"/></g>' +
      '<path d="M8 76C30 72 47 74 60 83C73 74 90 72 112 76" fill="none" stroke="#1B2B4B" stroke-width="4.2" stroke-linecap="round"/></svg>';
  },
  coverTahfidz(x, perKey, o, ctx) {
    o = o || {}; const kode = (ctx && ctx.kode) || Cetak.kode('CVT');
    const rentang = this.rentangTgl(o.mulai, o.selesai), batas = tgl(o.batas), batasT = batas ? batas.getDate() + ' ' + BULAN[batas.getMonth()] + ' ' + batas.getFullYear() : '……………………';
    const tglHtml = rentang ? esc(rentang).replace(' – ', ' –<br>') : '……………… –<br>………………';
    const cek = '<svg class="ck" viewBox="0 0 26 26"><circle cx="13" cy="13" r="12" fill="#D9A441" stroke="#E9C77A" stroke-width="1"/><path d="M7.6 13.4l3.6 3.6 7.4-7.6" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const mg = '<svg class="mg" viewBox="0 0 66 56"><path d="M12 19L38 6V48L12 35Z" fill="#1B2B4B"/><path d="M4 19h9v16H8a4 4 0 0 1-4-4z" fill="#1B2B4B"/><path d="M15 35l4 15h7l-3-14z" fill="#1B2B4B"/><ellipse cx="38" cy="27" rx="4.5" ry="21" fill="#D9A441"/>' +
      '<g stroke="#D9A441" stroke-width="3.2" stroke-linecap="round"><path d="M48 15l9-6M50 27h11M48 39l9 6"/></g></svg>';
    const orn = '<svg viewBox="0 0 30 30"><g fill="none" stroke="#C9973A" stroke-width="1.6"><rect x="7" y="7" width="16" height="16"/><rect x="7" y="7" width="16" height="16" transform="rotate(45 15 15)"/><circle cx="15" cy="15" r="3.6"/></g></svg>';
    const mk = x.mk.map(m => '<li>' + cek + '<span>' + esc(m.mk) + ' — ' + esc(Dom.prodiNama(m.prodi)) + ' · Semester ' + m.smt + ' ' + esc(m.kelas) + (o.putra && m.peran ? ' <em>(' + (m.peran === 'L' ? 'Putra' : 'Putri') + ')</em>' : '') + '</span></li>').join('');
    const html = this.ikonQuran() +
      '<div class="cv-judul">' + esc(o.judul1 || 'Ujian Tahfidz') + '</div>' +
      '<div class="cv-pita"><span class="cv-garis"></span><span class="cv-pil">' + esc(o.judul2 || 'Al-Qur’an') + '</span><span class="cv-garis"></span></div>' +
      '<div class="cv-dua"><div class="cv-kotak"><div class="cv-kepala"><span class="cv-bulat">' + ic('cal') + '</span><span class="cv-label">' + esc(o.label1 || 'Pelaksanaan Ujian :') + '</span></div><div class="cv-tgl">' + tglHtml + '</div></div>' +
        '<div class="cv-kotak"><div class="cv-kepala"><span class="cv-bulat">' + ic('filetext') + '</span><span class="cv-label">' + esc(o.label2 || 'Pengumpulan Form Nilai :') + '</span></div><div class="cv-kal">' + esc(o.kalimat || '') + '</div><div><span class="cv-batas">tanggal ' + esc(batasT) + '.</span></div></div></div>' +
      (String(o.pengumuman || '').trim() ? '<div class="cv-umum">' + mg + '<span class="bt"></span><p>' + this.tebalkan(o.pengumuman) + '</p></div>' : '') +
      '<div class="cv-mk">' + (x.mk.length ? '<ul>' + mk + '</ul>' : '<div class="kosong">Belum ada mata kuliah Tahfidz di Realisasi Kurikulum</div>') + '</div>' +
      '<div class="cv-ajar"><span class="cv-garis"></span><span class="lbl">' + esc(o.labelPengajar || 'Pengajar :') + '</span><span class="cv-garis"></span></div>' +
      '<div class="cv-nama">' + esc(x.nama) + '</div>' +
      '<div class="cv-orn"><span class="cv-garis"></span>' + orn + '<span class="cv-garis"></span></div>';
    return { judul: x.nama, nama: 'Cover Form Nilai Tahfidz — ' + x.nama + ' — ' + Dom.perLabel(perKey).replace('/', '-'),
      halaman: [Cetak.halaman(html, false, 'cv', { fs: 12.5, min: 6, luar: this.coverLatar() })],
      dok: { kode, jenis: 'COVER_TAHFIDZ', judul: 'Cover Form Nilai Tahfidz — ' + x.nama, ringkasan: { dosen: x.nama, jumlah: x.mk.length + ' MK Tahfidz', pelaksanaan: rentang || '-', batas: batas ? batasT : '-' } } };
  },

  /* ---------- (v1.12) Jadwal Ujian per kelas — untuk dibagikan ke grup kelas; kelas Ma'had Aly berbahasa Arab ---------- */
  /** f: {jenis, entri: [{uid, pola, hari, sesi, pengawas, gabung}], semua: [entri seluruh kelas], mulai: 'YYYY-MM-DD' (Senin pekan ujian)} */
  jadwalUjianKelas(rb, perKey, f, ctx) {
    const t = this.tata('UJIAN_KELAS', ctx), um = Dom.unitMap(perKey), kode = (ctx && ctx.kode) || Cetak.kode('UJK'), jenis = f.jenis === 'UAS' ? 'UAS' : 'UTS', smt = Dom.semMhs(rb.angkatan, perKey);
    const urutH = (h) => Dom.hariUrut(h);   /* (v1.14) termasuk hari tambahan pekan berikutnya */
    const baris = (f.entri || []).map(e => ({ e, u: um.get(e.uid) })).filter(x => x.u).sort((a, b) => urutH(a.e.hari) - urutH(b.e.hari) || num(a.e.sesi) - num(b.e.sesi) || String(a.u.kur.NamaMK).localeCompare(String(b.u.kur.NamaMK)));
    const ar = t.arab !== false && this.mahad(rb.kelas), tgl = (h) => t.tanggal !== false ? this.tglHari(f.mulai, h) : null;
    const jamS = (x) => Dom.jamSlot(x.e.pola || x.u.pola, x.e.hari, x.e.sesi, true) || ('Sesi ' + x.e.sesi);
    const pengawas = (v) => !v ? '' : ar ? this.pengawasAr(v) : (Dom.dosenNama(v) || v);
    const teman = (x) => { if (!x.e.gabung) return []; return (f.semua || []).filter(y => y.gabung === x.e.gabung && y.uid !== x.e.uid).map(y => um.get(y.uid)).filter(Boolean); };
    const kol = [['no', ar ? 'م' : 'NO'], ['hari', ar ? (t.tanggal !== false ? 'اليوم والتاريخ' : 'اليوم') : (t.tanggal !== false ? 'HARI, TANGGAL' : 'HARI')], ['jam', ar ? 'الوقت' : 'WAKTU'], ['mk', ar ? 'المادة' : 'MATA KULIAH']]
      .concat(t.penguji !== false ? [['penguji', ar ? (t.pengawas !== false ? 'الممتحن' : 'المراقب') : 'DOSEN PENGUJI']] : [])   /* (v1.18.1) Ma'had Aly: satu kolom dosen → المراقب */.concat(t.pengawas !== false ? [['pengawas', ar ? 'المراقب' : 'PENGAWAS']] : []);
    const w = this.lebar(t, kol.map(k => k[0])), tinggi = t.penuh && baris.length ? ' style="height:' + (100 / baris.length).toFixed(3) + '%"' : '';
    const sel = (x, i) => {
      const awal = i === 0 || baris[i - 1].e.hari !== x.e.hari, span = awal ? baris.slice(i).findIndex((y, j) => j > 0 && y.e.hari !== x.e.hari) : 0, rs = awal ? (span < 0 ? baris.length - i : span) : 0, d = tgl(x.e.hari);
      const hu = Dom.hariUj(x.e.hari), pk = hu.pekan > 1 && !d;
      const hr = awal ? '<td class="hr" rowspan="' + rs + '">' + (ar ? esc(this.HARI_AR[hu.base] || hu.base) + (pk ? '<small>' + esc('الأسبوع ' + this.angkaAr(hu.pekan)) + '</small>' : '') + (d ? '<small>' + esc(this.tglAr(d)) + '</small>' : '') : esc(hu.base.toUpperCase()) + (pk ? '<small>PEKAN ' + hu.pekan + '</small>' : '') + (d ? '<small>' + esc(d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear()) + '</small>' : '')) + '</td>' : '';
      const tm = teman(x);
      return '<tr' + tinggi + '><td class="c">' + (ar ? this.angkaAr(i + 1) : i + 1) + '</td>' + hr + '<td class="jm">' + esc(ar ? this.jamAr(jamS(x)) : jamS(x)) + '</td>' +
        '<td class="mkc">' + (ar ? '<span class="mk">' + esc(this.mkAr(x.u)) + '</span>' + (x.e.sifat ? '<span class="sf">' + esc(Dom.SIFAT_AR[x.e.sifat] || Dom.sifatLabel(x.e.sifat)) + '</span>' : '') + (x.e.sifatKet ? '<span class="sfk">' + this.arHtml(x.e.sifatKet) + '</span>' : '')
            : '<span class="mk">' + esc(x.u.kur.NamaMK) + (x.e.sifat ? ' <span class="sf">' + esc(Dom.sifatLabel(x.e.sifat).toUpperCase()) + '</span>' : '') + '</span>' + (x.u.kur.NamaArab ? '<span class="ar arab">' + esc(x.u.kur.NamaArab) + '</span>' : '') + (x.e.sifatKet ? '<span class="sfk">' + esc(x.e.sifatKet) + '</span>' : '') +
          (tm.length ? '<span class="ds">Gabung: ' + esc(tm.map(y => y.prodi + ' Smt ' + y.smt + ' ' + y.kelas + (String(y.kur.KodeMK) !== String(x.u.kur.KodeMK) ? ' (' + y.kur.NamaMK + ')' : '')).join(', ')) + '</span>' : '')) + '</td>' +
        (t.penguji !== false ? '<td class="ds">' + (ar ? this.arHtml(x.u.dosen.map(id => this.dosenAr(id)).filter(Boolean).join(' و ')) : esc(Dom.dosenTeks(x.u, ' / '))) + '</td>' : '') +
        (t.pengawas !== false ? '<td class="ds">' + (x.e.pengawas ? (ar ? this.arHtml(pengawas(x.e.pengawas)) : esc(pengawas(x.e.pengawas))) : x.e.sifat === 'TUGAS' ? '<span class="kosongp">—</span>' : '<span class="kosongp">…………………</span>') + '</td>' : '') + '</tr>';
    };
    const kosongT = '<tr><td colspan="' + kol.length + '" class="kosong">' + (ar ? 'لا توجد اختبارات' : 'Belum ada jadwal ' + jenis + ' untuk kelas ini') + '</td></tr>';
    const tabel = '<table class="' + (ar ? 'ar-t uj' : 'g uj') + '"' + (ar ? ' dir="rtl"' : '') + '><colgroup>' + kol.map(k => '<col style="width:' + w(k[0]) + '">').join('') + '</colgroup><thead><tr>' + kol.map(k => '<th>' + esc(k[1]) + '</th>').join('') + '</tr></thead><tbody>' + (baris.map(sel).join('') || kosongT) + '</tbody></table>';
    const judulUj = jenis === 'UAS' ? 'UJIAN AKHIR SEMESTER' : 'UJIAN TENGAH SEMESTER';
    const html = ar
      ? '<div class="ar-h" dir="rtl"><h1>' + (jenis === 'UAS' ? 'جدول اختبارات نهاية الفصل الدراسي' : 'جدول اختبارات منتصف الفصل الدراسي') + '</h1><h2>' + esc(this.judulArab(rb.kelas, Tata.nilai('JADWAL'))) + ' — ' + esc(this.baris2Arab(smt, perKey)) + '</h2></div>' +
        '<div class="grow' + (t.penuh ? ' penuh' : '') + '">' + tabel + '</div>' + (t.qr ? '<div class="foot" dir="ltr"><div style="flex:1"></div>' + this.vbox(kode, 'Jadwal ujian resmi ' + this.kampus()) + '</div>' : '')
      : this.bandJadwal(kode) + this.headJadwal('JADWAL ' + judulUj, Dom.prodiNama(rb.prodi) + ' · Semester ' + smt + ' · ' + rb.kelas) +
        this.infoBox([['PROGRAM STUDI', Dom.prodiNama(rb.prodi)], ['KELAS', rb.kelas], ['SEMESTER', 'SEMESTER ' + smt], ['TAHUN AKADEMIK', Dom.perTA(perKey)]]) +
        '<div class="grow' + (t.penuh ? ' penuh' : '') + '">' + tabel + '</div>' + this.footJadwal(kode, t);
    const label = Dom.rombelLabel(rb.prodi, rb.angkatan, rb.kelas, perKey, true);
    return { judul: label + ' · ' + jenis + (ar ? ' (Arab)' : ''), nama: 'Jadwal ' + jenis + ' ' + rb.prodi + ' Smt ' + smt + ' ' + rb.kelas + ' — ' + Dom.perLabel(perKey).replace('/', '-'),
      /* (v1.18) kertas mendatar (landscape) bila dipilih di Tata Letak */
      halaman: [Cetak.halaman(html, ctx && ctx.orient === 'landscape' ? true : ctx && ctx.orient === 'portrait' ? false : !!t.mendatar, ar ? 'jd ma ujk' : 'jd ujk', { fs: ar ? Math.max(12, num(t.huruf, 13) + 1) : num(t.huruf, 13), min: 6 })],
      dok: { kode, jenis: 'JADWAL_UJIAN_KELAS', judul: 'Jadwal ' + jenis + ' ' + label, ringkasan: { rombel: rb.key, prodi: Dom.prodiNama(rb.prodi), kelas: rb.kelas, semester: smt, jumlah: baris.length + ' MK', format: ar ? 'Arab' : 'Latin' } } };
  },

  /* ---------- Kehadiran Ujian (v1.3): kolom per hari ujian, MK + dosen di kepala kolom ---------- */
  /** Daftar hari kolom & isi ujian per hari untuk satu lembar. lb.ujian: [{u, hari, sesi}]
   *  (v1.10) jumlah kolom tiap hari = jumlah ujian pada hari itu (sesi tanpa ujian tidak dibuatkan kolom);
   *  hari tanpa ujian disembunyikan kecuali opsi "hariKosong" dicentang (1 kolom kosong). */
  hariUjian(lb, t) {
    const base = lb.pola === 'Hybrid' ? Dom.hariPola('Hybrid') : this.HADIR_HARI.filter(h => h !== 'Sabtu' || t.sabtu !== false);
    const ada = new Set(lb.ujian.map(e => e.hari));
    const hari = this.HADIR_HARI.filter(h => ada.has(h) || (t.hariKosong === true && base.includes(h)))
      .concat([...ada].filter(h => !this.HADIR_HARI.includes(h)).sort((a, b) => Dom.hariUrut(a) - Dom.hariUrut(b)));   /* (v1.14) hari ujian tambahan (pekan berikutnya) */
    return hari.map(h => { const ex = lb.ujian.filter(e => e.hari === h).sort((a, b) => num(a.sesi) - num(b.sesi)); return { h, ex, n: Math.max(1, ex.length) }; });
  },
  /** (v1.10) Teks jam ujian satu kolom (selalu tampil); cadangan "Sesi n" bila jam belum diatur. */
  jamUjian(e) { return e ? (Dom.jamSlot(e.u.pola, e.hari, e.sesi, true) || 'Sesi ' + e.sesi) : ''; },
  /** (v1.10) Kolom INFO hanya untuk lembar kelas Hybrid dan bila opsi tata letaknya aktif. */
  infoUjian(lb, t) { return lb.pola === 'Hybrid' && t.info !== false; },
  /** Tanggal hari ujian dari Senin pekan mulai; (v1.14) "Senin 2" = Senin pekan ke-2. */
  tglHari(mulai, h) { if (!mulai) return null; const s = this.senin(mulai), x = Dom.hariUj(h); return new Date(s.getTime() + ((x.pekan - 1) * 7 + (URUT_HARI[x.base] || 1) - 1) * 864e5); },
  hadirUjian(lb, perKey, f, ctx) {
    const t = this.tata('HADIR_UJIAN', ctx), p = Dom.perObj(perKey), kode = (ctx && ctx.kode) || Cetak.kode('HDU'), jenis = f.jenis === 'UTS' ? 'UTS' : 'UAS';
    const namaUj = jenis === 'UAS' ? 'UJIAN AKHIR SEMESTER' : 'UJIAN TENGAH SEMESTER', hari = this.hariUjian(lb, t), nSel = hari.reduce((a, d) => a + d.n, 0), inf = this.infoUjian(lb, t);
    const w = this.lebar(t, inf ? ['no', 'nama', 'info', 'ujian', 'ket'] : ['no', 'nama', 'ujian', 'ket']);
    /* (v1.12) kelas Ma'had Aly: hari, tanggal, jam, nama MK & dosen berbahasa Arab */
    const ar = t.arab !== false && (lb.kelas || []).length > 0 && lb.kelas.every(k => this.mahad(k)), arA = ar ? ' class="arab" dir="rtl"' : '';
    const lblHari = (h) => { const d = this.tglHari(f.mulai, h); return ar ? this.hariTglAr(h, d) : (d ? Dom.hariUj(h).base : Dom.hariLabel(h)).toUpperCase() + (d ? ', ' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear() : ''); };
    const jamT = (e) => ar ? this.jamAr(this.jamUjian(e)) : this.jamUjian(e), mkT = (e) => ar ? this.mkAr(e.u) : e.u.kur.NamaMK, dsT = (e) => ar ? e.u.dosen.map(id => this.dosenAr(id)).filter(Boolean).join(' و ') : Dom.dosenTeks(e.u, ' / ');
    const per = (fn) => hari.map(d => Array.from({ length: d.n }, (_, i) => fn(d, d.ex[i], i)).join('')).join('');
    const col = '<colgroup><col style="width:' + w('no') + '"><col style="width:' + w('nama') + '">' + (inf ? '<col style="width:' + w('info') + '">' : '') + per(() => '<col style="width:' + w('ujian', nSel) + '">') + '<col style="width:' + w('ket') + '"></colgroup>';
    /* baris 1: hari + tanggal · baris 2: jam ujian (selalu) · baris 3: mata kuliah + dosen */
    const head = '<thead><tr><th rowspan="3" class="no"></th><th rowspan="3">NAMA</th>' + (inf ? '<th rowspan="3" class="inf">INFO</th>' : '') + hari.map(d => '<th colspan="' + d.n + '" class="hr' + (ar ? ' ar' : '') + '"' + (ar ? ' dir="rtl"' : '') + '>' + esc(lblHari(d.h)) + '</th>').join('') + '<th rowspan="3">KETERANGAN</th></tr>' +
      '<tr class="jmr">' + per((d, e, i) => '<th class="jm' + (i === 0 ? ' d0' : '') + '"' + (ar ? ' dir="rtl"' : '') + '>' + esc(jamT(e)) + '</th>') + '</tr>' +
      '<tr class="mkr">' + per((d, e, i) => e ? '<th class="mk' + (i === 0 ? ' d0' : '') + (ar ? ' ar' : '') + '"><div class="m"' + arA + '>' + esc(mkT(e)) + (e.sifat ? ' <span class="sf">(' + esc(ar ? (Dom.SIFAT_AR[e.sifat] || Dom.sifatLabel(e.sifat)) : Dom.sifatLabel(e.sifat)) + ')</span>' : '') + '</div><div class="ds"' + arA + '>' + (ar ? this.arHtml(dsT(e)) : esc(dsT(e))) + '</div></th>' : '<th class="mk' + (i === 0 ? ' d0' : '') + '"></th>') + '</tr></thead>';
    const sel = (inf ? '<td class="inf"></td>' : '') + per((d, e, i) => '<td' + (i === 0 ? ' class="d0"' : '') + '></td>');
    const nKos = this.kosongkan(t.kosong), nPolos = this.kosongkan(t.polos);
    const body = lb.mhs.map((m, i) => '<tr><td class="no">' + (i + 1) + '</td><td class="nm">' + esc(m.Nama) + '</td>' + sel + '<td></td></tr>').join('') +
      Array.from({ length: nKos }, (_, i) => '<tr class="kos"><td class="no">' + (lb.mhs.length + i + 1) + '</td><td></td>' + sel + '<td></td></tr>').join('') +
      Array.from({ length: nPolos }, () => '<tr class="kos"><td class="no"></td><td></td>' + sel + '<td></td></tr>').join('') +
      (t.paraf !== false ? '<tr class="paraf"><td colspan="' + (inf ? 3 : 2) + '">PARAF PENGAWAS</td>' + per((d, e, i) => '<td' + (i === 0 ? ' class="d0"' : '') + '></td>') + '<td></td></tr>' : '');
    const info = [['PROGRAM STUDI', Dom.prodiNama(lb.prodi).toUpperCase()], ['SEMESTER', String(lb.smt)]].concat(lb.tampilKelas ? [['KELAS', lb.kelas.join(', ')]] : []);
    const html = (t.kop ? this.kop(t) : '') + '<div class="hu-h">' + (t.kop ? '' : '<div class="lg">' + Cetak.logo() + '</div>') + '<div class="tx">' + (t.kop ? '' : '<div class="s">' + esc(this.kampus().toUpperCase()) + '</div>') +
        '<div class="s">PROGRAM STUDI ' + esc(Dom.prodiNama(lb.prodi).toUpperCase()) + '</div><div class="a">DAFTAR HADIR ' + namaUj + ' ' + esc(p.smt.toUpperCase()) + '</div><div class="a">TAHUN AKADEMIK ' + esc(p.ta) + '</div></div></div>' +
      '<table class="hu-inf">' + info.map(x => '<tr><td>' + esc(x[0]) + '</td><td>: ' + esc(x[1]) + '</td></tr>').join('') + '</table>' +
      '<div class="grow"><table class="t" style="--rh:' + num(t.baris, 2.2) + 'em' + (t.isi ? ';height:100%' : '') + '">' + col + head + '<tbody>' + body + '</tbody></table></div>' +
      (t.qr !== false ? '<div class="hu-f">' + this.vbox(kode, 'Daftar hadir ' + jenis + ' resmi') + '</div>' : '');
    const jkT = f.jk === 'L' ? ' (Laki-laki)' : f.jk === 'P' ? ' (Perempuan)' : '', klsT = lb.tampilKelas ? ' ' + lb.kelas.join('+') : '';
    return { judul: Dom.prodiNama(lb.prodi) + ' · Smt ' + lb.smt + klsT + jkT, nama: 'Daftar Hadir ' + jenis + ' ' + lb.prodi + ' Smt ' + lb.smt + klsT + jkT + ' — ' + Dom.perLabel(perKey).replace('/', '-'),
      halaman: [Cetak.halaman(html, f.orient !== 'portrait', 'hu', { fs: 10, min: 5 })],
      dok: { kode, jenis: 'HADIR_UJIAN', judul: 'Daftar Hadir ' + jenis + ' — ' + Dom.prodiNama(lb.prodi) + ' Semester ' + lb.smt + klsT + jkT, ringkasan: { prodi: Dom.prodiNama(lb.prodi), semester: lb.smt, kelas: lb.kelas.join(', '), jumlah: lb.mhs.length + ' mahasiswa · ' + lb.ujian.length + ' MK' } } };
  },

  /* ---------- Kalender Akademik (A4 landscape, editor = pratinjau) ---------- */
  KAL_IKON: ['clipboard', 'book', 'cap', 'filetext', 'sun', 'award', 'users', 'flag', 'star', 'cal', 'wallet', 'bookmark', 'mosque', 'moonstar', 'zap', 'okc'],
  bulanKalender(perKey) {
    const p = Dom.perObj(perKey), y = parseInt(p.ta, 10);
    return p.smt === 'Ganjil' ? [[y, 8], [y, 9], [y, 10], [y, 11], [y + 1, 0]] : [[y + 1, 0], [y + 1, 1], [y + 1, 2], [y + 1, 3], [y + 1, 4], [y + 1, 5]];
  },
  teksKalenderBawaan(perKey) {
    const p = Dom.perObj(perKey);
    return { label: p.smt === 'Ganjil' ? 'SEMESTER 1 - 3 - 5 - 7' : 'SEMESTER 2 - 4 - 6 - 8',
      info: [{ judul: 'Surat Keterangan Aktif Kuliah', teks: 'Pengajuan surat aktif kuliah untuk keperluan beasiswa, BPJS, dan kedinasan diproses 1×24 jam secara mandiri.', link: '', linkTeks: 'Buka Portal Pengajuan Surat', tombol: '' },
        { judul: 'SIAKAD Al Wafa Online', teks: 'Pengisian Kartu Rencana Studi (KRS), Kartu Hasil Studi (KHS), dan proses perkuliahan.', link: '', linkTeks: '', tombol: 'Akses SIAKAD' }],
      biaya: 'Batas akhir pelunasan biaya her-registrasi semester mengikuti pengumuman Bagian Keuangan. Keterlambatan berimplikasi pada penonaktifan kartu ujian.',
      catatan: ['Kehadiran minimal 75% sebagai syarat mengikuti ujian akhir semester.', 'Izin sakit wajib disertai surat keterangan dokter dan diserahkan ke Bagian Akademik.', 'Ujian susulan hanya untuk alasan yang dibenarkan dan atas persetujuan Wakil Ketua I.'],
      motto: Dom.set('MOTTO', 'Ilmu | Akhlak | Prestasi | Untuk Umat'), mottoArab: 'العلم والأخلاق والإنجاز للأمة',
      /* (v1.6) tampilan berwarna */
      judulInfo: 'INFO SEMESTER ' + p.smt.toUpperCase() + ' (' + (p.smt === 'Ganjil' ? '1 - 3 - 5 - 7' : '2 - 4 - 6 - 8') + ')',
      penting: ['Kalender akademik ini berlaku untuk seluruh program studi:', 'Semester yang ditampilkan: ' + (p.smt === 'Ganjil' ? '1 - 3 - 5 - 7 (Ganjil)' : '2 - 4 - 6 - 8 (Genap)'), 'Jadwal dapat berubah sewaktu-waktu sesuai dengan kebijakan akademik.'],
      pentingProdi: true };
  },
  /* ---------- (v1.6) Kalender berwarna: tata letak, latar samar, lajur, panel ---------- */
  KAL_PANEL: { rangkaian: 'Rangkaian Kegiatan', timeline: 'Info Semester (ringkasan)', penting: 'Informasi Penting', catatan: 'Catatan', layanan: 'Info Layanan & Biaya' },
  tataKalBawaan() { return { tema: 'warna', porsi: 44, fsKal: 115, fsPanel: 100, minggu: true, legenda: false, qr: false, panel: [{ id: 'rangkaian', on: true }, { id: 'timeline', on: true }, { id: 'penting', on: true }, { id: 'catatan', on: true, tumpuk: true }, { id: 'layanan', on: false }] }; },
  /** Tata letak tersimpan (teks.tata) digabung bawaan & dibatasi nilainya. */
  tataKal(t) {
    const b = this.tataKalBawaan(), x = Object.assign({}, b, (t && t.tata) || {}), jepit = (v, lo, hi, d) => { v = num(v, d); return Math.max(lo, Math.min(hi, v)); };
    x.tema = x.tema === 'klasik' ? 'klasik' : 'warna';
    x.qr = x.qr === true;   /* (v1.13) QR verifikasi kalender: bawaan disembunyikan */
    x.porsi = jepit(x.porsi, 30, 78, b.porsi); x.fsKal = jepit(x.fsKal, 70, 170, b.fsKal); x.fsPanel = jepit(x.fsPanel, 70, 160, b.fsPanel);
    const ada = new Set(), pn = [];
    (Array.isArray(x.panel) ? x.panel : []).forEach(q => { if (q && this.KAL_PANEL[q.id] && !ada.has(q.id)) { ada.add(q.id); pn.push({ id: q.id, on: q.on !== false, tumpuk: !!q.tumpuk }); } });
    b.panel.forEach(q => { if (!ada.has(q.id)) pn.push(Object.assign({}, q)); });
    x.panel = pn; return x;
  },
  /** Gaya kegiatan: 'latar' (samar di belakang, tidak memakan lajur) atau 'batang' (menimpa). Otomatis: ≥ 28 hari → latar. */
  gayaKeg(k, t) {
    const g = ((t && t.gaya) || {})[k.Nama] || {}, a = tgl(k.Mulai), b = tgl(k.Selesai || k.Mulai), hari = a && b ? Math.round((b - a) / 864e5) + 1 : 1;
    return { mode: g.mode === 'latar' || g.mode === 'batang' ? g.mode : (hari >= 28 ? 'latar' : 'batang'), lajur: Math.max(0, Math.min(6, num(g.lajur, 0))), otomatis: !(g.mode === 'latar' || g.mode === 'batang'), hari };
  },
  warnaRgb(hex) { const h = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); const v = h ? parseInt(h[1], 16) : 0x1E3A8A; return [v >> 16 & 255, v >> 8 & 255, v & 255]; },
  campurWarna(hex, ke, t) { const a = this.warnaRgb(hex), b = ke === 'hitam' ? [15, 23, 42] : [255, 255, 255]; return 'rgb(' + a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',') + ')'; },
  rgbaWarna(hex, al) { return 'rgba(' + this.warnaRgb(hex).join(',') + ',' + al + ')'; },
  rentangKal(k, opsi) {
    const a = tgl(k.Mulai), b = tgl(k.Selesai || k.Mulai); if (!a) return '';
    const B = opsi === 'pendek' ? BLN3 : BULAN;
    if (k.Mulai === (k.Selesai || k.Mulai)) return a.getDate() + ' ' + B[a.getMonth()] + ' ' + a.getFullYear();
    return a.getDate() + (a.getMonth() !== b.getMonth() || a.getFullYear() !== b.getFullYear() ? ' ' + B[a.getMonth()] + (a.getFullYear() !== b.getFullYear() ? ' ' + a.getFullYear() : '') : '') + ' – ' + b.getDate() + ' ' + B[b.getMonth()] + ' ' + b.getFullYear();
  },
  /** (v1.13) Poin Info Semester: isian manual (teks.infoSem) bila ada, selain itu ringkasan otomatis. */
  infoSemItems(perKey, keg, t) {
    const l = t && Array.isArray(t.infoSem) ? t.infoSem.map(x => ({ l: String((x && x.l) || ''), v: String((x && x.v) || ''), w: (x && x.w) || '', ik: (x && x.ik) || '' })) : this.infoSemOtomatis(perKey, keg);
    return l.map((x, i) => Object.assign(x, { i })).filter(x => x.l.trim() || x.v.trim());
  },
  /** Ringkasan semester dari daftar kegiatan: KRS, masa perkuliahan + pekan efektif, UTS/UAS (tiap kegiatan), libur, input nilai. */
  infoSemOtomatis(perKey, keg) {
    const list = (keg || []).filter(k => k && k.Mulai && k.Nama).slice().sort(by('Mulai'));
    const hari = (k) => { const a = tgl(k.Mulai), b = tgl(k.Selesai || k.Mulai); return a && b ? Math.round((b - a) / 864e5) + 1 : 1; };
    const judul = (x) => String(x).toLowerCase().replace(/(^|[\s(\/-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Uts|Uas|Krs|Khs|Ta)\b/g, w => w.toUpperCase());
    const kuliah = list.filter(k => /kuliah/i.test(k.Nama) && hari(k) >= 28).sort((a, b) => hari(b) - hari(a))[0];
    const libur = list.filter(k => /libur/i.test(k.Nama)), out = [];
    list.forEach(k => {
      const it = { m: k.Mulai, w: k.Warna || '', ik: k.Ikon || '' };
      if (k === kuliah) {
        out.push(Object.assign({}, it, { l: 'Masa Perkuliahan', v: this.rentangKal(k), ik: k.Ikon || 'cap' }));
        /* pekan efektif: pekan (Senin–Sabtu) dalam masa perkuliahan yang tidak tertutup libur ≥ 4 hari */
        const a = tgl(k.Mulai), b = tgl(k.Selesai || k.Mulai), s0 = this.senin(k.Mulai); let n = 0;
        for (let w = new Date(s0); w <= b; w = new Date(w.getTime() + 7 * 864e5)) {
          let kerja = 0, lb = 0;
          for (let d = 0; d < 6; d++) { const x = new Date(w.getTime() + d * 864e5); if (x < a || x > b) continue; kerja++; const iso = isoTgl(x); if (libur.some(l => iso >= l.Mulai && iso <= (l.Selesai || l.Mulai))) lb++; }
          if (kerja >= 3 && kerja - lb >= 3) n++;
        }
        out.push(Object.assign({}, it, { l: 'Pekan Efektif', v: '± ' + n + ' pekan perkuliahan' + (libur.length ? ' (di luar libur)' : ''), ik: 'clock' }));
      } else if (/\bKRS\b|rencana studi/i.test(k.Nama)) out.push(Object.assign({}, it, { l: 'Pengisian KRS', v: this.rentangKal(k) }));
      else if (/\bUTS\b|\bUAS\b|tengah semester|akhir semester|ujian/i.test(k.Nama)) out.push(Object.assign({}, it, { l: judul(k.Nama), v: this.rentangKal(k) }));
      else if (/libur/i.test(k.Nama)) out.push(Object.assign({}, it, { l: judul(k.Nama), v: this.rentangKal(k) + ' (' + hari(k) + ' hari)' }));
      else if (/nilai|\bKHS\b/i.test(k.Nama)) out.push(Object.assign({}, it, { l: judul(k.Nama), v: this.rentangKal(k) }));
    });
    return out.map(x => ({ l: x.l, v: x.v, w: x.w, ik: x.ik }));
  },
  /** (v1.12) Kalender akademik tersimpan untuk satu periode (untuk lampiran surat tugas); null bila belum ada kegiatan. */
  kalenderPeriode(perKey, kode) {
    const p = Dom.perObj(perKey), keg = DB.rows('Kalender').filter(k => k.TA === p.ta && k.Semester === p.smt).sort(by(k => num(k.Urutan))).map(k => Object.assign({}, k));
    if (!keg.length) return null;
    const tr = DB.rows('KalenderTeks').find(k => k.TA === p.ta && k.Semester === p.smt); let data = {};
    try { data = tr ? JSON.parse(tr.Data || '{}') : {}; } catch (e) {}
    const teks = Object.assign(this.teksKalenderBawaan(perKey), data); if (tr && tr.LabelSemester) teks.label = tr.LabelSemester;
    return this.kalender(perKey, keg, teks, { kode: kode || Cetak.kode('KAL') });
  },
  kalender(perKey, keg, teks, opt) {
    const t = Object.assign(this.teksKalenderBawaan(perKey), teks || {});
    return this.tataKal(t).tema === 'klasik' ? this.kalenderKlasik(perKey, keg, teks, opt) : this.kalenderWarna(perKey, keg, teks, opt);
  },
  kalenderWarna(perKey, keg, teks, opt) {
    opt = opt || {};
    const ed = opt.edit, ce = (k, v, tag, cls) => '<' + (tag || 'span') + (cls ? ' class="' + cls + '"' : '') + (ed ? ' contenteditable="true" data-k="' + k + '"' : '') + '>' + esc(v || '') + '</' + (tag || 'span') + '>';
    const p = Dom.perObj(perKey), t = Object.assign(this.teksKalenderBawaan(perKey), teks || {}), tt = this.tataKal(t), kode = opt.kode || Cetak.kode('KAL');
    const bulan = this.bulanKalender(perKey), ikon = (n, st) => '<svg viewBox="0 0 24 24"' + (st ? ' style="' + st + '"' : '') + '>' + (IC[n] || IC.cal) + '</svg>';
    const list = (keg || []).map((k, i) => Object.assign({}, k, { _i: i })).filter(k => k.Mulai).sort(by('Mulai'));
    list.forEach(k => { k._g = this.gayaKeg(k, t); });
    const gelap = (c) => this.campurWarna(c, 'hitam', .5), pastel = (c, x) => this.campurWarna(c, 'putih', x);
    let minRows = 0;
    const baris = bulan.map(([y, m]) => {
      const nHari = new Date(y, m + 1, 0).getDate(), awal = isoTgl(new Date(y, m, 1)), akhir = isoTgl(new Date(y, m, nHari));
      const seg = [];
      list.forEach(k => { const s0 = k.Mulai, e0 = k.Selesai || k.Mulai; if (e0 < awal || s0 > akhir) return; seg.push({ k, d0: s0 < awal ? 1 : tgl(s0).getDate(), d1: e0 > akhir ? nHari : tgl(e0).getDate(), dari: s0 < awal, lanjut: e0 > akhir }); });
      const lat = seg.filter(x => x.k._g.mode === 'latar'), bat = seg.filter(x => x.k._g.mode !== 'latar'), lajur = [];
      const tabrak = (a, l) => (lajur[l] || []).some(x => !(a.d1 < x.d0 || a.d0 > x.d1));
      bat.filter(x => x.k._g.lajur).forEach(x => { x.l = x.k._g.lajur - 1; (lajur[x.l] = lajur[x.l] || []).push(x); });
      bat.filter(x => !x.k._g.lajur).forEach(x => { let l = 0; while (tabrak(x, l)) l++; x.l = l; (lajur[l] = lajur[l] || []).push(x); });
      const nL = Math.max(1, lajur.length); minRows += nL * 2.05 + .5;
      const sel = Array.from({ length: 31 }, (_, i) => { const d = new Date(y, m, i + 1); return '<i class="' + (i >= nHari ? 'x' : tt.minggu && d.getDay() === 0 ? 'mg' : '') + '"></i>'; }).join('');
      const kiri = (d) => ((d - 1) / 31 * 100).toFixed(3) + '%', lebar = (a, b) => ((b - a + 1) / 31 * 100).toFixed(3) + '%';
      const latar = lat.map(sg => {
        const c = sg.k.Warna || '#16A34A', next = bat.filter(b => b.d1 >= sg.d0 && b.d0 <= sg.d1).map(b => Math.max(b.d0, sg.d0)).sort((a, b) => a - b)[0];
        const ruang = (next === undefined ? sg.d1 + 1 : next) - sg.d0, w = sg.d1 - sg.d0 + 1;
        const lbl = ruang >= 3 ? '<span class="lb" style="max-width:' + (ruang / w * 100).toFixed(2) + '%;color:' + gelap(c) + '">' + ikon(sg.k.Ikon) + '<span class="tx">' + esc(sg.k.Nama) + (ruang >= 12 && !sg.dari ? ': ' + esc(this.rentangKal(sg.k)) : sg.dari ? ' (lanjutan)' : '') + '</span></span>' : '';
        return '<div class="k2lt' + (sg.dari ? ' dari' : '') + (sg.lanjut ? ' lanjut' : '') + '" data-ki="' + sg.k._i + '" title="' + attr(sg.k.Nama + ' · ' + this.rentangKal(sg.k)) + '" style="left:' + kiri(sg.d0) + ';width:' + lebar(sg.d0, sg.d1) + ';background:' + this.rgbaWarna(c, .17) + ';border-color:' + this.rgbaWarna(c, .55) + '">' + lbl + '</div>';
      }).join('');
      const bars = bat.map(sg => {
        const c = sg.k.Warna || '#1E3A8A', w = sg.d1 - sg.d0 + 1, rg = sg.d0 === sg.d1 ? String(sg.d0) : sg.d0 + '–' + sg.d1;
        return '<div class="k2bar' + (sg.lanjut ? ' lanjut' : '') + (sg.dari ? ' dari' : '') + (w <= 2 ? ' sempit' : '') + '" data-ki="' + sg.k._i + '" title="' + attr(sg.k.Nama + ' · ' + this.rentangKal(sg.k)) + '" style="left:calc(' + kiri(sg.d0) + ' + 1px);width:calc(' + lebar(sg.d0, sg.d1) + ' - 2px);top:calc(' + (sg.l / nL * 100).toFixed(3) + '% + 2px);height:calc(' + (100 / nL).toFixed(3) + '% - 4px);background:' + pastel(c, .74) + ';border-color:' + this.campurWarna(c, 'hitam', .12) + ';color:' + gelap(c) + '">' +
          ikon(sg.k.Ikon, 'color:' + this.campurWarna(c, 'hitam', .2)) + (w >= 3 ? '<span class="tx">' + esc(sg.k.Nama) + '</span>' : '') + (w >= 9 ? '<span class="rg">' + rg + '</span>' : '') + '</div>';
      }).join('');
      return '<div class="k2rw" data-y="' + y + '" data-m="' + m + '" data-n="' + nHari + '" style="flex:' + nL + ' 1 0;min-height:' + (nL * 2.05 + .5).toFixed(2) + 'em"><div class="bl"><b>' + BULAN[m].toUpperCase() + '</b><small>' + y + '</small></div><div class="dd"><div class="sl">' + sel + '</div><div class="k2bars">' + latar + bars + '</div></div></div>';
    }).join('');
    const hd = '<div class="k2hd"><div class="bl">BULAN / TGL</div><div class="dd">' + Array.from({ length: 31 }, (_, i) => '<i>' + (i + 1) + '</i>').join('') + '</div></div>';
    const prodiL = Dom.prodi(), rangkaian = list.filter(k => k.Tampil !== 'TIDAK');
    const centang = '<svg viewBox="0 0 24 24" class="ck"><circle cx="12" cy="12" r="10" fill="#16A34A" stroke="none"/><path d="m7.5 12.4 3 3 6-6.4" stroke="#fff" stroke-width="2.6" fill="none"/></svg>';
    const toa = '<svg viewBox="0 0 24 24" class="toa"><path d="M3 10v4a1 1 0 0 0 1 1h2l5 4V5L6 9H4a1 1 0 0 0-1 1z" fill="#1D4ED8" stroke="#1D4ED8"/><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12" stroke="#F59E0B" stroke-width="2.2" fill="none"/></svg>';
    const panel = {
      rangkaian: () => '<div class="k2pn"><div class="k2ph">' + ikon('cal') + 'RANGKAIAN KEGIATAN</div><div class="k2pb k2rk-l">' + (rangkaian.map(k => { const c = k.Warna || '#1E3A8A';
        return '<div class="k2rk" data-ki="' + k._i + '" style="background:' + pastel(c, .85) + ';border-color:' + pastel(c, .55) + '"><span class="ik" style="color:' + this.campurWarna(c, 'hitam', .25) + '">' + ikon(k.Ikon) + '</span><div><b>' + esc(String(k.Nama).toUpperCase()) + '</b><span class="tg">' + esc(this.rentangKal(k)) + '</span>' +
          (k.SubKegiatan ? '<ul>' + String(k.SubKegiatan).split('\n').filter(Boolean).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') + '</div></div>'; }).join('') || '<span class="faint">Belum ada kegiatan.</span>') + '</div></div>',
      /* (v1.13) Info Semester = ringkasan semester (otomatis dari kegiatan, dapat diedit) — tidak lagi mengulang Rangkaian Kegiatan */
      timeline: () => { const inf = this.infoSemItems(perKey, keg, t);
        return '<div class="k2pn"><div class="k2ph">' + ikon('clock') + ce('judulInfo', t.judulInfo) + '</div><div class="k2pb"><div class="k2tl k2is">' + inf.map((x, i) => { const c = x.w || '#1E3A8A';
          return '<div class="k2ti"><span class="dt" style="background:' + this.campurWarna(c, 'hitam', .08) + '">' + ikon(x.ik || 'info', 'color:#fff') + '</span><div>' + ce('infoSem.' + x.i + '.l', x.l, 'b', '').replace('<b', '<b style="color:' + gelap(c) + '"') + ce('infoSem.' + x.i + '.v', x.v, 'span', 'tg') + '</div></div>'; }).join('') +
          (ed ? '<div class="k2ti faint"><span class="dt" style="background:#CBD5E1">' + ikon('plus', 'color:#fff') + '</span><div><b contenteditable="true" data-k="infoSem.' + (Array.isArray(t.infoSem) ? t.infoSem.length : inf.length) + '.l">+ Tambah poin…</b></div></div>' : '') +
          (!inf.length && !ed ? '<span class="faint">Belum ada kegiatan.</span>' : '') + '</div></div></div>'; },
      penting: () => '<div class="k2pn"><div class="k2ph">' + ikon('info') + 'INFORMASI PENTING</div><div class="k2pb k2pt"><div class="toaw">' + toa + '</div><ul class="k2ck">' + (t.penting || []).map((x, i) => '<li>' + centang + '<div>' + ce('penting.' + i, x) +
          (i === 0 && t.pentingProdi !== false ? '<ul class="pr">' + prodiL.map(q => '<li>' + esc((q.Jenjang || 'S1') + ' ' + q.Nama) + '</li>').join('') + '</ul>' : '') + '</div></li>').join('') +
        (ed ? '<li class="faint">' + centang + '<div><span contenteditable="true" data-k="penting.' + (t.penting || []).length + '">+ Tambah poin…</span></div></li>' : '') + '</ul></div></div>',
      catatan: () => '<div class="k2cat"><div class="k2ch">' + ikon('clipboard') + 'CATATAN</div><ul class="k2ck">' + (t.catatan || []).map((x, i) => '<li>' + centang + '<div>' + ce('catatan.' + i, x) + '</div></li>').join('') +
        (ed ? '<li class="faint">' + centang + '<div><span contenteditable="true" data-k="catatan.' + (t.catatan || []).length + '">+ Tambah poin…</span></div></li>' : '') + '</ul></div>',
      layanan: () => '<div class="k2pn"><div class="k2ph">' + ikon('info') + 'INFO LAYANAN</div><div class="k2pb">' + (t.info || []).slice(0, 2).map((b, i) => '<div class="k2ib">' + ce('info.' + i + '.judul', b.judul, 'b') + ce('info.' + i + '.teks', b.teks, 'p') +
          (b.linkTeks || ed ? '<span class="lnk">' + ce('info.' + i + '.linkTeks', b.linkTeks || (ed ? 'Teks tautan (opsional)' : '')) + '</span>' : '') + (b.tombol || ed ? ce('info.' + i + '.tombol', b.tombol || (ed ? 'Teks tombol (opsional)' : ''), 'span', 'tb') : '') + '</div>').join('') +
        '<div class="k2bi"><b>' + ikon('wallet') + ' INFORMASI BIAYA</b>' + ce('biaya', t.biaya, 'div') + '</div></div></div>'
    };
    const kolom = [];
    tt.panel.filter(q => q.on).forEach(q => { const h = panel[q.id](); if (q.tumpuk && kolom.length) kolom[kolom.length - 1].push(h); else kolom.push([h]); });
    const ket = tt.legenda ? '<div class="k2ket">' + [...new Map(list.map(k => [k.Warna + k.Nama, k])).values()].slice(0, 14).map(k => '<span><i style="background:' + attr(k.Warna) + '"></i>' + esc(k.Nama) + '</span>').join('') + '</div>' : '';
    const ilu = '<svg class="k2ilu" viewBox="0 0 64 64"><rect x="4" y="10" width="46" height="44" rx="7" fill="#fff" stroke="#CBD5E1" stroke-width="2"/><path d="M4 17a7 7 0 0 1 7-7h32a7 7 0 0 1 7 7v6H4z" fill="#E11D48"/><g fill="#CBD5E1"><rect x="10" y="29" width="6" height="5" rx="1"/><rect x="19" y="29" width="6" height="5" rx="1"/><rect x="28" y="29" width="6" height="5" rx="1"/><rect x="10" y="38" width="6" height="5" rx="1"/><rect x="19" y="38" width="6" height="5" rx="1"/><rect x="10" y="46" width="6" height="4" rx="1"/></g><g fill="#fff"><circle cx="14" cy="7" r="2.6"/><circle cx="25" cy="7" r="2.6"/><circle cx="36" cy="7" r="2.6"/></g><g stroke="#E11D48" stroke-width="2.4" stroke-linecap="round"><path d="M14 4v6M25 4v6M36 4v6"/></g><circle cx="46" cy="46" r="14" fill="#1D4ED8"/><circle cx="46" cy="46" r="11" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M46 38v8l5 3" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>';
    const html = '<div class="k2h"><div class="l"><div class="lg">' + Cetak.logo() + '</div><div class="nm"><b>' + esc(this.kampus().toUpperCase()) + '</b><div class="ps"><small>Program Studi :</small><div class="ch">' + prodiL.map(q => '<span>' + esc((q.Jenjang || 'S1') + ' ' + q.Nama) + '</span>').join('') + '</div></div></div></div>' +
      '<div class="r"><div class="tt"><h1>KALENDER AKADEMIK <span>T.A ' + esc(p.ta) + '</span></h1><div class="pill">' + ce('label', t.label) + '</div></div>' + ilu + '</div></div>' +
      '<div class="k2band"></div>' +
      '<div class="k2sec"><span>' + ikon('grid') + 'GAMBARAN KEGIATAN</span></div>' +
      '<div class="k2gk" style="height:' + tt.porsi + '%;min-height:' + (minRows + 2.4).toFixed(2) + 'em;font-size:' + (tt.fsKal / 100).toFixed(2) + 'em">' + hd + '<div class="k2rows">' + baris + '</div></div>' + ket +
      '<div class="k2pan" style="grid-template-columns:repeat(' + Math.max(1, kolom.length) + ',minmax(0,1fr));font-size:' + (tt.fsPanel / 100).toFixed(2) + 'em">' + kolom.map(c => '<div class="k2col">' + c.join('') + '</div>').join('') + '</div>' +
      '<div class="k2f"><div>' + (tt.qr ? this.vbox(kode, 'Kalender resmi ' + this.kampus()) : '') + '</div><div class="m"><span class="ar arab">' + ce('mottoArab', t.mottoArab) + '</span><b>' + ce('motto', t.motto) + '</b></div><div class="k">' + esc(this.kampus()) + '<br>' + esc(this.alamat()) + '</div></div>';
    return { judul: 'Kalender Akademik ' + p.smt + ' ' + p.ta, nama: 'Kalender Akademik ' + p.smt + ' ' + p.ta.replace('/', '-'), html, halaman: [Cetak.halaman(html, true, 'kl2', { fs: 13, min: 6 })],
      dok: { kode, jenis: 'KALENDER', judul: 'Kalender Akademik ' + p.smt + ' ' + p.ta, ringkasan: { semester: p.smt, jumlah: list.length + ' kegiatan' } } };
  },
  kalenderKlasik(perKey, keg, teks, opt) {
    opt = opt || {};
    const ed = opt.edit, ce = (k, v, tag, cls) => '<' + (tag || 'span') + (cls ? ' class="' + cls + '"' : '') + (ed ? ' contenteditable="true" data-k="' + k + '"' : '') + '>' + esc(v || '') + '</' + (tag || 'span') + '>';
    const p = Dom.perObj(perKey), t = Object.assign(this.teksKalenderBawaan(perKey), teks || {}), kode = opt.kode || Cetak.kode('KAL');
    const bulan = this.bulanKalender(perKey);
    const ikon = (n) => '<svg viewBox="0 0 24 24">' + (IC[n] || IC.cal) + '</svg>';
    const list = (keg || []).filter(k => k.Mulai).slice().sort(by('Mulai'));
    const rows = bulan.map(([y, m]) => {
      const nHari = new Date(y, m + 1, 0).getDate(), awal = isoTgl(new Date(y, m, 1)), akhir = isoTgl(new Date(y, m, nHari));
      const seg = [];
      list.forEach(k => { const s = k.Mulai, e = k.Selesai || k.Mulai; if (e < awal || s > akhir) return; seg.push({ k, d0: s < awal ? 1 : tgl(s).getDate(), d1: e > akhir ? nHari : tgl(e).getDate(), dari: s < awal, lanjut: e > akhir }); });
      const lajur = [];
      seg.forEach(sg => { let l = 0; while ((lajur[l] || []).some(x => !(sg.d1 < x.d0 || sg.d0 > x.d1))) l++; (lajur[l] = lajur[l] || []).push(sg); sg.l = l; });
      const tinggi = Math.max(1, lajur.length) * 2.3 + .4;
      const sel = Array.from({ length: 31 }, (_, i) => { const d = new Date(y, m, i + 1); return '<div class="dc' + (i >= nHari ? ' x' : d.getDay() === 0 ? ' lb' : '') + '"></div>'; }).join('');
      const bars = seg.map(sg => { const w = sg.d1 - sg.d0 + 1, rg = sg.d0 === sg.d1 ? String(sg.d0) : sg.d0 + '–' + sg.d1;
        return '<div class="bar' + (sg.lanjut ? ' lanjut' : '') + (sg.dari ? ' dari' : '') + '" title="' + attr(sg.k.Nama) + '" style="background:' + attr(sg.k.Warna || '#1E3A8A') + ';left:calc(' + ((sg.d0 - 1) / 31 * 100) + '% + 1px);width:calc(' + (w / 31 * 100) + '% - 2px);top:' + ((sg.l * 2.3 + .2) / 0.9).toFixed(2) + 'em">' + ikon(sg.k.Ikon) + (w >= 3 ? '<span>' + esc(sg.k.Nama) + '</span>' : '') + (w >= 7 ? '<span class="rg">' + rg + '</span>' : '') + '</div>'; }).join('');
      return '<div class="rw" style="min-height:' + tinggi + 'em"><div class="bl">' + BULAN[m].toUpperCase() + '</div><div class="jh">' + nHari + ' hr</div>' + sel + '<div class="bars">' + bars + '</div></div>';
    }).join('');
    const ket = [...new Map(list.map(k => [k.Warna + k.Nama, k])).values()].slice(0, 14);
    const rangkaian = list.filter(k => k.Tampil !== 'TIDAK');
    const rg = (k) => { const a = tgl(k.Mulai), b = tgl(k.Selesai || k.Mulai); if (!a) return ''; if (k.Mulai === (k.Selesai || k.Mulai)) return a.getDate() + ' ' + BULAN[a.getMonth()] + ' ' + a.getFullYear(); return a.getDate() + (a.getMonth() !== b.getMonth() ? ' ' + BULAN[a.getMonth()] : '') + ' – ' + b.getDate() + ' ' + BULAN[b.getMonth()] + ' ' + b.getFullYear(); };
    const prodi = Dom.prodi().map(x => '<span>' + esc((x.Jenjang || 'S1') + ' ' + x.Nama) + '</span>').join('');
    const info = (t.info || []).slice(0, 2).map((b, i) => '<div class="ib">' + ce('info.' + i + '.judul', b.judul, 'b') + ce('info.' + i + '.teks', b.teks, 'p') +
      (b.linkTeks || ed ? '<span class="lnk">' + ce('info.' + i + '.linkTeks', b.linkTeks || (ed ? 'Teks tautan (opsional)' : '')) + '</span>' + (b.link && !ed ? ' <span class="mono" style="font-size:.85em;color:#64748B">' + esc(b.link) + '</span>' : '') : '') +
      (b.tombol || ed ? ce('info.' + i + '.tombol', b.tombol || (ed ? 'Teks tombol (opsional)' : ''), 'span', 'tb') : '') + '</div>').join('');
    const html = '<div class="kh"><div class="l"><div class="lg">' + Cetak.logo() + '</div><div><b>' + esc(this.kampus().toUpperCase()) + '</b><small>' + esc(this.alamat()) + '</small></div></div>' +
      '<div class="c"><span class="tg">DOKUMEN RESMI AKADEMIK</span><h1>KALENDER AKADEMIK T.A ' + esc(p.ta) + '</h1><div class="smt">' + ce('label', t.label) + '</div></div>' +
      '<div class="r"><div class="ps"><small>PROGRAM STUDI</small><div class="bdg">' + prodi + '</div></div><svg class="ilu" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">' + IC.cal + '<path d="M7 14h2M11 14h2M15 14h2M7 18h2M11 18h2"/></svg></div></div>' +
      '<div class="sec">' + ikon('grid') + 'GAMBARAN KEGIATAN · ' + esc(p.smt.toUpperCase() + ' ' + p.ta) + '</div><div class="gk"><div class="hd"><div>BULAN / TGL</div><div></div>' + Array.from({ length: 31 }, (_, i) => '<div>' + (i + 1) + '</div>').join('') + '</div>' + rows + '</div>' +
      '<div class="ket"><b>KETERANGAN:</b>' + (ket.map(k => '<span><i style="background:' + attr(k.Warna) + '"></i>' + esc(k.Nama) + '</span>').join('') || '<span class="faint">Belum ada kegiatan</span>') + '</div>' +
      '<div class="tri"><div class="pn"><h4>' + ikon('listcheck') + 'RANGKAIAN KEGIATAN</h4>' + (rangkaian.map(k => '<div class="rk"><i style="background:' + attr(k.Warna) + '"></i><div><b>' + esc(k.Nama) + '</b><span class="tg">' + esc(rg(k)) + '</span>' +
        (k.SubKegiatan ? '<ul>' + String(k.SubKegiatan).split('\n').filter(Boolean).map(s => '<li>' + esc(s) + '</li>').join('') + '</ul>' : '') + '</div></div>').join('') || '<span class="faint">Belum ada kegiatan.</span>') + '</div>' +
      '<div class="pn"><h4>' + ikon('info') + 'INFO KEGIATAN</h4>' + info + '<h4 style="margin-top:.5em">' + ikon('wallet') + 'INFORMASI BIAYA</h4>' + ce('biaya', t.biaya, 'div', 'cp') + '</div>' +
      '<div class="pn"><h4>' + ikon('alertc') + 'CATATAN PENTING</h4><ul class="cpl">' + (t.catatan || []).map((c, i) => ce('catatan.' + i, c, 'li')).join('') + (ed ? '<li class="faint" contenteditable="true" data-k="catatan.' + (t.catatan || []).length + '">+ Tambah poin…</li>' : '') + '</ul></div></div>' +
      '<div class="kf"><div>' + (this.tataKal(t).qr ? this.vbox(kode, 'Kalender resmi ' + this.kampus()) : '') + '</div><div class="m"><span class="ar arab">' + ce('mottoArab', t.mottoArab) + '</span><b>' + ce('motto', t.motto) + '</b></div><div class="k">' + esc(this.kampus()) + '<br>' + esc(this.alamat()) + '</div></div>';
    return { judul: 'Kalender Akademik ' + p.smt + ' ' + p.ta, nama: 'Kalender Akademik ' + p.smt + ' ' + p.ta.replace('/', '-'), html, halaman: [Cetak.halaman(html, true, 'kl', { fs: 11, min: 6 })],
      dok: { kode, jenis: 'KALENDER', judul: 'Kalender Akademik ' + p.smt + ' ' + p.ta, ringkasan: { semester: p.smt, jumlah: list.length + ' kegiatan' } } };
  }
};

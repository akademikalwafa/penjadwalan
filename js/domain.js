/* =====================================================================
   PENJADWALAN AL WAFA — domain.js
   Aturan bisnis sisi tampilan (cermin aturan server): periode, semester
   mahasiswa, pola jam & slot, unit realisasi, rombel, ketersediaan dosen,
   deteksi bentrok, warna dosen. Semua dihitung dari data lokal (instan).
   ===================================================================== */
'use strict';
const URUT_HARI = { Senin: 1, Selasa: 2, Rabu: 3, Kamis: 4, Jumat: 5, Sabtu: 6, Ahad: 7, Minggu: 7 };
const PALET_DOSEN = ['#1E40AF', '#047857', '#B45309', '#7C3AED', '#BE123C', '#0E7490', '#4D7C0F', '#C2410C', '#4338CA', '#0F766E', '#A21CAF', '#9A3412', '#1D4ED8', '#15803D', '#B91C1C', '#6D28D9', '#0369A1', '#854D0E'];

const Dom = {
  _m: {},
  memo(k, fn) { if (!(k in this._m)) this._m[k] = fn(); return this._m[k]; },
  reset() { this._m = {}; },

  /* ---------- pengaturan & periode ---------- */
  set(k, d) { const r = DB.get('Pengaturan', 'Kunci', k); return r && r.Nilai !== '' ? r.Nilai : (d === undefined ? '' : d); },
  setJson(k, d) { try { const v = this.set(k, ''); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  perObj(key) { const p = String(key || '').split(' '); return { ta: p[0] || '', smt: p[1] || '', key: key }; },
  perLabel(key) { const p = this.perObj(key); return p.smt + ' ' + p.ta; },
  perTA(key) { const p = this.perObj(key); return (p.smt || '').toUpperCase() + ' ' + String(p.ta).replace('/', ' / '); },
  rentang(key) { const r = this.setJson('PERIODE_TANGGAL', {})[key]; return r || null; },
  semMhs(angkatan, perKey) { const p = this.perObj(perKey); return (parseInt(p.ta, 10) - Number(angkatan)) * 2 + (p.smt === 'Ganjil' ? 1 : 2); },
  tingkat(smt) { return ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][Math.max(0, Math.ceil(smt / 2) - 1)] || String(Math.ceil(smt / 2)); },
  urlVerif(kode) {
    const base = this.set('VERIF_URL') || (location.origin + location.pathname.replace(/[^/]*$/, '') + 'verifikasi.html');
    return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'k=' + encodeURIComponent(kode);
  },

  /* ---------- prodi, kelas, angkatan ---------- */
  prodiSemua() { return this.memo('prodiS', () => DB.rows('Prodi').slice().sort(by(p => num(p.Urutan, 99)))); },
  prodi() { return this.prodiSemua().filter(p => p.Aktif !== 'TIDAK'); },
  prodiNama(kode) { const p = DB.get('Prodi', 'Kode', kode); return p ? p.Nama : (kode || ''); },
  prodiWarna(kode) { const p = DB.get('Prodi', 'Kode', kode); return (p && p.Warna) || '#1E3A8A'; },
  kelasSemua() { return this.memo('kelasS', () => DB.rows('Kelas').slice().sort(by(k => num(k.Urutan, 99)))); },
  kelas() { return this.kelasSemua().filter(k => k.Aktif !== 'TIDAK'); },
  kelasObj(nama) { return DB.get('Kelas', 'Nama', nama) || {}; },
  kelasPola(nama) { return this.kelasObj(nama).Pola || ''; },
  kelasProdi(kode, termasukKhusus) { return this.kelas().filter(k => String(k.Prodi).split(',').map(x => x.trim()).includes(kode) && (termasukKhusus || k.Pola !== 'Tidak dijadwalkan')); },
  kelasTerjadwal() { return this.kelas().filter(k => k.Pola !== 'Tidak dijadwalkan'); },
  kelasKode(nama) { const k = this.kelasObj(nama); return k.Kode || String(nama || '').slice(0, 2).toUpperCase(); },
  kelasWarna(nama) { return this.kelasObj(nama).Warna || '#1E3A8A'; },
  angkatanSemua() { return DB.rows('Angkatan').slice().sort(by(a => -num(a.Tahun))); },
  angkatanAktif() { return this.angkatanSemua().filter(a => a.Status !== 'Diarsipkan').map(a => a.Tahun); },
  angkatanArsip() { return new Set(this.angkatanSemua().filter(a => a.Status === 'Diarsipkan').map(a => a.Tahun)); },
  /** (v1.7) Struktur prodi & kelas yang dibuka per angkatan (Pengaturan KELAS_ANGKATAN). null = semua dibuka. */
  strukturAng(th) { return this.memo('strk_' + th, () => { const l = (this.setJson('KELAS_ANGKATAN', {}) || {})[String(th)]; return Array.isArray(l) && l.length ? new Set(l) : null; }); },
  kelasDibuka(th, prodi, kelas) { const s = this.strukturAng(th); return !s || s.has(prodi + '|' + kelas); },
  kelasProdiAng(prodi, th, termasukKhusus) { return this.kelasProdi(prodi, termasukKhusus).filter(k => this.kelasDibuka(th, prodi, k.Nama)); },
  prodiAng(th) { const s = this.strukturAng(th); return s ? this.prodi().filter(p => [...s].some(x => x.split('|')[0] === p.Kode)) : this.prodi(); },
  mkDibuka(k) { return this.kelasDibuka(k.Angkatan, k.Prodi, k.Kelas); },

  /* ---------- pola jam & slot ---------- */
  hariReg() { return this.set('REGULER_HARI', 'Senin,Selasa,Rabu,Kamis,Jumat').split(',').map(x => x.trim()).filter(Boolean); },
  menit(hhmm) { const p = String(hhmm || '0.0').replace(':', '.').split('.'); return (+p[0]) * 60 + (+(p[1] || 0)); },
  /** (v1.9) Pola 'Smt7' = Semester 7 Reguler (Juni–Agustus): jam sesi & ketersediaan dosen mengikuti pola Reguler. */
  polaJam(pola) { return pola === 'Smt7' ? 'Reguler' : pola; },
  polaLabel(pola) { return pola === 'Smt7' ? 'Semester 7 Reguler' : pola; },
  smt7Cfg(perKey) { const c = (this.setJson('SMT7_KHUSUS', {}) || {})[perKey]; return c && Array.isArray(c.kelas) && c.kelas.length ? c : null; },
  slots(pola) {
    return this.memo('slots_' + pola, () => {
      const hariReg = this.hariReg(), src = this.polaJam(pola), js = DB.rows('JamSesi').filter(j => j.Pola === src), khusus = {}, out = [];
      js.forEach(j => { if (j.Hari !== 'Senin-Jumat' && j.Hari !== '*') khusus[j.Hari] = true; });
      js.forEach(j => {
        const hari = (j.Hari === 'Senin-Jumat' || j.Hari === '*') ? hariReg.filter(h => !khusus[h]) : [j.Hari];
        hari.forEach(h => out.push({ hari: h, sesi: +j.Sesi, key: h + '|' + j.Sesi, mulai: j.Mulai, selesai: j.Selesai, label: j.Label || '', m0: this.menit(j.Mulai), m1: this.menit(j.Selesai) }));
      });
      out.sort((a, b) => (URUT_HARI[a.hari] || 9) - (URUT_HARI[b.hari] || 9) || a.sesi - b.sesi);
      return out;
    });
  },
  slotMap(pola) { return this.memo('slotM_' + pola, () => { const m = {}; this.slots(pola).forEach(s => m[s.key] = s); return m; }); },
  hariPola(pola) { return [...new Set(this.slots(pola).map(s => s.hari))]; },
  sesiPola(pola) { return [...new Set(this.slots(pola).map(s => s.sesi))].sort((a, b) => a - b); },
  ujianSesi() { const d = [{ sesi: 1, mulai: '08.00', selesai: '09.30' }, { sesi: 2, mulai: '10.00', selesai: '11.30' }, { sesi: 3, mulai: '13.00', selesai: '14.30' }, { sesi: 4, mulai: '14.50', selesai: '16.20' }]; const v = this.setJson('UJIAN_SESI', d); return Array.isArray(v) && v.length ? v : d; },
  ujianSlots(pola) {
    if (pola === 'Hybrid') return this.slots('Hybrid');
    return this.memo('uslot', () => { const out = []; this.hariReg().forEach(h => this.ujianSesi().forEach(s => out.push({ hari: h, sesi: +s.sesi, key: h + '|' + s.sesi, mulai: s.mulai, selesai: s.selesai, m0: this.menit(s.mulai), m1: this.menit(s.selesai) }))); return out; });
  },
  jamSlot(pola, hari, sesi, ujian) { const s = ujian ? this.ujianSlot(pola, hari, sesi) : this.slots(pola).find(x => x.hari === hari && String(x.sesi) === String(sesi)); return s ? s.mulai + '–' + s.selesai : ''; },
  /* ---------- (v1.15) sifat ujian: '' = Tertulis (bawaan); TUGAS tidak dihitung bentrok ---------- */
  SIFAT_UJIAN: { '': 'Tertulis', TUGAS: 'Tugas', LISAN: 'Lisan', PRAKTIK: 'Praktik' },
  SIFAT_AR: { TUGAS: 'واجب', LISAN: 'شفهي', PRAKTIK: 'عملي' },
  WARNA_TUGAS: '#0D9488',
  sifatLabel(v) { return this.SIFAT_UJIAN[String(v || '').toUpperCase()] || this.SIFAT_UJIAN['']; },
  /* ---------- (v1.14) hari ujian tambahan: "Senin 2" = Senin pekan ke-2, "Sabtu" = hari di luar hari ujian biasa ---------- */
  HARI_MINGGU: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
  hariUj(h) { const m = /^(\S+)(?: (\d+))?$/.exec(String(h || '').trim()); return { base: m ? m[1] : String(h || ''), pekan: m && m[2] ? Math.max(1, +m[2]) : 1 }; },
  hariUrut(h) { const x = this.hariUj(h); return (x.pekan - 1) * 7 + (URUT_HARI[x.base] || 8); },
  /** Label hari ujian: "Senin" atau "Senin · Pekan 2" (pendek: "Senin (P2)"). */
  hariLabel(h, pendek) { const x = this.hariUj(h); return x.pekan > 1 ? x.base + (pendek ? ' (P' + x.pekan + ')' : ' · Pekan ' + x.pekan) : x.base; },
  /** Hari tambahan tersimpan (Pengaturan UJIAN_HARI) untuk periode·jenis·pola. */
  ujianHariSet(perKey, jenis, pola) { const l = (this.setJson('UJIAN_HARI', {}) || {})[perKey + '|' + jenis + '|' + pola]; return Array.isArray(l) ? l.map(String) : []; },
  /** Slot ujian satu hari (hari biasa atau tambahan) — jam mengikuti hari dasarnya. */
  slotHariUjian(pola, h) {
    const b = this.hariUj(h).base, src = pola === 'Hybrid' ? this.slots('Hybrid').filter(x => x.hari === b) : this.ujianSesi().map(x => ({ sesi: +x.sesi, mulai: x.mulai, selesai: x.selesai }));
    return src.map(x => ({ hari: h, sesi: +x.sesi, key: h + '|' + x.sesi, mulai: x.mulai, selesai: x.selesai, m0: this.menit(x.mulai), m1: this.menit(x.selesai), tambahan: true }));
  },
  /** Slot ujian + hari tambahan (daftar hari apa pun yang belum ada di slot biasa), urut hari/pekan. */
  ujianSlotsPlus(pola, hariLain) {
    const dasar = this.ujianSlots(pola), ada = new Set(dasar.map(x => x.hari));
    const extra = [...new Set((hariLain || []).map(String).filter(h => h && !ada.has(h)))].sort((a, b) => this.hariUrut(a) - this.hariUrut(b));
    if (!extra.length) return dasar;
    return dasar.concat(...extra.map(h => this.slotHariUjian(pola, h))).sort((a, b) => this.hariUrut(a.hari) - this.hariUrut(b.hari) || a.sesi - b.sesi);
  },
  ujianSlot(pola, hari, sesi) {
    const s = this.ujianSlots(pola).find(x => x.hari === hari && String(x.sesi) === String(sesi)); if (s) return s;
    return this.slotHariUjian(pola, hari).find(x => String(x.sesi) === String(sesi)) || null;
  },

  /* ---------- dosen ---------- */
  dosen() { return this.memo('dsn', () => DB.rows('Dosen').slice().sort(by(d => norm(d.Nama)))); },
  dosenNama(id) { const d = DB.get('Dosen', 'ID', id); return d ? d.Nama : ''; },
  sedia(d, pola) { pola = this.polaJam(pola); return this.memo('sedia_' + (d && d.ID) + '_' + pola, () => { try { return new Set(JSON.parse((d && d['Sedia' + pola]) || '[]')); } catch (e) { return new Set(); } }); },
  dosenPola(pola) { return this.dosen().filter(d => this.sedia(d, pola).size > 0); },
  warnaDosen(id) { if (!id) return '#94A3B8'; let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; const list = this.dosen(); const i = list.findIndex(d => d.ID === id); return PALET_DOSEN[(i >= 0 ? i : h) % PALET_DOSEN.length]; },

  /* ---------- unit realisasi (MK × rombel) ---------- */
  units(perKey) {
    return this.memo('units_' + perKey, () => {
      const out = [], s7 = this.smt7Cfg(perKey);
      (Lampau.rows(perKey) || DB.rows('Realisasi')).forEach(r => {
        if (r.TA + ' ' + r.Semester !== perKey) return;
        const k = DB.get('Kurikulum', 'ID', r.KurikulumID); if (!k) return;
        let pola = this.kelasPola(k.Kelas); if (!pola || pola === 'Tidak dijadwalkan') return;
        const sks = Math.max(1, num(k.SKS, 2)), smt = this.semMhs(k.Angkatan, perKey);
        if (pola === 'Reguler' && s7 && smt === 7 && s7.kelas.includes(k.Kelas)) pola = 'Smt7';
        out.push({ id: r.ID, r, kur: k, pola, prodi: k.Prodi, angkatan: k.Angkatan, kelas: k.Kelas, smt, rombel: k.Prodi + '|' + k.Angkatan + '|' + k.Kelas,
          sks, bagian: Math.max(1, Math.ceil(sks / 2)), aturan: r.AturanSKS === 'BEDA' ? 'BEDA' : 'BERTURUT', dosen: [r.Dosen1, r.Dosen2].filter(Boolean), tahfidz: k.Tahfidz === 'YA', gabung: r.Gabung || '' });
      });
      return out;
    });
  },
  unitMap(perKey) { return this.memo('umap_' + perKey, () => { const m = new Map(); this.units(perKey).forEach(u => m.set(u.id, u)); return m; }); },
  dosenTeks(u, sep) { return (u.dosen || []).map(id => this.dosenNama(id)).filter(Boolean).join(sep || ' dan '); },
  rombelLabel(prodi, angkatan, kelas, perKey, panjang) { const smt = this.semMhs(angkatan, perKey); return panjang ? this.prodiNama(prodi) + ' · Semester ' + smt + ' · ' + kelas : prodi + ' · Smt ' + smt + ' · ' + kelas; },
  rombelUrut(a, b) {
    const pa = DB.get('Prodi', 'Kode', a.prodi) || {}, pb = DB.get('Prodi', 'Kode', b.prodi) || {};
    return num(pa.Urutan, 99) - num(pb.Urutan, 99) || num(b.angkatan) - num(a.angkatan) || num(Dom.kelasObj(a.kelas).Urutan, 99) - num(Dom.kelasObj(b.kelas).Urutan, 99);
  },
  rombelJadwal(perKey, pola) {
    const m = new Map();
    this.units(perKey).forEach(u => { if (pola && u.pola !== pola) return; if (!m.has(u.rombel)) m.set(u.rombel, { key: u.rombel, prodi: u.prodi, angkatan: u.angkatan, kelas: u.kelas, smt: u.smt, pola: u.pola }); });
    return [...m.values()].sort(this.rombelUrut);
  },

  /* ---------- jadwal tersimpan ---------- */
  jadwal(perKey, pola) { return DB.rows('Jadwal').filter(j => j.TA + ' ' + j.Semester === perKey && (!pola || j.Pola === pola)); },
  jadwalGrid(perKey) { return this.memo('jg_' + perKey, () => { const m = new Map(); this.jadwal(perKey).forEach(j => { if (j.Posisi !== 'GRID') return; if (!m.has(j.RealisasiID)) m.set(j.RealisasiID, []); m.get(j.RealisasiID).push(j); }); m.forEach(l => l.sort((a, b) => (URUT_HARI[a.Hari] || 9) - (URUT_HARI[b.Hari] || 9) || a.Sesi - b.Sesi)); return m; }); },
  hariJam(uid, perKey, pola) {
    const l = this.jadwalGrid(perKey).get(uid) || [];
    if (!l.length) return '';
    return l.map(j => j.Hari + ', ' + this.jamSlot(pola || j.Pola, j.Hari, j.Sesi)).join('; ');
  },
  adaJadwal(perKey) { return this.jadwal(perKey).some(j => j.Posisi === 'GRID'); },
  dosenBerjadwal(perKey) {
    return this.memo('dbj_' + perKey, () => {
      const g = this.jadwalGrid(perKey), um = this.unitMap(perKey), set = new Map();
      g.forEach((l, id) => { const u = um.get(id); if (!u) return; u.dosen.forEach(ds => { if (!set.has(ds)) set.set(ds, []); set.get(ds).push(u); }); });
      return set;
    });
  },
  /** Beban dosen dari realisasi (MK diampu) untuk satu periode. */
  bebanDosen(perKey) {
    return this.memo('beban_' + perKey, () => {
      const m = new Map();
      this.units(perKey).forEach(u => u.dosen.forEach(ds => { if (!m.has(ds)) m.set(ds, []); m.get(ds).push(u); }));
      return m;
    });
  },
  stDosen(perKey) { return this.memo('st_' + perKey, () => { const m = new Map(); DB.rows('SuratTugas').forEach(s => { if (s.TA + ' ' + s.Semester === perKey) m.set(s.DosenID, s); }); return m; }); },

  /* ---------- mahasiswa ---------- */
  mhs() { return DB.rows('Mahasiswa'); },
  mhsAktif() { return this.memo('mhsA', () => this.mhs().filter(m => m.Status === 'Aktif')); },
  mhsRombel(prodi, angkatan, kelas, jk) {
    return this.mhsAktif().filter(m => m.Cocok === 'YA' && m.Prodi === prodi && m.Angkatan === String(angkatan) && m.Kelas === kelas && (!jk || m.JK === jk))
      .sort((a, b) => norm(a.Nama).localeCompare(norm(b.Nama)));
  },
  /** Rombel dari data mahasiswa aktif (bukan Khusus) — untuk Daftar Hadir & Penerima Kitab. */
  rombelMhs(perKey) {
    return this.memo('rmhs_' + perKey, () => {
      const m = new Map();
      this.mhsAktif().forEach(x => {
        if (x.Cocok !== 'YA' || this.kelasPola(x.Kelas) === 'Tidak dijadwalkan') return;
        const k = x.Prodi + '|' + x.Angkatan + '|' + x.Kelas;
        if (!m.has(k)) m.set(k, { key: k, prodi: x.Prodi, angkatan: x.Angkatan, kelas: x.Kelas, smt: this.semMhs(x.Angkatan, perKey), pola: this.kelasPola(x.Kelas), L: 0, P: 0, n: 0 });
        const r = m.get(k); r.n++; if (x.JK === 'L') r.L++; else if (x.JK === 'P') r.P++;
      });
      return [...m.values()].sort(this.rombelUrut);
    });
  },

  /* ---------- (v1.9) batasan jadwal per prodi/kelas ---------- */
  batas() { return this.memo('batas', () => { const l = this.setJson('BATAS_JADWAL', []); return Array.isArray(l) ? l : []; }); },
  batasCocok(prodi, kelas, pola) { const pj = this.polaJam(pola); return this.batas().filter(a => a && a.aktif !== false && Array.isArray(a.slot) && a.slot.length && (!a.pola || a.pola === pj) && (!(a.prodi || []).length || a.prodi.includes(prodi)) && (!(a.kelas || []).length || a.kelas.includes(kelas))); },
  /** Alasan slot dilarang untuk prodi·kelas ('' = boleh). */
  batasAlasan(prodi, kelas, pola, hari, sesi) {
    for (const a of this.batasCocok(prodi, kelas, pola)) {
      const kena = a.slot.includes('*|' + sesi) || a.slot.includes(hari + '|' + sesi);
      if (a.jenis === 'hanya' && !kena) return a.ket || 'Hanya boleh di ' + this.batasTeksSlot(a.slot);
      if (a.jenis === 'larang' && kena) return a.ket || 'Dilarang di ' + this.batasTeksSlot(a.slot);
    }
    return '';
  },
  batasTeksSlot(slot) { const sm = slot.filter(x => x.startsWith('*|')).map(x => x.split('|')[1]), kh = slot.filter(x => !x.startsWith('*|')).map(x => x.replace('|', ' sesi '));
    return [sm.length ? 'sesi ' + sm.sort((a, b) => a - b).join(', ') : '', kh.join(', ')].filter(Boolean).join(' · '); },

  /* ---------- bentrok (dipakai Generate Jadwal & Ujian) ---------- */
  /** entri: [{uid, hari, sesi}] → Map uid#hari|sesi → [masalah] */
  periksa(entri, perKey, polaSaatIni, ujian) {
    const um = this.unitMap(perKey), masalah = new Map(), sibuk = new Map(), tambah = (k, m) => { if (!masalah.has(k)) masalah.set(k, []); if (!masalah.get(k).includes(m)) masalah.get(k).push(m); };
    entri.forEach(e => {
      const u = um.get(e.uid); if (!u) return;
      if (ujian && e.sifat === 'TUGAS') return;   /* (v1.15) ujian berupa tugas tidak menempati penguji pada slot itu */
      const s = ujian ? this.ujianSlot(e.pola || u.pola, e.hari, e.sesi) : this.slots(e.pola || u.pola).find(x => x.hari === e.hari && String(x.sesi) === String(e.sesi)); if (!s) return;
      const isi = (ds, peran) => { const k = ds + '|' + s.hari; if (!sibuk.has(k)) sibuk.set(k, []); sibuk.get(k).push({ e, u, s, ds, peran }); };
      (ujian ? this.pengujiHadir(e, u) : u.dosen).forEach(ds => isi(ds));
      /* (v1.16) pengawas dari daftar dosen ikut menempati slot (dicek terhadap ujian yang ia uji sendiri) */
      if (ujian && e.pengawas && !u.dosen.includes(e.pengawas) && DB.get('Dosen', 'ID', e.pengawas)) isi(e.pengawas, 'awas');
      if (!ujian && (e.pola || u.pola) === polaSaatIni) { const ba = this.batasAlasan(u.prodi, u.kelas, u.pola, s.hari, s.sesi); if (ba) tambah(e.uid + '#' + e.hari + '|' + e.sesi, 'Di luar batasan jadwal: ' + ba); }
      if (!ujian && (e.pola || u.pola) === polaSaatIni && u.dosen.length) {
        const d = DB.get('Dosen', 'ID', u.dosen[0]);
        u.dosen.forEach(ds => { const dd = DB.get('Dosen', 'ID', ds); if (dd && !this.sedia(dd, u.pola).has(s.key)) tambah(e.uid + '#' + e.hari + '|' + e.sesi, this.namaPendek(dd.Nama) + ' tidak menandai tersedia di slot ini'); });
        if (!d) tambah(e.uid + '#' + e.hari + '|' + e.sesi, 'Dosen tidak ditemukan');
      }
    });
    let bentrok = 0;
    const ruang = ujian ? this.ruangPeta(entri, perKey) : null;   /* (v1.17) satu ruang = satu gabung ujian / aturan ruang bersama */
    sibuk.forEach(list => {
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (!(a.s.m0 < b.s.m1 && b.s.m0 < a.s.m1)) continue;
        if (a.u.id === b.u.id) continue;
        if (((a.e.pola || a.u.pola) === 'Smt7') !== ((b.e.pola || b.u.pola) === 'Smt7')) continue;   /* (v1.9) Semester 7 (Juni–Agustus) terpisah penuh */
        if (a.u.gabung && a.u.gabung === b.u.gabung) continue;
        if (a.e.gabung && a.e.gabung === b.e.gabung) continue;   /* (v1.12) gabung khusus ujian */
        if (ruang && ruang.has(a.e.uid) && ruang.get(a.e.uid) === ruang.get(b.e.uid)) continue;   /* (v1.17) satu ruang, satu pengawas */
        if (a.u.tahfidz && b.u.tahfidz) continue;
        if (a.peran === 'awas' && b.peran === 'awas') continue;   /* (v1.16) pengawas ganda dicek terpisah di Generate Ujian */
        bentrok++;
        const nm = this.namaPendek(this.dosenNama(ujian ? a.ds : a.u.dosen.find(x => b.u.dosen.includes(x))));
        tambah(a.e.uid + '#' + a.e.hari + '|' + a.e.sesi, 'Bentrok: ' + nm + (b.peran === 'awas' ? ' juga mengawasi ' : ' juga mengajar ') + b.u.kur.NamaMK + ' (' + b.u.kelas + ')');
        tambah(b.e.uid + '#' + b.e.hari + '|' + b.e.sesi, 'Bentrok: ' + nm + (a.peran === 'awas' ? ' juga mengawasi ' : ' juga mengajar ') + a.u.kur.NamaMK + ' (' + a.u.kelas + ')');
      }
    });
    return { masalah, bentrok };
  },
  /* ---------- (v1.17) ruang ujian bersama: satu ruang, satu pengawas, MK & penguji boleh beda ---------- */
  ujianRuang() { return this.memo('ujRuang', () => { const l = this.setJson('UJIAN_RUANG', []); return Array.isArray(l) ? l.filter(r => r && Array.isArray(r.kelas) && r.kelas.length) : []; }); },
  /** Kelas (unit) & hari ujian cocok dengan aturan ruang bersama? smt/hari kosong = semua; "Senin 2" = hari Senin. */
  ruangCocok(r, u, hari) {
    if (!r || r.aktif === false || !u || !r.kelas.includes(u.kelas)) return false;
    if (Array.isArray(r.smt) && r.smt.length && !r.smt.map(Number).includes(+u.smt)) return false;
    const b = this.hariUj(hari).base;
    return !(Array.isArray(r.hari) && r.hari.length) || r.hari.includes(b === 'Minggu' ? 'Ahad' : b);
  },
  ruangTeks(r) {
    return (r.kelas || []).join(' + ') + (r.smt && r.smt.length ? ' · smt ' + r.smt.join(', ') : '') + ' · ' + (r.hari && r.hari.length ? (r.hari.length === 5 && !r.hari.includes('Sabtu') && !r.hari.includes('Ahad') ? 'Senin–Jumat' : r.hari.join(', ')) : 'semua hari');
  },
  /** Peta uid → id ruang. Kartu di pola·hari·sesi yang sama menjadi satu ruang bila satu gabung ujian atau satu aturan
   *  ruang bersama (disatukan berantai). Ujian Tugas tidak menempati ruang. Kartu sendirian → uid-nya sendiri. */
  ruangPeta(entri, perKey) {
    const um = this.unitMap(perKey), ind = new Map(), aturan = this.ujianRuang();
    const cari = (k) => { let p = k; while (ind.get(p) !== p) p = ind.get(p); ind.set(k, p); return p; };
    const satukan = (a, b) => { const ra = cari(a), rb = cari(b); if (ra !== rb) ind.set(rb, ra); };
    const ok = entri.filter(e => um.has(e.uid) && String(e.sifat || '').toUpperCase() !== 'TUGAS');
    ok.forEach(e => ind.set(e.uid, e.uid));
    const pertama = new Map(), masuk = (k, uid) => { if (pertama.has(k)) satukan(pertama.get(k), uid); else pertama.set(k, uid); };
    ok.forEach(e => {
      const u = um.get(e.uid), sl = (e.pola || u.pola) + '|' + e.hari + '|' + e.sesi;
      if (e.gabung) masuk('G|' + e.gabung + '|' + sl, e.uid);
      aturan.forEach((r, i) => { if (this.ruangCocok(r, u, e.hari)) masuk('R|' + i + '|' + sl, e.uid); });
    });
    const out = new Map(); ok.forEach(e => out.set(e.uid, cari(e.uid)));
    return out;
  },
  /** (v1.16) Penguji yang hadir di ruang ujian: tanpa pengawas → semua pengampu; pengawas = salah satu pengampu → dia saja;
   *  pengawas orang lain → tidak ada (penguji diwakili pengawas, tidak dihitung bentrok). Ujian Tugas → tidak ada. */
  pengujiHadir(e, u) {
    if (String(e.sifat || '').toUpperCase() === 'TUGAS') return [];
    if (!e.pengawas) return u.dosen;
    return u.dosen.filter(d => d === e.pengawas);
  },
  /** (v1.16) true bila semua penguji MK ini diwakili pengawas lain. */
  diwakili(e, u) { return !!(e.pengawas && u && u.dosen.length && !u.dosen.includes(e.pengawas)); },
  namaPendek(n) { return String(n || '').replace(/,.*$/, '').trim(); },
  /** (v1.12) Pengawas ujian: ID dosen → nama, selain itu teks yang ditulis manual. */
  pengawasNama(v) { return v ? (this.dosenNama(v) || String(v)) : ''; },
  adaArab(s) { return /[؀-ۿ]/.test(String(s || '')); }
};
/* (v1.6) Realisasi semester lampau — boot hanya memuat periode berjalan & disusun, periode lain dimuat saat dibutuhkan
   (menu Semester Lampau & Pelaporan PDDIKTI periode lampau). Tidak disimpan di penyimpanan lokal. */
const Lampau = {
  data: {}, _muat: {},
  aktif(per) { const p = App.periode; return per === p.berjalan.key || per === p.disusun.key; },
  rows(per) { if (!per || this.aktif(per)) return null; const d = this.data[per]; return d ? d.rows : null; },
  ada(per) { return this.aktif(per) || !!this.data[per]; },
  set(x) {
    if (!x || !x.periode || !x.Realisasi) return;
    const t = x.Realisasi, rows = (t.r || []).map(r => { const o = {}; t.h.forEach((h, i) => { o[h] = r[i] === undefined ? '' : String(r[i]); }); return o; });
    this.data[x.periode] = { rows, jadwal: !!x.jadwal, at: Date.now() }; Dom.reset();
  },
  ambil(per, paksa) {
    if (!per || this.aktif(per)) return Promise.resolve(null);
    if (this.data[per] && !paksa) return Promise.resolve(this.data[per]);
    if (!this._muat[per]) this._muat[per] = api('riwayat.data', { periode: per }, { silent: true }).then(r => { delete this._muat[per]; if (r && r.success) this.set(r.data); return this.data[per] || null; }).catch(() => { delete this._muat[per]; return null; });
    return this._muat[per];
  }
};
const _onDataAsli = App.onData;
App.onData = function (ch) { Dom.reset(); return _onDataAsli.call(App, ch); };

/* (v1.9) Mahasiswa lulus / angkatan diarsipkan — dimuat sekali bila diminta (Cetak Daftar Hadir), tidak disimpan lokal. */
const MhsArsip = {
  data: null, _p: null,
  ambil(paksa) {
    if (this.data && !paksa) return Promise.resolve(this.data);
    if (this._p) return this._p;
    this._p = api('mahasiswa.arsip', {}, { silent: true }).then(r => { this._p = null; if (r && r.success) this.data = r.data.r.map(x => Object.fromEntries(r.data.h.map((h, i) => [h, x[i]]))); else if (r) toast(r.message, 'err'); return this.data; }).catch(() => { this._p = null; return null; });
    return this._p;
  },
  mhsRombel(prodi, angkatan, kelas, jk) { return (this.data || []).filter(m => m.Prodi === prodi && m.Angkatan === String(angkatan) && m.Kelas === kelas && (!jk || m.JK === jk)); },
  rombel(perKey) {
    const m = new Map();
    (this.data || []).forEach(x => { const k = x.Prodi + '|' + x.Angkatan + '|' + x.Kelas; if (!m.has(k)) m.set(k, { key: k, prodi: x.Prodi, angkatan: x.Angkatan, kelas: x.Kelas, smt: Dom.semMhs(x.Angkatan, perKey), pola: Dom.kelasPola(x.Kelas), L: 0, P: 0, n: 0, arsip: true }); const r = m.get(k); r.n++; if (x.JK === 'L') r.L++; else if (x.JK === 'P') r.P++; });
    return [...m.values()];
  }
};

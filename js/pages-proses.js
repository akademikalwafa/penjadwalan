/* =====================================================================
   PENJADWALAN AL WAFA — pages-proses.js
   Realisasi Kurikulum, Generate Jadwal (Reguler/Hybrid, drag & drop,
   klik kanan, tekan lama di layar sentuh), Generate Ujian.
   ===================================================================== */
'use strict';
/* =====================================================================
   (v1.5) GABUNG MK — beberapa MK (boleh beda nama) yang diampu dosen sama
   diajar dalam satu waktu. Memakai kolom Gabung yang sama dengan gabung kelas.
   ===================================================================== */
const GabungMK = {
  /** Apakah grup berisi MK berbeda (bukan sekadar gabung kelas MK yang sama). */
  campur(anggota) { return new Set(anggota.map(x => String(x.kur.KodeMK).toUpperCase())).size > 1; },
  /** Label anggota grup untuk teks kecil. */
  label(x, u) { return x.prodi + '-' + x.smt + ' ' + x.kelas + (String(x.kur.KodeMK).toUpperCase() !== String(u.kur.KodeMK).toUpperCase() ? ' · ' + x.kur.NamaMK : ''); },
  /** Dialog pilih MK. kand: unit kandidat; gab(x): kunci grup x saat ini; g0: grup u. Hasil: [id] (kosong = lepas semua) atau null (batal). */
  dialog(u, kand, gab, g0) {
    const per = App.periode.disusun.key, sama = kand.filter(x => x.rombel === u.rombel), lain = kand.filter(x => x.rombel !== u.rombel);
    const kartu = (x) => { const gx = gab(x), ikut = gx && gx !== g0 ? Dom.units(per).filter(y => gab(y) === gx && y.id !== x.id && y.id !== u.id) : [];
      return '<label class="chk card card-b gmk-c" style="padding:10px 12px"><input type="checkbox" value="' + attr(x.id) + '" ' + (g0 && gx === g0 ? 'checked' : '') + '><div style="flex:1;min-width:0"><b>' + esc(x.kur.NamaMK) + '</b> <span class="badge sq mono">' + esc(x.kur.KodeMK) + '</span> <span class="badge sq">' + x.sks + ' SKS</span>' +
        '<div class="t-sub">' + esc(Dom.rombelLabel(x.prodi, x.angkatan, x.kelas, per, true)) + (ikut.length ? ' · <span style="color:var(--accent-h)">ikut grupnya: ' + esc(ikut.map(y => GabungMK.label(y, x)).join(', ')) + '</span>' : '') + '</div></div></label>'; };
    const sksBeda = kand.some(x => x.sks !== u.sks);
    return new Promise(res => { let hasil = null;
      Modal.buka({ title: 'Gabung MK dalam satu waktu', sub: esc(u.kur.NamaMK) + ' · ' + esc(Dom.rombelLabel(u.prodi, u.angkatan, u.kelas, per)), icon: 'merge', size: 'lg',
        body: '<div class="alert info" style="margin-bottom:10px">' + ic('merge') + '<div>Pilih mata kuliah lain yang diampu <b>' + esc(Dom.dosenTeks(u) || '—') + '</b> di pola ' + esc(u.pola) + '. MK yang digabung ditempatkan pada <b>jam yang sama</b> (mis. 08.00–09.20), tidak dihitung bentrok, dan tetap tercetak sebagai mata kuliah masing-masing.' + (sksBeda ? ' Bila SKS berbeda, pertemuan tambahan MK ber-SKS lebih besar dijadwalkan tersendiri.' : '') + '</div></div>' +
          (sama.length ? '<div class="lbl">Kelas yang sama</div><div class="stack" style="gap:8px;margin-bottom:10px">' + sama.map(kartu).join('') + '</div>' : '') +
          (lain.length ? '<div class="lbl">Kelas lain (dosen sama)</div><div class="stack" style="gap:8px">' + lain.map(kartu).join('') + '</div>' : '') +
          (g0 ? '<div class="help" style="margin-top:8px">Hapus centang semua lalu Simpan untuk melepas gabung.</div>' : ''),
        foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('merge') + 'Simpan Gabung</button>',
        acts: { ok: (b, e, m) => { const pilih = $$('input[type=checkbox]:checked', m.el).map(i => i.value); if (!pilih.length && !g0) return toast('Pilih minimal satu mata kuliah.', 'warn'); hasil = pilih; m.close(); } }, onClose: () => res(hasil) });
    });
  },
  /** Susun perubahan Gabung dari pilihan dialog. nilai(x) → {Gabung, Dosen1, Dosen2}. Hasil: [{ID, Gabung, Dosen1?, Dosen2?}] */
  perubahan(u, pilih, nilai) {
    const per = App.periode.disusun.key, units = Dom.units(per), v = nilai(u), g0 = v.Gabung || '';
    const lama = g0 ? units.filter(x => x.id !== u.id && nilai(x).Gabung === g0).map(x => x.id) : [];
    const set = new Set(pilih);
    pilih.forEach(id => { const x = units.find(y => y.id === id); const gx = x && nilai(x).Gabung; if (gx && gx !== g0) units.forEach(y => { if (y.id !== u.id && nilai(y).Gabung === gx) set.add(y.id); }); });
    const out = [];
    if (!set.size) { [u.id].concat(lama).forEach(id => out.push({ ID: id, Gabung: '' })); return out; }
    const g = g0 || [...set].map(id => nilai(units.find(y => y.id === id) || u).Gabung).find(Boolean) || 'G' + u.id;
    out.push({ ID: u.id, Gabung: g });
    set.forEach(id => out.push({ ID: id, Gabung: g, Dosen1: v.Dosen1 || '', Dosen2: v.Dosen2 || '' }));
    lama.filter(id => !set.has(id)).forEach(id => out.push({ ID: id, Gabung: '' }));
    return out;
  }
};

/* =====================================================================
   (v1.7) REKOMENDASI DOSEN — dosen yang pernah mengampu MK yang sama
   (riwayat semua semester dari server + penetapan semester ini di layar)
   ===================================================================== */
const Rekom = {
  data: null, at: 0, _p: null,
  urut(k) { const q = String(k || '').split(' '); return (parseInt(q[0], 10) || 0) * 2 + (q[1] === 'Genap' ? 1 : 0); },
  ambil(paksa) {
    if (this.data && !paksa && Date.now() - this.at < 600000) return Promise.resolve(this.data);
    if (this._p) return this._p;
    this._p = api('realisasi.rekomendasi', {}, { silent: true }).then(r => {
      this._p = null;
      if (r && r.success) { this.data = (r.data.r || []).map(x => ({ prodi: x[0], kode: x[1], nama: x[2], dosen: x[3], n: num(x[4], 1), per: x[5], kelas: x[6] ? x[6].split(',') : [], d2: num(x[7], 0) })); this.at = Date.now(); }
      return this.data;
    }).catch(() => { this._p = null; return null; });
    return this._p;
  },
  /** t: {id?, prodi, kode, nama}; units+val: penetapan semester ini (termasuk yang belum disimpan). Hasil urut skor. */
  untuk(t, units, val) {
    const kode = String(t.kode || '').toUpperCase(), nm = norm(t.nama), m = new Map();
    const bobot = (prodi, k, n) => prodi === t.prodi && k === kode ? 3 : k && k === kode ? 2 : n && n === nm ? 1 : 0;
    const tambah = (id, w, isi) => { if (!id || !DB.get('Dosen', 'ID', id)) return; const x = m.get(id) || { id, skor: 0, n: 0, per: '', kelas: new Set(), ini: new Set(), d2: 0, prodiSama: false }; x.skor += w; isi(x); m.set(id, x); };
    (this.data || []).forEach(r => { const w = bobot(r.prodi, r.kode, r.nama); if (!w) return;
      tambah(r.dosen, w * r.n, x => { x.n += r.n; if (this.urut(r.per) > this.urut(x.per)) x.per = r.per; r.kelas.forEach(k => x.kelas.add(k)); x.d2 += r.d2; if (r.prodi === t.prodi) x.prodiSama = true; }); });
    (units || []).forEach(u => { if (u.id === t.id) return; const w = bobot(u.prodi, String(u.kur.KodeMK || '').toUpperCase(), norm(u.kur.NamaMK)); if (!w) return; const v = val ? val(u) : { Dosen1: u.r.Dosen1, Dosen2: u.r.Dosen2 };
      [v.Dosen1, v.Dosen2].forEach((id, i) => tambah(id, w * 1.5, x => { x.ini.add(u.prodi + ' ' + u.kelas); if (i === 1) x.d2++; if (u.prodi === t.prodi) x.prodiSama = true; })); });
    return [...m.values()].sort((a, b) => b.skor - a.skor || this.urut(b.per) - this.urut(a.per));
  },
  label(x) { return [x.n ? x.n + '× diampu' : '', x.per ? 'terakhir ' + Dom.perLabel(x.per) : '', x.ini.size ? 'semester ini: ' + [...x.ini].join(', ') : ''].filter(Boolean).join(' · '); }
};

/* =====================================================================
   REALISASI KURIKULUM
   ===================================================================== */
defPage('realisasi', {
  deps: ['Realisasi', 'Kurikulum', 'Dosen', 'Jadwal', 'Kelas', 'Prodi'], refreshTabel: ['Realisasi', 'Kurikulum', 'Dosen'],
  st: { prodi: '', angkatan: '', kelas: '', status: '', q: '', hal: 1, per: 20, ubah: {} },
  onParams(p, a) { if (a) { Object.assign(this.st, { prodi: '', kelas: '', angkatan: a.angkatan || '', status: a.status || '', q: a.q || '', hal: 1 }); if (a.periodeDari && a.periodeDari !== App.periode.disusun.key) setTimeout(() => toast('Realisasi Kurikulum menampilkan semester yang sedang disusun (' + Dom.perLabel(App.periode.disusun.key) + ').', 'info'), 300); } },
  isDirty() { return Object.keys(this.st.ubah).length > 0; },
  dirtyInfo() { return { judul: Object.keys(this.st.ubah).length + ' penetapan pengampu belum disimpan', sub: 'Perubahan akan memengaruhi validitas jadwal otomatis.' }; },
  buang() { this.st.ubah = {}; this.render(); },
  nilai(u) { const x = this.st.ubah[u.id] || {}; return { Dosen1: 'Dosen1' in x ? x.Dosen1 : u.r.Dosen1, Dosen2: 'Dosen2' in x ? x.Dosen2 : u.r.Dosen2, AturanSKS: 'AturanSKS' in x ? x.AturanSKS : u.r.AturanSKS, Gabung: 'Gabung' in x ? x.Gabung : u.r.Gabung }; },
  ubah(id, patch) {
    const u = Dom.unitMap(App.periode.disusun.key).get(id); if (!u) return;
    const asli = { Dosen1: u.r.Dosen1, Dosen2: u.r.Dosen2, AturanSKS: u.r.AturanSKS, Gabung: u.r.Gabung };
    const x = Object.assign({}, this.st.ubah[id] || {}, patch);
    Object.keys(x).forEach(k => { if (String(x[k] || '') === String(asli[k] || '')) delete x[k]; });
    if (Object.keys(x).length) this.st.ubah[id] = x; else delete this.st.ubah[id];
  },
  kandidatGabung(u) {
    const um = Dom.units(App.periode.disusun.key), nm = norm(u.kur.NamaMK);
    return um.filter(x => x.id !== u.id && x.pola === u.pola && x.rombel !== u.rombel && x.sks >= 2 && (x.kur.KodeMK === u.kur.KodeMK || norm(x.kur.NamaMK) === nm));
  },
  /** (v1.5) Kandidat gabung MK: MK lain (pola sama) yang dosen pengampunya sama persis. val(x) → {Dosen1, Dosen2}. */
  kandidatDosen(u, val) {
    val = val || (x => ({ Dosen1: x.r.Dosen1 || '', Dosen2: x.r.Dosen2 || '' }));
    const v = val(u); if (!v.Dosen1) return [];
    return Dom.units(App.periode.disusun.key).filter(x => x.id !== u.id && x.pola === u.pola && val(x).Dosen1 === v.Dosen1 && String(val(x).Dosen2 || '') === String(v.Dosen2 || ''))
      .sort((a, b) => (a.rombel === u.rombel ? 0 : 1) - (b.rombel === u.rombel ? 0 : 1) || Dom.rombelUrut(a, b) || String(a.kur.NamaMK).localeCompare(b.kur.NamaMK));
  },
  /** (v1.11) Unduh Excel bergaya: satu sheet per kelas (Reguler, Hybrid, Ma'had Aly Ikhwan, Ma'had Aly Akhwat, …);
   *  tiap sheet berisi MK per prodi → semester beserta dosen pengampunya (nilai di layar, termasuk yang belum disimpan). */
  async excel(btn) {
    const d = App.periode.disusun, units = Dom.units(d.key), val = (u) => this.nilai(u), nKotor = Object.keys(this.st.ubah).length;
    if (!units.length) return toast('Belum ada mata kuliah dibuka pada ' + Dom.perLabel(d.key) + '.', 'warn');
    const G = ExcelGaya, NAVY = '1E3A8A', ABU = 'D1D5DB', urutProdi = Dom.prodi().map(p => p.Kode);
    const kelasL = Dom.kelasTerjadwal().map(k => k.Nama); units.forEach(u => { if (!kelasL.includes(u.kelas)) kelasL.push(u.kelas); });
    const al = (h, wrap) => ({ horizontal: h || 'left', vertical: 'center', wrapText: wrap !== false });
    const st = {
      judul: { font: { bold: true, sz: 14, color: { rgb: NAVY } }, alignment: al('center', false) },
      sub: { font: { sz: 11, color: { rgb: '374151' } }, alignment: al('center', false) },
      kecil: { font: { sz: 9, italic: true, color: { rgb: '6B7280' } }, alignment: al('center', false) },
      head: { font: { bold: true, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: NAVY } }, alignment: al('center'), border: G.garis('1E293B') },
      sel: (h, x) => Object.assign({ font: { sz: 10.5 }, alignment: al(h), border: G.garis(ABU) }, x || {})
    };
    const lab = (u) => { const v = val(u), k = [];
      if (u.tahfidz) k.push('Tahfidz (2 dosen)');
      if (v.Gabung) { const ang = units.filter(x => x.id !== u.id && val(x).Gabung === v.Gabung); if (ang.length) k.push('Gabung: ' + ang.map(x => GabungMK.label(x, u)).join(', ')); }
      if (u.sks > 2 && v.AturanSKS === 'BEDA') k.push('SKS beda hari'); if (u.pola === 'Smt7') k.push('Semester 7 (Juni–Agustus)');
      return k.join(' · '); };
    await denganSibuk(btn, 'Menyusun…', async () => {
      const sheets = kelasL.map(kls => {
        const uk = units.filter(u => u.kelas === kls), rows = [], merge = [], tinggi = {}, KOL = 9;
        const isiBaris = (r, sty) => { const out = r.slice(); while (out.length < KOL) out.push(''); return out.map(c => (c && typeof c === 'object' && 's' in c) ? c : { v: c, s: sty }); };
        const gabung = (r, c1, c2) => merge.push({ s: { r, c: c1 }, e: { r, c: c2 } });
        rows.push(isiBaris([{ v: 'REALISASI KURIKULUM — KELAS ' + String(kls).toUpperCase(), s: st.judul }], st.judul)); gabung(0, 0, KOL - 1); tinggi[0] = 24;
        rows.push(isiBaris([{ v: Doc.kampus().toUpperCase() + ' · T.A. ' + d.ta + ' SEMESTER ' + String(d.smt).toUpperCase(), s: st.sub }], st.sub)); gabung(1, 0, KOL - 1);
        rows.push(isiBaris([{ v: uk.length + ' mata kuliah · ' + uk.filter(u => val(u).Dosen1).length + ' sudah ada dosen · diunduh ' + Doc.dicetak().replace('Dicetak: ', '') + (nKotor ? ' · termasuk ' + nKotor + ' perubahan yang belum disimpan' : ''), s: st.kecil }], st.kecil)); gabung(2, 0, KOL - 1);
        rows.push(isiBaris([], {}));
        rows.push(['No', 'Program Studi', 'Semester', 'Kode MK', 'Mata Kuliah', 'SKS', 'Dosen Pengampu', 'Dosen Pengampu 2', 'Keterangan'].map(h => ({ v: h, s: st.head }))); tinggi[4] = 22;
        if (!uk.length) { const r = rows.length; rows.push(isiBaris([{ v: 'Belum ada mata kuliah dibuka untuk kelas ini pada ' + Dom.perLabel(d.key) + '.', s: st.sel('center', { font: { italic: true, color: { rgb: '6B7280' } } }) }], st.sel('center'))); gabung(r, 0, KOL - 1); }
        const prodiAda = [...new Set(uk.map(u => u.prodi))].sort((a, b) => (urutProdi.indexOf(a) + 1 || 99) - (urutProdi.indexOf(b) + 1 || 99) || String(a).localeCompare(b));
        prodiAda.forEach(pk => {
          const up = uk.filter(u => u.prodi === pk), warna = G.muda(Dom.prodiWarna(pk), 0.82), r0 = rows.length;
          const smtL = [...new Set(up.map(u => u.smt))].sort((a, b) => a - b);
          smtL.forEach(sm => {
            const us = up.filter(u => u.smt === sm).sort((a, b) => String(a.kur.KodeMK).localeCompare(String(b.kur.KodeMK)) || String(a.kur.NamaMK).localeCompare(String(b.kur.NamaMK))), s0 = rows.length;
            us.forEach((u, i) => { const v = val(u), d1 = Dom.dosenNama(v.Dosen1), d2 = Dom.dosenNama(v.Dosen2), panjang = String(lab(u)).length > 44 || String(u.kur.NamaMK).length > 46;
              tinggi[rows.length] = u.kur.NamaArab ? (panjang ? 44 : 33) : (panjang ? 30 : 20);
              rows.push([{ v: i + 1, s: st.sel('center') }, { v: i === 0 && sm === smtL[0] ? Dom.prodiNama(pk) : '', s: st.sel('center', { font: { bold: true, sz: 11 }, fill: { fgColor: { rgb: warna } } }) },
                { v: i === 0 ? 'Semester ' + sm + '\n(Angkatan ' + u.angkatan + ')' : '', s: st.sel('center', { font: { bold: true }, fill: { fgColor: { rgb: 'F3F4F6' } } }) },
                { v: u.kur.KodeMK || '', s: st.sel('center') }, { v: u.kur.NamaMK + (u.kur.NamaArab ? '\n' + u.kur.NamaArab : ''), s: st.sel('left', { font: { bold: true, sz: 10.5 } }) }, { v: u.sks, s: st.sel('center') },
                d1 ? { v: d1, s: st.sel('left') } : { v: '— belum ada dosen —', s: st.sel('left', { font: { italic: true, color: { rgb: 'B91C1C' } } }) },
                { v: d2 || (u.tahfidz ? '—' : ''), s: st.sel(u.tahfidz && !d2 ? 'center' : 'left') }, { v: lab(u), s: st.sel('left', { font: { sz: 9.5, color: { rgb: '4B5563' } } }) }]); });
            if (us.length > 1) merge.push({ s: { r: s0, c: 2 }, e: { r: rows.length - 1, c: 2 } });
          });
          if (rows.length - r0 > 1) merge.push({ s: { r: r0, c: 1 }, e: { r: rows.length - 1, c: 1 } });
          const r = rows.length, sk = up.reduce((a, u) => a + u.sks, 0), ok = up.filter(u => val(u).Dosen1).length, tot = { font: { bold: true, color: { rgb: '92400E' } }, fill: { fgColor: { rgb: 'FEF3C7' } }, alignment: al('left', false), border: G.garis(ABU) };
          tinggi[r] = 20;
          rows.push(isiBaris([{ v: 'Jumlah ' + Dom.prodiNama(pk) + ' — Kelas ' + kls + ': ' + up.length + ' MK · ' + sk + ' SKS · ' + ok + ' sudah ada dosen' + (up.length - ok ? ' · ' + (up.length - ok) + ' belum' : ''), s: tot }], tot)); gabung(r, 0, KOL - 1);
        });
        return { nama: kls, rows, merge, tinggi, lebar: [5, 22, 13, 12, 42, 6, 34, 30, 34] };
      });
      await G.tulis('Realisasi Kurikulum ' + Dom.perLabel(d.key).replace('/', '-'), sheets);
    });
    if (nKotor) toast('Excel memuat ' + nKotor + ' perubahan yang belum disimpan.', 'info');
  },
  render() {
    const s = this.st, d = App.periode.disusun, units = Dom.units(d.key), jg = Dom.jadwalGrid(d.key);
    const val = u => this.nilai(u);
    const terjadwal = u => jg.has(u.id), perm = u => u.kur.Permanen === 'YA';
    const isi = units.filter(u => val(u).Dosen1).length;
    let list = units.filter(u => (!s.prodi || u.prodi === s.prodi) && (!s.angkatan || u.angkatan === s.angkatan) && (!s.kelas || u.kelas === s.kelas))
      .filter(u => !s.status || (s.status === 'sudah' && val(u).Dosen1) || (s.status === 'belum' && !val(u).Dosen1) || (s.status === 'belumjadwal' && !terjadwal(u)) || (s.status === 'kunci' && perm(u)) || (s.status === 'gabung' && val(u).Gabung))
      .filter(u => !s.q || cocok(u.kur.KodeMK + ' ' + u.kur.NamaMK + ' ' + u.kur.NamaArab + ' ' + Dom.dosenNama(val(u).Dosen1) + ' ' + Dom.dosenNama(val(u).Dosen2), s.q));
    list.sort((a, b) => Dom.rombelUrut(a, b) || num(a.kur.Semester) - num(b.kur.Semester) || String(a.kur.KodeMK).localeCompare(b.kur.KodeMK));
    const tot = list.length; s.hal = Math.min(s.hal, Math.max(1, Math.ceil(tot / s.per)));
    const nKotor = Object.keys(s.ubah).length, ang = [...new Set(units.map(u => u.angkatan))].sort().reverse();
    if (!Rekom.data && !Rekom._p) Rekom.ambil().then(() => { if (App.cur === this) this.render(); });
    const optDosen = (pola, cur, kecuali, rek) => { const daftar = Dom.dosenPola(pola), ada = daftar.some(x => x.ID === cur), rk = (rek || []).filter(x => x.id !== kecuali).slice(0, 5), diRek = rk.some(x => x.id === cur);
      return '<option value="">-- Pilih Dosen Pengampu --</option>' + (cur && !ada && !diRek ? '<option value="' + attr(cur) + '" selected>⚠ ' + esc(Dom.dosenNama(cur) || cur) + ' (tidak tersedia di pola ' + pola + ')</option>' : '') +
        (rk.length ? '<optgroup label="★ Rekomendasi — pernah mengampu MK ini">' + rk.map(x => { const d = DB.get('Dosen', 'ID', x.id), ok = d && Dom.sedia(d, pola).size; return '<option value="' + attr(x.id) + '"' + (x.id === cur ? ' selected' : '') + '>★ ' + esc(Dom.dosenNama(x.id)) + ' — ' + esc(Rekom.label(x)) + (ok ? '' : ' (belum tersedia pola ' + pola + ')') + '</option>'; }).join('') + '</optgroup><optgroup label="Semua dosen pola ' + attr(pola) + '">' : '') +
        daftar.filter(x => x.ID !== kecuali && !(diRek && x.ID === cur)).map(x => '<option value="' + attr(x.ID) + '"' + (x.ID === cur ? ' selected' : '') + '>' + esc(x.Nama) + '</option>').join('') + (rk.length ? '</optgroup>' : ''); };
    const chipRek = (u, v, rek) => { const rk = rek.slice(0, 3); if (!rk.length) return Rekom.data ? '' : '<div class="t-sub faint rek-l">' + ic('history', 'ic-sm') + ' Memuat riwayat pengampu…</div>';
      return '<div class="rek-l"><span class="t-sub">' + ic('history', 'ic-sm') + ' Pernah mengampu:</span>' + rk.map(x => { const on = x.id === v.Dosen1 || x.id === v.Dosen2;
        return '<button class="rek-chip' + (on ? ' on' : '') + '" data-a="pakaiRek" data-id="' + attr(u.id) + '" data-d="' + attr(x.id) + '" title="' + attr(Dom.dosenNama(x.id) + ' — ' + Rekom.label(x)) + '">' + (on ? ic('check', 'ic-sm') : '★') + ' ' + esc(Dom.namaPendek(Dom.dosenNama(x.id))) + (x.n ? ' <small>' + x.n + '×</small>' : x.ini.size ? ' <small>smt ini</small>' : '') + '</button>'; }).join('') + '</div>'; };
    const hint = (id, pola) => { const dd = DB.get('Dosen', 'ID', id); if (!dd) return ''; const n = Dom.sedia(dd, pola).size; return n ? '<div class="t-sub" style="color:var(--ok)">' + ic('okc', 'ic-sm') + ' Tersedia ' + n + ' sesi di pola ' + pola + '</div>' : '<div class="t-sub" style="color:var(--err)">' + ic('alert', 'ic-sm') + ' Belum mengisi ketersediaan ' + pola + '</div>'; };
    const rows = list.slice((s.hal - 1) * s.per, s.hal * s.per).map((u, i) => {
      const v = val(u), kotor = !!s.ubah[u.id], kand = v.Gabung || u.sks >= 2 ? this.kandidatGabung(u) : [], rek = Rekom.untuk({ id: u.id, prodi: u.prodi, kode: u.kur.KodeMK, nama: u.kur.NamaMK }, units, val);
      const grupAng = v.Gabung ? units.filter(x => (x.id === u.id ? v.Gabung : this.nilai(x).Gabung) === v.Gabung && x.id !== u.id) : [];
      const dosenCell = u.tahfidz ? '<div class="stack" style="gap:6px"><div class="row gap-s" style="flex-wrap:nowrap"><small class="faint" style="width:48px">Dosen 1</small><select class="input sm" data-ch="d1" data-id="' + u.id + '">' + optDosen(u.pola, v.Dosen1, v.Dosen2, rek) + '</select></div><div class="row gap-s" style="flex-wrap:nowrap"><small class="faint" style="width:48px">Dosen 2</small><select class="input sm" data-ch="d2" data-id="' + u.id + '">' + optDosen(u.pola, v.Dosen2, v.Dosen1, rek) + '</select></div>' + (v.Dosen1 && v.Dosen2 ? '<div class="t-sub" style="color:var(--ok)">' + ic('users', 'ic-sm') + ' 2 pengampu halaqah siap</div>' : '') + chipRek(u, v, rek) + '</div>'
        : '<select class="input sm ' + (v.Dosen1 ? '' : 'err') + '" data-ch="d1" data-id="' + u.id + '">' + optDosen(u.pola, v.Dosen1, '', rek) + '</select>' + (v.Dosen1 ? hint(v.Dosen1, u.pola) : '<div class="t-sub" style="color:var(--warn)">' + ic('alertc', 'ic-sm') + ' Wajib diisi sebelum Generate Jadwal</div>') + chipRek(u, v, rek);
      const atur = (u.sks > 2 ? '<div class="row gap-s" style="flex-wrap:nowrap"><small class="faint">SKS:</small><select class="input sm" data-ch="aturan" data-id="' + u.id + '"><option value="BERTURUT"' + (v.AturanSKS !== 'BEDA' ? ' selected' : '') + '>Berturut-turut (1 hari / ' + u.sks + ' SKS)</option><option value="BEDA"' + (v.AturanSKS === 'BEDA' ? ' selected' : '') + '>Beda hari (' + (u.sks - u.sks % 2 || 2) + ' SKS + ' + (u.sks % 2 || 2) + ' SKS)</option></select></div>' : '<div class="t-sub">' + u.sks + ' SKS (' + u.bagian + '× pertemuan)</div>') +
        (u.sks >= 2 ? '<div style="margin-top:6px"><label class="chk" style="font-size:12.5px"><input type="checkbox" data-ch="gab" data-id="' + u.id + '" ' + (v.Gabung ? 'checked' : '') + (kand.length || v.Gabung ? '' : ' disabled title="Tidak ada kelas lain dengan MK yang sama di pola ini"') + '> Gabung kelas</label>' +
          (v.Gabung ? '<div class="t-sub">' + ic('merge', 'ic-sm') + ' dengan ' + esc(grupAng.map(x => GabungMK.label(x, u)).join(', ') || '—') + '</div>' : '') + '</div>' : '') +
        (u.sks < 2 && v.Gabung ? '<div class="t-sub" style="margin-top:6px">' + ic('merge', 'ic-sm') + ' digabung dengan ' + esc(grupAng.map(x => GabungMK.label(x, u)).join(', ') || '—') + '</div>' : '') +
        '<div style="margin-top:4px"><button class="link-btn gmk-btn" data-a="gabMK" data-id="' + attr(u.id) + '"' + (v.Dosen1 ? ' title="Gabungkan dengan MK lain (boleh beda nama) yang diampu dosen yang sama dalam satu waktu"' : ' disabled title="Isi dosen pengampu terlebih dahulu"') + '>' + ic('merge', 'ic-sm') + (v.Gabung && GabungMK.campur([u].concat(grupAng)) ? 'Atur gabung MK…' : 'Gabung MK (dosen sama)…') + '</button></div>';
      const campur = v.Gabung && GabungMK.campur([u].concat(grupAng));
      const bGab = '<span class="badge orange">' + ic('merge', 'ic-sm') + (campur ? 'MK Gabungan' : 'Kelas Gabungan') + '</span>';
      const stt = perm(u) ? '<span class="badge navy">' + ic('lock', 'ic-sm') + 'Terkunci</span>' + (v.Gabung ? '<div style="margin-top:4px">' + bGab + '</div>' : '') : v.Gabung ? bGab : v.Dosen1 ? '<span class="badge ok dot">Lengkap</span>' : '<span class="badge warn dot">Belum Ada Dosen</span>';
      return '<tr class="' + (kotor ? 'kotor' : '') + (v.Dosen1 ? '' : ' warn') + '"><td class="num">' + String((s.hal - 1) * s.per + i + 1).padStart(2, '0') + '</td><td class="nowrap">' + dotProdi(u.prodi) + ' ' + esc(u.prodi) + '</td><td>' + badgeKelas(u.kelas) + '</td><td>' + esc(u.angkatan) + '</td><td class="center"><b>' + u.smt + '</b></td>' +
        '<td class="mono">' + esc(u.kur.KodeMK) + '</td><td style="min-width:210px"><b>' + esc(u.kur.NamaMK) + '</b>' + (u.tahfidz ? ' <span class="badge orange sq">Tahfidz (2 Dosen)</span>' : '') + (u.kur.NamaArab ? '<div class="arab muted" style="font-size:13px">' + esc(u.kur.NamaArab) + '</div>' : '') + '<div class="t-sub">Pola ' + esc(u.pola) + (terjadwal(u) ? ' · ' + esc(Dom.hariJam(u.id, d.key, u.pola)) : ' · <span style="color:var(--warn)">belum terjadwal</span>') + '</div></td>' +
        '<td class="center"><b>' + u.sks + '</b></td><td style="min-width:260px">' + dosenCell + '</td><td style="min-width:230px">' + atur + '</td><td>' + stt + (kotor ? '<div style="margin-top:4px"><span class="badge orange">Belum disimpan</span></div>' : '') + '</td></tr>';
    }).join('');
    this.el.innerHTML = kepala({ crumb: ['Proses', 'Realisasi Kurikulum', 'T.A. ' + d.ta + ' (' + d.smt + ')'], judul: 'Realisasi Kurikulum', badge: ' <span class="badge orange dot">Semester ' + esc(d.smt + ' ' + d.ta) + (App.periode.persiapan ? ' (Persiapan)' : '') + '</span>',
        desc: 'Penetapan dosen pengampu, pengaturan distribusi SKS (berturut-turut atau beda hari), serta opsi gabung kelas sebelum pembuatan jadwal otomatis dijalankan.',
        aksi: '<button class="btn" data-a="salin" title="Isi MK yang dosennya masih kosong — penetapan yang sudah ada tidak diubah">' + ic('copy') + 'Salin Pengampu Semester Lalu</button>' + btnRefresh(false) + '<button class="btn" data-a="excel" title="Unduh Excel: satu sheet per kelas, MK & dosen per prodi dan semester">' + ic('sheet') + 'Unduh Excel</button><button class="btn btn-primary" data-a="simpan" ' + (nKotor ? '' : 'disabled') + '>' + ic('save') + 'Simpan Realisasi Kurikulum' + (nKotor ? ' <span class="cnt">' + nKotor + '</span>' : '') + '</button>' }) +
      '<div class="alert info">' + ic('swap') + '<div style="flex:1">Pergantian dosen pada <b>Realisasi Kurikulum</b> otomatis tersinkronisasi dua arah dengan modul <i>Generate Jadwal</i>, dan pilihan dosen hanya menampilkan dosen yang ketersediaannya cocok dengan pola jam kelas.</div><span class="badge ok">Live Validated</span></div>' +
      '<div class="kpis">' + kpi({ lb: 'Total Mata Kuliah', vl: units.length, ic: 'book', ft: 'kurikulum dibuka ' + esc(Dom.perLabel(d.key)) }) +
      kpi({ lb: 'Sudah Isi Dosen', vl: isi + '<small>' + pct(isi, units.length) + '%</small>', ic: 'usercheck', cls: 'ok', bar: pct(isi, units.length), barCls: 'ok', act: 'fs', v: 'sudah' }) +
      kpi({ lb: 'Belum Isi Dosen', vl: (units.length - isi) + '<small>' + pct(units.length - isi, units.length) + '%</small>', ic: 'alert', cls: 'warn', bar: pct(units.length - isi, units.length), barCls: 'warn', act: 'fs', v: 'belum', ft: 'Memerlukan penetapan' }) +
      kpi({ lb: 'Belum Terjadwal', vl: units.filter(u => !terjadwal(u)).length, ic: 'lock', act: 'fs', v: 'belumjadwal', ft: units.filter(perm).length + ' MK terkunci (permanen)' }) + '</div>' +
      '<div class="card" style="margin-bottom:0"><div class="card-b"><div class="fgrid">' +
      '<div class="field"><label>Program Studi</label><select class="input" data-ch="prodi"><option value="">Semua Prodi (' + Dom.prodi().length + ')</option>' + opsi(Dom.prodi().map(p => ({ v: p.Kode, l: p.Nama })), s.prodi) + '</select></div>' +
      '<div class="field"><label>Angkatan</label><select class="input" data-ch="angkatan"><option value="">Semua Angkatan</option>' + opsi(ang.map(a => ({ v: a, l: a + ' (Smt ' + Dom.semMhs(a, d.key) + ')' })), s.angkatan) + '</select></div>' +
      '<div class="field"><label>Jenis Kelas</label><select class="input" data-ch="kelas"><option value="">Semua Kelas</option>' + opsi(Dom.kelasTerjadwal().map(k => k.Nama), s.kelas) + '</select></div>' +
      '<div class="field"><label>Status Pengisian</label><select class="input" data-ch="status">' + opsi([{ v: '', l: 'Semua Status' }, { v: 'sudah', l: 'Sudah Isi Dosen' }, { v: 'belum', l: 'Belum Isi Dosen' }, { v: 'belumjadwal', l: 'Belum Terjadwal' }, { v: 'kunci', l: 'Terkunci (permanen)' }, { v: 'gabung', l: 'Kelas Gabungan' }], s.status) + '</select></div>' +
      '<div class="field" style="grid-column:span 2"><label>Pencarian Mata Kuliah / Dosen</label><div class="input-ic">' + ic('search') + '<input class="input" data-in="q" value="' + attr(s.q) + '" placeholder="Ketik kode MK, nama mata kuliah, atau nama dosen…"></div></div></div>' +
      (s.prodi || s.angkatan || s.kelas || s.status || s.q ? '<div class="row" style="margin-top:10px"><span class="faint">Filter aktif:</span>' + [['prodi', s.prodi && Dom.prodiNama(s.prodi)], ['angkatan', s.angkatan && 'Angkatan ' + s.angkatan], ['kelas', s.kelas], ['status', s.status && { sudah: 'Sudah isi dosen', belum: 'Belum isi dosen', belumjadwal: 'Belum terjadwal', kunci: 'Terkunci', gabung: 'Gabungan' }[s.status]], ['q', s.q && '“' + s.q + '”']].filter(x => x[1]).map(x => '<span class="chip">' + esc(x[1]) + '<button class="x" data-a="hapusF" data-v="' + x[0] + '">' + ic('x', 'ic-sm') + '</button></span>').join('') + '<span class="sp"></span><button class="btn btn-ghost btn-sm" data-a="resetF">' + ic('refresh', 'ic-sm') + 'Reset Filter</button></div>' : '') + '</div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">No</th><th>Prodi</th><th>Kelas</th><th>Angkatan</th><th>Smt</th><th>Kode MK</th><th>Nama Mata Kuliah</th><th>SKS</th><th>Dosen Pengampu</th><th>Pengaturan</th><th>Status</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="11">' + kosong(units.length ? 'Tidak ada mata kuliah pada filter ini.' : 'Belum ada mata kuliah dibuka untuk ' + esc(Dom.perLabel(d.key)) + '. Centang mata kuliah di menu Kurikulum lalu Simpan.', 'book') + '</td></tr>') + '</tbody></table></div>' +
      '<div class="pager" style="border-top:1px solid var(--border)"><span>Menampilkan <b>' + Math.min(tot, s.per) + '</b> dari <b>' + tot + '</b> mata kuliah</span><span class="faint">Baris per halaman:</span><select class="input sm" style="width:auto" data-ch="per">' + opsi([10, 20, 50, 100], s.per) + '</select>' + (tot > s.per ? pagerHtml(tot, s.hal, s.per, '').replace('<div class="pager">', '<div style="margin-left:auto;display:flex;gap:8px;align-items:center">').replace(/<span>Menampilkan.*?<\/span>/, '') : '') + '</div></div>';
    App.savebar(this);
  },
  acts: {
    pg(b) { this.st.hal = +b.dataset.p; this.render(); },
    fs(b) { this.st.status = b.dataset.v; this.st.hal = 1; this.render(); },
    hapusF(b) { this.st[b.dataset.v] = ''; this.st.hal = 1; this.render(); },
    resetF() { Object.assign(this.st, { prodi: '', angkatan: '', kelas: '', status: '', q: '', hal: 1 }); this.render(); },
    simpan(b) { this.simpan(b); },
    excel(b) { this.excel(b); },
    async gabMK(b) {
      const u = Dom.unitMap(App.periode.disusun.key).get(b.dataset.id); if (!u) return;
      const val = x => this.nilai(x), kand = this.kandidatDosen(u, val);
      if (!kand.length && !val(u).Gabung) return toast('Tidak ada mata kuliah lain yang diampu ' + (Dom.dosenNama(val(u).Dosen1) || 'dosen ini') + ' di pola ' + u.pola + '.', 'warn');
      const pilih = await GabungMK.dialog(u, kand, x => val(x).Gabung, val(u).Gabung); if (pilih === null) return;
      GabungMK.perubahan(u, pilih, val).forEach(p => { const id = p.ID; delete p.ID; this.ubah(id, p); });
      this.render(); toast(pilih.length ? 'Gabung MK disiapkan. Tekan Simpan Realisasi Kurikulum.' : 'Gabung dilepas. Tekan Simpan Realisasi Kurikulum.', 'info');
    },
    async salin(b) {
      /* (v1.7) pilih sumber; hanya MK yang dosennya masih kosong (tersimpan maupun di layar) yang diisi */
      const units = Dom.units(App.periode.disusun.key), kosongL = units.filter(u => !this.nilai(u).Dosen1), isiL = units.length - kosongL.length;
      if (!kosongL.length) return toast('Semua mata kuliah sudah berisi dosen — tidak ada yang perlu disalin. Penetapan yang sudah ada tidak diubah.', 'info');
      const pilih = await new Promise(res => { let hasil = null;
        Modal.buka({ title: 'Isi dosen pengampu otomatis', sub: kosongL.length + ' MK masih kosong · ' + isiL + ' MK sudah berisi dosen', icon: 'copy',
          body: '<div class="stack">' + [['lalu', 'Salin pengampu semester lalu', 'MK & kelas yang sama pada semester sebelumnya (cara lama)'], ['rekom', 'Rekomendasi riwayat pengampu', 'dosen yang paling sering/terakhir mengampu MK berkode/nama sama di semua semester & kelas, termasuk penetapan semester ini']].map((x, i) => '<label class="radio-card"><input type="radio" name="sl" value="' + x[0] + '" ' + (i === 0 ? 'checked' : '') + '> <span><b>' + x[1] + '</b><small class="faint" style="display:block">' + x[2] + '</small></span></label>').join('') +
            '<div class="alert info" style="margin:0">' + ic('shield') + '<div><b>Aman:</b> hanya ' + kosongL.length + ' MK yang dosennya masih kosong yang diisi. ' + isiL + ' MK yang sudah berisi dosen — tersimpan maupun belum disimpan — <b>tidak diubah</b>. Hasil masih dapat diperiksa sebelum menekan Simpan.</div></div></div>',
          foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('copy') + 'Isi yang kosong</button>', onClose: () => res(hasil),
          acts: { ok: (bb, e, m) => { hasil = ($('input[name="sl"]:checked', m.el) || {}).value || 'lalu'; m.close(); } } }); });
      if (!pilih) return;
      let n = 0;
      if (pilih === 'lalu') {
        const r = await denganSibuk(b, 'Mencari…', () => api('realisasi.salinLalu', {}));
        if (!r.success) return;
        r.data.usul.forEach(x => { const u = units.find(y => y.id === x.ID); if (!u || this.nilai(u).Dosen1) return; this.ubah(x.ID, { Dosen1: x.Dosen1, Dosen2: x.Dosen2 || undefined }); n++; });
        this.render(); return toast(n ? n + ' MK diisi dari pengampu semester lalu. Periksa lalu tekan Simpan.' : 'Tidak ada data pengampu semester lalu yang cocok untuk MK yang masih kosong.', n ? 'info' : 'warn');
      }
      await denganSibuk(b, 'Menyusun…', () => Rekom.ambil());
      kosongL.forEach(u => {
        const rek = Rekom.untuk({ id: u.id, prodi: u.prodi, kode: u.kur.KodeMK, nama: u.kur.NamaMK }, units, x => this.nilai(x)); if (!rek.length) return;
        const sedia = rek.filter(x => { const d = DB.get('Dosen', 'ID', x.id); return d && Dom.sedia(d, u.pola).size; }), d1 = (sedia[0] || rek[0]).id;
        const p = { Dosen1: d1 }; if (u.tahfidz) { const d2 = rek.find(x => x.id !== d1); if (d2) p.Dosen2 = d2.id; }
        this.ubah(u.id, p); n++;
      });
      this.render(); toast(n ? n + ' MK diisi dari rekomendasi riwayat pengampu. Periksa lalu tekan Simpan.' : 'Belum ada riwayat pengampu yang cocok untuk MK yang masih kosong.', n ? 'info' : 'warn');
    },
    pakaiRek(b) {
      const u = Dom.unitMap(App.periode.disusun.key).get(b.dataset.id); if (!u) return;
      const v = this.nilai(u), d = b.dataset.d;
      if (!u.tahfidz || !v.Dosen1 || v.Dosen1 === d) return this.setDosen(u.id, 'Dosen1', d);
      if (v.Dosen2 === d) return;
      this.setDosen(u.id, v.Dosen2 ? 'Dosen1' : 'Dosen2', d);
    },
    async refresh(b) { Rekom.data = null; await App.aksiUmum.refresh.call(this, b); }
  },
  ch: {
    prodi(t) { this.st.prodi = t.value; this.st.hal = 1; this.render(); }, angkatan(t) { this.st.angkatan = t.value; this.st.hal = 1; this.render(); },
    kelas(t) { this.st.kelas = t.value; this.st.hal = 1; this.render(); }, status(t) { this.st.status = t.value; this.st.hal = 1; this.render(); },
    per(t) { this.st.per = +t.value; this.st.hal = 1; this.render(); },
    d1(t) { this.setDosen(t.dataset.id, 'Dosen1', t.value); }, d2(t) { this.setDosen(t.dataset.id, 'Dosen2', t.value); },
    aturan(t) { this.ubah(t.dataset.id, { AturanSKS: t.value }); this.render(); },
    gab(t) { this.setGabung(t.dataset.id, t.checked, t); }
  },
  inp: { q: debounce(function (t) { this.st.q = t.value; this.st.hal = 1; this.render(); const i = $('[data-in="q"]', this.el); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250) },
  anggotaGrup(g) { if (!g) return []; return Dom.units(App.periode.disusun.key).filter(x => this.nilai(x).Gabung === g); },
  setDosen(id, kol, nilai) {
    const u = Dom.unitMap(App.periode.disusun.key).get(id), v = this.nilai(u), p = {}; p[kol] = nilai;
    this.ubah(id, p);
    if (v.Gabung) this.anggotaGrup(v.Gabung).forEach(x => { if (x.id !== id) this.ubah(x.id, p); });
    this.render();
  },
  async setGabung(id, on, el) {
    const um = Dom.unitMap(App.periode.disusun.key), u = um.get(id), v = this.nilai(u);
    if (!on) {
      const g = v.Gabung, sisa = this.anggotaGrup(g).filter(x => x.id !== id);
      this.ubah(id, { Gabung: '' });
      if (sisa.length === 1) this.ubah(sisa[0].id, { Gabung: '' });
      return this.render();
    }
    const kand = this.kandidatGabung(u);
    if (!kand.length) { el.checked = false; return toast('Tidak ada kelas lain dengan mata kuliah yang sama di pola ' + u.pola + '.', 'warn'); }
    const pilih = await new Promise(res => {
      let hasil = null;
      Modal.buka({ title: 'Gabung kelas', sub: esc(u.kur.NamaMK) + ' · ' + esc(Dom.rombelLabel(u.prodi, u.angkatan, u.kelas, App.periode.disusun.key)), icon: 'merge',
        body: '<p class="muted" style="margin-bottom:10px">Pilih kelas yang digabung. Mata kuliah gabung diajar bersama pada jam yang sama oleh dosen yang sama dan tidak dianggap bentrok.</p><div class="stack" style="gap:8px">' +
          kand.map(x => '<label class="chk card card-b" style="padding:10px 12px"><input type="checkbox" value="' + x.id + '" ' + (this.nilai(x).Gabung && this.nilai(x).Gabung === v.Gabung ? 'checked' : '') + '><div><b>' + esc(Dom.rombelLabel(x.prodi, x.angkatan, x.kelas, App.periode.disusun.key, true)) + '</b><div class="t-sub">' + esc(x.kur.KodeMK + ' · ' + x.kur.NamaMK) + ' · ' + esc(Dom.dosenTeks({ dosen: [this.nilai(x).Dosen1, this.nilai(x).Dosen2].filter(Boolean) }) || 'belum ada dosen') + '</div></div></label>').join('') + '</div>',
        foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('merge') + 'Gabungkan</button>',
        acts: { ok: (b, e, m) => { hasil = $$('input[type=checkbox]:checked', m.el).map(i => i.value); m.close(); } }, onClose: () => res(hasil) });
    });
    if (!pilih || !pilih.length) { el.checked = !!v.Gabung; return; }
    const g = v.Gabung || pilih.map(x => this.nilai(um.get(x)).Gabung).find(Boolean) || 'G' + id;
    this.ubah(id, { Gabung: g });
    pilih.forEach(x => this.ubah(x, { Gabung: g, Dosen1: v.Dosen1, Dosen2: v.Dosen2 }));
    this.render();
  },
  async simpan(btn) {
    const ubah = Object.keys(this.st.ubah).map(id => Object.assign({ ID: id }, this.st.ubah[id]));
    if (!ubah.length) return true;
    const kirim = (pk) => api('realisasi.simpan', { ubah, base: { Realisasi: DB.ver.Realisasi }, paksa: !!pk }, { silent: true });
    let r = await denganSibuk(btn, 'Menyimpan…', () => kirim(false));
    if (r.code === 'CONFLICT') r = await tanganiKonflik(r, () => kirim(true));
    if (!r.success) { if (r.code !== 'CONFLICT') toast(r.message, 'err'); return false; }
    this.st.ubah = {}; toast(r.message); this.render(); return true;
  }
});

/* =====================================================================
   MESIN GRID JADWAL (dipakai Generate Jadwal & Generate Ujian)
   ===================================================================== */
const Seret = {
  pasang(root, cfg) {
    root.addEventListener('pointerdown', (e) => {
      const card = e.target.closest('.sgc[data-k]');
      if (!card || !root.contains(card) || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const item = cfg.item(card.dataset.k); if (!item) return;
      const sentuh = e.pointerType !== 'mouse';
      const st = { x0: e.clientX, y0: e.clientY, mulai: false, siap: !sentuh, ghost: null, target: null };
      if (sentuh) st.timer = setTimeout(() => { st.siap = true; if (navigator.vibrate) navigator.vibrate(12); card.style.outline = '2px solid var(--accent)'; }, 380);
      const cegahGulir = (ev) => { if (st.siap) ev.preventDefault(); };
      const bersih = () => {
        clearTimeout(st.timer);
        document.removeEventListener('pointermove', gerak); document.removeEventListener('pointerup', angkat); document.removeEventListener('pointercancel', bersih);
        document.removeEventListener('touchmove', cegahGulir);
        if (st.ghost) st.ghost.remove(); card.classList.remove('dragging'); card.style.outline = '';
        $$('.drop-ok,.drop-bad', root).forEach(x => x.classList.remove('drop-ok', 'drop-bad'));
      };
      const sasaran = (x, y) => { const el = document.elementFromPoint(x, y); if (!el) return null; const td = el.closest('td.cell[data-rb]'); if (td && root.contains(td)) return { td, rb: td.dataset.rb, slot: td.dataset.s }; const tr = el.closest('[data-luar]'); if (tr && root.contains(tr)) return { td: tr, luar: true }; return null; };
      const gerak = (ev) => {
        const jauh = Math.hypot(ev.clientX - st.x0, ev.clientY - st.y0) > 6;
        if (!st.mulai) {
          if (!st.siap) { if (jauh) bersih(); return; }
          if (!jauh) return;
          if (item.kunci) { toast('Kartu ini terkunci. Buka kunci lewat klik kanan / tekan lama.', 'info'); bersih(); return; }
          st.mulai = true; card.classList.add('dragging');
          st.ghost = card.cloneNode(true); st.ghost.classList.remove('dragging'); st.ghost.classList.add('sg-ghost'); document.body.appendChild(st.ghost);
        }
        ev.preventDefault();
        st.ghost.style.left = (ev.clientX - 70) + 'px'; st.ghost.style.top = (ev.clientY - 30) + 'px';
        const t = sasaran(ev.clientX, ev.clientY);
        if (st.target && (!t || t.td !== st.target.td)) st.target.td.classList.remove('drop-ok', 'drop-bad');
        st.target = t;
        if (t) t.td.classList.add(cfg.bolehJatuh(item, t) ? 'drop-ok' : 'drop-bad');
        const wrap = $('.sg-wrap', root);
        if (wrap) { const r = wrap.getBoundingClientRect(); if (ev.clientX > r.right - 40) wrap.scrollLeft += 18; else if (ev.clientX < r.left + 200) wrap.scrollLeft -= 18; if (ev.clientY > r.bottom - 30) wrap.scrollTop += 14; else if (ev.clientY < r.top + 60) wrap.scrollTop -= 14; }
      };
      const angkat = (ev) => {
        const t = st.target, mulai = st.mulai, siap = st.siap;
        bersih();
        if (mulai) { if (t && cfg.bolehJatuh(item, t)) cfg.jatuh(item, t); else if (t) toast(cfg.alasanTolak ? cfg.alasanTolak(item, t) : 'Tidak dapat dipindah ke sel itu.', 'warn'); }
        else if (sentuh && siap) cfg.menu(item, ev.clientX, ev.clientY);
      };
      document.addEventListener('pointermove', gerak, { passive: false }); document.addEventListener('pointerup', angkat); document.addEventListener('pointercancel', bersih);
      document.addEventListener('touchmove', cegahGulir, { passive: false });
    });
    root.addEventListener('contextmenu', e => { const card = e.target.closest('.sgc[data-k]'); if (card && root.contains(card)) { e.preventDefault(); const it = cfg.item(card.dataset.k); if (it) cfg.menu(it, e.clientX, e.clientY); } });
  }
};
/* (v1.4) Tampilan matriks: lebar penuh halaman, ukuran kartu, layar penuh, posisi gulir tetap setelah seret/render. */
const GridView = {
  _penuh: false,
  pref() { const v = LS.get('pa:grid', null) || {}; return { ukuran: ['ringkas', 'normal', 'lebar'].includes(v.ukuran) ? v.ukuran : 'normal' }; },
  setUkuran(v) { LS.set('pa:grid', { ukuran: v }); },
  kelas() { const u = this.pref().ukuran; return u === 'normal' ? '' : ' uk-' + u; },
  kontrol() {
    const u = this.pref().ukuran;
    return '<div class="gv-ktl"><div class="seg" title="Ukuran kartu matriks">' + [['ringkas', 'Ringkas'], ['normal', 'Normal'], ['lebar', 'Lebar']].map(x => '<button data-a="gvUkuran" data-v="' + x[0] + '" class="' + (u === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>' +
      '<button class="btn btn-sm' + (this._penuh ? ' btn-primary' : '') + '" data-a="gvPenuh" title="' + (this._penuh ? 'Keluar layar penuh (Esc)' : 'Tampilkan matriks memenuhi layar') + '">' + ic(this._penuh ? 'collapse' : 'grid', 'ic-sm') + (this._penuh ? 'Keluar Layar Penuh' : 'Layar Penuh') + '</button></div>';
  },
  ambil(el, kunci) { const w = $('.sg-wrap', el); return w ? { x: w.scrollLeft, y: w.scrollTop, wy: window.scrollY, kunci } : null; },
  pulih(el, g, kunci) { if (!g || g.kunci !== kunci) return; const w = $('.sg-wrap', el); if (w) { w.scrollLeft = g.x; w.scrollTop = g.y; } if (Math.abs(window.scrollY - g.wy) > 2) window.scrollTo(0, g.wy); },
  terap(el) { el.classList.add('lebar'); const root = $('.card[data-gv]', el); if (root) root.classList.toggle('gv-penuh', this._penuh); document.body.classList.toggle('gv-penuh-on', !!(this._penuh && root)); },
  lepas() { document.body.classList.remove('gv-penuh-on'); }
};
document.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !GridView._penuh || document.querySelector('.modal-back') || !App.cur || !App.cur.el || !App.cur.el.querySelector('.card.gv-penuh')) return; GridView._penuh = false; App.cur.render(); });
/* (v1.9) Batasan jadwal per prodi/kelas — dikelola dari Generate Jadwal, dipatuhi generator & seret manual. */
const BatasJadwal = {
  ringkas(a) {
    const sasaran = [(a.prodi || []).length ? a.prodi.join(', ') : 'Semua prodi', (a.kelas || []).length ? a.kelas.join(', ') : 'semua kelas'].join(' · ');
    return '<b>' + (a.jenis === 'hanya' ? 'Hanya boleh' : 'Tidak boleh') + '</b> ' + esc(Dom.batasTeksSlot(a.slot || [])) + ' <span class="faint">— ' + esc(sasaran) + ' · pola ' + esc(a.pola || 'semua') + '</span>' + (a.ket ? '<div class="t-sub">' + esc(a.ket) + '</div>' : '');
  },
  dialog(polaAwal) {
    let daftar = JSON.parse(JSON.stringify(Dom.batas())), ed = null, kotor = false;
    const kosongBaru = () => ({ id: 'BT' + uid(6), aktif: true, jenis: 'hanya', pola: polaAwal || 'Reguler', prodi: [], kelas: [], slot: [], ket: '' });
    const chip = (a, k, v, label) => '<button type="button" class="chip' + (a[k].includes(v) ? ' on' : '') + '" data-a="btTgl" data-k="' + k + '" data-v="' + attr(v) + '">' + esc(label) + '</button>';
    const tampilan = () => {
      if (!ed) return '<div class="stack">' + (daftar.length ? daftar.map((a, i) => '<div class="bt-row' + (a.aktif === false ? ' mati' : '') + '"><label class="switch" title="Aktif / nonaktif"><input type="checkbox" data-bt-aktif="' + i + '" ' + (a.aktif !== false ? 'checked' : '') + '><i></i></label><div class="bt-tx">' + this.ringkas(a) + '</div>' +
          '<button class="btn btn-sm btn-ghost" data-a="btUbah" data-i="' + i + '">' + ic('edit', 'ic-sm') + 'Ubah</button><button class="btn btn-sm btn-icon btn-ghost" data-a="btHapus" data-i="' + i + '" title="Hapus">' + ic('trash', 'ic-sm') + '</button></div>').join('')
          : '<div class="faint" style="padding:6px 2px">Belum ada batasan. Contoh: ES, HES, PAI hanya sesi 1–3; IAT hanya sesi 3–4; Ma\'had Aly Ikhwan tidak boleh Jumat sesi 3.</div>') +
          '<div><button class="btn" data-a="btBaru">' + ic('plus') + 'Tambah batasan</button></div>' +
          '<div class="help">Generate Jadwal hanya memakai sesi yang diizinkan. Sel terlarang diarsir di matriks dan kartu tidak dapat diseret ke sana. Kartu terkunci yang sudah ada di sel terlarang tetap di tempatnya (ditandai).</div></div>';
      const a = ed.a, pola = a.pola || 'Reguler', sl = Dom.slots(pola), hari = Dom.hariPola(pola), sesi = Dom.sesiPola(pola);
      const kelasL = Dom.kelas().filter(k => !a.pola || k.Pola === a.pola);
      const sel = (h, n) => { const t = (h || '*') + '|' + n, on = a.slot.includes(t), viaSemua = h && a.slot.includes('*|' + n), ada = !h || sl.some(x => x.hari === h && x.sesi === n);
        return '<td class="center">' + (ada ? '<input type="checkbox" data-bt-slot="' + attr(t) + '" ' + (on || viaSemua ? 'checked' : '') + (viaSemua ? ' disabled title="Sudah termasuk pilihan Semua hari"' : '') + '>' : '<span class="faint">—</span>') + '</td>'; };
      return '<div class="stack">' +
        '<div class="fgrid c2"><div class="field"><label>Jenis batasan</label><div class="seg">' + [['hanya', 'Hanya boleh di sesi terpilih'], ['larang', 'Tidak boleh di sesi terpilih']].map(x => '<button type="button" data-a="btSet" data-k="jenis" data-v="' + x[0] + '" class="' + (a.jenis === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div></div>' +
        '<div class="field"><label>Pola jam</label><div class="seg">' + [['Reguler', 'Reguler (+ Smt 7)'], ['Hybrid', 'Hybrid']].map(x => '<button type="button" data-a="btSet" data-k="pola" data-v="' + x[0] + '" class="' + (a.pola === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div></div></div>' +
        '<div class="field"><label>Program studi <small class="faint">(tidak dipilih = semua prodi)</small></label><div class="row gap-s">' + Dom.prodi().map(p => chip(a, 'prodi', p.Kode, p.Kode)).join('') + '</div></div>' +
        '<div class="field"><label>Kelas <small class="faint">(tidak dipilih = semua kelas)</small></label><div class="row gap-s">' + kelasL.map(k => chip(a, 'kelas', k.Nama, k.Nama)).join('') + '</div></div>' +
        '<div class="field"><label>Sesi</label><div class="tbl-wrap"><table class="tbl compact bt-grid"><thead><tr><th>Hari</th>' + sesi.map(n => '<th class="center">Sesi ' + n + '</th>').join('') + '</tr></thead><tbody>' +
          '<tr class="bt-semua"><td><b>Semua hari</b></td>' + sesi.map(n => sel('', n)).join('') + '</tr>' + hari.map(h => '<tr><td>' + esc(h) + '</td>' + sesi.map(n => sel(h, n)).join('') + '</tr>').join('') + '</tbody></table></div></div>' +
        '<div class="field"><label>Keterangan (opsional)</label><input class="input" data-bt-ket maxlength="120" value="' + attr(a.ket || '') + '" placeholder="mis. IAT kuliah siang"></div>' +
        '<div class="row"><span class="sp"></span><button class="btn" data-a="btBatal">Batal</button><button class="btn btn-primary" data-a="btTerap">' + ic('check') + 'Terapkan</button></div></div>';
    };
    const m = Modal.buka({ title: 'Batasan Generate Jadwal', sub: 'Sesi yang boleh / tidak boleh dipakai per prodi & kelas', icon: 'shield', size: 'lg', body: '<div id="bt-isi"></div>',
      foot: '<button class="btn" data-close>Tutup</button><button class="btn btn-primary" data-a="btSimpan">' + ic('save') + 'Simpan Batasan</button>',
      onChange: (e, mm) => {
        const t = e.target;
        if (t.dataset.btAktif !== undefined) { daftar[+t.dataset.btAktif].aktif = t.checked; kotor = true; segar(); }
        if (t.dataset.btSlot !== undefined && ed) { const k = t.dataset.btSlot, l = ed.a.slot; if (t.checked) { if (!l.includes(k)) l.push(k); } else ed.a.slot = l.filter(x => x !== k);
          if (k.startsWith('*|')) { const n = k.split('|')[1]; ed.a.slot = ed.a.slot.filter(x => x.startsWith('*|') || x.split('|')[1] !== n); } segar(); }
      },
      onInput: (e) => { if (e.target.dataset.btKet !== undefined && ed) ed.a.ket = e.target.value; },
      acts: {
        btBaru: () => { ed = { i: -1, a: kosongBaru() }; segar(); },
        btUbah: (b) => { ed = { i: +b.dataset.i, a: JSON.parse(JSON.stringify(daftar[+b.dataset.i])) }; segar(); },
        btHapus: (b) => { daftar.splice(+b.dataset.i, 1); kotor = true; segar(); },
        btBatal: () => { ed = null; segar(); },
        btSet: (b) => { ed.a[b.dataset.k] = b.dataset.v; if (b.dataset.k === 'pola') { ed.a.kelas = ed.a.kelas.filter(n => Dom.kelasPola(n) === b.dataset.v); ed.a.slot = ed.a.slot.filter(t => { const [h, n] = t.split('|'); return h === '*' ? Dom.sesiPola(b.dataset.v).includes(+n) : Dom.slots(b.dataset.v).some(x => x.hari === h && x.sesi === +n); }); } segar(); },
        btTgl: (b) => { const l = ed.a[b.dataset.k], v = b.dataset.v; ed.a[b.dataset.k] = l.includes(v) ? l.filter(x => x !== v) : l.concat(v); segar(); },
        btTerap: () => { if (!ed.a.slot.length) return toast('Centang minimal satu sesi.', 'warn'); if (ed.i < 0) daftar.push(ed.a); else daftar[ed.i] = ed.a; ed = null; kotor = true; segar(); },
        btSimpan: async (b, e, mm) => {
          if (ed) return toast('Selesaikan dulu batasan yang sedang diubah (Terapkan atau Batal).', 'warn');
          const r = await denganSibuk(b, 'Menyimpan…', () => api('jadwal.batas', { aturan: daftar }));
          if (r.success) { kotor = false; toast(r.message); mm.close(); if (App.cur && App.cur.render) App.cur.render(); }
        }
      } });
    const segar = () => { const el = $('#bt-isi', m.el); if (el) el.innerHTML = tampilan(); };
    segar();
  }
};
/** (v1.17) Ruang ujian bersama (Generate Ujian): kelas yang diujikan di satu ruang dengan satu pengawas pada hari & sesi
 *  yang sama — mata kuliah & penguji boleh berbeda, tidak dihitung bentrok. Berlaku untuk semua periode & UTS/UAS. */
const RuangUjian = {
  HARI: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Ahad'],
  ringkas(r) { return '<b>' + esc((r.kelas || []).join(' + ')) + '</b> <span class="faint">— ' + esc((r.smt && r.smt.length ? 'semester ' + r.smt.join(', ') : 'semua semester') + ' · ' + Dom.ruangTeks(r).split(' · ').pop()) + '</span>' + (r.ket ? '<div class="t-sub">' + esc(r.ket) + '</div>' : ''); },
  contoh() {
    const kl = Dom.kelas().map(k => k.Nama), ik = kl.find(n => /ma.?had/i.test(n) && /ikhwan|putra/i.test(n)), ak = kl.find(n => /ma.?had/i.test(n) && /akhwat|putri/i.test(n)), sj = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
    const baru = (kelas, hari, ket) => ({ id: 'RU' + uid(6), aktif: true, kelas, smt: [], hari, ket });
    return [ik && baru([ik], sj, ik + ': semua semester satu ruang (Senin–Jumat)'), ak && baru([ak], sj, ak + ': semua semester satu ruang (Senin–Jumat)'), ik && ak && baru([ik, ak], ['Sabtu'], 'Sabtu: Ikhwan & Akhwat satu ruang')].filter(Boolean);
  },
  dialog() {
    let daftar = JSON.parse(JSON.stringify(Dom.ujianRuang())), ed = null;
    const kosongBaru = () => ({ id: 'RU' + uid(6), aktif: true, kelas: [], smt: [], hari: [], ket: '' });
    const chip = (a, k, v, label) => { const on = a[k].map(String).includes(String(v)); return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-a="ruTgl" data-k="' + k + '" data-v="' + attr(v) + '">' + esc(label) + '</button>'; };
    const tampilan = () => {
      if (!ed) return '<div class="stack">' +
        '<div class="alert info" style="margin:0">' + ic('building') + '<div>Ujian kelas-kelas dalam satu aturan yang berada di <b>hari &amp; sesi yang sama</b> dianggap <b>satu ruang dengan satu pengawas</b>: mata kuliah &amp; penguji boleh berbeda dan <b>tidak dihitung bentrok</b>. Pengawas yang diisi di salah satu kartu dapat langsung diterapkan ke seluruh kartu di ruang itu. Berlaku untuk semua periode &amp; UTS/UAS.</div></div>' +
        (daftar.length ? daftar.map((a, i) => '<div class="bt-row' + (a.aktif === false ? ' mati' : '') + '"><label class="switch" title="Aktif / nonaktif"><input type="checkbox" data-ru-aktif="' + i + '" ' + (a.aktif !== false ? 'checked' : '') + '><i></i></label><div class="bt-tx">' + this.ringkas(a) + '</div>' +
          '<button class="btn btn-sm btn-ghost" data-a="ruUbah" data-i="' + i + '">' + ic('edit', 'ic-sm') + 'Ubah</button><button class="btn btn-sm btn-icon btn-ghost" data-a="ruHapus" data-i="' + i + '" title="Hapus">' + ic('trash', 'ic-sm') + '</button></div>').join('')
          : '<div class="faint" style="padding:6px 2px">Belum ada aturan. Contoh: Ma\'had Aly Ikhwan (semua semester) satu ruang Senin–Jumat; Ma\'had Aly Ikhwan + Akhwat satu ruang hari Sabtu.</div>') +
        '<div class="row gap-s"><button class="btn" data-a="ruBaru">' + ic('plus') + 'Tambah aturan</button>' + (this.contoh().length ? '<button class="btn btn-ghost" data-a="ruContoh">' + ic('wand') + 'Isi contoh Ma\'had Aly</button>' : '') + '</div>' +
        '<div class="help">Kartu tetap dapat diseret sendiri-sendiri. Agar satu ruang, letakkan ujian kelas-kelas itu di hari &amp; sesi yang sama. Untuk menggabung kartu lain di luar aturan: klik kanan kartu → <b>Gabung ruang · satu pengawas…</b></div></div>';
      const a = ed.a, kelasL = Dom.kelas().filter(k => k.Pola && k.Pola !== 'Tidak dijadwalkan');
      return '<div class="stack">' +
        '<div class="field"><label>Kelas dalam satu ruang <small class="faint">(minimal satu; pilih dua kelas untuk menggabung mis. Ikhwan + Akhwat)</small></label><div class="row gap-s">' + kelasL.map(k => chip(a, 'kelas', k.Nama, k.Nama)).join('') + '</div></div>' +
        '<div class="field"><label>Semester <small class="faint">(tidak dipilih = semua semester, mis. 1 &amp; 3 di Ganjil, 2 &amp; 4 di Genap)</small></label><div class="row gap-s">' + [1, 2, 3, 4, 5, 6, 7, 8].map(n => chip(a, 'smt', n, 'Smt ' + n)).join('') + '</div></div>' +
        '<div class="field"><label>Hari <small class="faint">(tidak dipilih = semua hari; hari tambahan pekan 2 dst. ikut harinya)</small></label><div class="row gap-s">' + this.HARI.map(h => chip(a, 'hari', h, h)).join('') +
          '<button type="button" class="btn btn-sm btn-ghost" data-a="ruSJ">Senin–Jumat</button></div></div>' +
        '<div class="field"><label>Keterangan (opsional)</label><input class="input" data-ru-ket maxlength="120" value="' + attr(a.ket || '') + '" placeholder="mis. Ruang Ma\'had Ikhwan lantai 2"></div>' +
        '<div class="row"><span class="sp"></span><button class="btn" data-a="ruBatal">Batal</button><button class="btn btn-primary" data-a="ruTerap">' + ic('check') + 'Terapkan</button></div></div>';
    };
    const m = Modal.buka({ title: 'Ruang Ujian Bersama', sub: 'Satu ruang · satu pengawas · tidak dihitung bentrok', icon: 'building', size: 'lg', body: '<div id="ru-isi"></div>',
      foot: '<button class="btn" data-close>Tutup</button><button class="btn btn-primary" data-a="ruSimpan">' + ic('save') + 'Simpan Aturan</button>',
      onChange: (e) => { const t = e.target; if (t.dataset.ruAktif !== undefined) { daftar[+t.dataset.ruAktif].aktif = t.checked; segar(); } },
      onInput: (e) => { if (e.target.dataset.ruKet !== undefined && ed) ed.a.ket = e.target.value; },
      acts: {
        ruBaru: () => { ed = { i: -1, a: kosongBaru() }; segar(); },
        ruContoh: () => { const ada = new Set(daftar.map(r => r.kelas.slice().sort().join('|') + '#' + r.hari.slice().sort().join('|'))); this.contoh().forEach(r => { if (!ada.has(r.kelas.slice().sort().join('|') + '#' + r.hari.slice().sort().join('|'))) daftar.push(r); }); segar(); },
        ruUbah: (b) => { ed = { i: +b.dataset.i, a: JSON.parse(JSON.stringify(daftar[+b.dataset.i])) }; ['kelas', 'smt', 'hari'].forEach(k => { if (!Array.isArray(ed.a[k])) ed.a[k] = []; }); segar(); },
        ruHapus: (b) => { daftar.splice(+b.dataset.i, 1); segar(); },
        ruBatal: () => { ed = null; segar(); },
        ruSJ: () => { ed.a.hari = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat']; segar(); },
        ruTgl: (b) => { const k = b.dataset.k, v = k === 'smt' ? +b.dataset.v : b.dataset.v, l = ed.a[k].map(x => k === 'smt' ? +x : x); ed.a[k] = l.includes(v) ? l.filter(x => x !== v) : l.concat(v); if (k === 'smt') ed.a.smt.sort((x, y) => x - y); segar(); },
        ruTerap: () => { if (!ed.a.kelas.length) return toast('Pilih minimal satu kelas.', 'warn'); if (ed.i < 0) daftar.push(ed.a); else daftar[ed.i] = ed.a; ed = null; segar(); },
        ruSimpan: async (b, e, mm) => {
          if (ed) return toast('Selesaikan dulu aturan yang sedang diubah (Terapkan atau Batal).', 'warn');
          const r = await denganSibuk(b, 'Menyimpan…', () => api('ujian.ruang', { aturan: daftar }));
          if (r.success) { toast(r.message); mm.close(); if (App.cur && App.cur.render) App.cur.render(); }
        }
      } });
    const segar = () => { const el = $('#ru-isi', m.el); if (el) el.innerHTML = tampilan(); };
    segar();
  }
};
const GridJ = {
  /** cfg: {slots, rombel:[{key,label,sub,warna}], isi:Map(rb#slot → [item]), kartu(item), filterHari, mhs(rb)} */
  tabel(cfg) {
    const slots = cfg.filterHari ? cfg.slots.filter(s => s.hari === cfg.filterHari) : cfg.slots, hari = [...new Set(slots.map(s => s.hari))];
    const akhirHari = new Set(); hari.forEach(h => { const l = slots.filter(s => s.hari === h); akhirHari.add(l[l.length - 1].key); });
    let h = '<table class="sg sg-fix ' + (cfg.kelas || '') + '" style="--n:' + Math.max(1, slots.length) + '"><thead><tr><th class="rh" rowspan="2">KELAS / ROMBEL</th>' + hari.map(x => '<th colspan="' + slots.filter(s => s.hari === x).length + '"' + (cfg.merah && cfg.merah.has(x) ? ' class="hr-merah" title="Tanggal merah"' : '') + '>' + (cfg.labelHari ? cfg.labelHari(x) : x) + (cfg.merah && cfg.merah.has(x) ? ' <small>· tanggal merah</small>' : '') + '</th>').join('') + '</tr><tr>' +
      slots.map(s => '<th' + (cfg.merah && cfg.merah.has(s.hari) ? ' class="hr-merah"' : '') + '>S' + s.sesi + '<small>' + s.mulai + '–' + s.selesai + '</small></th>').join('') + '</tr></thead><tbody>';
    cfg.rombel.forEach(rb => {
      h += '<tr><td class="rh"><div class="rb" style="--c:' + attr(rb.warna) + '"><b>' + esc(rb.label) + '</b><small>' + esc(rb.sub || '') + '</small></div></td>' +
        slots.map(s => { const l = cfg.isi.get(rb.key + '#' + s.key) || [], bl = cfg.blok ? cfg.blok(rb, s) : '', mr = cfg.merah && cfg.merah.has(s.hari);
          return '<td class="cell' + (akhirHari.has(s.key) ? ' day-end' : '') + (bl ? ' sg-blok' : '') + (mr ? ' hr-merah' : '') + '" data-rb="' + attr(rb.key) + '" data-s="' + attr(s.key) + '"' + (bl ? ' title="Dibatasi: ' + attr(bl) + '"' : '') + '>' + (l.length ? l.map(cfg.kartu).join('') : '<div class="sg-empty">' + (bl ? ic('lock', 'ic-sm') + 'Dibatasi' : 'Kosong') + '</div>') + '</td>'; }).join('') + '</tr>';
    });
    if (!cfg.rombel.length) h += '<tr><td colspan="' + (slots.length + 1) + '">' + kosong('Belum ada mata kuliah untuk pola ini. Isi Realisasi Kurikulum terlebih dahulu.', 'calplus') + '</td></tr>';
    return h + '</tbody></table>';
  }
};

/* =====================================================================
   GENERATE JADWAL — Kelas Reguler & Kelas Hybrid
   ===================================================================== */
defPage('jadwal', {
  deps: ['Jadwal', 'Realisasi', 'Kurikulum', 'Dosen', 'JamSesi', 'Kelas', 'Prodi', 'Mahasiswa'], refreshTabel: ['Jadwal', 'Realisasi', 'Kurikulum', 'Dosen'],
  st: { pola: 'Reguler', kerja: {}, hari: '', prodi: '', smt: '', warna: true, hlgb: true, sorot: '', sorotBaris: false },
  onParams(p) { this.st.pola = p[0] === 'hybrid' ? 'Hybrid' : p[0] === 'smt7' ? 'Smt7' : 'Reguler'; },
  judulMenu() { return 'Generate Jadwal — ' + (this.st.pola === 'Smt7' ? 'Semester 7 Reguler' : 'Kelas ' + this.st.pola); },
  w() { const p = this.st.pola; if (!this.st.kerja[p]) this.st.kerja[p] = { map: null, kotor: false, alasan: {}, gen: null }; return this.st.kerja[p]; },
  isDirty() { return ['Reguler', 'Hybrid', 'Smt7'].some(p => this.st.kerja[p] && this.st.kerja[p].kotor); },
  dirtyInfo() { const p = ['Reguler', 'Hybrid', 'Smt7'].filter(x => this.st.kerja[x] && this.st.kerja[x].kotor); return { judul: 'Jadwal ' + p.map(x => Dom.polaLabel(x)).join(' & ') + ' belum disimpan', sub: 'Simpan agar jadwal berlaku & mata kuliah menjadi permanen.' }; },
  buang() { ['Reguler', 'Hybrid', 'Smt7'].forEach(p => { if (this.st.kerja[p]) { this.st.kerja[p].map = null; this.st.kerja[p].kotor = false; } }); this.render(); },
  /** Salinan kerja: kunci uid#bagian → {uid, b, hari, sesi, posisi, kunci} */
  siapkan() {
    const w = this.w(), per = App.periode.disusun.key, pola = this.st.pola, units = Dom.units(per).filter(u => u.pola === pola);
    if (w.map && w.kotor) {
      const valid = new Set(); units.forEach(u => { for (let b = 1; b <= u.bagian; b++) { const k = u.id + '#' + b; valid.add(k); if (!w.map.has(k)) w.map.set(k, { k, uid: u.id, b, posisi: 'LUAR', kunci: false }); } });
      [...w.map.keys()].forEach(k => { if (!valid.has(k)) w.map.delete(k); });
      return w;
    }
    const simpan = new Map(); Dom.jadwal(per, pola).forEach(j => simpan.set(j.RealisasiID + '#' + j.Bagian, j));
    w.map = new Map();
    units.forEach(u => { for (let b = 1; b <= u.bagian; b++) { const k = u.id + '#' + b, j = simpan.get(k); w.map.set(k, j && j.Posisi === 'GRID' ? { k, uid: u.id, b, hari: j.Hari, sesi: j.Sesi, posisi: 'GRID', kunci: j.Kunci === 'YA' } : { k, uid: u.id, b, posisi: 'LUAR', kunci: false }); } });
    w.tersimpan = simpan.size > 0;
    return w;
  },
  entriLain() {
    if (this.st.pola === 'Smt7') return [];   /* (v1.9) Semester 7 (Juni–Agustus) terpisah penuh dari jadwal lain */
    const per = App.periode.disusun.key, lain = this.st.pola === 'Reguler' ? 'Hybrid' : 'Reguler', wl = this.st.kerja[lain];
    if (wl && wl.map && wl.kotor) return [...wl.map.values()].filter(x => x.posisi === 'GRID').map(x => ({ uid: x.uid, hari: x.hari, sesi: x.sesi, pola: lain, RealisasiID: x.uid, Hari: x.hari, Sesi: x.sesi }));
    return Dom.jadwal(per, lain).filter(j => j.Posisi === 'GRID').map(j => ({ uid: j.RealisasiID, hari: j.Hari, sesi: j.Sesi, pola: lain, RealisasiID: j.RealisasiID, Hari: j.Hari, Sesi: j.Sesi }));
  },
  hide() { GridView.lepas(); },
  onShow() { GridView.terap(this.el); },
  render() {
    if (this.st.pola === 'Smt7' && !Dom.smt7Cfg(App.periode.disusun.key)) return this.renderSmt7Mati();
    const gul = GridView.ambil(this.el, 'jd|' + this.st.pola + '|' + this.st.hari);
    const s = this.st, pola = s.pola, per = App.periode.disusun.key, w = this.siapkan(), um = Dom.unitMap(per), slots = Dom.slots(pola), labelP = pola === 'Smt7' ? 'Semester 7 Reguler' : 'Kelas ' + pola, s7 = Dom.smt7Cfg(per), nBatas = Dom.batas().filter(a => a && a.aktif !== false).length;
    const items = [...w.map.values()], grid = items.filter(x => x.posisi === 'GRID'), luar = items.filter(x => x.posisi !== 'GRID');
    const cek = Dom.periksa(grid.map(x => ({ uid: x.uid, hari: x.hari, sesi: x.sesi, pola })).concat(this.entriLain()), per, pola);
    this._cek = cek;
    const romAll = Dom.rombelJadwal(per, pola);
    /* (v1.10) sorot dosen: kartu dosen terpilih ditebalkan, lainnya diredupkan; opsional hanya baris kelas yang diajar */
    const sorotRb = s.sorot && s.sorotBaris ? new Set(items.map(x => um.get(x.uid)).filter(u => u && u.dosen.includes(s.sorot)).map(u => u.rombel)) : null;
    const rombel = romAll.filter(r => (!s.prodi || r.prodi === s.prodi) && (!s.smt || String(r.smt) === s.smt) && (!sorotRb || sorotRb.has(r.key))).map(r => ({ key: r.key, label: r.prodi + ' · Smt ' + r.smt + ' (' + r.kelas + ')', sub: Dom.prodiNama(r.prodi) + ' · ' + Dom.mhsRombel(r.prodi, r.angkatan, r.kelas).length + ' mhs', warna: Dom.prodiWarna(r.prodi), prodi: r.prodi, kelas: r.kelas }));
    const isi = new Map(); grid.forEach(x => { const u = um.get(x.uid); if (!u) return; const k = u.rombel + '#' + x.hari + '|' + x.sesi; if (!isi.has(k)) isi.set(k, []); isi.get(k).push(x); });
    const nMasalah = [...cek.masalah.keys()].length, dosenAktif = new Set(grid.flatMap(x => (um.get(x.uid) || { dosen: [] }).dosen));
    const pctPlot = pct(grid.length, items.length);
    const legDosen = [...dosenAktif].slice(0, 8).map(id => '<button class="lg-ds' + (s.sorot === id ? ' on' : '') + '" data-a="sorot" data-v="' + attr(s.sorot === id ? '' : id) + '" title="Sorot kartu dosen ini"><i style="background:' + Dom.warnaDosen(id) + ';border-radius:50%"></i>' + esc(Dom.namaPendek(Dom.dosenNama(id))) + '</button>').join('') + (dosenAktif.size > 8 ? '<span class="faint">+' + (dosenAktif.size - 8) + ' dosen lainnya</span>' : '');
    const nDs = new Map(); items.forEach(x => { const u = um.get(x.uid); if (u) u.dosen.forEach(id => nDs.set(id, (nDs.get(id) || 0) + 1)); });
    if (s.sorot && !nDs.has(s.sorot)) nDs.set(s.sorot, 0);
    const sorotSel = '<select class="input sm" style="width:auto;max-width:280px" data-ch="sorot" title="Sorot (tebalkan) kartu satu dosen untuk melihat sebaran mengajarnya"><option value="">Sorot dosen: — tidak ada —</option>' +
      opsi([...nDs.keys()].map(id => ({ v: id, l: Dom.dosenNama(id) || id, n: nDs.get(id) })).sort((a, b) => norm(a.l).localeCompare(norm(b.l))).map(d => ({ v: d.v, l: d.l + ' (' + d.n + ' sesi)' })), s.sorot) + '</select>';
    const sesiTeks = Dom.sesiPola(pola).length + ' Sesi ' + Dom.polaJam(pola) + (slots.length ? ': ' + slots[0].mulai + ' – ' + slots[slots.length - 1].selesai + ' WIB' : '');
    this.el.innerHTML = kepala({ crumb: ['Proses', 'Generate Jadwal', labelP, 'T.A. ' + App.periode.disusun.ta + ' (' + App.periode.disusun.smt + ')'], judul: 'Generate Jadwal — ' + labelP,
        badge: ' <span class="badge ' + (w.kotor ? 'orange' : w.tersimpan ? 'ok' : '') + ' dot">' + (w.kotor ? 'Draft · ' + pctPlot + '% terplot · belum disimpan' : w.tersimpan ? 'Tersimpan · ' + pctPlot + '% terplot' : 'Belum digenerate') + '</span> <span class="badge info sq">' + esc(Dom.perLabel(per)) + '</span>',
        desc: pola === 'Hybrid' ? 'Pola perkuliahan akhir pekan: Jumat sore–malam & Sabtu untuk kelas Hybrid.' : pola === 'Smt7' ? 'Semester 7 kelas ' + (s7 ? s7.kelas.join(', ') : 'Reguler') + ' · kuliah Juni–Agustus (± 2 bulan) · jam sesi Reguler · terpisah penuh dari jadwal Reguler/Hybrid (tidak dihitung bentrok dengannya).' : 'Kelas Reguler, Ma\'had Aly Ikhwan, dan Ma\'had Aly Akhwat · Senin–Jumat.',
        aksi: '<button class="btn btn-primary" data-a="generate">' + ic('zap') + 'Generate Jadwal</button><button class="btn" data-a="batas" title="Batasan sesi per prodi / kelas yang dipatuhi Generate Jadwal">' + ic('shield') + 'Batasan' + (nBatas ? ' <span class="badge info">' + nBatas + '</span>' : '') + '</button>' + btnRefresh() + '<button class="btn btn-ok" data-a="simpan" ' + (w.kotor ? '' : 'disabled') + '>' + ic('save') + 'Simpan</button><button class="btn" data-a="excel">' + ic('sheet') + 'Simpan Excel</button><button class="btn btn-accent" data-a="cetak">' + ic('printer') + 'Cetak (A4)</button>' }) +
      (pola === 'Smt7' ? '<div class="alert info s7-info">' + ic('cal') + '<div style="flex:1"><b>Jadwal khusus Semester 7 aktif</b> untuk ' + esc(Dom.perLabel(per)) + ' — kelas: <b>' + esc(s7.kelas.join(', ')) + '</b>. Kartu di sini tidak tampil di Generate Jadwal Reguler, dan Generate Ujian ' + esc(App.periode.disusun.smt) + ' tidak menyertakan MK Semester 7.</div><button class="btn btn-sm" data-a="s7Atur">' + ic('edit', 'ic-sm') + 'Ubah kelas</button><button class="btn btn-sm btn-ghost" data-a="s7Mati">Nonaktifkan</button></div>'
        : pola === 'Reguler' && s7 ? '<div class="alert info">' + ic('info') + '<div>Kelas Semester 7 (' + esc(s7.kelas.join(', ')) + ') dijadwalkan terpisah di menu <a href="#/jadwal/smt7">Generate Jadwal → Semester 7 Reguler</a>.</div></div>' : '') +
      '<div class="kpis">' + kpi({ lb: 'Total Sesi Terplot', vl: grid.length + '<small>/ ' + items.length + ' sesi</small>', ic: 'calplus', bar: pctPlot, ft: pctPlot + '% terplot' }) +
      kpi({ lb: 'Konflik / Bentrok Dosen', vl: cek.bentrok + '<small>bentrok</small>', ic: cek.bentrok ? 'alert' : 'shield', cls: cek.bentrok ? 'err' : 'ok', ft: cek.bentrok ? 'Perbaiki kartu bertanda merah' : (nMasalah ? nMasalah + ' catatan ketersediaan' : 'Tervalidasi: tidak ada tumpang tindih') }) +
      kpi({ lb: 'Sesi di Luar Grid', vl: luar.length + '<small>sesi</small>', ic: 'clipboard', cls: luar.length ? 'warn' : '', ft: luar.length ? 'Perlu aksi — tersedia di baki bawah' : 'Semua mata kuliah masuk grid' }) +
      kpi({ lb: 'Dosen Mengajar Aktif', vl: dosenAktif.size + '<small>dosen</small>', ic: 'users', ft: romAll.length + ' kelas/rombel ' + (pola === 'Smt7' ? 'Semester 7' : 'pola ' + pola) }) + '</div>' +
      '<div class="card card-b" style="margin-bottom:14px"><div class="row"><div class="seg"><button data-a="hari" data-v="" class="' + (!s.hari ? 'on' : '') + '">Semua Hari</button>' + Dom.hariPola(pola).map(h => '<button data-a="hari" data-v="' + h + '" class="' + (s.hari === h ? 'on' : '') + '">' + h + '</button>').join('') + '</div><span class="sp"></span>' +
      '<select class="input" style="width:auto" data-ch="prodi"><option value="">Semua Prodi</option>' + opsi(Dom.prodi().map(p => ({ v: p.Kode, l: p.Nama })), s.prodi) + '</select>' +
      '<select class="input" style="width:auto" data-ch="smt"><option value="">Semua Semester</option>' + opsi([...new Set(romAll.map(r => r.smt))].sort((a, b) => a - b).map(x => ({ v: String(x), l: 'Semester ' + x })), s.smt) + '</select></div>' +
      '<div class="row" style="margin-top:10px"><label class="chk"><input type="checkbox" data-ch="warna" ' + (s.warna ? 'checked' : '') + '> Kode Warna Dosen</label><label class="chk"><input type="checkbox" data-ch="hlgb" ' + (s.hlgb ? 'checked' : '') + '> Highlight Gabungan</label>' + sorotSel +
      (s.sorot ? '<label class="chk"><input type="checkbox" data-ch="sorotBaris" ' + (s.sorotBaris ? 'checked' : '') + '> Hanya kelas yang diajar</label>' : '') + '<span class="sp"></span>' +
      '<div class="legend">' + legDosen + '<span>' + ic('lock', 'ic-sm') + ' Slot terkunci</span><span><i style="background:var(--accent)"></i>Kelas gabungan</span><span>' + ic('users', 'ic-sm') + ' 2 dosen (tahfidz)</span></div></div></div>' +
      (s.sorot ? this.sorotInfo(grid, luar, um, pola) : '') +
      '<div class="card' + (s.sorot ? ' sorot' : '') + '" id="jg-root" data-gv="1"><div class="card-h"><h3>' + ic('grid') + 'Matriks Penjadwalan Mingguan (' + esc(sesiTeks) + ')</h3><span class="sp"></span><span class="muted" style="font-size:12.5px">' + ic('grip', 'ic-sm') + ' Seret kartu untuk memindah sesi · klik kanan untuk opsi · layar sentuh: tekan lama lalu geser</span>' + GridView.kontrol() + '</div>' +
      '<div class="sg-wrap">' + GridJ.tabel({ slots, rombel, isi, filterHari: s.hari, kelas: (s.warna ? 'warna ' : '') + (s.hlgb ? 'hl-gb' : '') + GridView.kelas(), kartu: (x) => this.kartu(x, um, cek), blok: nBatas ? (rb, sl) => Dom.batasAlasan(rb.prodi, rb.kelas, pola, sl.hari, sl.sesi) : null }) + '</div>' +
      '<div class="card-h" style="border-top:1px solid var(--border);background:var(--warn-bg)"><h3>' + ic('alert') + 'Mata Kuliah di Luar Grid</h3><span class="badge ' + (luar.length ? 'warn' : 'ok') + '">' + luar.length + ' sesi</span><div class="sub">Dikelompokkan per prodi, semester, dan kelas. Seret kartu ke sel kosong di baris kelasnya, atau tarik kartu dari grid ke sini.</div></div>' +
      '<div class="tray" data-luar="1">' + this.baki(luar, um) + '</div></div>' +
      '<div class="alert info" style="margin-top:14px">' + ic('info') + '<div>Kartu yang dikunci (' + ic('lock', 'ic-sm') + ') tidak akan bergeser saat Generate Jadwal dijalankan ulang. Setelah disimpan, mata kuliah di grid menjadi <b>permanen</b> di Kurikulum.</div></div>';
    if (!this._seret) { this._seret = true; Seret.pasang(this.el, { item: (k) => this.w().map.get(k), bolehJatuh: (it, t) => this.boleh(it, t), alasanTolak: (it, t) => this.alasan(it, t), jatuh: (it, t) => this.jatuh(it, t), menu: (it, x, y) => this.menu(it, x, y) }); }
    GridView.terap(this.el); GridView.pulih(this.el, gul, 'jd|' + s.pola + '|' + s.hari);
    App.savebar(this);
  },
  kartu(x, um, cek) {
    const u = um.get(x.uid); if (!u) return '';
    const m = cek.masalah.get(x.uid + '#' + x.hari + '|' + x.sesi) || [], bentrok = m.some(t => /^Bentrok/.test(t));
    const sksBag = u.bagian > 1 ? (x.b < u.bagian || u.sks % 2 === 0 ? 2 : u.sks % 2) : u.sks;
    const anggota = u.gabung ? Dom.units(App.periode.disusun.key).filter(y => y.gabung === u.gabung && y.id !== u.id) : [];
    return '<div class="sgc' + (u.gabung ? ' gab' : '') + (bentrok ? ' konflik' : m.length ? ' warn' : '') + (this.st.sorot && u.dosen.includes(this.st.sorot) ? ' on-sorot' : '') + '" data-k="' + attr(x.k) + '" style="--dc:' + Dom.warnaDosen(u.dosen[0]) + '" title="' + attr(u.kur.KodeMK + ' · ' + u.kur.NamaMK + '\n' + (Dom.dosenTeks(u) || 'Belum ada dosen') + (m.length ? '\n⚠ ' + m.join('\n⚠ ') : '')) + '">' +
      (x.kunci ? '<span class="lock">' + ic('lock', 'ic-sm') + '</span>' : '') + '<div class="top"><span class="sks">' + sksBag + ' SKS</span>' + (u.bagian > 1 ? '<span class="sks" style="background:var(--surface-3);color:var(--text-2)">' + x.b + '/' + u.bagian + '</span>' : '') +
      (u.gabung ? '<span class="flag gb" title="Gabung dengan ' + attr(anggota.map(y => GabungMK.label(y, u)).join(', ')) + '">' + (GabungMK.campur([u].concat(anggota)) ? 'Gabung MK' : 'Gabung') + '</span>' : '') + (u.tahfidz ? '<span class="flag th">Tahfidz</span>' : '') + '</div>' +
      '<div class="mk">' + esc(u.kur.NamaMK) + '</div><div class="ds">' + (u.dosen.length ? esc(u.dosen.map(d => Dom.namaPendek(Dom.dosenNama(d))).join(' & ')) : '<span style="color:var(--err)">Belum ada dosen</span>') + '</div>' +
      (m.length ? '<div class="why">⚠ ' + esc(m[0]) + '</div>' : '') + (x.posisi !== 'GRID' && this.w().alasan[x.k] ? '<div class="why">' + esc(this.w().alasan[x.k]) + '</div>' : '') + '</div>';
  },
  /** (v1.10) Ringkasan dosen yang disorot: sesi per hari + jeda antar-sesi agar tidak ada jeda yang jauh. */
  sorotInfo(grid, luar, um, pola) {
    const id = this.st.sorot, nama = Dom.dosenNama(id) || id, punya = (x) => { const u = um.get(x.uid); return u && u.dosen.includes(id); };
    const slots = Dom.slots(pola), mnt = (j) => { const a = String(j || '').split(/[.:]/); return (+a[0] || 0) * 60 + (+a[1] || 0); }, lama = (m) => (m >= 60 ? Math.floor(m / 60) + ' jam' : '') + (m % 60 ? ' ' + (m % 60) + ' mnt' : '');
    const g = grid.filter(punya), nLuar = luar.filter(punya).length, slotAda = new Set(g.map(x => x.hari + '|' + x.sesi));
    const hari = Dom.hariPola(pola).map(h => {
      const sl = slots.filter(x => x.hari === h), idx = sl.map((x, i) => slotAda.has(h + '|' + x.sesi) ? i : -1).filter(i => i >= 0);
      if (!idx.length) return null;
      const jeda = []; for (let k = 1; k < idx.length; k++) { const a = idx[k - 1], b = idx[k]; if (b - a > 1) jeda.push({ n: b - a - 1, dari: sl[a], ke: sl[b], m: mnt(sl[b].mulai) - mnt(sl[a].selesai) }); }
      const mk = (sesi) => g.filter(x => x.hari === h && String(x.sesi) === String(sesi)).map(x => um.get(x.uid)).map(u => u.prodi + ' ' + u.smt + ' ' + u.kelas);
      return '<div class="so-h' + (jeda.length ? ' jeda' : '') + '"><b>' + esc(h) + '</b><div class="so-s">' + idx.map(i => '<span class="so-c" title="' + attr(mk(sl[i].sesi).join(', ')) + '">S' + esc(sl[i].sesi) + '<small>' + esc(sl[i].mulai) + '</small></span>').join('') + '</div>' +
        (jeda.length ? jeda.map(j => '<span class="badge warn">Jeda ' + j.n + ' sesi S' + esc(j.dari.sesi) + '→S' + esc(j.ke.sesi) + (j.m > 0 ? ' · ' + esc(lama(j.m).trim()) : '') + '</span>').join(' ') : '<span class="badge ok">Tanpa jeda</span>') + '</div>';
    }).filter(Boolean);
    const nJeda = hari.filter(x => x.includes('so-h jeda')).length;
    return '<div class="card sorot-info" id="sorot-info"><div class="card-h"><h3>' + ic('eye') + 'Sorot: ' + esc(nama) + '</h3><span class="badge info">' + slotAda.size + ' sesi · ' + hari.length + ' hari</span>' + (nLuar ? '<span class="badge warn">' + nLuar + ' di luar grid</span>' : '') +
      (nJeda ? '<span class="badge warn">' + nJeda + ' hari ada jeda</span>' : hari.length ? '<span class="badge ok">Tanpa jeda</span>' : '') + '<span class="sp"></span><button class="btn btn-sm btn-ghost" data-a="sorot" data-v="">' + ic('x', 'ic-sm') + 'Hapus sorotan</button></div>' +
      '<div class="card-b">' + (hari.length ? '<div class="so-list">' + hari.join('') + '</div>' : '<span class="faint">Belum ada sesi dosen ini di grid ' + esc(Dom.polaLabel(pola)) + '.</span>') +
      '<div class="help" style="margin-top:8px">Kartu dosen ini ditebalkan di matriks, kartu lain diredupkan. Seret kartu untuk merapatkan sesi yang berjeda; ringkasan ini ikut diperbarui.</div></div></div>';
  },
  baki(luar, um) {
    if (!luar.length) return '<div class="faint" style="grid-column:1/-1;padding:6px 2px">' + ic('okc', 'ic-sm') + ' Tidak ada mata kuliah di luar grid.</div>';
    const g = groupBy(luar.filter(x => um.get(x.uid)), x => um.get(x.uid).rombel), per = App.periode.disusun.key, cek = this._cek || { masalah: new Map() };
    return [...g.entries()].sort((a, b) => Dom.rombelUrut(um.get(a[1][0].uid), um.get(b[1][0].uid))).map(([rb, l]) => { const u = um.get(l[0].uid);
      return '<div class="tray-grp">' + esc(Dom.rombelLabel(u.prodi, u.angkatan, u.kelas, per, true)) + '</div>' + l.map(x => { const uu = um.get(x.uid); const hint = this.saranSlot(uu);
        return this.kartu(x, um, cek).replace('</div></div>', '</div>' + (hint ? '<div class="t-sub" style="color:var(--accent-h)">' + ic('pin', 'ic-sm') + ' Perlu slot: ' + esc(hint) + '</div>' : '') + '</div>'); }).join(''); }).join('');
  },
  saranSlot(u) { const d = DB.get('Dosen', 'ID', u.dosen[0]); if (!d) return ''; const set = Dom.sedia(d, u.pola); return [...set].slice(0, 3).map(k => k.replace('|', ' S')).join(', ') + (set.size > 3 ? '…' : ''); },
  boleh(it, t) {
    if (t.luar) return it.posisi === 'GRID';
    const u = Dom.unitMap(App.periode.disusun.key).get(it.uid); if (!u || u.rombel !== t.rb) return false;
    if (this.batasTolak(it, t)) return false;   /* (v1.9) sel di luar batasan jadwal kelas/prodi (termasuk kelas gabungannya) */
    const lain = [...this.w().map.values()].filter(x => x.posisi === 'GRID' && x.k !== it.k && x.hari + '|' + x.sesi === t.slot && Dom.unitMap(App.periode.disusun.key).get(x.uid).rombel === t.rb);
    return !lain.some(x => x.kunci);
  },
  alasan(it, t) { if (t.luar) return 'Kartu sudah di luar grid.'; const u = Dom.unitMap(App.periode.disusun.key).get(it.uid); if (u && u.rombel !== t.rb) return 'Kartu hanya dapat dipindah di baris kelasnya sendiri (' + u.prodi + ' ' + u.kelas + ').'; const bt = this.batasTolak(it, t); if (bt) return 'Tidak dapat diletakkan — di luar batasan jadwal: ' + bt; return 'Sel itu berisi kartu terkunci.'; },
  /** (v1.9) Alasan sel tujuan dilarang batasan jadwal untuk kartu ini & anggota gabungnya ('' = boleh). */
  batasTolak(it, t) {
    if (!t || t.luar || !t.slot) return '';
    const per = App.periode.disusun.key, um = Dom.unitMap(per), u = um.get(it.uid); if (!u) return '';
    const [hari, sesi] = t.slot.split('|'), grup = u.gabung ? Dom.units(per).filter(x => x.gabung === u.gabung) : [u];
    for (const x of grup) { const a = Dom.batasAlasan(x.prodi, x.kelas, x.pola, hari, sesi); if (a) return (x.id === u.id ? '' : x.prodi + ' ' + x.kelas + ': ') + a; }
    return '';
  },
  /** Pindah (dengan tukar bila sel terisi); anggota gabung ikut pindah. */
  jatuh(it, t) {
    const w = this.w(), um = Dom.unitMap(App.periode.disusun.key), u = um.get(it.uid);
    const pindah = (x, hari, sesi, posisi) => { const lama = { hari: x.hari, sesi: x.sesi, posisi: x.posisi }; x.hari = hari; x.sesi = sesi; x.posisi = posisi; return lama; };
    const anggota = u.gabung ? [...w.map.values()].filter(x => x.k !== it.k && x.b === it.b && (um.get(x.uid) || {}).gabung === u.gabung) : [];
    if (t.luar) { [it].concat(anggota).forEach(x => pindah(x, '', '', 'LUAR')); }
    else {
      const [hari, sesi] = t.slot.split('|');
      const grupK = new Set([it].concat(anggota).map(x => x.k));
      for (const x of [it].concat(anggota)) {
        const ux = um.get(x.uid);
        /* (v1.5) anggota grup (gabung MK di kelas yang sama) tidak saling menukar */
        const occ = [...w.map.values()].filter(y => y.posisi === 'GRID' && !grupK.has(y.k) && y.hari === hari && String(y.sesi) === sesi && (um.get(y.uid) || {}).rombel === ux.rombel);
        if (occ.some(y => y.kunci)) { toast('Kelas ' + ux.prodi + ' ' + ux.kelas + ' memiliki kartu terkunci di slot itu.', 'warn'); return; }
        const lama = pindah(x, hari, sesi, 'GRID');
        occ.forEach(y => { if (lama.posisi === 'GRID') pindah(y, lama.hari, lama.sesi, 'GRID'); else pindah(y, '', '', 'LUAR'); });
      }
    }
    w.kotor = true; delete w.alasan[it.k]; this.render();
  },
  menu(it, x, y) {
    const per = App.periode.disusun.key, u = Dom.unitMap(per).get(it.uid); if (!u) return;
    const items = [{ head: u.kur.KodeMK + ' · ' + u.kur.NamaMK }, { label: u.tahfidz ? 'Ganti dosen (2 dosen tahfidz)…' : 'Ganti dosen…', icon: 'user', fn: () => this.gantiDosen(u) },
      { label: u.gabung ? 'Atur gabung kelas…' : 'Gabung dengan kelas lain…', icon: 'merge', fn: () => this.gabung(u, it), dis: u.sks < 2 },
      { label: u.gabung && GabungMK.campur(Dom.units(per).filter(y => y.gabung === u.gabung)) ? 'Atur gabung MK (dosen sama)…' : 'Gabung MK lain · dosen sama…', icon: 'merge', fn: () => this.gabungMK(u, it), dis: !u.dosen.length },
      u.gabung ? { label: 'Lepas gabung', icon: 'x', fn: () => this.lepasGabung(u) } : null,
      { sep: true }, { label: it.kunci ? 'Buka kunci posisi' : 'Kunci posisi', icon: it.kunci ? 'unlock' : 'lock', fn: () => { it.kunci = !it.kunci; if (it.posisi !== 'GRID') it.kunci = false; this.w().kotor = true; this.render(); }, dis: it.posisi !== 'GRID' },
      { label: 'Pindahkan ke luar grid', icon: 'arrowl', fn: () => { if (it.kunci) return toast('Buka kunci terlebih dahulu.', 'info'); this.jatuh(it, { luar: true }); }, dis: it.posisi !== 'GRID' },
      { label: 'Lihat di Realisasi Kurikulum', icon: 'ext', fn: () => App.nav('realisasi', { q: u.kur.KodeMK }) }].filter(Boolean);
    Ctx.buka(x, y, items);
  },
  async simpanRealisasi(ubah, pesan) {
    const r = await api('realisasi.simpan', { ubah });
    if (r.success) toast(pesan || 'Tersimpan & tersinkron ke Realisasi Kurikulum.');
    return r;
  },
  gantiDosen(u, perKey) {
    const perG = perKey || App.periode.disusun.key;
    const opt = (cur, kec) => '<option value="">— pilih —</option>' + Dom.dosenPola(u.pola).filter(d => d.ID !== kec).map(d => { const n = Dom.sedia(d, u.pola).size; return '<option value="' + attr(d.ID) + '"' + (d.ID === cur ? ' selected' : '') + '>' + esc(d.Nama) + ' · ' + n + ' sesi</option>'; }).join('');
    Modal.buka({ title: 'Ganti dosen pengampu', sub: esc(u.kur.NamaMK) + ' · ' + esc(Dom.rombelLabel(u.prodi, u.angkatan, u.kelas, perG)), icon: 'user',
      body: '<div class="alert info">' + ic('swap') + '<div>Perubahan langsung tersimpan dan tersinkron dua arah ke Realisasi Kurikulum' + (u.gabung ? ' (berlaku untuk semua kelas gabungan)' : '') + '.</div></div><div class="stack"><div class="field"><label>' + (u.tahfidz ? 'Dosen 1' : 'Dosen pengampu') + '</label><select class="input" id="gd-1">' + opt(u.r.Dosen1, '') + '</select></div>' +
        (u.tahfidz ? '<div class="field"><label>Dosen 2 (tahfidz)</label><select class="input" id="gd-2">' + opt(u.r.Dosen2, '') + '</select></div>' : '') + '</div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('save') + 'Simpan</button>',
      acts: { ok: async (b, e, m) => {
        const d1 = $('#gd-1', m.el).value, d2 = u.tahfidz ? $('#gd-2', m.el).value : '';
        if (d2 && d2 === d1) return toast('Dosen 1 dan Dosen 2 tidak boleh sama.', 'err');
        const ids = u.gabung ? Dom.units(perG).filter(x => x.gabung === u.gabung).map(x => x.id) : [u.id];
        const r = await denganSibuk(b, 'Menyimpan…', () => this.simpanRealisasi(ids.map(id => Object.assign({ ID: id, Dosen1: d1 }, u.tahfidz ? { Dosen2: d2 } : {}))));
        if (r.success) m.close();
      } } });
  },
  gabung(u, it) {
    const kand = Pages.realisasi.kandidatGabung(u);
    if (!kand.length) return toast('Tidak ada kelas lain dengan mata kuliah yang sama di pola ini.', 'warn');
    Modal.buka({ title: 'Gabung kelas', sub: esc(u.kur.NamaMK), icon: 'merge',
      body: '<p class="muted" style="margin-bottom:10px">Kelas terpilih akan diajar bersama di slot yang sama oleh dosen ' + esc(Dom.dosenTeks(u) || '—') + '.</p><div class="stack" style="gap:8px">' + kand.map(x => '<label class="chk card card-b" style="padding:10px 12px"><input type="checkbox" value="' + x.id + '" ' + (u.gabung && x.gabung === u.gabung ? 'checked' : '') + '><div><b>' + esc(Dom.rombelLabel(x.prodi, x.angkatan, x.kelas, App.periode.disusun.key, true)) + '</b><div class="t-sub">' + esc(x.kur.KodeMK) + ' · ' + esc(Dom.dosenTeks(x) || 'belum ada dosen') + '</div></div></label>').join('') + '</div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('merge') + 'Simpan Gabung</button>',
      acts: { ok: async (b, e, m) => {
        const pilih = $$('input:checked', m.el).map(i => i.value); if (!pilih.length) return toast('Pilih minimal satu kelas.', 'warn');
        const g = u.gabung || 'G' + u.id;
        const r = await denganSibuk(b, 'Menyimpan…', () => this.simpanRealisasi([{ ID: u.id, Gabung: g }].concat(pilih.map(id => ({ ID: id, Gabung: g, Dosen1: u.r.Dosen1, Dosen2: u.r.Dosen2 }))), 'Kelas digabung & tersinkron ke Realisasi Kurikulum.'));
        if (!r.success) return;
        m.close();
        if (it.posisi === 'GRID') this.jatuh(it, { rb: u.rombel, slot: it.hari + '|' + it.sesi });
      } } });
  },
  /** (v1.5) Gabung MK berbeda nama yang diampu dosen sama → satu waktu; kartu anggota ditarik ke slot kartu ini. */
  async gabungMK(u, it) {
    const val = x => ({ Gabung: x.gabung || '', Dosen1: x.r.Dosen1 || '', Dosen2: x.r.Dosen2 || '' }), kand = Pages.realisasi.kandidatDosen(u);
    if (!kand.length && !u.gabung) return toast('Tidak ada mata kuliah lain yang diampu ' + (Dom.dosenTeks(u) || 'dosen ini') + ' di pola ' + u.pola + '.', 'warn');
    const pilih = await GabungMK.dialog(u, kand, x => x.gabung, u.gabung); if (pilih === null) return;
    const ubah = GabungMK.perubahan(u, pilih, val);
    const r = await this.simpanRealisasi(ubah, pilih.length ? 'MK digabung dalam satu waktu & tersinkron ke Realisasi Kurikulum.' : 'Gabung dilepas.');
    if (!r.success || !pilih.length) return;
    const w = this.w(), cur = w.map.get(it.k) || it;
    if (cur.posisi === 'GRID') this.jatuh(cur, { rb: u.rombel, slot: cur.hari + '|' + cur.sesi });
  },
  async lepasGabung(u) {
    const ang = Dom.units(App.periode.disusun.key).filter(x => x.gabung === u.gabung);
    const ubah = ang.length <= 2 ? ang.map(x => ({ ID: x.id, Gabung: '' })) : [{ ID: u.id, Gabung: '' }];
    await this.simpanRealisasi(ubah, 'Gabung kelas dilepas.');
  },
  /** (v1.9) Menu Semester 7 Reguler belum aktif untuk periode yang disusun. */
  renderSmt7Mati() {
    const per = App.periode.disusun.key, d = App.periode.disusun, kelasR = Dom.kelas().filter(k => k.Pola === 'Reguler'), def = kelasR.filter(k => /reguler/i.test(k.Nama)).map(k => k.Nama);
    const units7 = Dom.units(per).filter(u => u.smt === 7 && Dom.kelasPola(u.kelas) === 'Reguler'), rb7 = [...new Set(units7.map(u => u.prodi + ' ' + u.kelas))];
    this.el.innerHTML = kepala({ crumb: ['Proses', 'Generate Jadwal', 'Semester 7 Reguler'], judul: 'Generate Jadwal — Semester 7 Reguler', desc: 'Semester 7 kelas Reguler kuliah Juni–Agustus (± 2 bulan). Jadwalnya disusun terpisah dari jadwal Reguler September–Januari.' }) +
      '<div class="card card-b" style="max-width:860px">' + (d.smt !== 'Ganjil'
        ? kosong('Semester 7 berada pada periode <b>Ganjil</b>. Periode yang sedang disusun: <b>' + esc(Dom.perLabel(per)) + '</b> — belum ada kelas semester 7.<br>Saat menyusun Ganjil berikutnya (mode persiapan), buka menu ini kembali untuk mengaktifkannya.', 'cal')
        : '<div class="row" style="align-items:flex-start"><div class="ik-kotak">' + ic('cal') + '</div><div style="flex:1;min-width:260px"><b style="font-size:16px">Aktifkan jadwal khusus Semester 7 untuk ' + esc(Dom.perLabel(per)) + '</b>' +
          '<p class="muted" style="margin:6px 0 10px">Kelas Semester 7 yang dipilih dikeluarkan dari Generate Jadwal Reguler dan disusun di sini (jam sesi &amp; ketersediaan dosen pola Reguler). Bentrok dosen hanya diperiksa di antara kelas Semester 7. Bila sudah ada jadwal tersimpan untuk kelas itu, posisinya ikut dipindahkan.</p>' +
          '<div class="field"><label>Kelas yang ikut</label><div class="row gap-s">' + kelasR.map(k => '<label class="chk"><input type="checkbox" class="s7-kl" value="' + attr(k.Nama) + '" ' + (def.includes(k.Nama) || !def.length ? 'checked' : '') + '> ' + esc(k.Nama) + '</label>').join('') + '</div></div>' +
          '<div class="help" style="margin:8px 0 12px">' + (rb7.length ? 'Rombel semester 7 saat ini: ' + esc(rb7.join(', ')) + ' (' + units7.length + ' MK).' : 'Belum ada MK semester 7 yang dicentang di Kurikulum — aktivasi tetap dapat dilakukan lebih dulu.') + '</div>' +
          '<button class="btn btn-primary" data-a="s7Aktif">' + ic('check') + 'Aktifkan Semester 7 Reguler</button></div></div>') + '</div>';
    App.savebar(this);
  },
  smt7Dialog(btn) {
    const per = App.periode.disusun.key, cfg = Dom.smt7Cfg(per) || { kelas: [] }, kelasR = Dom.kelas().filter(k => k.Pola === 'Reguler');
    Modal.buka({ title: 'Kelas Semester 7 Reguler', sub: Dom.perLabel(per), icon: 'cal', body: '<div class="stack"><div class="row gap-s">' + kelasR.map(k => '<label class="chk"><input type="checkbox" class="s7-kd" value="' + attr(k.Nama) + '" ' + (cfg.kelas.includes(k.Nama) ? 'checked' : '') + '> ' + esc(k.Nama) + '</label>').join('') + '</div><div class="help">Kelas yang dilepas kembali ke Generate Jadwal Reguler (posisi tersimpannya ikut dipindahkan).</div></div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('save') + 'Simpan</button>',
      acts: { ok: async (b, e, m) => { const kls = $$('.s7-kd:checked', m.el).map(c => c.value); if (!kls.length) return toast('Pilih minimal satu kelas (atau gunakan Nonaktifkan).', 'warn'); if (await this.smt7Kirim(b, true, kls)) m.close(); } } });
  },
  async smt7Kirim(btn, aktif, kelas) {
    const kirim = (pk) => api('smt7.atur', { aktif, kelas, base: pk ? undefined : { Jadwal: DB.ver.Jadwal } }, { silent: true });
    let r = await denganSibuk(btn, 'Menyimpan…', () => kirim(false));
    if (r.code === 'CONFLICT') r = await tanganiKonflik(r, () => kirim(true));
    if (!r.success) { if (r.code !== 'CONFLICT') toast(r.message, 'err'); return false; }
    ['Reguler', 'Smt7'].forEach(p => { if (this.st.kerja[p]) { this.st.kerja[p].map = null; this.st.kerja[p].kotor = false; } });
    toast(r.message); this.render(); return true;
  },
  acts: {
    hari(b) { this.st.hari = b.dataset.v; this.render(); },
    sorot(b) { this.st.sorot = b.dataset.v || ''; this.render(); },
    batas() { BatasJadwal.dialog(this.st.pola === 'Hybrid' ? 'Hybrid' : 'Reguler'); },
    s7Atur(b) { this.smt7Dialog(b); },
    async s7Aktif(b) { const kls = $$('.s7-kl:checked', this.el).map(c => c.value); if (!kls.length) return toast('Pilih minimal satu kelas.', 'warn'); await this.smt7Kirim(b, true, kls); },
    async s7Mati(b) {
      if (this.isDirty() && !(await konfirmasi('Ada jadwal yang belum disimpan. Buang perubahan itu dan lanjutkan?', { danger: true, ok: 'Buang & lanjut' }))) return;
      if (!(await konfirmasi('Nonaktifkan jadwal khusus Semester 7 untuk ' + esc(Dom.perLabel(App.periode.disusun.key)) + '?\nKelasnya kembali ke Generate Jadwal Reguler; posisi jadwal yang sudah tersimpan ikut dipindahkan (periksa bentrok di grid Reguler).', { ok: 'Nonaktifkan' }))) return;
      await this.smt7Kirim(b, false, []);
    },
    async generate(b) {
      const w = this.w(), pola = this.st.pola, per = App.periode.disusun.key;
      const units = Dom.units(per).filter(u => u.pola === pola), tanpa = units.filter(u => !u.dosen.length).length;
      if (!units.length) return toast('Belum ada mata kuliah ' + (pola === 'Smt7' ? 'Semester 7' : 'pola ' + pola) + '. Isi Kurikulum & Realisasi terlebih dahulu.', 'warn');
      const adaManual = [...w.map.values()].some(x => x.posisi === 'GRID');
      if (adaManual && !(await konfirmasi('Generate ulang akan menyusun kembali semua kartu yang <b>tidak terkunci</b>. Kartu terkunci tetap di tempatnya.' + (tanpa ? '\n\n' + tanpa + ' mata kuliah belum memiliki dosen dan akan ditaruh di luar grid.' : ''), { ok: 'Generate ulang', icon: 'zap' }))) return;
      const kunci = [...w.map.values()].filter(x => x.kunci && x.posisi === 'GRID').map(x => ({ RealisasiID: x.uid, Bagian: x.b, Hari: x.hari, Sesi: x.sesi }));
      const r = await denganSibuk(b, 'Menyusun…', () => api('jadwal.generate', { pola, kunci, lain: this.entriLain().map(e => ({ RealisasiID: e.uid, Hari: e.hari, Sesi: e.sesi })) }));
      if (!r.success) return;
      w.map.forEach(x => { if (!x.kunci) { x.posisi = 'LUAR'; x.hari = ''; x.sesi = ''; } });
      w.alasan = {};
      r.data.tempat.forEach(t => { const x = w.map.get(t.RealisasiID + '#' + t.Bagian); if (x) { x.hari = t.Hari; x.sesi = String(t.Sesi); x.posisi = 'GRID'; x.kunci = t.Kunci === 'YA' || x.kunci; } });
      r.data.luar.forEach(l => { w.alasan[l.RealisasiID + '#' + l.Bagian] = l.Alasan; });
      w.kotor = true; this.render();
      toast(r.message + ' (' + r.data.iterasi + ' percobaan, ' + r.data.ms + ' ms). Periksa lalu tekan Simpan.', r.data.luar.length ? 'warn' : 'ok');
    },
    simpan(b) { this.simpan(b); },
    async excel() {
      const s = this.st, pola = s.pola, per = App.periode.disusun.key, um = Dom.unitMap(per), slots = Dom.slots(pola), w = this.siapkan(), items = [...w.map.values()];
      const rombel = Dom.rombelJadwal(per, pola), grid = [['Prodi · Smt · Kelas'].concat(slots.map(x => x.hari + ' S' + x.sesi + ' (' + x.mulai + '–' + x.selesai + ')'))];
      rombel.forEach(rb => grid.push([rb.prodi + ' Smt ' + rb.smt + ' ' + rb.kelas].concat(slots.map(sl => items.filter(x => x.posisi === 'GRID' && x.hari + '|' + x.sesi === sl.key && um.get(x.uid).rombel === rb.key).map(x => { const u = um.get(x.uid); return u.kur.NamaMK + ' — ' + Dom.dosenTeks(u); }).join('\n')))));
      const daftar = [['Prodi', 'Kelas', 'Smt', 'Kode MK', 'Mata Kuliah', 'SKS', 'Bagian', 'Hari', 'Sesi', 'Jam', 'Dosen', 'Gabung', 'Posisi', 'Kunci']];
      items.forEach(x => { const u = um.get(x.uid); if (!u) return; daftar.push([Dom.prodiNama(u.prodi), u.kelas, u.smt, u.kur.KodeMK, u.kur.NamaMK, u.sks, x.b + '/' + u.bagian, x.hari || '', x.sesi || '', x.hari ? Dom.jamSlot(pola, x.hari, x.sesi) : '', Dom.dosenTeks(u), u.gabung ? 'Ya' : '', x.posisi === 'GRID' ? 'Di grid' : 'Luar grid', x.kunci ? 'Ya' : '']); });
      await Excel.tulis('Jadwal ' + Dom.polaLabel(pola) + ' ' + Dom.perLabel(per).replace('/', '-'), [{ nama: 'Grid ' + (pola === 'Smt7' ? 'Smt7' : pola), rows: grid, lebar: [26].concat(slots.map(() => 30)) }, { nama: 'Daftar', rows: daftar, lebar: [24, 16, 5, 10, 36, 5, 7, 9, 5, 12, 34, 7, 10, 6] }]);
    },
    cetak() {
      const pola = this.st.pola, per = App.periode.disusun.key, w = this.siapkan();
      const entri = [...w.map.values()].filter(x => x.posisi === 'GRID').map(x => ({ RealisasiID: x.uid, Hari: x.hari, Sesi: x.sesi }));
      if (!entri.length) return toast('Grid masih kosong. Jalankan Generate Jadwal terlebih dahulu.', 'warn');
      Cetak.buka({ judul: 'Pratinjau — Jadwal ' + Dom.polaLabel(pola), sub: Dom.perLabel(per) + (w.kotor ? ' · draf belum disimpan' : ''), periode: per, folder: 'Jadwal', prefix: 'JDW', jenis: 'JADWAL_SELURUH',
        namaFile: 'Seluruh Jadwal ' + Dom.polaLabel(pola) + ' — ' + Dom.perLabel(per).replace('/', '-'), orientasi: 'landscape', bisaOrientasi: false, tata: 'JADWAL', tataMenu: 'seluruh',   /* (v1.18) panel Tata Letak */
        buat: (ctx) => [Doc.jadwalSeluruh(pola, per, ctx, { entri })], dok: { judul: 'Seluruh Jadwal ' + pola + ' ' + Dom.perLabel(per), ringkasan: { pola } } });
    }
  },
  ch: { prodi(t) { this.st.prodi = t.value; this.render(); }, smt(t) { this.st.smt = t.value; this.render(); }, warna(t) { this.st.warna = t.checked; this.render(); }, hlgb(t) { this.st.hlgb = t.checked; this.render(); },
    sorot(t) { this.st.sorot = t.value; this.render(); }, sorotBaris(t) { this.st.sorotBaris = t.checked; this.render(); } },
  async simpan(btn) {
    const hasil = [];
    for (const pola of ['Reguler', 'Hybrid', 'Smt7']) {
      const w = this.st.kerja[pola]; if (!w || !w.kotor) continue;
      const entri = [...w.map.values()].map(x => ({ RealisasiID: x.uid, Bagian: x.b, Hari: x.hari || '', Sesi: x.sesi || '', Posisi: x.posisi === 'GRID' ? 'GRID' : 'LUAR', Kunci: x.kunci ? 'YA' : 'TIDAK' }));
      const kirim = (pk) => api('jadwal.simpan', { pola, entri, base: { Jadwal: DB.ver.Jadwal }, paksa: !!pk }, { silent: true });
      let r = await denganSibuk(btn, 'Menyimpan…', () => kirim(false));
      if (r.code === 'CONFLICT') r = await tanganiKonflik(r, () => kirim(true));
      if (!r.success) { if (r.code !== 'CONFLICT') toast(r.message, 'err'); return false; }
      w.kotor = false; w.map = null; hasil.push(r.message);
    }
    if (hasil.length) toast(hasil.join('\n'));
    this.render(); return true;
  }
});

/* =====================================================================
   GENERATE UJIAN (UTS & UAS)
   ===================================================================== */
defPage('ujian', {
  deps: ['Ujian', 'Jadwal', 'Realisasi', 'Kurikulum', 'Dosen', 'Pengaturan', 'JamSesi'], refreshTabel: ['Ujian', 'Jadwal', 'Realisasi'],
  st: { jenis: 'UTS', pola: 'Reguler', kerja: {}, per: '', prodi: '', smt: '', kelas: '', hari: '', sorot: '', sorotBaris: false },
  /* (v1.6) Generate Ujian dapat dibuka untuk semester berjalan (mis. UAS Ganjil) saat semester berikutnya sedang disusun. */
  perPilihan() { const p = App.periode; return p.persiapan ? [p.berjalan.key, p.disusun.key] : [p.disusun.key]; },
  per() {
    const l = this.perPilihan();
    if (!l.includes(this.st.per)) { const p = App.periode; this.st.per = p.persiapan && !Dom.adaJadwal(p.disusun.key) && Dom.adaJadwal(p.berjalan.key) ? p.berjalan.key : p.disusun.key; }
    return this.st.per;
  },
  kerjaKotor() { return Object.keys(this.st.kerja).filter(k => this.st.kerja[k] && this.st.kerja[k].kotor); },
  w() { const k = this.per() + '|' + this.st.jenis; if (!this.st.kerja[k]) this.st.kerja[k] = { map: null, kotor: false }; return this.st.kerja[k]; },
  isDirty() { return this.kerjaKotor().length > 0; },
  dirtyInfo() { return { judul: 'Jadwal ujian ' + this.kerjaKotor().map(k => k.split('|')[1] + ' ' + Dom.perLabel(k.split('|')[0])).join(' & ') + ' belum disimpan', sub: '' }; },
  buang() { Object.keys(this.st.kerja).forEach(k => { this.st.kerja[k].map = null; this.st.kerja[k].kotor = false; }); this.render(); },
  pemilihPer() {
    const l = this.perPilihan(); if (l.length < 2) return '';
    const p = App.periode, cur = this.per();
    return '<div class="card card-b uj-per" style="margin-bottom:14px"><div class="row"><span class="lbl">' + ic('cal', 'ic-sm') + ' PERIODE UJIAN:</span><div class="seg">' + l.map(k => { const ber = k === p.berjalan.key, ada = Dom.adaJadwal(k);
      return '<button data-a="perU" data-v="' + attr(k) + '" class="' + (k === cur ? 'on' : '') + '">' + esc(Dom.perLabel(k)) + ' <small>(' + (ber ? 'Berjalan' : 'Sedang disusun') + (ada ? '' : ' · belum ada jadwal') + ')</small></button>'; }).join('') + '</div><span class="sp"></span>' +
      '<span class="muted" style="font-size:12.5px">' + (cur === p.berjalan.key ? 'Jadwal ujian semester berjalan — data penyusunan ' + esc(Dom.perLabel(p.disusun.key)) + ' (kurikulum, pengampu, jadwal) tetap aman dan tidak berubah.' : 'Pilih ' + esc(Dom.perLabel(p.berjalan.key)) + ' untuk menyusun / mencetak UTS–UAS semester yang sedang berjalan.') + '</span></div></div>';
  },
  siapkan() {
    const w = this.w(), per = this.per();
    if (w.map && w.kotor) return w;
    w.map = new Map();
    DB.rows('Ujian').filter(j => j.TA + ' ' + j.Semester === per && j.Jenis === this.st.jenis).forEach(j => w.map.set(j.RealisasiID, { k: j.RealisasiID, uid: j.RealisasiID, pola: j.Pola, hari: j.Hari, sesi: j.Sesi, catatan: j.Catatan, posisi: 'GRID', pengawas: j.Pengawas || '', gabung: j.Gabung || '', sifat: j.Sifat || '', sifatKet: j.SifatKet || '' }));
    return w;
  },
  hide() { GridView.lepas(); },
  onShow() { GridView.terap(this.el); },
  render() {
    const gul = GridView.ambil(this.el, 'uj|' + this.st.jenis + '|' + this.st.pola);
    const s = this.st, per = this.per(), po = Dom.perObj(per), adaJ = Dom.adaJadwal(per), um = Dom.unitMap(per);
    const head = kepala({ crumb: ['Proses', 'Generate Ujian', 'T.A. ' + po.ta + ' (' + po.smt + ')'], judul: 'Generate Ujian (UTS &amp; UAS)', badge: ' <span class="badge info sq">' + esc(Dom.perLabel(per)) + '</span>' + (App.periode.persiapan && per === App.periode.berjalan.key ? ' <span class="badge ok dot">Semester berjalan</span>' : ''),
      desc: 'Penyusunan jadwal ujian otomatis yang mengikuti jadwal perkuliahan. Semua mata kuliah dianggap 2 SKS (90 menit); mata kuliah tahfidz tidak ditampilkan.',
      aksi: btnRefresh() + '<button class="btn btn-ok" data-a="simpan" ' + (this.isDirty() ? '' : 'disabled') + '>' + ic('save') + 'Simpan</button><button class="btn" data-a="excel" ' + (adaJ ? '' : 'disabled') + '>' + ic('sheet') + 'Simpan Excel</button><button class="btn btn-accent" data-a="cetak" ' + (adaJ ? '' : 'disabled') + '>' + ic('printer') + 'Cetak (A4)</button><button class="btn" data-a="cetakKelas" ' + (adaJ ? '' : 'disabled') + ' title="Satu lembar per kelas untuk dibagikan ke grup kelas">' + ic('printer') + 'Cetak per Kelas</button><button class="btn btn-primary" data-a="generate" ' + (adaJ ? '' : 'disabled') + '>' + ic('zap') + 'Generate Ujian Otomatis</button>' });
    if (!adaJ) { this.el.innerHTML = head + this.pemilihPer() + '<div class="card card-b">' + kosong('<b>Generate Ujian aktif setelah Generate Jadwal disimpan.</b><br>Susun dan simpan jadwal perkuliahan ' + esc(Dom.perLabel(per)) + ' terlebih dahulu.<br><br><button class="btn btn-primary" data-a="nav" data-to="jadwal/reguler">' + ic('calplus') + 'Buka Generate Jadwal</button>', 'lock') + '</div>'; return; }
    const w = this.siapkan(), items = [...w.map.values()], pola = s.pola;
    const nonTahfidz = Dom.units(per).filter(u => !u.tahfidz && u.pola !== 'Smt7' && Dom.jadwalGrid(per).has(u.id)), tahfidz = Dom.units(per).filter(u => u.tahfidz && u.pola !== 'Smt7');
    const sesiUtama = items.filter(x => x.pola === 'Reguler' && (um.get(x.uid) || {}).prodi !== 'IAT'), pctUtama = pct(sesiUtama.filter(x => +x.sesi <= 2).length, sesiUtama.length);
    const en = items.map(x => ({ uid: x.uid, hari: x.hari, sesi: x.sesi, pola: x.pola, gabung: x.gabung || '', sifat: x.sifat || '', pengawas: x.pengawas || '' }));
    const cek = Dom.periksa(en, per, null, true);   /* (v1.15) ujian Tugas tidak dihitung bentrok; (v1.16) penguji yang diwakili pengawas lain juga tidak */
    /* (v1.12) pengawas yang sama di dua ruang pada slot yang sama (kecuali satu grup gabung ujian) */
    /* (v1.17) ruang: kartu satu gabung ujian / satu aturan ruang bersama di slot yang sama → satu pengawas, tidak bentrok */
    const ruang = Dom.ruangPeta(en, per), ruangAng = new Map(); this._ruang = ruang;
    items.forEach(x => { const r = ruang.get(x.uid); if (!r) return; if (!ruangAng.has(r)) ruangAng.set(r, []); ruangAng.get(r).push(x); });
    const pgw = new Map(); items.forEach(x => { if (!x.pengawas || x.sifat === 'TUGAS') return; const k = x.pengawas + '|' + x.pola + '|' + x.hari + '|' + x.sesi; if (!pgw.has(k)) pgw.set(k, []); pgw.get(k).push(x); });
    pgw.forEach(l => { if (new Set(l.map(x => ruang.get(x.uid) || x.gabung || x.k)).size < 2) return; l.forEach(x => { const kk = x.uid + '#' + x.hari + '|' + x.sesi; if (!cek.masalah.has(kk)) cek.masalah.set(kk, []); cek.masalah.get(kk).push('Pengawas ' + Dom.pengawasNama(x.pengawas) + ' juga mengawasi kelas lain di slot ini'); }); });
    const itP = items.filter(x => x.pola === pola), tambah = this.hariTambah(per, pola, itP), slots = Dom.ujianSlotsPlus(pola, tambah), dasarH = new Set(Dom.ujianSlots(pola).map(x => x.hari));
    if (s.hari && !slots.some(x => x.hari === s.hari)) s.hari = '';
    const pu = Pages['cetak-hadir-ujian'], mulai = pu && pu.mulai ? pu.mulai(per, s.jenis) : '';
    /* (v1.14) filter prodi / semester / kelas + sorot dosen (penguji atau pengawas) */
    const romAll = [...new Map(itP.map(x => um.get(x.uid)).filter(Boolean).map(u => [u.rombel, u])).values()].sort(Dom.rombelUrut);
    const sorotRb = s.sorot && s.sorotBaris ? new Set(itP.filter(x => this.peranSorot(x, um)).map(x => um.get(x.uid).rombel)) : null;
    const rombel = romAll.filter(u => (!s.prodi || u.prodi === s.prodi) && (!s.smt || String(u.smt) === s.smt) && (!s.kelas || u.kelas === s.kelas) && (!sorotRb || sorotRb.has(u.rombel)))
      .map(u => ({ key: u.rombel, label: u.prodi + ' · Smt ' + u.smt + ' (' + u.kelas + ')', sub: Dom.prodiNama(u.prodi), warna: Dom.prodiWarna(u.prodi) }));
    const nDs = new Map(); items.forEach(x => { const u = um.get(x.uid); if (!u) return; u.dosen.forEach(id => { const o = nDs.get(id) || { u: 0, p: 0 }; o.u++; nDs.set(id, o); }); if (x.pengawas && DB.get('Dosen', 'ID', x.pengawas)) { const o = nDs.get(x.pengawas) || { u: 0, p: 0 }; o.p++; nDs.set(x.pengawas, o); } });
    if (s.sorot && !nDs.has(s.sorot)) nDs.set(s.sorot, { u: 0, p: 0 });
    const sorotSel = '<select class="input sm" style="width:auto;max-width:300px" data-ch="sorot" title="Sorot (tebalkan) kartu satu dosen: sebagai penguji atau pengawas"><option value="">Sorot dosen: — tidak ada —</option>' +
      opsi([...nDs.keys()].map(id => ({ v: id, l: Dom.dosenNama(id) || id, o: nDs.get(id) })).sort((a, b) => norm(a.l).localeCompare(norm(b.l))).map(d => ({ v: d.v, l: d.l + ' (' + d.o.u + ' uji' + (d.o.p ? ' · ' + d.o.p + ' awas' : '') + ')' })), s.sorot) + '</select>';
    const pilih = (k, judul, l) => '<select class="input sm" style="width:auto" data-ch="' + k + '"><option value="">' + judul + '</option>' + opsi(l, s[k]) + '</select>';
    const nTambah = tambah.filter(h => !dasarH.has(h)).length;
    const ruangAktif = Dom.ujianRuang().filter(r => r.aktif !== false);   /* (v1.17) */
    const filterBar = '<div class="row uj-filter" style="margin-top:10px;gap:8px">' + ic('filter', 'ic-sm') +
      pilih('hari', 'Semua Hari', [...new Set(slots.map(x => x.hari))].map(h => ({ v: h, l: Dom.hariLabel(h) }))) +
      pilih('prodi', 'Semua Prodi', [...new Set(romAll.map(u => u.prodi))].map(k => ({ v: k, l: Dom.prodiNama(k) }))) +
      pilih('smt', 'Semua Semester', [...new Set(romAll.map(u => u.smt))].sort((a, b) => a - b).map(x => ({ v: String(x), l: 'Semester ' + x }))) +
      pilih('kelas', 'Semua Kelas', [...new Set(romAll.map(u => u.kelas))].map(k => ({ v: k, l: k }))) + sorotSel +
      (s.sorot ? '<label class="chk"><input type="checkbox" data-ch="sorotBaris" ' + (s.sorotBaris ? 'checked' : '') + '> Hanya kelas dosen ini</label>' : '') +
      (s.prodi || s.smt || s.kelas || s.hari || s.sorot ? '<button class="btn btn-sm btn-ghost" data-a="resetF">' + ic('x', 'ic-sm') + 'Reset filter</button>' : '') + '<span class="sp"></span>' +
      '<span class="faint" style="font-size:12px">' + rombel.length + ' dari ' + romAll.length + ' kelas</span>' +
      '<button class="btn btn-sm" data-a="ruangAtur" title="Ruang ujian bersama: kelas yang diujikan di satu ruang dengan satu pengawas (mis. Ma\'had Aly)">' + ic('building', 'ic-sm') + 'Ruang Bersama' + (ruangAktif.length ? ' <span class="badge info">' + ruangAktif.length + '</span>' : '') + '</button>' +
      '<button class="btn btn-sm" data-a="tambahHari" title="Tambah hari ujian (mis. ujian lebih dari seminggu)">' + ic('calplus', 'ic-sm') + 'Tambah Hari' + (nTambah ? ' <span class="badge info">' + nTambah + '</span>' : '') + '</button></div>' +
      (ruangAktif.length ? '<div class="uj-ruang-info" data-a="ruangAtur" title="Klik untuk mengatur">' + ic('building', 'ic-sm') + '<b>Ruang bersama:</b> ' + ruangAktif.map(r => '<span>' + esc(Dom.ruangTeks(r)) + '</span>').join('') + '</div>' : '');
    const isi = new Map(); itP.forEach(x => { const u = um.get(x.uid); if (!u) return; const k = u.rombel + '#' + x.hari + '|' + x.sesi; if (!isi.has(k)) isi.set(k, []); isi.get(k).push(x); });
    const kartu = (x) => { const u = um.get(x.uid); if (!u) return ''; const m = cek.masalah.get(x.uid + '#' + x.hari + '|' + x.sesi) || [];
      const ps = s.sorot ? this.peranSorot(x, um) : '';
      /* (v1.15) sifat ujian: Tugas berwarna seragam untuk semua prodi/semester & tidak dihitung bentrok; Lisan/Praktik berlabel */
      const tg = x.sifat === 'TUGAS', sfL = x.sifat ? Dom.sifatLabel(x.sifat) : '', wk = !tg && Dom.diwakili(x, u);   /* (v1.16) penguji diwakili pengawas lain */
      const rg = (ruangAng.get(ruang.get(x.uid)) || []).filter(y => y.k !== x.k && !(x.gabung && y.gabung === x.gabung));   /* (v1.17) satu ruang lewat aturan ruang bersama */
      return '<div class="sgc' + (tg ? ' tugas' : '') + (m.length ? ' konflik' : '') + (/BENTROK/.test(x.catatan || '') && !tg && !(x.pengawas && !m.length) ? ' warn' : '') + (ps ? ' on-sorot' + (ps === 'pengawas' ? ' pgw' : '') : '') + '" data-k="' + attr(x.k) + '" style="--dc:' + (tg ? Dom.WARNA_TUGAS : Dom.warnaDosen(u.dosen[0])) + '" title="' + attr(u.kur.NamaMK + (sfL ? '\nSifat ujian: ' + sfL + (x.sifatKet ? ' — ' + x.sifatKet : '') + (tg ? ' (tidak dihitung bentrok)' : '') : '') + (wk ? '\nPenguji diwakili pengawas ' + Dom.pengawasNama(x.pengawas) + ' — tidak dihitung bentrok penguji' : '') + (x.catatan ? '\n' + x.catatan : '') + (m.length ? '\n⚠ ' + m.join('\n⚠ ') : '')) + '"><div class="top"><span class="sks">2 SKS · 90 Mnt</span>' + (sfL ? '<span class="flag sf sf-' + esc(x.sifat.toLowerCase()) + '">' + esc(sfL.toUpperCase()) + '</span>' : '') + (u.gabung ? '<span class="flag gb">Gabung</span>' : '') + (rg.length ? '<span class="flag rg uj-rg" title="' + attr('Satu ruang · satu pengawas (tidak dihitung bentrok) dengan:\n' + rg.map(y => { const uy = um.get(y.uid); return uy ? uy.prodi + '-' + uy.smt + ' ' + uy.kelas + ' · ' + uy.kur.NamaMK : ''; }).join('\n')) + '">1 Ruang</span>' : '') + (x.gabung ? '<span class="flag gb uj-gb" title="' + attr('Gabung ujian dengan ' + this.anggotaGabung(x).map(y => { const uy = um.get(y.uid); return uy ? uy.prodi + '-' + uy.smt + ' ' + uy.kelas + (uy.kur.KodeMK !== u.kur.KodeMK ? ' · ' + uy.kur.NamaMK : '') : ''; }).join(', ')) + '">Gabung Ujian</span>' : '') + '</div><div class="mk">' + esc(u.kur.NamaMK) + '</div><div class="ds">Penguji: ' + esc(Dom.dosenTeks(u, ' & ')) + '</div>' + (x.pengawas ? '<div class="ds uj-pgw' + (wk ? ' wakil' : '') + '" title="' + attr('Pengawas: ' + Dom.pengawasNama(x.pengawas) + (wk ? ' (mewakili penguji — tidak dihitung bentrok penguji)' : '')) + '">' + ic('user', 'ic-sm') + '<span>' + esc(Dom.pengawasNama(x.pengawas)) + '</span>' + (wk ? '<em class="uj-wk">wakil</em>' : '') + '</div>' : '') + (x.sifatKet ? '<div class="ds uj-sf" title="' + attr('Catatan sifat ujian: ' + x.sifatKet) + '">' + ic('edit', 'ic-sm') + '<span>' + esc(x.sifatKet) + '</span></div>' : '') + (x.catatan ? '<div class="t-sub" style="font-size:10px">' + esc(x.catatan) + '</div>' : '') + (m.length ? '<div class="why">⚠ ' + esc(m[0]) + '</div>' : '') + '</div>'; };
    this._items = w.map;
    this.el.innerHTML = head + this.pemilihPer() +
      '<div class="tabcards"><button class="' + (s.jenis === 'UTS' ? 'on' : '') + '" data-a="jenis" data-v="UTS"><span class="ik">' + ic('filetext') + '</span><span><b>UTS (Ujian Tengah Semester)</b><small>' + ((this.st.kerja[per + '|UTS'] || {}).kotor ? 'Belum disimpan' : DB.rows('Ujian').some(j => j.TA + ' ' + j.Semester === per && j.Jenis === 'UTS') ? 'Tersimpan' : 'Belum disusun') + '</small></span></button>' +
      '<button class="' + (s.jenis === 'UAS' ? 'on' : '') + '" data-a="jenis" data-v="UAS"><span class="ik">' + ic('award') + '</span><span><b>UAS (Ujian Akhir Semester)</b><small>' + ((this.st.kerja[per + '|UAS'] || {}).kotor ? 'Belum disimpan' : DB.rows('Ujian').some(j => j.TA + ' ' + j.Semester === per && j.Jenis === 'UAS') ? 'Tersimpan' : 'Belum disusun') + '</small></span></button>' +
      '<div class="alert info" style="margin:0">' + ic('info') + '<div><b>Ketentuan PRD 5.11:</b> Mata kuliah tahfidz dikecualikan dari matriks ujian tertulis. MK yang muncul di 2–3 hari kuliah dicantumkan sekali.</div></div></div>' +
      '<div class="kpis">' + kpi({ lb: 'Total Mata Uji Terplot', vl: items.length + '<small>/ ' + nonTahfidz.length + ' MK</small>', ic: 'listcheck', bar: pct(items.length, nonTahfidz.length), ft: items.length >= nonTahfidz.length ? 'Lengkap' : 'Generate untuk melengkapi' }) +
      kpi({ lb: 'Normalisasi SKS & Tahfidz', vl: tahfidz.length + '<small>MK tahfidz</small>', ic: 'filter', cls: 'orange', ft: 'Tidak masuk ujian tertulis · semua MK = 2 SKS' }) +
      kpi({ lb: 'Prioritas Sesi Utama', vl: pctUtama + '%', ic: 'clock', cls: 'ok', bar: pctUtama, barCls: 'ok', ft: 'Reguler & Ma\'had Aly di sesi 1–2' }) +
      kpi({ lb: 'Bentrok Penguji', vl: cek.bentrok, ic: cek.bentrok ? 'alert' : 'shield', cls: cek.bentrok ? 'err' : 'ok', ft: cek.bentrok ? 'Geser kartu bertanda merah' : 'Tidak ada bentrok' }) + '</div>' +
      '<div class="card card-b" style="margin-bottom:14px"><div class="row"><div class="seg"><button data-a="pola" data-v="Reguler" class="' + (pola === 'Reguler' ? 'on' : '') + '">Pola Reguler &amp; Ma\'had Aly (Senin–Jumat)</button><button data-a="pola" data-v="Hybrid" class="' + (pola === 'Hybrid' ? 'on' : '') + '">Pola Hybrid (Jumat Sore–Sabtu)</button></div>' + this.merahChip(per, pola) + '<span class="sp"></span>' +
      '<div class="legend">' + Dom.prodi().map(p => '<span><i style="background:' + p.Warna + ';border-radius:50%"></i>' + esc(p.Kode) + '</span>').join('') + '<span title="Ujian berupa tugas: satu warna untuk semua prodi & semester, tidak dihitung bentrok"><i style="background:' + Dom.WARNA_TUGAS + '"></i>Tugas</span></div></div>' + filterBar + '</div>' +
      (s.sorot ? this.sorotInfo(itP, um, slots, pola) : '') +
      '<div class="card' + (s.sorot ? ' sorot' : '') + '" id="uj-root" data-gv="1"><div class="card-h"><h3>' + ic('grid') + 'Matriks Jadwal ' + (s.jenis === 'UTS' ? 'Ujian Tengah Semester' : 'Ujian Akhir Semester') + ' (Pola ' + pola + ')</h3><span class="sp"></span><span class="muted" style="font-size:12.5px">Standar durasi: 90 menit / sesi · seret kartu untuk mengubah</span>' + GridView.kontrol() + '</div>' +
      '<div class="sg-wrap">' + (items.length ? GridJ.tabel({ slots, rombel, isi, kelas: 'warna' + GridView.kelas(), kartu, merah: this.merah(per), filterHari: s.hari, labelHari: (h) => this.labelHari(h, mulai, dasarH, itP) }) : kosong('Belum ada jadwal ' + s.jenis + '. Tekan <b>Generate Ujian Otomatis</b>.', 'zap')) + '</div></div>' +
      '<div class="card" style="margin-top:16px"><div class="card-h"><h3>' + ic('book') + 'Jadwal Ujian Tahfidz &amp; Imtihan Syafahi (Di Luar Jadwal Tertulis)</h3><span class="badge orange">PRD 5.11 Dikecualikan</span><div class="sub">Mata kuliah tahfidz tidak dicantumkan dalam lembar ujian tertulis; pengujian dilakukan melalui setoran langsung.</div></div>' +
      '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Mata Kuliah</th><th>Kelas / Prodi</th><th>Beban SKS</th><th>Penguji</th><th>Status</th></tr></thead><tbody>' +
      (tahfidz.map(u => '<tr><td><b>' + esc(u.kur.NamaMK) + '</b>' + (u.kur.NamaArab ? '<div class="arab muted">' + esc(u.kur.NamaArab) + '</div>' : '') + '</td><td>' + esc(u.prodi + ' Smt ' + u.smt) + ' ' + badgeKelas(u.kelas) + '</td><td>' + u.sks + ' SKS (Praktik)</td><td>' + esc(Dom.dosenTeks(u) || '—') + '</td><td><span class="badge info dot">Terjadwal khusus</span></td></tr>').join('') || '<tr><td colspan="5" class="faint">Tidak ada mata kuliah tahfidz.</td></tr>') + '</tbody></table></div></div>' +
      '<div class="grid3" style="margin-top:16px">' +
      '<div class="card card-b"><b>' + ic('cap', 'ic-sm') + ' Pola Penempatan Reguler</b><p class="muted" style="margin-top:6px;font-size:13px">Program reguler (ES, HES, PAI) dan Ma\'had Aly diutamakan di Sesi 1 dan Sesi 2 pada hari kuliahnya. Sesi 3 hanya dipakai bila dosen hanya tersedia di sesi itu.</p></div>' +
      '<div class="card card-b"><b>' + ic('book', 'ic-sm') + ' Pola IAT &amp; Hybrid</b><p class="muted" style="margin-top:6px;font-size:13px">Ilmu Al Qur\'an &amp; Tafsir diplot pada waktu yang sama dengan jadwal kuliahnya. Kelas Hybrid mengikuti jadwal Hybrid (Jumat sore & Sabtu).</p></div>' +
      '<div class="card card-b"><b>' + ic('clock', 'ic-sm') + ' Standarisasi Bobot 2 SKS</b><p class="muted" style="margin-top:6px;font-size:13px">Mata kuliah 3–4 SKS yang di jadwal kuliah muncul di 2–3 hari dialokasikan satu slot ujian (2 SKS / 90 menit); kemunculan lain dihilangkan.</p></div></div>';
    if (!this._seret) { this._seret = true; Seret.pasang(this.el, { item: (k) => this.w().map.get(k), bolehJatuh: (it, t) => this.boleh(it, t), alasanTolak: (it, t) => this.alasan(it, t), jatuh: (it, t) => this.jatuh(it, t), menu: (it, x, y) => this.menu(it, x, y) }); }
    GridView.terap(this.el); GridView.pulih(this.el, gul, 'uj|' + s.jenis + '|' + s.pola);
    App.savebar(this);
  },
  /** (v1.9) Hari merah (tanggal merah) per periode·jenis ujian — dihindari generator, tetap boleh diisi manual. */
  merah(per) { const l = (Dom.setJson('UJIAN_MERAH', {}) || {})[per + '|' + this.st.jenis]; return new Set(Array.isArray(l) ? l : []); },
  /* ---------- (v1.14) hari ujian tambahan, sorot dosen ---------- */
  /** Hari tambahan untuk pola ini: tersimpan di Pengaturan + hari yang sudah dipakai kartu (mis. data lama). */
  hariTambah(per, pola, itP) {
    const dasar = new Set(Dom.ujianSlots(pola).map(x => x.hari));
    return [...new Set(Dom.ujianHariSet(per, this.st.jenis, pola).concat((itP || []).map(x => x.hari)).filter(h => h && !dasar.has(h)))].sort((a, b) => Dom.hariUrut(a) - Dom.hariUrut(b));
  },
  /** Kepala kolom hari: nama (+ pekan), tanggal bila pekan ujian diketahui, tombol hapus untuk hari tambahan yang kosong. */
  labelHari(h, mulai, dasarH, itP) {
    const d = mulai ? Doc.tglHari(mulai, h) : null, ext = !dasarH.has(h), n = ext ? itP.filter(x => x.hari === h).length : 0, simpan = Dom.ujianHariSet(this.per(), this.st.jenis, this.st.pola).includes(h);
    return esc(Dom.hariLabel(h)) + (d ? ' <small class="uj-tgl">' + d.getDate() + ' ' + BLN3[d.getMonth()] + '</small>' : '') +
      (ext ? ' <span class="uj-tbh" title="Hari tambahan">+</span>' + (simpan ? '<button class="uj-hps" data-a="hapusHari" data-v="' + attr(h) + '" title="' + (n ? 'Pindahkan dulu ' + n + ' kartu dari hari ini' : 'Hapus hari tambahan ini') + '"' + (n ? ' data-n="' + n + '"' : '') + '>' + ic('x', 'ic-sm') + '</button>' : '') : '');
  },
  /** Peran dosen yang disorot pada kartu: 'penguji', 'pengawas', atau ''. */
  peranSorot(x, um) { const id = this.st.sorot, u = um.get(x.uid); if (!id || !u) return ''; return u.dosen.includes(id) ? 'penguji' : x.pengawas === id ? 'pengawas' : ''; },
  /** Ringkasan dosen yang disorot: sesi per hari (penguji/pengawas) + tanda bila dua tugas di slot yang sama. */
  sorotInfo(itP, um, slots, pola) {
    const id = this.st.sorot, nama = Dom.dosenNama(id) || id, semua = [...this.w().map.values()].map(x => ({ x, p: this.peranSorot(x, um) })).filter(o => o.p);
    const lain = semua.filter(o => o.x.pola !== pola).length, ini = semua.filter(o => o.x.pola === pola);
    const hari = [...new Set(ini.map(o => o.x.hari))].sort((a, b) => Dom.hariUrut(a) - Dom.hariUrut(b));
    let nGanda = 0;
    const baris = hari.map(h => {
      const sesi = [...new Set(ini.filter(o => o.x.hari === h).map(o => +o.x.sesi))].sort((a, b) => a - b);
      return '<div class="so-h"><b>' + esc(Dom.hariLabel(h, true)) + '</b><div class="so-s">' + sesi.map(sn => { const l = ini.filter(o => o.x.hari === h && +o.x.sesi === sn), sl = Dom.ujianSlot(pola, h, sn), wkl = o => o.p === 'penguji' && o.x.pengawas && o.x.pengawas !== id, grup = new Set(l.filter(o => o.x.sifat !== 'TUGAS' && !wkl(o)).map(o => (this._ruang && this._ruang.get(o.x.uid)) || o.x.gabung || o.x.k)), ganda = grup.size > 1; if (ganda) nGanda++;
        return '<span class="so-c' + (ganda ? ' ganda' : '') + '" title="' + attr(l.map(o => { const u = um.get(o.x.uid); return (o.p === 'pengawas' ? 'Mengawasi: ' : wkl(o) ? 'Menguji (diwakili pengawas ' + Dom.pengawasNama(o.x.pengawas) + '): ' : 'Menguji: ') + (u ? u.kur.NamaMK + ' · ' + u.prodi + ' ' + u.smt + ' ' + u.kelas : ''); }).join('\n')) + '">S' + sn + '<small>' + (sl ? esc(sl.mulai) : '') + '</small><em>' + l.map(o => o.p === 'pengawas' ? 'P' : o.x.sifat === 'TUGAS' ? 'T' : wkl(o) ? 'W' : 'U').join('·') + '</em></span>'; }).join('') + '</div></div>';
    });
    return '<div class="card sorot-info" id="sorot-info"><div class="card-h"><h3>' + ic('eye') + 'Sorot: ' + esc(nama) + '</h3><span class="badge info">' + ini.filter(o => o.p === 'penguji').length + ' menguji · ' + ini.filter(o => o.p === 'pengawas').length + ' mengawasi · ' + hari.length + ' hari</span>' +
      (nGanda ? '<span class="badge err">' + nGanda + ' slot bertugas ganda</span>' : ini.length ? '<span class="badge ok">Tidak ada tugas ganda</span>' : '') + (lain ? '<span class="badge">+' + lain + ' di pola lain</span>' : '') +
      '<span class="sp"></span><button class="btn btn-sm btn-ghost" data-a="sorot" data-v="">' + ic('x', 'ic-sm') + 'Hapus sorotan</button></div>' +
      '<div class="card-b">' + (baris.length ? '<div class="so-list">' + baris.join('') + '</div>' : '<span class="faint">Dosen ini tidak menguji/mengawasi di pola ' + esc(pola) + '.</span>') +
      '<div class="help" style="margin-top:8px">U = menguji, T = ujian berupa tugas (tidak dihitung bentrok), W = menguji tetapi diwakili pengawas lain (tidak dihitung bentrok), P = mengawasi. Kartu dosen ini ditebalkan (garis putus-putus = sebagai pengawas), kartu lain diredupkan.</div></div></div>';
  },
  /** (v1.15) Sifat ujian (Tertulis / Tugas / Lisan / Praktik) + catatan; berlaku juga untuk kartu gabung ujiannya. */
  aturSifat(it, sifat, ket, grup) {
    [it].concat(grup ? this.anggotaGabung(it) : []).forEach(x => { x.sifat = sifat; x.sifatKet = String(ket || '').slice(0, 120); });
    this.w().kotor = true; this.render();
    toast((sifat ? 'Sifat ujian: ' + Dom.sifatLabel(sifat) + (sifat === 'TUGAS' ? ' — tidak dihitung bentrok' : '') : 'Kembali ke ujian Tertulis') + '. Tekan Simpan.', 'info');
  },
  sifatDialog(it) {
    const per = this.per(), u = Dom.unitMap(per).get(it.uid); if (!u) return;
    const ang = this.anggotaGabung(it), opsiS = Object.keys(Dom.SIFAT_UJIAN).map(k => ({ v: k, l: Dom.SIFAT_UJIAN[k] + (k === 'TUGAS' ? ' (take home — tidak dihitung bentrok)' : k === '' ? ' (bawaan)' : '') }));
    Modal.buka({ title: 'Sifat ujian & catatan', sub: esc(u.kur.NamaMK) + ' · ' + esc(Dom.rombelLabel(u.prodi, u.angkatan, u.kelas, per, true)) + ' · ' + esc(Dom.hariLabel(it.hari) + ' S' + it.sesi), icon: 'edit',
      body: '<div class="stack"><div class="field"><label>Sifat ujian</label><select class="input" id="sf-s">' + opsi(opsiS, it.sifat || '') + '</select>' +
        '<span class="help">Ujian <b>Tugas</b> tidak dihitung bentrok dengan ujian lain pada hari &amp; sesi yang sama (penguji maupun kelas), dan kartunya berwarna seragam untuk semua prodi.</span></div>' +
        '<div class="field"><label>Catatan (opsional)</label><input class="input" id="sf-k" maxlength="120" value="' + attr(it.sifatKet || '') + '" placeholder="mis. dikumpulkan via Google Classroom paling lambat pukul 23.59"><span class="help">Tampil di kartu, Excel, dan cetak jadwal ujian per kelas.</span></div>' +
        (ang.length ? '<label class="chk"><input type="checkbox" id="sf-g" checked> Terapkan juga ke ' + ang.length + ' kartu gabung ujian</label>' : '') + '</div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('save') + 'Simpan</button>',
      acts: { ok: (b, e, m) => { const sf = $('#sf-s', m.el).value, kt = $('#sf-k', m.el).value.trim(), g = !!($('#sf-g', m.el) && $('#sf-g', m.el).checked); m.close(); this.aturSifat(it, sf, kt, g); } } });
  },
  /** (v1.14) Pindahkan kartu (beserta kartu gabung ujiannya) ke hari/sesi tertentu — praktis untuk hari tambahan yang jauh di kanan matriks. */
  pindahDialog(it) {
    const per = this.per(), um = Dom.unitMap(per), u = um.get(it.uid); if (!u) return;
    const itP = [...this.w().map.values()].filter(x => x.pola === it.pola), slots = Dom.ujianSlotsPlus(it.pola, this.hariTambah(per, it.pola, itP));
    const isi = (sl) => itP.filter(x => x.k !== it.k && x.hari === sl.hari && String(x.sesi) === String(sl.sesi) && (um.get(x.uid) || {}).rombel === u.rombel).map(x => um.get(x.uid).kur.NamaMK);
    Modal.buka({ title: 'Pindahkan ke hari / sesi', sub: esc(u.kur.NamaMK) + ' · ' + esc(Dom.rombelLabel(u.prodi, u.angkatan, u.kelas, per, true)) + ' · sekarang ' + esc(Dom.hariLabel(it.hari) + ' S' + it.sesi), icon: 'calplus',
      body: '<div class="field"><label>Hari & sesi tujuan</label><select class="input" id="pd-slot">' + slots.map(sl => { const l = isi(sl); return '<option value="' + attr(sl.key) + '"' + (sl.hari === it.hari && String(sl.sesi) === String(it.sesi) ? ' selected' : '') + '>' + esc(Dom.hariLabel(sl.hari) + ' · S' + sl.sesi + ' (' + sl.mulai + '–' + sl.selesai + ')' + (l.length ? ' — ditukar dengan ' + l.join(', ') : '')) + '</option>'; }).join('') + '</select>' +
        '<span class="help">Hari tambahan dibuat lewat tombol <b>Tambah Hari</b>. Bila slot tujuan sudah terisi di kelas ini, kartunya ditukar.' + (it.gabung ? ' Kartu gabung ujian ikut dipindah.' : '') + '</span></div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('check') + 'Pindahkan</button>',
      acts: { ok: (b, e, m) => { const v = $('#pd-slot', m.el).value, i = v.lastIndexOf('|'); m.close(); this.jatuh(it, { slot: v, rb: u.rombel }); toast('Dipindah ke ' + Dom.hariLabel(v.slice(0, i)) + ' S' + v.slice(i + 1) + '. Tekan Simpan.'); } } });
  },
  /** Calon hari tambahan: hari biasa yang belum dipakai pada pekan 1, lalu pekan 2–4. */
  kandidatHari(pola, ada) {
    const dasar = pola === 'Hybrid' ? Dom.hariPola('Hybrid') : Dom.HARI_MINGGU, out = [];
    for (let pk = 1; pk <= 4 && out.length < 10; pk++) dasar.forEach(h => { const n = pk === 1 ? h : h + ' ' + pk; if (!ada.has(n) && out.length < 10) out.push(n); });
    return out;
  },
  async simpanHari(list, btn) {
    const r = await denganSibuk(btn, '', () => api('ujian.hari', { periode: this.per(), jenis: this.st.jenis, pola: this.st.pola, hari: list }));
    if (r.success) { toast(r.message, 'info'); this.render(); }
    return r;
  },
  merahChip(per, pola) {
    const m = this.merah(per), hari = pola === 'Hybrid' ? Dom.hariPola('Hybrid') : Dom.hariReg();
    return '<div class="row gap-s uj-merah"><span class="lbl" title="Klik hari untuk menandai / melepas tanggal merah. Generate Ujian menghindari hari merah; kartu tetap bisa diseret ke sana (mis. ujian berupa tugas).">' + ic('cal', 'ic-sm') + ' TANGGAL MERAH:</span>' +
      hari.map(h => '<button class="chip' + (m.has(h) ? ' merah on' : '') + '" data-a="merahTgl" data-v="' + attr(h) + '">' + esc(h) + '</button>').join('') + '</div>';
  },
  /** (v1.13.1) Periksa baris tujuan memakai periode yang SEDANG dibuka. Sebelumnya peta unit ikut terkunci pada periode
   *  saat halaman pertama dibuka, sehingga setelah beralih periode (mis. UAS Ganjil berjalan) semua kartu ditolak. */
  boleh(it, t) { if (t.luar) return false; const u = Dom.unitMap(this.per()).get(it.uid); return !!u && u.rombel === t.rb; },
  alasan(it, t) {
    if (t.luar) return 'Kartu ujian tidak dapat dikeluarkan dari grid.';
    const u = Dom.unitMap(this.per()).get(it.uid);
    return u ? 'Kartu hanya dapat dipindah di baris kelasnya sendiri (' + u.prodi + ' · Smt ' + u.smt + ' · ' + u.kelas + ').' : 'Mata kuliah ini tidak ditemukan di periode ' + Dom.perLabel(this.per()) + '. Tekan Refresh lalu coba lagi.';
  },
  jatuh(it, t) {
    const [hari, sesi] = t.slot.split('|');
    /* (v1.12) kartu gabung ujian ikut pindah ke slot yang sama (masing-masing di baris kelasnya) */
    [it].concat(this.anggotaGabung(it)).forEach(x => this.pindahKe(x, hari, sesi));
    this.w().kotor = true; this.render();
  },
  /** Pindahkan satu kartu ke hari|sesi di baris kelasnya; kartu yang menempati slot itu ditukar ke posisi lama. */
  pindahKe(it, hari, sesi) {
    const w = this.w(), um = Dom.unitMap(this.per()), u = um.get(it.uid); if (!u) return;
    if (it.hari === hari && String(it.sesi) === String(sesi)) return;
    /* (v1.15) ujian Tugas boleh berbagi sel dengan ujian lain: tidak ada penukaran bila salah satunya Tugas */
    const occ = it.sifat === 'TUGAS' ? [] : [...w.map.values()].filter(x => x.k !== it.k && x.pola === it.pola && x.hari === hari && String(x.sesi) === String(sesi) && (um.get(x.uid) || {}).rombel === u.rombel && x.sifat !== 'TUGAS');
    const lama = { hari: it.hari, sesi: it.sesi };
    it.hari = hari; it.sesi = String(sesi); it.catatan = 'Diatur manual';
    occ.forEach(x => { x.hari = lama.hari; x.sesi = lama.sesi; });
  },
  /** (v1.17) Kartu lain di ruang yang sama (gabung ujian + aturan ruang bersama, slot sama). */
  anggotaRuang(it) {
    const items = [...this.w().map.values()], m = Dom.ruangPeta(items.map(x => ({ uid: x.uid, pola: x.pola, hari: x.hari, sesi: x.sesi, gabung: x.gabung || '', sifat: x.sifat || '' })), this.per()), r = m.get(it.uid);
    return r ? items.filter(x => x.k !== it.k && m.get(x.uid) === r) : this.anggotaGabung(it);
  },
  /** (v1.12) Gabung khusus ujian: anggota lain satu grup. */
  anggotaGabung(it) { return it && it.gabung ? [...this.w().map.values()].filter(x => x.k !== it.k && x.gabung === it.gabung) : []; },
  /** Kandidat gabung ujian — mode 'kelas': MK sama di kelas lain; 'mk': MK lain (kelas lain) dengan penguji (dosen 1) sama. Pola harus sama. */
  kandGabung(it, mode) {
    const um = Dom.unitMap(this.per()), u = um.get(it.uid), kode = (x) => String(x.kur.KodeMK || '').toUpperCase();
    return [...this.w().map.values()].filter(x => x.k !== it.k && x.pola === it.pola).map(x => ({ x, u: um.get(x.uid) }))
      .filter(o => o.u && o.u.rombel !== u.rombel && (mode === 'ruang' ? o.x.sifat !== 'TUGAS' : mode === 'kelas' ? (kode(o.u) === kode(u) || norm(o.u.kur.NamaMK) === norm(u.kur.NamaMK)) : (kode(o.u) !== kode(u) && o.u.dosen[0] && o.u.dosen[0] === u.dosen[0])))
      /* (v1.17) gabung ruang: MK & penguji boleh beda — kartu di slot yang sama & kelas sejenis tampil paling atas */
      .sort((a, b) => mode === 'ruang' ? ((b.x.hari === it.hari && b.x.sesi === it.sesi) - (a.x.hari === it.hari && a.x.sesi === it.sesi)) || ((b.u.kelas === u.kelas) - (a.u.kelas === u.kelas)) || Dom.rombelUrut(a.u, b.u) : Dom.rombelUrut(a.u, b.u));
  },
  async gabungUjian(it, mode) {
    const per = this.per(), um = Dom.unitMap(per), u = um.get(it.uid), kand = this.kandGabung(it, mode), g0 = it.gabung || '';
    if (!kand.length && !g0) return toast(mode === 'ruang' ? 'Tidak ada kartu kelas lain di pola ' + it.pola + '.' : mode === 'kelas' ? 'Tidak ada kelas lain dengan mata kuliah yang sama di pola ' + it.pola + '.' : 'Tidak ada mata kuliah lain (kelas lain) dengan penguji ' + (Dom.dosenTeks(u) || '—') + ' di pola ' + it.pola + '.', 'warn');
    const slot = (x) => x.hari + ' S' + x.sesi;
    const pilih = await new Promise(res => { let hasil = null;
      Modal.buka({ title: mode === 'ruang' ? 'Gabung ruang ujian (satu pengawas)' : mode === 'kelas' ? 'Atur gabung kelas (ujian)' : 'Atur gabung MK (ujian · penguji sama)', sub: esc(u.kur.NamaMK) + ' · ' + esc(Dom.rombelLabel(u.prodi, u.angkatan, u.kelas, per, true)) + ' · ' + esc(this.st.jenis), icon: 'merge', size: 'lg',
        body: '<div class="alert info" style="margin-bottom:10px">' + ic('merge') + '<div>Kartu yang dicentang diujikan <b>bersama pada slot yang sama</b> (' + esc(slot(it)) + ')' + (mode === 'ruang' ? ' <b>dalam satu ruang dengan satu pengawas</b> — mata kuliah &amp; penguji boleh berbeda,' : '') + ' dan tidak dihitung bentrok penguji. Hanya berlaku untuk jadwal ' + esc(this.st.jenis) + ' ini — jadwal kuliah &amp; Realisasi Kurikulum tidak berubah.</div></div>' +
          (kand.length ? '<div class="stack" style="gap:8px">' + kand.map(o => '<label class="chk card card-b" style="padding:10px 12px"><input type="checkbox" value="' + attr(o.x.k) + '" ' + (g0 && o.x.gabung === g0 ? 'checked' : '') + '><div style="flex:1;min-width:0"><b>' + esc(o.u.kur.NamaMK) + '</b> <span class="badge sq mono">' + esc(o.u.kur.KodeMK) + '</span><div class="t-sub">' + esc(Dom.rombelLabel(o.u.prodi, o.u.angkatan, o.u.kelas, per, true)) + ' · sekarang ' + esc(slot(o.x)) + ' · penguji ' + esc(Dom.dosenTeks(o.u) || '—') + (o.x.gabung && o.x.gabung !== g0 ? ' · <span style="color:var(--accent-h)">sudah di grup gabung lain</span>' : '') + '</div></div></label>').join('') + '</div>' : '<p class="muted">Tidak ada kandidat lain.</p>') +
          (g0 ? '<div class="help" style="margin-top:8px">Hapus semua centang lalu Simpan untuk melepas gabung.</div>' : ''),
        foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('merge') + 'Simpan Gabung</button>',
        acts: { ok: (b, e, m) => { hasil = $$('input[type=checkbox]:checked', m.el).map(i => i.value); if (!hasil.length && !g0) { hasil = null; return toast('Pilih minimal satu.', 'warn'); } m.close(); } }, onClose: () => res(hasil) });
    });
    if (pilih === null) return;
    const w = this.w(), g = g0 || ('U' + it.uid), lama = this.anggotaGabung(it);
    lama.forEach(x => { if (!pilih.includes(x.k)) x.gabung = ''; });
    if (!pilih.length) it.gabung = '';
    else { it.gabung = g; pilih.forEach(k => { const x = w.map.get(k); if (!x) return; x.gabung = g; this.pindahKe(x, it.hari, it.sesi); }); }
    w.kotor = true; this.render();
    toast(pilih.length ? 'Gabung ujian diatur: ' + (pilih.length + 1) + ' kartu di ' + slot(it) + '. Tekan Simpan.' : 'Gabung ujian dilepas. Tekan Simpan.');
  },
  /** (v1.12) Pengawas ujian: pilih dari daftar dosen atau tulis manual; boleh diterapkan ke semua kartu gabung. */
  pengawasDialog(it, manual) {
    const per = this.per(), u = Dom.unitMap(per).get(it.uid), ang = this.anggotaRuang(it), cur = it.pengawas || '', curId = DB.get('Dosen', 'ID', cur) ? cur : '';
    Modal.buka({ title: manual ? 'Tulis manual pengawas' : 'Ganti pengawas', sub: esc(u.kur.NamaMK) + ' · ' + esc(Dom.rombelLabel(u.prodi, u.angkatan, u.kelas, per, true)) + ' · ' + esc(it.hari + ' S' + it.sesi), icon: 'user',
      body: '<div class="stack">' + (manual
          ? '<div class="field"><label>Nama pengawas</label><input class="input" id="pg-teks" maxlength="120" value="' + attr(curId ? '' : cur) + '" placeholder="mis. Ust. Ahmad (staf), atau nama dosen tamu"><span class="help">Untuk pengawas yang tidak ada di daftar dosen. Kosongkan lalu Simpan untuk menghapus.</span></div>'
          : '<div class="field"><label>Pengawas (dari daftar dosen)</label><select class="input" id="pg-ds"><option value="">— tanpa pengawas —</option>' + opsi(Dom.dosen().map(d => ({ v: d.ID, l: d.Nama })), curId) + '</select>' + (cur && !curId ? '<span class="help">Saat ini (ditulis manual): <b>' + esc(cur) + '</b></span>' : '') + '</div>') +
        '<div class="alert info" style="margin:0">' + ic('info') + '<div>Bila pengawas <b>bukan penguji</b> mata kuliah ini, penguji dianggap <b>diwakili</b> sehingga tidak dihitung bentrok pada hari &amp; sesi ini. Pengawas dari daftar dosen tetap dicek: tidak boleh sedang menguji atau mengawasi kelas lain di slot yang sama.</div></div>' +
        (ang.length ? '<label class="chk"><input type="checkbox" id="pg-gb" checked> Terapkan juga ke ' + ang.length + ' kartu satu ruang (gabung ujian / ruang bersama)</label>' : '') + '</div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('save') + 'Simpan</button>',
      acts: { ok: (b, e, m) => {
        const v = manual ? $('#pg-teks', m.el).value.trim().slice(0, 120) : $('#pg-ds', m.el).value, semua = ang.length && $('#pg-gb', m.el) && $('#pg-gb', m.el).checked;
        [it].concat(semua ? ang : []).forEach(x => { x.pengawas = v; });
        this.w().kotor = true; m.close(); this.render(); toast(v ? 'Pengawas diatur: ' + Dom.pengawasNama(v) + ' — tekan Simpan.' : 'Pengawas dihapus — tekan Simpan.');
      } } });
  },
  menu(it, x, y) {
    const per = this.per(), u = Dom.unitMap(per).get(it.uid); if (!u) return;
    const kelasGb = it.gabung && this.anggotaGabung(it).some(y => (Dom.unitMap(per).get(y.uid) || { kur: {} }).kur.KodeMK === u.kur.KodeMK);
    Ctx.buka(x, y, [{ head: u.kur.NamaMK + (it.pengawas ? ' · pengawas ' + Dom.pengawasNama(it.pengawas) : '') },
      { label: kelasGb ? 'Atur gabung kelas…' : 'Gabung kelas (MK sama, kelas lain)…', icon: 'merge', fn: () => this.gabungUjian(it, 'kelas') },
      { label: it.gabung && !kelasGb ? 'Atur gabung MK…' : 'Gabung MK lain · penguji sama…', icon: 'merge', fn: () => this.gabungUjian(it, 'mk'), dis: !u.dosen.length },
      { label: 'Gabung ruang · satu pengawas (MK & penguji boleh beda)…', icon: 'building', fn: () => this.gabungUjian(it, 'ruang'), dis: it.sifat === 'TUGAS' },
      it.gabung ? { label: 'Lepas gabung ujian', icon: 'x', fn: () => { const ang = this.anggotaGabung(it); [it].concat(ang.length === 1 ? ang : []).forEach(z => { z.gabung = ''; }); this.w().kotor = true; this.render(); } } : null,
      { sep: true },
      { label: it.pengawas ? 'Ganti pengawas…' : 'Pilih pengawas…', icon: 'usercheck', fn: () => this.pengawasDialog(it, false) },
      { label: 'Tulis manual pengawas…', icon: 'edit', fn: () => this.pengawasDialog(it, true) },
      it.pengawas ? { label: 'Hapus pengawas', icon: 'trash', fn: () => { it.pengawas = ''; this.w().kotor = true; this.render(); } } : null,
      { sep: true },
      it.sifat === 'TUGAS' ? { label: 'Kembalikan ke ujian Tertulis', icon: 'filetext', fn: () => this.aturSifat(it, '', it.sifatKet || '', true) } : { label: 'Tandai: ujian berupa Tugas', icon: 'clipboard', fn: () => this.aturSifat(it, 'TUGAS', it.sifatKet || '', true) },
      { label: 'Sifat ujian & catatan…', icon: 'edit', fn: () => this.sifatDialog(it) },
      { sep: true },
      { label: 'Pindahkan ke hari / sesi…', icon: 'calplus', fn: () => this.pindahDialog(it) },
      { label: 'Ganti penguji / dosen…', icon: 'user', fn: () => Pages.jadwal.gantiDosen(u, per) }].concat(per === App.periode.disusun.key ? [{ label: 'Lihat di Realisasi Kurikulum', icon: 'ext', fn: () => App.nav('realisasi', { q: u.kur.KodeMK }) }] : []).filter(Boolean));
  },
  acts: {
    jenis(b) { this.st.jenis = b.dataset.v; this.render(); },
    perU(b) { this.st.per = b.dataset.v; this.render(); },
    async merahTgl(b) {
      const per = this.per(), m = this.merah(per), h = b.dataset.v;
      if (m.has(h)) m.delete(h); else m.add(h);
      const r = await denganSibuk(b, '', () => api('ujian.merah', { periode: per, jenis: this.st.jenis, hari: [...m] }));
      if (r.success) { toast(r.message + (m.has(h) ? ' Generate ulang agar ujian dipindah dari hari itu; hari merah tetap bisa diisi manual.' : ''), 'info'); this.render(); }
    },
    pola(b) { this.st.pola = b.dataset.v; this.render(); },
    ruangAtur() { RuangUjian.dialog(); },
    resetF() { Object.assign(this.st, { prodi: '', smt: '', kelas: '', hari: '', sorot: '', sorotBaris: false }); this.render(); },
    sorot(b) { this.st.sorot = b.dataset.v || ''; this.render(); },
    /** (v1.14) Tambah hari ujian: pilih dari daftar hari berikutnya (pekan 1 yang belum dipakai, pekan 2, 3, …). */
    tambahHari(b) {
      const per = this.per(), pola = this.st.pola, itP = [...this.siapkan().map.values()].filter(x => x.pola === pola);
      const ada = new Set(Dom.ujianSlotsPlus(pola, this.hariTambah(per, pola, itP)).map(x => x.hari)), kand = this.kandidatHari(pola, ada);
      const pu = Pages['cetak-hadir-ujian'], mulai = pu && pu.mulai ? pu.mulai(per, this.st.jenis) : '', r = b.getBoundingClientRect();
      const tgl = (h) => { const d = mulai ? Doc.tglHari(mulai, h) : null; return d ? ' · ' + d.getDate() + ' ' + BLN3[d.getMonth()] : ''; };
      Ctx.buka(r.left, r.bottom + 4, [{ head: 'Tambah hari ujian ' + this.st.jenis + ' · pola ' + pola }].concat(kand.map(h => ({ label: Dom.hariLabel(h) + tgl(h), icon: 'calplus', fn: () => this.simpanHari(Dom.ujianHariSet(per, this.st.jenis, pola).concat(h), b) })))
        .concat(kand.length ? [] : [{ label: 'Tidak ada hari lain yang bisa ditambahkan', icon: 'info', dis: true }]));
    },
    async hapusHari(b) {
      const h = b.dataset.v, n = +b.dataset.n || 0;
      if (n) return toast('Pindahkan dulu ' + n + ' kartu dari ' + Dom.hariLabel(h) + ' ke hari lain, lalu hapus harinya.', 'warn');
      if (!(await konfirmasi('Hapus hari tambahan <b>' + esc(Dom.hariLabel(h)) + '</b> dari jadwal ' + esc(this.st.jenis) + '?', { ok: 'Hapus', icon: 'trash' }))) return;
      this.simpanHari(Dom.ujianHariSet(this.per(), this.st.jenis, this.st.pola).filter(x => x !== h), null);
    },
    async generate(b) {
      const w = this.w(), nExt = w.map ? [...w.map.values()].filter(x => !Dom.ujianSlots(x.pola).some(y => y.hari === x.hari)).length : 0;
      if (w.map && w.map.size && !(await konfirmasi('Susun ulang jadwal ' + this.st.jenis + '? Pengaturan manual akan diganti hasil otomatis.' + (nExt ? '\n\n' + nExt + ' kartu di hari tambahan akan kembali ke pekan pertama (hari tambahannya tetap ada).' : ''), { ok: 'Generate', icon: 'zap' }))) return;
      const r = await denganSibuk(b, 'Menyusun…', () => api('ujian.generate', { jenis: this.st.jenis, periode: this.per() }));
      if (!r.success) return;
      const lama = w.map || new Map();
      w.map = new Map(); r.data.entri.forEach(e => { const o = lama.get(e.RealisasiID) || {}; w.map.set(e.RealisasiID, { k: e.RealisasiID, uid: e.RealisasiID, pola: e.Pola, hari: e.Hari, sesi: String(e.Sesi), catatan: e.Catatan, posisi: 'GRID', pengawas: o.pengawas || '', gabung: o.gabung || '', sifat: o.sifat || '', sifatKet: o.sifatKet || '' }); });
      /* (v1.12) pengawas & gabung ujian dipertahankan; anggota gabung diselaraskan ke slot kartu pertamanya */
      const grup = new Map(); [...w.map.values()].forEach(x => { if (!x.gabung) return; if (!grup.has(x.gabung)) grup.set(x.gabung, []); grup.get(x.gabung).push(x); });
      grup.forEach(l => { if (l.length < 2 || l.some(x => x.pola !== l[0].pola)) { l.forEach(x => { x.gabung = ''; }); return; } l.slice(1).forEach(x => this.pindahKe(x, l[0].hari, l[0].sesi)); });
      w.kotor = true; this.render(); toast(r.message + ' Periksa lalu tekan Simpan.');
    },
    simpan(b) { this.simpan(b); },
    async excel() {
      const per = this.per(), um = Dom.unitMap(per), items = [...this.siapkan().map.values()];
      if (!items.length) return toast('Belum ada jadwal ' + this.st.jenis + '. Jalankan Generate Ujian.', 'warn');
      /* (v1.18) tanggal dari pekan ujian (Senin) — terisi otomatis dari Kalender / Cetak Kehadiran Ujian, dapat diubah */
      const pu = Pages['cetak-hadir-ujian'], mulai0 = pu && pu.mulai ? pu.mulai(per, this.st.jenis) : '';
      const mulaiIn = await new Promise(res => { let hasil = null;
        Modal.buka({ title: 'Simpan Excel Jadwal ' + this.st.jenis, sub: Dom.perLabel(per), icon: 'sheet', size: 'sm',
          body: '<div class="field"><label>Pekan ujian mulai (Senin)</label><input type="date" class="input" id="xu-mulai" value="' + attr(mulai0) + '"><span class="help">Untuk kolom <b>Tanggal</b>. Hari tambahan pekan 2 dst. dihitung otomatis. Kosongkan bila tanpa tanggal.</span></div>',
          foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('download') + 'Unduh Excel</button>',
          acts: { ok: (b, e, m) => { hasil = $('#xu-mulai', m.el).value || ''; m.close(); } }, onClose: () => res(hasil) });
      });
      if (mulaiIn === null) return;
      const mulai = mulaiIn ? isoTgl(Doc.senin(mulaiIn)) : '', tglTeks = (h) => { const d = Doc.tglHari(mulai, h); return d ? d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear() : ''; };
      const jamU = (x) => { const sl = Dom.ujianSlot(x.pola, x.hari, x.sesi); return sl ? [sl.mulai, sl.selesai] : ['', '']; };
      const rows = [['Jenis', 'Pola', 'Hari', 'Tanggal', 'Sesi', 'Jam Mulai', 'Jam Selesai', 'Jam', 'Prodi', 'Kelas', 'Smt', 'Kode MK', 'Mata Kuliah', 'Penguji', 'Pengawas', 'Gabung Ujian', 'Sifat Ujian', 'Catatan Sifat', 'Catatan', 'Hari (Arab)', 'Tanggal (Arab)', 'Jam (Arab)', 'Mata Kuliah (Arab)']];
      /* (v1.18) kelas Ma'had Aly Ikhwan/Akhwat: hari, tanggal, jam & mata kuliah versi Arab (nama MK Arab dari Kurikulum; kosong → nama Latin seperti di cetak) */
      const arab = (x, u) => { if (!Doc.mahad(u.kelas)) return ['', '', '', '']; const hx = Dom.hariUj(x.hari), d = mulai ? Doc.tglHari(mulai, x.hari) : null;
        return [(Doc.HARI_AR[hx.base] || hx.base) + (hx.pekan > 1 && !d ? ' (الأسبوع ' + Doc.angkaAr(hx.pekan) + ')' : ''), d ? Doc.tglAr(d) : '', Doc.jamAr(Dom.jamSlot(x.pola, x.hari, x.sesi, true)), Doc.mkAr(u)]; };
      items.sort((a, b) => Dom.hariUrut(a.hari) - Dom.hariUrut(b.hari) || a.sesi - b.sesi || (a.pola === b.pola ? 0 : a.pola === 'Reguler' ? -1 : 1)).forEach(x => { const u = um.get(x.uid); if (!u) return; const jm = jamU(x); rows.push([this.st.jenis, x.pola, mulai ? Dom.hariUj(x.hari).base : Dom.hariLabel(x.hari), tglTeks(x.hari), x.sesi, jm[0], jm[1], Dom.jamSlot(x.pola, x.hari, x.sesi, true), Dom.prodiNama(u.prodi), u.kelas, u.smt, u.kur.KodeMK, u.kur.NamaMK, Dom.dosenTeks(u), Dom.pengawasNama(x.pengawas), this.anggotaGabung(x).map(y => { const uy = um.get(y.uid); return uy ? uy.prodi + ' Smt ' + uy.smt + ' ' + uy.kelas : ''; }).join(', '), Dom.sifatLabel(x.sifat || ''), x.sifatKet || '', x.catatan || ''].concat(arab(x, u))); });
      await Excel.tulis('Jadwal ' + this.st.jenis + ' ' + Dom.perLabel(per).replace('/', '-'), [{ nama: this.st.jenis, rows, lebar: [6, 9, 9, 18, 5, 10, 10, 13, 24, 16, 5, 10, 36, 32, 26, 28, 12, 30, 30, 16, 22, 16, 36] }]);
    },
    cetak() {
      const per = this.per(), jenis = this.st.jenis, items = [...this.siapkan().map.values()];
      if (!items.length) return toast('Belum ada jadwal ' + jenis + '. Jalankan Generate Ujian.', 'warn');
      const pola = ['Reguler', 'Hybrid'].filter(p => items.some(x => x.pola === p));
      Cetak.buka({ judul: 'Pratinjau — Jadwal ' + jenis, sub: Dom.perLabel(per) + ' · satu lembar A4 per pola', periode: per, folder: 'Ujian', prefix: 'UJN', jenis: 'UJIAN', namaFile: 'Jadwal ' + jenis + ' — ' + Dom.perLabel(per).replace('/', '-'), orientasi: 'landscape', bisaOrientasi: false, tata: 'JADWAL', tataMenu: 'ujian',   /* (v1.18) panel Tata Letak */
        buat: (ctx) => pola.map(p => Doc.jadwalSeluruh(p, per, ctx, { ujian: true, jenis, entri: items.filter(x => x.pola === p).map(x => ({ RealisasiID: x.uid, Hari: x.hari, Sesi: x.sesi, Sifat: x.sifat || '' })) })), dok: { judul: 'Jadwal ' + jenis + ' ' + Dom.perLabel(per), ringkasan: { jenis_ujian: jenis } } });
    },
    /** (v1.12) Cetak jadwal ujian per kelas — satu lembar per kelas (PDF terpisah, siap dibagikan ke grup kelas). */
    async cetakKelas() {
      const per = this.per(), jenis = this.st.jenis, um = Dom.unitMap(per), items = [...this.siapkan().map.values()].filter(x => um.get(x.uid));
      if (!items.length) return toast('Belum ada jadwal ' + jenis + '. Jalankan Generate Ujian.', 'warn');
      const rbs = [...new Map(items.map(x => um.get(x.uid)).map(u => [u.rombel, { key: u.rombel, prodi: u.prodi, angkatan: u.angkatan, kelas: u.kelas, pola: u.pola }])).values()].sort(Dom.rombelUrut);
      const pu = Pages['cetak-hadir-ujian'], mulai0 = pu && pu.mulai ? pu.mulai(per, jenis) : '';
      const pilih = await new Promise(res => { let hasil = null;
        Modal.buka({ title: 'Cetak Jadwal ' + jenis + ' per Kelas', sub: Dom.perLabel(per) + ' · satu lembar A4 per kelas', icon: 'printer', size: 'lg',
          body: '<div class="fgrid c2"><div class="field"><label>Pekan ujian mulai (Senin)</label><input type="date" class="input" id="ck-mulai" value="' + attr(mulai0) + '"><span class="help">Untuk menulis tanggal di samping hari. Kosongkan bila tanpa tanggal.</span></div>' +
            '<div class="field"><label>&nbsp;</label><label class="chk"><input type="checkbox" id="ck-semua" checked> <b>Pilih semua kelas (' + rbs.length + ')</b></label></div></div>' +
            (this.isDirty() ? '<div class="alert warn" style="margin:8px 0">' + ic('alert') + '<div>Ada perubahan yang belum disimpan — yang dicetak adalah jadwal di layar.</div></div>' : '') +
            '<div class="ck-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px;margin-top:8px">' + rbs.map(r => '<label class="chk card card-b" style="padding:8px 10px"><input type="checkbox" class="ck-rb" value="' + attr(r.key) + '" checked><span>' + dotProdi(r.prodi) + ' ' + esc(Dom.rombelLabel(r.prodi, r.angkatan, r.kelas, per, true)) + (Doc.mahad(r.kelas) ? ' <span class="badge sq">عربي</span>' : '') + ' <small class="faint">(' + items.filter(x => um.get(x.uid).rombel === r.key).length + ' MK)</small></span></label>').join('') + '</div>' +
            '<div class="help" style="margin-top:8px">Kelas Ma\'had Aly dicetak berbahasa Arab (dapat diatur di Tata Letak). Di pratinjau tersedia <b>Unduh Terpisah (ZIP)</b> — satu PDF per kelas.</div>',
          foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('eye') + 'Pratinjau &amp; Cetak</button>',
          onChange: (e, m) => { if (e.target.id === 'ck-semua') $$('.ck-rb', m.el).forEach(c => { c.checked = e.target.checked; }); },
          acts: { ok: (b, e, m) => { const k = $$('.ck-rb:checked', m.el).map(c => c.value); if (!k.length) return toast('Pilih minimal satu kelas.', 'warn'); hasil = { k, mulai: $('#ck-mulai', m.el).value }; m.close(); } }, onClose: () => res(hasil) });
      });
      if (!pilih) return;
      const semua = items.map(x => ({ uid: x.uid, pola: x.pola, hari: x.hari, sesi: x.sesi, pengawas: x.pengawas || '', gabung: x.gabung || '', sifat: x.sifat || '', sifatKet: x.sifatKet || '' })), l = rbs.filter(r => pilih.k.includes(r.key));
      const mulai = pilih.mulai ? isoTgl(Doc.senin(pilih.mulai)) : '';
      /* (v1.18) orientasi mengikuti Tata Letak → "Kertas mendatar (landscape)" */
      Cetak.buka({ judul: 'Pratinjau — Jadwal ' + jenis + ' per Kelas', sub: l.length + ' kelas · ' + Dom.perLabel(per) + ' · A4 (tegak / mendatar di Tata Letak)', periode: per, folder: 'Ujian', prefix: 'UJK', jenis: 'JADWAL_UJIAN_KELAS', orientasi: 'auto', bisaOrientasi: false,
        simpan: 'per', tata: 'UJIAN_KELAS', namaFile: 'Jadwal ' + jenis + ' per Kelas — ' + Dom.perLabel(per).replace('/', '-'),
        buat: (ctx) => l.map(rb => Doc.jadwalUjianKelas(rb, per, { jenis, mulai, semua, entri: semua.filter(x => um.get(x.uid).rombel === rb.key) }, ctx)) });
    }
  },
  /* (v1.14) filter tampilan & sorot dosen */
  ch: {
    hari(t) { this.st.hari = t.value; this.render(); }, prodi(t) { this.st.prodi = t.value; this.render(); },
    smt(t) { this.st.smt = t.value; this.render(); }, kelas(t) { this.st.kelas = t.value; this.render(); },
    sorot(t) { this.st.sorot = t.value; this.render(); }, sorotBaris(t) { this.st.sorotBaris = t.checked; this.render(); }
  },
  async simpan(btn) {
    for (const kunci of this.kerjaKotor()) {
      const w = this.st.kerja[kunci], [periode, jenis] = kunci.split('|');
      const entri = [...w.map.values()].map(x => ({ RealisasiID: x.uid, Pola: x.pola, Hari: x.hari, Sesi: x.sesi, Catatan: x.catatan || '', Pengawas: x.pengawas || '', Gabung: x.gabung || '', Sifat: x.sifat || '', SifatKet: x.sifatKet || '' }));
      const kirim = (pk) => api('ujian.simpan', { jenis, periode, entri, base: { Ujian: DB.ver.Ujian }, paksa: !!pk }, { silent: true });
      let r = await denganSibuk(btn, 'Menyimpan…', () => kirim(false));
      if (r.code === 'CONFLICT') r = await tanganiKonflik(r, () => kirim(true));
      if (!r.success) { if (r.code !== 'CONFLICT') toast(r.message, 'err'); return false; }
      w.kotor = false; w.map = null; toast(r.message);
    }
    this.render(); return true;
  }
});

/* =====================================================================
   (v1.6) SEMESTER LAMPAU — khusus Admin Utama
   Isi kurikulum & dosen pengampu semester sebelum semester berjalan
   (tanpa jadwal hari/jam), lalu Finalkan → terbaca di Pelaporan PDDIKTI.
   ===================================================================== */
defPage('lampau', {
  admin: true,
  deps: ['Kurikulum', 'Realisasi', 'Angkatan', 'Prodi', 'Kelas', 'Dosen', 'Jadwal', 'Pddikti'], refreshTabel: ['Kurikulum', 'Realisasi', 'Dosen'],
  st: { per: '', prodi: '', semua: false, cek: {}, dsn: {}, auto: true, q: '', ang: '', tutup: null, tanpaArsip: null, tanpaKunci: null },
  isDirty() { return Object.keys(this.st.cek).length + Object.keys(this.st.dsn).length > 0; },
  /** (v1.8) Buka/tutup kartu angkatan & kelompok kelas — diingat di browser ini (per prodi·angkatan[·kelas]). */
  lipatMuat() { const s = this.st; if (!s.tutup) s.tutup = LS.get('pa:lpTutup', {}) || {}; if (s.tanpaArsip === null) s.tanpaArsip = !!LS.get('pa:lpTanpaArsip', false); if (s.tanpaKunci === null) s.tanpaKunci = !!LS.get('pa:lpTanpaKunci', false); },
  lipatSimpan() { LS.set('pa:lpTutup', this.st.tutup); },
  kunciA(th) { return 'A|' + this.st.prodi + '|' + th; },
  kunciK(th, kl) { return 'K|' + this.st.prodi + '|' + th + '|' + kl; },
  dirtyInfo() { const a = Object.keys(this.st.cek).length, b = Object.keys(this.st.dsn).length; return { judul: [a ? a + ' centang MK' : '', b ? b + ' dosen pengampu' : ''].filter(Boolean).join(' · ') + ' belum disimpan', sub: 'Semester lampau ' + Dom.perLabel(this.st.per) + ' — tidak mengubah semester berjalan/disusun.' }; },
  buang() { this.st.cek = {}; this.st.dsn = {}; this.render(); },
  urut(k) { const p = Dom.perObj(k); return parseInt(p.ta, 10) * 2 + (p.smt === 'Genap' ? 1 : 0); },
  daftarPer() {
    const batas = this.urut(App.periode.berjalan.key), ang = Dom.angkatanSemua().map(a => num(a.Tahun, 0)).filter(Boolean), set = new Set();
    const awal = ang.length ? Math.min(...ang) : parseInt(App.periode.berjalan.ta, 10) - 4;
    for (let y = awal; y <= parseInt(App.periode.berjalan.ta, 10); y++) ['Ganjil', 'Genap'].forEach(sm => { const k = y + '/' + (y + 1) + ' ' + sm; if (this.urut(k) < batas) set.add(k); });
    DB.rows('Realisasi').forEach(r => { const k = r.TA + ' ' + r.Semester; if (/^\d{4}\/\d{4} (Ganjil|Genap)$/.test(k) && this.urut(k) < batas) set.add(k); });
    return [...set].sort((a, b) => this.urut(b) - this.urut(a));
  },
  per() {
    const l = this.daftarPer();
    if (!l.includes(this.st.per)) this.st.per = l[0] || '';
    return this.st.per;
  },
  real(per) { return Dom.memo('lp_real_' + per, () => { const m = new Map(); (Lampau.rows(per) || []).forEach(r => { if (r.TA + ' ' + r.Semester === per) m.set(r.KurikulumID, r); }); return m; }); },
  dicentang(k) { return k.ID in this.st.cek ? this.st.cek[k.ID] : (k.Dicentang === 'YA' && k.DibukaPada === this.st.per); },
  final(k) { return k.Permanen === 'YA' && k.DibukaPada === this.st.per && k.Dicentang === 'YA'; },
  /** Alasan baris tidak dapat diubah ('' = boleh). */
  kunci(k) {
    const per = this.st.per;
    if (this.final(k)) return 'Sudah final';
    if (k.Permanen === 'YA') return 'Permanen di ' + Dom.perLabel(k.DibukaPada || '-');
    if (k.Dicentang === 'YA' && k.DibukaPada && k.DibukaPada !== per) return 'Sudah dibuka di ' + Dom.perLabel(k.DibukaPada);
    return '';
  },
  dosenVal(k) { const x = this.st.dsn[k.ID], r = this.real(this.st.per).get(k.ID) || {}; return x || { Dosen1: r.Dosen1 || '', Dosen2: r.Dosen2 || '' }; },
  setDosen(k, f, v) {
    const r = this.real(this.st.per).get(k.ID) || {}, x = Object.assign({}, this.dosenVal(k)); x[f] = v;
    if (x.Dosen1 === (r.Dosen1 || '') && x.Dosen2 === (r.Dosen2 || '')) delete this.st.dsn[k.ID]; else this.st.dsn[k.ID] = x;
  },
  setCek(k, on) { const asli = k.Dicentang === 'YA' && k.DibukaPada === this.st.per; if (on === asli) delete this.st.cek[k.ID]; else this.st.cek[k.ID] = on; },
  /** Angkatan yang kuliah pada periode itu (semester 1–14) dan punya kurikulum di prodi terpilih. */
  angkatanPer(per, prodi) {
    const kur = DB.rows('Kurikulum');
    return [...new Set(kur.filter(k => k.Prodi === prodi && (Dom.mkDibuka(k) || (k.Dicentang === 'YA' && k.DibukaPada === per))).map(k => String(k.Angkatan)))].filter(th => { const sm = Dom.semMhs(th, per); return sm >= 1 && sm <= 14; }).sort((a, b) => num(b) - num(a));
  },
  render() {
    const s = this.st, per = this.per(), d0 = App.periode;
    const head = kepala({ crumb: ['Proses', 'Semester Lampau', per ? Dom.perLabel(per) : '—'], judul: 'Semester Lampau', badge: ' <span class="badge navy sq">' + ic('lock', 'ic-sm') + 'Khusus Admin Utama</span>' + (per ? ' <span class="badge orange sq">' + esc(Dom.perLabel(per)) + '</span>' : ''),
      desc: 'Isi mata kuliah dan dosen pengampu semester-semester sebelum ' + Dom.perLabel(d0.berjalan.key) + ' (tanpa jadwal hari/jam), lalu Finalkan agar terbaca di Pelaporan PDDIKTI.',
      aksi: btnRefresh(false) + '<button class="btn" data-a="kePddikti" ' + (per ? '' : 'disabled') + '>' + ic('report') + 'Lihat di PDDIKTI</button><button class="btn btn-primary" data-a="simpan" ' + (this.isDirty() ? '' : 'disabled') + '>' + ic('save') + 'Simpan</button>' });
    if (!per) { this.el.innerHTML = head + '<div class="card card-b">' + kosong('Belum ada angkatan terdaftar. Tambahkan angkatan & kurikulumnya di menu Kurikulum.', 'history') + '</div>'; App.savebar(this); return; }
    if (!Lampau.data[per]) { this.el.innerHTML = head + '<div class="card card-b">' + kosong('Memuat data ' + esc(Dom.perLabel(per)) + '…', 'history') + '</div>'; Lampau.ambil(per).then(() => { if (App.cur === this && this.st.per === per) this.render(); }); return; }
    const prodiL = Dom.prodi(); if (!prodiL.some(p => p.Kode === s.prodi)) s.prodi = (prodiL[0] || {}).Kode || '';
    const adaJ = !!Lampau.data[per].jadwal, kurPer = DB.rows('Kurikulum').filter(k => k.Dicentang === 'YA' && k.DibukaPada === per), real = this.real(per);
    const nFinal = kurPer.filter(k => k.Permanen === 'YA').length, nDosen = kurPer.filter(k => (real.get(k.ID) || {}).Dosen1).length;
    const opsiPer = this.daftarPer().map(k => ({ v: k, l: Dom.perLabel(k) + (Lampau.data[k] && Lampau.data[k].jadwal ? ' (sudah memakai Generate Jadwal)' : '') }));
    const ctl = '<div class="card card-b" style="margin-bottom:14px"><div class="row"><div class="field" style="min-width:260px"><label>Periode lampau</label><select class="input" data-ch="per">' + opsi(opsiPer, per) + '</select></div>' +
      '<div class="field"><label>Program studi</label><div class="row gap-s">' + prodiL.map(p => '<button class="chip ' + (s.prodi === p.Kode ? 'on' : '') + '" data-a="prodi" data-v="' + attr(p.Kode) + '">' + dotProdi(p.Kode) + ' ' + esc(p.Kode) + '</button>').join('') + '</div></div><span class="sp"></span>' +
      '<div class="stack" style="gap:6px"><label class="chk"><input type="checkbox" data-ch="semua" ' + (s.semua ? 'checked' : '') + '> Tampilkan MK semua semester kurikulum</label><label class="chk"><input type="checkbox" data-ch="auto" ' + (s.auto ? 'checked' : '') + '> Dosen terisi otomatis ke kelas lain (kode MK sama) yang masih kosong</label></div>' +
      '<div class="input-ic" style="width:min(240px,100%)">' + ic('search') + '<input class="input" data-in="q" placeholder="Cari MK / kode…" value="' + attr(s.q) + '"></div></div></div>';
    const kpis = '<div class="kpis">' + kpi({ lb: 'MK Dibuka', vl: kurPer.length + '<small>baris · semua prodi</small>', ic: 'book' }) + kpi({ lb: 'Dosen Terisi', vl: nDosen + '<small>/ ' + kurPer.length + '</small>', ic: 'usercheck', cls: nDosen === kurPer.length && kurPer.length ? 'ok' : 'warn', bar: pct(nDosen, kurPer.length), barCls: 'ok' }) +
      kpi({ lb: 'Final', vl: nFinal + '<small>/ ' + kurPer.length + '</small>', ic: 'okc', cls: nFinal && nFinal === kurPer.length ? 'ok' : '', ft: nFinal ? 'terbaca di Pelaporan PDDIKTI' : 'belum ada yang final' }) +
      kpi({ lb: 'Periode', vl: esc(Dom.perObj(per).smt) + '<small>' + esc(Dom.perObj(per).ta) + '</small>', ic: 'history', ft: 'sebelum ' + Dom.perLabel(d0.berjalan.key) }) + '</div>';
    const info = '<div class="alert info">' + ic('history') + '<div style="flex:1"><b>Cara pakai:</b> pilih periode lampau → centang mata kuliah yang dipelajari tiap angkatan (semester dihitung otomatis) → isi dosen pengampu → <b>Simpan</b> → <b>Finalkan</b>. Data final terbaca di <a href="#/pddikti">Pelaporan PDDIKTI</a> (pilih <i>Lampau · ' + esc(Dom.perLabel(per)) + '</i>). Menu ini tidak membuat jadwal hari/jam dan tidak mengubah ' + esc(Dom.perLabel(d0.berjalan.key)) + (d0.persiapan ? ' maupun ' + esc(Dom.perLabel(d0.disusun.key)) : '') + '.</div></div>';
    if (adaJ) { this.el.innerHTML = head + ctl + '<div class="card card-b">' + kosong('<b>' + esc(Dom.perLabel(per)) + '</b> sudah disusun lewat Generate Jadwal — kurikulum &amp; pengampunya mengikuti jadwal tersimpan.<br>Laporannya dapat langsung dibuka di Pelaporan PDDIKTI.<br><br><button class="btn btn-primary" data-a="kePddikti">' + ic('report') + 'Buka Pelaporan PDDIKTI</button>', 'cal') + '</div>'; App.savebar(this); return; }
    if (!Rekom.data && !Rekom._p) Rekom.ambil().then(() => { if (App.cur === this) this.render(); });
    const nidnT = (x) => String(x.NIDN || '').replace(/\D/g, '').length >= 8 ? '' : ' (tanpa NIDN)';
    const opsD = (v, ph, k) => { const rk = k ? Rekom.untuk({ prodi: k.Prodi, kode: k.KodeMK, nama: k.NamaMK }).slice(0, 5) : [], diRek = rk.some(x => x.id === v);
      return '<option value="">' + ph + '</option>' + (rk.length ? '<optgroup label="★ Rekomendasi — pernah mengampu MK ini">' + rk.map(x => { const d = DB.get('Dosen', 'ID', x.id) || {}; return '<option value="' + attr(x.id) + '"' + (x.id === v ? ' selected' : '') + '>★ ' + esc(d.Nama || x.id) + nidnT(d) + ' — ' + esc(Rekom.label(x)) + '</option>'; }).join('') + '</optgroup><optgroup label="Semua dosen">' : '') +
        Dom.dosen().filter(x => !(diRek && x.ID === v)).map(x => '<option value="' + attr(x.ID) + '"' + (x.ID === v ? ' selected' : '') + '>' + esc(x.Nama) + nidnT(x) + '</option>').join('') + (rk.length ? '</optgroup>' : ''); };
    this.lipatMuat();
    const arsipSet = Dom.angkatanArsip(), angSemua = this.angkatanPer(per, s.prodi), angPilih = angSemua.filter(th => !(s.tanpaArsip && arsipSet.has(th)));
    if (s.ang && !angPilih.includes(s.ang)) s.ang = '';
    const angL = s.ang ? [s.ang] : angPilih, kurP = DB.rows('Kurikulum').filter(k => k.Prodi === s.prodi), kelasUrut = (a, b) => num(Dom.kelasObj(a).Urutan, 99) - num(Dom.kelasObj(b).Urutan, 99) || String(a).localeCompare(b);
    const kartu = (th) => {
      const sm = Dom.semMhs(th, per), mk = kurP.filter(k => String(k.Angkatan) === th && (Dom.mkDibuka(k) || this.dicentang(k) || k.DibukaPada === per)), arsip = Dom.angkatanArsip().has(th);
      const tampil = mk.filter(k => (s.semua || String(k.Semester) === String(sm) || this.dicentang(k) || k.DibukaPada === per) && cocok(k.KodeMK + ' ' + k.NamaMK + ' ' + (k.NamaArab || ''), s.q) && !(s.tanpaKunci && this.kunci(k) && !this.final(k)));
      const buka = mk.filter(k => this.dicentang(k)), fin = mk.filter(k => this.final(k)), tanpaD = buka.filter(k => !this.dosenVal(k).Dosen1), sks = [...new Map(buka.map(k => [k.KodeMK, num(k.SKS, 0)])).values()].reduce((a, b) => a + b, 0);
      const kelas = [...new Set(tampil.map(k => k.Kelas))].sort(kelasUrut);
      const baris = kelas.map(kl => { const kk = this.kunciK(th, kl), tt = !!s.tutup[kk], nKl = tampil.filter(k => k.Kelas === kl).length;
        return '<tbody class="lp-g' + (tt ? ' tutup' : '') + '" data-g="' + attr(kk) + '"><tr class="lp-kls" data-a="lipatK" data-k="' + attr(kk) + '" title="Klik untuk ' + (tt ? 'membuka' : 'menutup') + ' daftar MK kelas ini"><td colspan="7">' + badgeKelas(kl) + ' <span class="faint">' + tampil.filter(k => k.Kelas === kl && this.dicentang(k)).length + ' MK dipilih · ' + nKl + ' MK</span></td>' +
          '<td class="lp-chev-td"><span class="lp-tt faint">' + (tt ? 'tertutup' : '') + '</span><button class="lp-chev" type="button" aria-label="Buka/tutup kelas ' + attr(kl) + '" aria-expanded="' + (!tt) + '">' + ic('down', 'ic-sm') + '</button></td></tr>' +
        tampil.filter(k => k.Kelas === kl).sort((a, b) => num(a.Semester) - num(b.Semester) || String(a.KodeMK).localeCompare(b.KodeMK)).map(k => {
          const on = this.dicentang(k), kc = this.kunci(k), dv = this.dosenVal(k), kotor = k.ID in s.cek || k.ID in s.dsn, dis = kc || !on ? ' disabled' : '';
          const st = this.final(k) ? '<span class="badge ok">' + ic('okc', 'ic-sm') + 'Final</span>' : kc ? '<span class="badge info">' + esc(kc) + '</span>' : on ? (dv.Dosen1 ? '<span class="badge info">Dibuka</span>' : '<span class="badge warn">Belum ada dosen</span>') : '<span class="faint">—</span>';
          return '<tr class="' + (kotor ? 'kotor' : '') + (on ? '' : ' lp-off') + '" data-row="' + attr(k.ID) + '"><td class="center"><input type="checkbox" class="chk-in" style="width:18px;height:18px;accent-color:var(--primary)" data-ch="cek" data-id="' + attr(k.ID) + '" ' + (on ? 'checked' : '') + (kc ? ' disabled title="' + attr(kc) + '"' : '') + '></td>' +
            '<td class="center' + (String(k.Semester) === String(sm) ? '' : ' faint') + '"><b>' + esc(k.Semester) + '</b></td><td class="mono">' + esc(k.KodeMK) + '</td><td style="min-width:200px"><b>' + esc(k.NamaMK) + '</b>' + (k.Tahfidz === 'YA' ? ' <span class="badge orange sq">Tahfidz</span>' : '') + (k.NamaArab ? '<div class="arab muted" style="font-size:12.5px">' + esc(k.NamaArab) + '</div>' : '') + '</td>' +
            '<td class="center"><b>' + esc(k.SKS) + '</b></td>' +
            '<td style="min-width:200px"><select class="input sm' + (on && !dv.Dosen1 && !kc ? ' kosong' : '') + '" data-ch="d" data-f="Dosen1" data-id="' + attr(k.ID) + '"' + dis + '>' + opsD(dv.Dosen1, '— dosen pengampu —', k) + '</select></td>' +
            '<td style="min-width:170px">' + (k.Tahfidz === 'YA' ? '<select class="input sm" data-ch="d" data-f="Dosen2" data-id="' + attr(k.ID) + '"' + dis + '>' + opsD(dv.Dosen2, '— dosen 2 (opsional) —', k) + '</select>' : '<span class="faint">—</span>') + '</td>' +
            '<td class="nowrap">' + st + '</td></tr>'; }).join('') + '</tbody>'; }).join('');
      const ta = !!s.tutup[this.kunciA(th)];
      return '<div class="card lp-card' + (ta ? ' tutup' : '') + '" data-th="' + attr(th) + '" style="margin-bottom:16px"><div class="card-h"><span class="badge navy sq">Angkatan ' + esc(th) + '</span><h3>Semester ' + sm + '</h3>' + (arsip ? '<span class="badge sq">' + ic('archive', 'ic-sm') + 'diarsipkan</span>' : '') +
        '<span class="badge">' + buka.length + ' MK · ' + sks + ' SKS</span>' + (buka.length ? '<span class="badge ' + (fin.length === buka.length ? 'ok' : '') + '">' + fin.length + '/' + buka.length + ' final</span>' : '') + (tanpaD.length ? '<span class="badge warn">' + tanpaD.length + ' tanpa dosen</span>' : '') + '<span class="sp"></span>' +
        '<button class="btn btn-sm" data-a="semuaSmt" data-v="' + attr(th) + '" title="Centang semua MK semester ' + sm + ' angkatan ' + th + '">' + ic('check', 'ic-sm') + 'Centang semua Smt ' + sm + '</button>' +
        '<button class="btn btn-sm btn-ghost" data-a="resetAng" data-v="' + attr(th) + '">Reset</button>' +
        '<button class="btn btn-sm lp-chev-a" data-a="lipatA" data-v="' + attr(th) + '" aria-expanded="' + (!ta) + '" title="' + (ta ? 'Buka' : 'Tutup') + ' daftar MK angkatan ' + attr(th) + '">' + ic('down', 'ic-sm') + '<span>' + (ta ? 'Buka' : 'Tutup') + '</span></button></div>' +
        '<div class="lp-ringkas" data-a="lipatA" data-v="' + attr(th) + '">' + ic('eyeoff', 'ic-sm') + ' Daftar ' + tampil.length + ' MK disembunyikan — klik untuk membuka</div>' +
        '<div class="tbl-wrap"><table class="tbl compact lp-tbl"><thead><tr><th class="center">Pilih</th><th class="center">Smt</th><th>Kode</th><th>Mata Kuliah</th><th class="center">SKS</th><th>Dosen Pengampu</th><th>Dosen 2</th><th class="lp-st-h">Status' + (kelas.length > 1 ? '<button class="lp-chev lp-chev-all" type="button" data-a="lipatKSemua" data-v="' + attr(th) + '" title="Buka/tutup semua kelas angkatan ini">' + ic('down', 'ic-sm') + '</button>' : '') + '</th></tr></thead>' +
        (baris || '<tbody><tr><td colspan="8">' + kosong(mk.length ? 'Tidak ada MK semester ' + sm + ' pada filter ini. Centang "Tampilkan MK semua semester" bila perlu.' : 'Angkatan ' + th + ' belum punya kurikulum ' + s.prodi + '. Impor lewat menu Kurikulum.', 'book') + '</td></tr></tbody>') + '</table></div></div>';
    };
    const kurProdiPer = kurPer.filter(k => k.Prodi === s.prodi), finProdi = kurProdiPer.filter(k => k.Permanen === 'YA').length;
    const bar = '<div class="row" style="margin:0 2px 12px"><b style="color:var(--primary)">' + ic('layers', 'ic-sm') + ' ' + esc(Dom.prodiNama(s.prodi)) + '</b><span class="muted">· ' + angSemua.length + ' angkatan kuliah di ' + esc(Dom.perLabel(per)) + ' · ' + kurProdiPer.length + ' MK dibuka · ' + finProdi + ' final</span><span class="sp"></span>' +
      (finProdi ? '<button class="btn btn-ghost" data-a="bukaFinal">' + ic('unlock') + 'Buka Final ' + esc(s.prodi) + '</button>' : '') +
      '<button class="btn btn-ok" data-a="finalkan" ' + (kurPer.some(k => k.Permanen !== 'YA') || this.isDirty() ? '' : 'disabled') + '>' + ic('okc') + 'Finalkan…</button></div>';
    /* (v1.8) navigasi: pilih angkatan, sembunyikan angkatan diarsipkan, buka/tutup semua */
    const nav = angSemua.length ? '<div class="card card-b lp-nav"><div class="row gap-s"><span class="lbl">ANGKATAN:</span><div class="row gap-s">' +
        ['', ...angPilih].map(th => '<button class="chip' + (s.ang === th ? ' on' : '') + '" data-a="angLp" data-v="' + attr(th) + '"' + (th && arsipSet.has(th) ? ' title="Angkatan ' + attr(th) + ' sudah diarsipkan"' : '') + '>' + (th ? esc(th) + ' · Smt ' + Dom.semMhs(th, per) + (arsipSet.has(th) ? ' ' + ic('archive', 'ic-sm') : '') : 'Semua (' + angPilih.length + ')') + '</button>').join('') + '</div>' +
        (arsipSet.size && angSemua.some(th => arsipSet.has(th)) ? '<label class="chk" style="margin-left:4px"><input type="checkbox" data-ch="tanpaArsip" ' + (s.tanpaArsip ? 'checked' : '') + '> Sembunyikan angkatan diarsipkan</label>' : '') +
        '<label class="chk" style="margin-left:4px" title="MK berstatus Permanen/Sudah dibuka di periode lain tidak dapat dicentang di periode ini"><input type="checkbox" data-ch="tanpaKunci" ' + (s.tanpaKunci ? 'checked' : '') + '> Sembunyikan MK milik periode lain</label><span class="sp"></span>' +
        '<button class="btn btn-sm" data-a="lipatSemua" data-v="buka">' + ic('down', 'ic-sm') + 'Buka semua</button><button class="btn btn-sm" data-a="lipatSemua" data-v="tutup">' + ic('down', 'ic-sm lp-rot') + 'Tutup semua</button><button class="btn btn-sm" data-a="lipatSemua" data-v="final" title="Tutup kartu angkatan yang seluruh MK-nya sudah final">' + ic('okc', 'ic-sm') + 'Tutup yang sudah final</button></div></div>' : '';
    this.el.innerHTML = head + info + ctl + kpis + bar + nav + (angL.length ? angL.map(kartu).join('') : '<div class="card card-b">' + kosong('Tidak ada angkatan ' + esc(s.prodi) + ' yang berkuliah pada ' + esc(Dom.perLabel(per)) + ' (atau kurikulumnya belum diimpor).', 'cap') + '</div>');
    App.savebar(this);
  },
  terapLipatA(card, tt) {
    card.classList.toggle('tutup', tt);
    const b = $('.lp-chev-a', card); if (b) { b.setAttribute('aria-expanded', String(!tt)); b.title = (tt ? 'Buka' : 'Tutup') + ' daftar MK angkatan ' + card.dataset.th; const sp = $('span', b); if (sp) sp.textContent = tt ? 'Buka' : 'Tutup'; }
  },
  terapLipatK(g, tt) {
    g.classList.toggle('tutup', tt);
    const tr = $('tr.lp-kls', g); if (!tr) return;
    tr.title = 'Klik untuk ' + (tt ? 'membuka' : 'menutup') + ' daftar MK kelas ini';
    const t = $('.lp-tt', tr); if (t) t.textContent = tt ? 'tertutup' : '';
    const c = $('.lp-chev', tr); if (c) c.setAttribute('aria-expanded', String(!tt));
  },
  segarBaris(k) {
    const tr = $('tr[data-row="' + CSS.escape(k.ID) + '"]', this.el); if (!tr) return;
    const on = this.dicentang(k), kc = this.kunci(k), dv = this.dosenVal(k);
    tr.classList.toggle('kotor', k.ID in this.st.cek || k.ID in this.st.dsn); tr.classList.toggle('lp-off', !on);
    $$('select', tr).forEach(sel => { sel.disabled = !!kc || !on; sel.value = dv[sel.dataset.f] || ''; if (sel.dataset.f === 'Dosen1') sel.classList.toggle('kosong', on && !dv.Dosen1 && !kc); });
    const b = $('[data-a="simpan"]', this.el); if (b) b.disabled = !this.isDirty();
    App.savebar(this);
  },
  acts: {
    simpan(b) { this.simpan(b); },
    async refresh(b) { delete Lampau.data[this.st.per]; await App.aksiUmum.refresh.call(this, b); },
    prodi(b) { this.st.prodi = b.dataset.v; this.render(); },
    kePddikti() { App.nav('pddikti/susun', { periode: this.st.per }); },
    semuaSmt(b) {
      const th = b.dataset.v, sm = Dom.semMhs(th, this.st.per);
      const l = DB.rows('Kurikulum').filter(k => k.Prodi === this.st.prodi && String(k.Angkatan) === th && String(k.Semester) === String(sm) && !this.kunci(k) && Dom.mkDibuka(k));
      l.forEach(k => this.setCek(k, true)); this.render();
      toast(l.length + ' MK semester ' + sm + ' angkatan ' + th + ' dicentang. Isi dosen lalu Simpan.', 'info');
    },
    /* (v1.8) buka/tutup tanpa menggambar ulang halaman (posisi gulir tetap) */
    lipatA(b) {
      const th = b.dataset.v, k = this.kunciA(th), tt = !this.st.tutup[k], card = b.closest('.lp-card');
      if (tt) this.st.tutup[k] = true; else delete this.st.tutup[k]; this.lipatSimpan();
      if (!card) return;
      this.terapLipatA(card, tt);
      const tb = ($('#topbar') || { offsetHeight: 62 }).offsetHeight, top = card.getBoundingClientRect().top;
      if (tt && top < tb) window.scrollTo({ top: Math.max(0, top + window.scrollY - tb - 10) });   /* kartu yang ditutup dari tengah daftar tetap terlihat */
    },
    lipatK(b) {
      const k = b.dataset.k, tt = !this.st.tutup[k], g = b.closest('tbody.lp-g');
      if (tt) this.st.tutup[k] = true; else delete this.st.tutup[k]; this.lipatSimpan();
      if (g) this.terapLipatK(g, tt);
    },
    lipatKSemua(b) {
      const card = b.closest('.lp-card'); if (!card) return;
      const gs = $$('tbody.lp-g', card), tt = gs.some(g => !g.classList.contains('tutup'));
      gs.forEach(g => { if (tt) this.st.tutup[g.dataset.g] = true; else delete this.st.tutup[g.dataset.g]; this.terapLipatK(g, tt); }); this.lipatSimpan();
    },
    lipatSemua(b) {
      const v = b.dataset.v, per = this.st.per;
      $$('.lp-card', this.el).forEach(card => {
        const th = card.dataset.th, k = this.kunciA(th);
        let tt = v === 'tutup';
        if (v === 'final') { const buka = DB.rows('Kurikulum').filter(x => x.Prodi === this.st.prodi && String(x.Angkatan) === th && this.dicentang(x)); tt = buka.length > 0 && buka.every(x => this.final(x)) ? true : !!this.st.tutup[k]; }
        if (tt) this.st.tutup[k] = true; else delete this.st.tutup[k];
        if (v === 'buka') $$('tbody.lp-g', card).forEach(g => { delete this.st.tutup[g.dataset.g]; this.terapLipatK(g, false); });
        this.terapLipatA(card, tt);
      });
      this.lipatSimpan();
      if (v === 'final') toast('Kartu angkatan yang seluruh MK-nya sudah final (' + Dom.perLabel(per) + ') ditutup.', 'info');
    },
    angLp(b) { this.st.ang = b.dataset.v; this.render(); window.scrollTo({ top: Math.max(0, ($('.lp-nav', this.el) || this.el).getBoundingClientRect().top + window.scrollY - 80) }); },
    resetAng(b) { DB.rows('Kurikulum').filter(k => k.Prodi === this.st.prodi && String(k.Angkatan) === b.dataset.v).forEach(k => { delete this.st.cek[k.ID]; delete this.st.dsn[k.ID]; }); this.render(); },
    async finalkan(b) {
      if (this.isDirty()) { if (!(await konfirmasi('Simpan perubahan terlebih dahulu, lalu lanjut memfinalkan?', { ok: 'Simpan & lanjut' }))) return; if (!(await this.simpan(b))) return; }
      const per = this.st.per, kurPer = DB.rows('Kurikulum').filter(k => k.Dicentang === 'YA' && k.DibukaPada === per && k.Permanen !== 'YA'), real = this.real(per);
      const hit = (l) => ({ n: l.length, kurang: l.filter(k => !(real.get(k.ID) || {}).Dosen1).length });
      const hp = hit(kurPer.filter(k => k.Prodi === this.st.prodi)), ha = hit(kurPer);
      if (!ha.n) return toast('Belum ada mata kuliah yang dicentang (atau semuanya sudah final).', 'warn');
      const pilih = await new Promise(res => { let hasil = null;
        Modal.buka({ title: 'Finalkan ' + Dom.perLabel(per), sub: 'Semester lampau', icon: 'okc',
          body: '<div class="stack">' + [['prodi', 'Program studi ' + this.st.prodi + ' saja', hp], ['semua', 'Semua program studi', ha]].map((x, i) => '<label class="radio-card"><input type="radio" name="lf" value="' + x[0] + '" ' + (i === 0 && hp.n ? 'checked' : i === 1 && !hp.n ? 'checked' : '') + (x[2].n ? '' : ' disabled') + '> <span><b>' + esc(x[1]) + '</b><small class="faint" style="display:block">' + x[2].n + ' MK belum final' + (x[2].kurang ? ' · <span style="color:var(--err)">' + x[2].kurang + ' belum ada dosen</span>' : '') + '</small></span></label>').join('') +
            '<div class="alert info" style="margin:0">' + ic('info') + '<div>MK final terkunci (tidak dapat diubah) dan langsung terbaca di Pelaporan PDDIKTI. Setiap MK wajib punya dosen pengampu. Membuka kembali dapat dilakukan lewat tombol <b>Buka Final</b>.</div></div></div>',
          foot: '<button class="btn" data-close>Batal</button><button class="btn btn-ok" data-a="ok">' + ic('okc') + 'Finalkan</button>', onClose: () => res(hasil),
          acts: { ok: (bb, e, m) => { hasil = ($('input[name="lf"]:checked', m.el) || {}).value || 'prodi'; m.close(); } } }); });
      if (!pilih) return;
      const r = await denganSibuk(b, 'Memfinalkan…', () => api('riwayat.final', { periode: per, prodi: pilih === 'prodi' ? [this.st.prodi] : [] }, { silent: true }));
      if (r.success && r.data.lampau) { Lampau.set(r.data.lampau); this.render(); }
      if (!r.success) { if (r.data && r.data.kurang) Modal.buka({ title: 'Belum dapat difinalkan', icon: 'alert', body: '<p>' + r.data.kurang.length + ' mata kuliah belum memiliki dosen pengampu:</p><ul style="margin:6px 0 0;padding-left:18px">' + r.data.kurang.slice(0, 30).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>', foot: '<button class="btn btn-primary" data-close>Tutup</button>' }); else toast(r.message, 'err'); return; }
      toast(r.message);
    },
    async bukaFinal(b) {
      if (!(await konfirmasi('Buka kembali MK final <b>' + esc(this.st.prodi) + '</b> pada ' + esc(Dom.perLabel(this.st.per)) + ' agar dapat diubah? Draf PDDIKTI yang sudah final tidak ikut terbuka.', { ok: 'Buka kembali', icon: 'unlock' }))) return;
      const r = await denganSibuk(b, 'Membuka…', () => api('riwayat.final', { periode: this.st.per, prodi: [this.st.prodi], buka: true }));
      if (r.success) { if (r.data.lampau) Lampau.set(r.data.lampau); this.render(); toast(r.message); }
    }
  },
  ch: {
    async per(t) {
      if (this.isDirty() && !(await konfirmasi('Perubahan ' + esc(Dom.perLabel(this.st.per)) + ' belum disimpan. Buang dan pindah periode?', { danger: true, ok: 'Buang & pindah' }))) { t.value = this.st.per; return; }
      Object.assign(this.st, { per: t.value, cek: {}, dsn: {} }); this.render();
    },
    semua(t) { this.st.semua = t.checked; this.render(); },
    tanpaArsip(t) { this.st.tanpaArsip = t.checked; LS.set('pa:lpTanpaArsip', t.checked); this.render(); },
    tanpaKunci(t) { this.st.tanpaKunci = t.checked; LS.set('pa:lpTanpaKunci', t.checked); this.render(); },
    auto(t) { this.st.auto = t.checked; },
    cek(t) { const k = DB.get('Kurikulum', 'ID', t.dataset.id); if (!k) return; this.setCek(k, t.checked); this.segarBaris(k); },
    d(t) {
      const k = DB.get('Kurikulum', 'ID', t.dataset.id); if (!k) return;
      this.setDosen(k, t.dataset.f, t.value); this.segarBaris(k);
      if (this.st.auto && t.dataset.f === 'Dosen1' && t.value) {
        DB.rows('Kurikulum').filter(x => x.ID !== k.ID && x.Prodi === k.Prodi && String(x.Angkatan) === String(k.Angkatan) && String(x.KodeMK).toUpperCase() === String(k.KodeMK).toUpperCase() && this.dicentang(x) && !this.kunci(x) && !this.dosenVal(x).Dosen1)
          .forEach(x => { this.setDosen(x, 'Dosen1', t.value); this.segarBaris(x); });
      }
    }
  },
  inp: { q: debounce(function (t) { this.st.q = t.value; this.render(); const i = $('[data-in="q"]', this.el); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250) },
  async simpan(btn) {
    const s = this.st, per = s.per;
    const centang = Object.keys(s.cek).map(id => ({ id, on: s.cek[id] }));
    const pengampu = Object.keys(s.dsn).filter(id => { const k = DB.get('Kurikulum', 'ID', id); return k && this.dicentang(k); }).map(id => Object.assign({ id }, s.dsn[id]));
    if (!centang.length && !pengampu.length) { s.dsn = {}; this.render(); return true; }
    const kirim = (pk) => api('riwayat.simpan', { periode: per, centang, pengampu, sebagian: true, base: pk ? undefined : { Kurikulum: DB.ver.Kurikulum, Realisasi: DB.ver.Realisasi } }, { silent: true });
    let r = await denganSibuk(btn, 'Menyimpan…', () => kirim(false));
    if (r.code === 'CONFLICT') r = await tanganiKonflik(r, () => kirim(true));
    if (!r.success) { if (r.code !== 'CONFLICT') toast(r.message, 'err'); return false; }
    s.cek = {}; s.dsn = {}; if (r.data && r.data.lampau) Lampau.set(r.data.lampau);
    const g = (r.data && r.data.galat) || [];
    if (g.length) Modal.buka({ title: 'Sebagian dilewati', icon: 'alert', body: '<ul style="margin:0;padding-left:18px">' + g.slice(0, 30).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>', foot: '<button class="btn btn-primary" data-close>Tutup</button>' });
    toast(r.message, g.length ? 'warn' : 'ok'); this.render(); return true;
  }
});

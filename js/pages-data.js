/* =====================================================================
   PENJADWALAN AL WAFA — pages-data.js
   Agenda Kegiatan Akademik, Ringkasan, Dosen, Mahasiswa, Kurikulum,
   Kalender Akademik.
   ===================================================================== */
'use strict';
/* ---------- komponen bersama ---------- */
function kepala(o) {
  const cr = (o.crumb || []).map((c, i, a) => i === a.length - 1 ? '<b>' + esc(c) + '</b>' : esc(c) + ic('right')).join(' ');
  return (cr ? '<div class="crumb">' + cr + '</div>' : '') + '<div class="ph"><div class="ph-t"><h1>' + o.judul + (o.badge || '') + '</h1>' + (o.desc ? '<p class="desc">' + o.desc + '</p>' : '') + '</div><div class="ph-a">' + (o.aksi || '') + '</div></div>';
}
function btnRefresh(label) { return '<button class="btn" data-a="refresh" title="Muat ulang dari spreadsheet">' + ic('refresh') + (label === false ? '' : 'Refresh') + '</button>'; }
function kpi(o) {
  return '<div class="kpi ' + (o.cls || '') + (o.act ? ' click' : '') + '"' + (o.act ? ' data-a="' + o.act + '"' + (o.v !== undefined ? ' data-v="' + attr(o.v) + '"' : '') : '') + '><div class="lb">' + o.lb + '</div><div class="ik">' + ic(o.ic || 'info') + '</div><div class="vl">' + o.vl + '</div>' +
    (o.ft ? '<div class="ft">' + o.ft + '</div>' : '') + (o.bar !== undefined ? '<div class="bar ' + (o.barCls || '') + '"><i style="width:' + Math.max(0, Math.min(100, o.bar)) + '%"></i></div>' : '') + '</div>';
}
function badgeKelas(nama) { const w = Dom.kelasWarna(nama); return '<span class="kls" style="background:color-mix(in srgb,' + w + ' 14%,transparent);color:' + w + '">' + esc(nama) + '</span>'; }
function dotProdi(kode) { return '<span class="dotc" style="background:' + attr(Dom.prodiWarna(kode)) + '"></span>'; }
function waTampil(v) { const s = String(v || '').replace(/[^0-9]/g, ''); if (!s) return ''; const n = s.startsWith('0') ? '62' + s.slice(1) : s; return '+' + n.slice(0, 2) + ' ' + n.slice(2, 5) + '-' + n.slice(5, 9) + '-' + n.slice(9); }
function waValid(v) { return /^08\d{8,12}$/.test(hp08(v)); }
function hp08(v) { let s = String(v || '').trim().replace(/[^0-9+]/g, '').replace(/^\+/, ''); if (!s) return ''; if (s.startsWith('62')) s = '0' + s.slice(2); else if (s.startsWith('8')) s = '0' + s; return s; }
DB.patch = function (n, key, id, patch) {
  const t = this.raw[n]; if (!t) return;
  const ki = t.h.indexOf(key), row = t.r.find(r => String(r[ki]) === String(id)); if (!row) return;
  Object.keys(patch).forEach(k => { const i = t.h.indexOf(k); if (i >= 0) row[i] = patch[k]; });
  this.set(n, t); App.onData([n]);
};
async function tanganiKonflik(r, ulang) {
  if (r.code !== 'CONFLICT') return r;
  const j = await konfirmasi(r.message, { title: 'Data sudah diubah pengguna lain', icon: 'alert', ok: 'Simpan tetap (timpa)', batal: 'Batal', extra: '<button class="btn" data-a="alt">Muat ulang data terbaru</button>' });
  if (j === true) return ulang();
  if (j === 'alt') { await App.boot(true); toast('Data terbaru dimuat. Periksa lagi lalu simpan.', 'info'); }
  return r;
}

/* =====================================================================
   AGENDA KEGIATAN AKADEMIK (khusus Admin Utama)
   ===================================================================== */
defPage('agenda', {
  admin: true, deps: ['Agenda'], refreshTabel: ['Agenda'],
  st: { filter: 'semua', q: '', hal: 1 },
  status(a) {
    if (a.Selesai === 'YA') return 'done';
    const b = tgl(a.Batas); if (!b) return '';
    const sisa = b - Date.now();
    if (sisa < 0) return 'late';
    if (sisa <= 3 * 86400000) return 'near';
    return '';
  },
  hitungMendesak() { return DB.rows('Agenda').filter(a => ['near', 'late'].includes(this.status(a))).length; },
  render() {
    const rows = DB.rows('Agenda').slice(), st = this.st, s = a => this.status(a);
    const n = { belum: rows.filter(a => a.Selesai !== 'YA').length, near: rows.filter(a => s(a) === 'near').length, late: rows.filter(a => s(a) === 'late').length, done: rows.filter(a => a.Selesai === 'YA').length };
    let list = rows.filter(a => st.filter === 'semua' || (st.filter === 'belum' && a.Selesai !== 'YA') || s(a) === st.filter).filter(a => cocok(a.Judul + ' ' + a.Catatan, st.q));
    list.sort((a, b) => (a.Selesai === 'YA') - (b.Selesai === 'YA') || String(a.Batas).localeCompare(String(b.Batas)));
    const per = 15, tot = list.length; st.hal = Math.min(st.hal, Math.max(1, Math.ceil(tot / per)));
    const lbl = { near: '<span class="badge warn">Mendekati batas</span>', late: '<span class="badge err">Terlambat</span>', done: '<span class="badge ok">Selesai</span>', '': '<span class="badge">Berjalan</span>' };
    this.el.innerHTML = kepala({ crumb: ['Agenda Kegiatan Akademik'], judul: 'Agenda Kegiatan Akademik', badge: ' <span class="badge info sq">' + ic('shield', 'ic-sm') + 'Khusus Admin Utama</span>',
        desc: 'Catatan pribadi pekerjaan beserta waktu mulai dan batas akhirnya. Tidak terhubung ke menu lain dan tidak terlihat oleh Pengguna.',
        aksi: '<button class="btn" data-a="lihat">' + ic('bell') + 'Lihat Pengingat</button>' + btnRefresh() + '<button class="btn btn-primary" data-a="tambah">' + ic('plus') + 'Tambah Agenda</button>' }) +
      '<div class="kpis">' + kpi({ lb: 'Belum Selesai', vl: n.belum, ic: 'hourglass', ft: 'Menunggu diselesaikan', act: 'f', v: 'belum' }) + kpi({ lb: 'Mendekati Batas (H-3)', vl: n.near, ic: 'clock', cls: 'warn', ft: 'Segera tangani', act: 'f', v: 'near' }) +
      kpi({ lb: 'Terlambat', vl: n.late, ic: 'alert', cls: 'err', ft: 'Melewati batas akhir', act: 'f', v: 'late' }) + kpi({ lb: 'Selesai', vl: n.done, ic: 'okc', cls: 'ok', ft: 'Diselesaikan', act: 'f', v: 'done' }) + '</div>' +
      '<div class="card"><div class="card-h"><div class="seg">' + [['semua', 'Semua', rows.length], ['belum', 'Belum Selesai', n.belum], ['near', 'Mendekati Batas', n.near], ['late', 'Terlambat', n.late], ['done', 'Selesai', n.done]].map(x => '<button data-a="f" data-v="' + x[0] + '" class="' + (st.filter === x[0] ? 'on' : '') + '">' + x[1] + ' <small>(' + x[2] + ')</small></button>').join('') + '</div><span class="sp"></span>' +
      '<div class="input-ic" style="width:min(280px,100%)">' + ic('search') + '<input class="input" data-in="q" placeholder="Cari agenda…" value="' + attr(st.q) + '"></div></div>' +
      '<div id="ag-list">' + (list.slice((st.hal - 1) * per, st.hal * per).map(a => {
        const k = s(a);
        return '<div class="ag-item ' + k + '"><button class="ag-check ' + (a.Selesai === 'YA' ? 'on' : '') + '" data-a="cek" data-id="' + attr(a.ID) + '" title="' + (a.Selesai === 'YA' ? 'Batalkan tanda selesai' : 'Tandai selesai') + '">' + ic('check', 'ic-sm') + '</button>' +
          '<div style="flex:1;min-width:0"><div class="ttl">' + esc(a.Judul) + '</div>' + (a.Catatan ? '<div class="muted" style="font-size:13px;margin-top:2px;white-space:pre-line">' + esc(a.Catatan) + '</div>' : '') +
          '<div class="meta">' + (a.Mulai ? '<span>' + ic('cal', 'ic-sm') + ' Mulai ' + esc(fmtTglJam(a.Mulai)) + '</span>' : '') + '<span>' + ic('alarm', 'ic-sm') + ' Batas ' + esc(fmtTglJam(a.Batas)) + (a.Selesai !== 'YA' ? ' · <b>' + esc(relatif(a.Batas)) + '</b>' : '') + '</span>' +
          (a.Selesai === 'YA' && a.WaktuSelesai ? '<span>' + ic('okc', 'ic-sm') + ' Selesai ' + esc(fmtTglJam(a.WaktuSelesai)) + '</span>' : '') + '</div></div>' +
          '<div class="row gap-s">' + lbl[k] + '<button class="btn btn-ghost btn-sm btn-icon" data-a="ubah" data-id="' + attr(a.ID) + '" title="Ubah">' + ic('edit', 'ic-sm') + '</button><button class="btn btn-ghost btn-sm btn-icon" data-a="hapus" data-id="' + attr(a.ID) + '" title="Hapus">' + ic('trash', 'ic-sm') + '</button></div></div>';
      }).join('') || kosong(rows.length ? 'Tidak ada agenda pada filter ini.' : 'Belum ada agenda. Tambahkan pekerjaan beserta batas akhirnya.', 'alarm')) + '</div>' +
      (tot > per ? pagerHtml(tot, st.hal, per, 'agenda') : '') + '</div>';
  },
  acts: {
    f(b) { this.st.filter = b.dataset.v; this.st.hal = 1; this.render(); },
    pg(b) { this.st.hal = +b.dataset.p; this.render(); },
    lihat() { this.popup(true); },
    tambah() { this.form(); },
    ubah(b) { this.form(DB.get('Agenda', 'ID', b.dataset.id)); },
    cek(b) { this.ceklis(b.dataset.id); },
    async hapus(b) {
      const a = DB.get('Agenda', 'ID', b.dataset.id);
      if (!(await konfirmasi('Hapus agenda <b>' + esc(a.Judul) + '</b>?', { danger: true, ok: 'Hapus' }))) return;
      await api('agenda.hapus', { id: a.ID });
    }
  },
  inp: { q: debounce(function (t) { this.st.q = t.value; this.st.hal = 1; this.render(); const i = $('[data-in="q"]', this.el); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250) },
  async ceklis(id) {
    const a = DB.get('Agenda', 'ID', id); if (!a) return;
    const baru = a.Selesai === 'YA' ? 'TIDAK' : 'YA', lama = { Selesai: a.Selesai, WaktuSelesai: a.WaktuSelesai };
    DB.patch('Agenda', 'ID', id, { Selesai: baru, WaktuSelesai: baru === 'YA' ? isoJam() : '' });
    const r = await api('agenda.simpan', { agenda: { ID: id, Selesai: baru } }, { silent: true });
    if (!r.success) { DB.patch('Agenda', 'ID', id, lama); toast(r.message, 'err'); } else toast(r.message);
  },
  form(a) {
    a = a || {};
    const now = new Date(), b = new Date(now.getTime() + 3 * 86400000);
    Modal.buka({ title: a.ID ? 'Ubah Agenda' : 'Tambah Agenda', icon: 'alarm',
      body: '<div class="stack"><div class="field"><label>Judul kegiatan *</label><input class="input" id="ag-j" value="' + attr(a.Judul || '') + '" maxlength="200"></div>' +
        '<div class="field"><label>Catatan (opsional)</label><textarea class="input" id="ag-c" rows="3">' + esc(a.Catatan || '') + '</textarea></div>' +
        '<div class="fgrid c2"><div class="field"><label>Waktu mulai</label><input class="input" type="datetime-local" id="ag-m" value="' + attr(a.Mulai || isoJam(now)) + '"></div>' +
        '<div class="field"><label>Batas akhir *</label><input class="input" type="datetime-local" id="ag-b" value="' + attr(a.Batas || isoTgl(b) + 'T16:00') + '"></div></div></div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('save') + 'Simpan</button>',
      acts: { ok: async (btn, e, m) => {
        const d = { ID: a.ID, Judul: $('#ag-j').value.trim(), Catatan: $('#ag-c').value.trim(), Mulai: $('#ag-m').value, Batas: $('#ag-b').value };
        if (!d.Judul) return toast('Judul kegiatan wajib diisi.', 'err');
        if (!d.Batas) return toast('Batas akhir wajib diisi.', 'err');
        if (d.Mulai && d.Batas < d.Mulai) return toast('Batas akhir tidak boleh sebelum waktu mulai.', 'err');
        const r = await denganSibuk(btn, 'Menyimpan…', () => api('agenda.simpan', { agenda: d }));
        if (r.success) { m.close(); toast(r.message); }
      } } });
  },
  /** Pop-up pengingat: saat membuka aplikasi & Refresh; "Ingatkan nanti" = sembunyi sampai besok. */
  popup(paksa) {
    if (!Sesi.admin()) return;
    const list = DB.rows('Agenda').filter(a => ['near', 'late'].includes(this.status(a))).sort(by('Batas'));
    if (!paksa) { if (!list.length) return; if (LS.get('pa:tunda', '') === isoTgl()) return; if ($('.modal-back .rem-pop')) return; }
    const late = list.filter(a => this.status(a) === 'late'), near = list.filter(a => this.status(a) === 'near');
    const item = (a) => { const k = this.status(a), sisa = Math.ceil((tgl(a.Batas) - Date.now()) / 86400000);
      return '<div class="rem-item ' + k + '"><button class="ag-check" data-a="cek" data-id="' + attr(a.ID) + '" title="Tandai selesai">' + ic('check', 'ic-sm') + '</button><div style="flex:1;min-width:0"><div style="font-weight:600;font-size:15px">' + esc(a.Judul) + '</div>' +
        '<div class="muted" style="font-size:12.5px;margin-top:3px">' + (k === 'late' ? '<span style="color:var(--err)">' + ic('alarm', 'ic-sm') + ' Terlewat ' + esc(relatif(a.Batas)) + '</span>' : ic('cal', 'ic-sm') + ' ' + esc(fmtTglJam(a.Batas))) + '</div></div>' + (k === 'near' ? '<span class="badge orange sq">H-' + Math.max(0, sisa) + '</span>' : '') + '</div>'; };
    const body = '<div class="rem-pop">' + (list.length ? '<div class="alert info" style="margin:-4px 0 14px"><div>' + (late.length ? '<b style="color:var(--err)">● ' + late.length + ' agenda terlambat</b>' : '') + (late.length && near.length ? ' · ' : '') + (near.length ? '<b style="color:var(--warn)">' + near.length + ' mendekati batas akhir</b>' : '') + '</div><span class="sp"></span><span class="muted">Prioritas Hari Ini</span></div>' +
      (late.length ? '<div class="lbl" style="color:var(--err);margin-bottom:8px">' + ic('alertc', 'ic-sm') + ' TERLAMBAT</div>' + late.map(item).join('') : '') +
      (near.length ? '<div class="lbl" style="color:var(--warn);margin:12px 0 8px">' + ic('hourglass', 'ic-sm') + ' MENDEKATI BATAS (H-3)</div>' + near.map(item).join('') : '') : kosong('Tidak ada agenda yang mendekati batas atau terlambat. ', 'okc')) + '</div>';
    Modal.buka({ title: 'Pengingat Agenda', sub: list.length ? 'Selesaikan segera (' + list.length + ' agenda mendesak)' : 'Semua aman', icon: 'bell', navy: true, body,
      foot: '<button class="link-btn" data-a="buka" style="margin-right:auto">Buka Agenda Lengkap →</button><button class="btn" data-a="nanti">Ingatkan nanti</button><button class="btn btn-primary" data-close>Tutup</button>',
      acts: {
        cek: async (b) => { b.classList.add('on'); await this.ceklis(b.dataset.id); b.closest('.rem-item').style.opacity = '.45'; },
        nanti: (b, e, m) => { LS.set('pa:tunda', isoTgl()); m.close(); toast('Pengingat disembunyikan sampai besok.', 'info'); },
        buka: (b, e, m) => { m.close(); App.nav('agenda'); }
      } });
  }
});

/* =====================================================================
   RINGKASAN
   ===================================================================== */
defPage('ringkasan', {
  deps: ['Mahasiswa', 'Realisasi', 'Jadwal', 'Dosen', 'Kurikulum', 'Prodi', 'Kelas', 'Angkatan'], refreshTabel: ['Realisasi', 'Jadwal', 'Dosen', 'Kurikulum', 'Mahasiswa'], pakaiPer: true,
  st: { mode: 'kelas', q: '', prodi: '', tanpa: false, hal: 1, buka: {} },
  /** cfg (v1.11): {semua: tabel beban tanpa halaman, html: kembalikan HTML (untuk unduhan PDF)} */
  render(cfg) {
    cfg = cfg && typeof cfg === 'object' && !cfg.target ? cfg : {};
    const perKey = App.perAktif(), st = this.st, p = Dom.perObj(perKey);
    const mhs = Dom.mhsAktif(), khusus = mhs.filter(m => m.Kelas === 'Khusus'), aktif = mhs.filter(m => m.Kelas !== 'Khusus');
    const L = aktif.filter(m => m.JK === 'L').length, P = aktif.filter(m => m.JK === 'P').length;
    const dosen = Dom.dosen(), berj = Dom.dosenBerjadwal(perKey), pakaiJadwal = Dom.adaJadwal(perKey);
    const nBerj = pakaiJadwal ? berj.size : Dom.bebanDosen(perKey).size;
    const rombel = Dom.rombelMhs(perKey), perPola = {};
    rombel.forEach(r => { perPola[r.kelas] = (perPola[r.kelas] || 0) + 1; });
    const meta = DB.meta('Mahasiswa');
    let h = kepala({ judul: 'Ringkasan', badge: ' <span class="badge sq">Eksekutif &amp; Akademik</span>', aksi: App.perToggle() + btnRefresh() + '<button class="btn" data-a="unduhPdf" title="Unduh PDF dengan tampilan seperti layar (tabel beban dosen lengkap)">' + ic('download') + 'Unduh PDF</button><button class="btn" data-a="unduhExcel" title="Unduh data ringkasan dalam Excel">' + ic('sheet') + 'Unduh Excel</button>' }) +
      (meta.gagal ? '<div class="alert warn">' + ic('alert') + '<div>' + esc(meta.gagal) + '</div></div>' : '') +
      '<div class="kpis">' +
      kpi({ lb: 'Tahun Akademik', vl: esc(p.ta), ic: 'cal', ft: '<span class="badge ok dot">' + esc(p.smt) + ' · ' + (perKey === App.periode.berjalan.key ? 'Berjalan' : 'Disusun') + '</span>' + (App.periode.persiapan && perKey === App.periode.berjalan.key ? ' <span class="badge orange">Disusun: ' + esc(App.periode.disusun.smt + ' ' + App.periode.disusun.ta) + '</span>' : '') }) +
      kpi({ lb: 'Dosen Berjadwal', vl: nBerj + '<small>/ ' + dosen.length + '</small>', ic: 'idcard', bar: pct(nBerj, dosen.length), ft: '<button class="link-btn" data-a="tanpa">' + (dosen.length - nBerj) + ' dosen tanpa ' + (pakaiJadwal ? 'jadwal' : 'mata kuliah') + ' →</button>' }) +
      kpi({ lb: 'Mahasiswa Aktif', vl: fmtAngka(aktif.length), ic: 'users', ft: '<span class="badge info">L ' + L + '</span> <span class="badge err">P ' + P + '</span> <span class="faint">· Rekap Mahasiswa</span>' }) +
      kpi({ lb: 'Total Kelas', vl: rombel.length, ic: 'building', ft: Object.keys(perPola).map(k => esc(k) + ' ' + perPola[k]).join(' · ') || '—' }) +
      kpi({ lb: 'Kelas Khusus', vl: khusus.length + '<small>mahasiswa</small>', ic: 'pin', cls: 'orange', ft: 'Belum kuliah di kampus · tidak masuk jadwal' }) + '</div>';
    /* grafik per prodi */
    const kelasL = Dom.kelas().map(k => k.Nama);
    const warnaK = (k) => Dom.kelasWarna(k);
    const prodiBars = Dom.prodi().map(pr => {
      const ms = mhs.filter(m => m.Prodi === pr.Kode); if (!ms.length) return '';
      const seg = st.mode === 'kelas' ? kelasL.map(k => ({ n: ms.filter(m => m.Kelas === k).length, c: warnaK(k), t: k })) : [{ n: ms.filter(m => m.JK === 'L').length, c: '#1E40AF', t: 'Laki-laki' }, { n: ms.filter(m => m.JK === 'P').length, c: '#DC2626', t: 'Perempuan' }];
      return '<div class="hbar-row"><div class="top"><b>' + dotProdi(pr.Kode) + ' ' + esc(pr.Nama) + ' ' + (pr.NamaArab ? '<span class="arab faint" style="font-size:12px">(' + esc(pr.NamaArab) + ')</span>' : '') + '</b><small>' + ms.length + ' Mahasiswa</small></div><div class="stack-bar">' +
        seg.filter(s => s.n).map(s => '<i style="flex:' + s.n + ';background:' + s.c + '" title="' + attr(s.t + ': ' + s.n) + '"></i>').join('') + '</div></div>';
    }).join('');
    const leg = st.mode === 'kelas' ? kelasL.map(k => '<span><i style="background:' + warnaK(k) + '"></i>' + esc(k) + '</span>').join('') : '<span><i style="background:#1E40AF"></i>Laki-laki</span><span><i style="background:#DC2626"></i>Perempuan</span>';
    const ang = Dom.angkatanAktif(), maxA = Math.max(1, ...ang.map(a => Math.max(aktif.filter(m => m.Angkatan === a && m.JK === 'L').length, aktif.filter(m => m.Angkatan === a && m.JK === 'P').length)));
    const vbars = ang.map(a => { const l = aktif.filter(m => m.Angkatan === a && m.JK === 'L').length, pp = aktif.filter(m => m.Angkatan === a && m.JK === 'P').length;
      return '<div class="grp"><span class="tot">' + (l + pp) + '</span><div class="bars"><i style="height:' + (l / maxA * 100) + '%;background:#1E40AF" title="L ' + l + '"></i><i style="height:' + (pp / maxA * 100) + '%;background:#DC2626" title="P ' + pp + '"></i></div></div>'; }).join('');
    h += '<div class="grid2" style="margin-bottom:16px"><div class="card"><div class="card-h"><h3>' + ic('layers') + 'Mahasiswa Aktif per Program Studi</h3><span class="sp"></span><div class="seg"><button data-a="mode" data-v="kelas" class="' + (st.mode === 'kelas' ? 'on' : '') + '">Kelas</button><button data-a="mode" data-v="lp" class="' + (st.mode === 'lp' ? 'on' : '') + '">L/P</button></div></div>' +
      '<div class="card-b"><div class="hbar">' + (prodiBars || kosong('Belum ada data mahasiswa. ' + (meta.belumDiatur ? 'Hubungkan Rekap Mahasiswa di Pengaturan.' : ''), 'users')) + '</div><div class="legend" style="margin-top:16px;padding:10px 12px;background:var(--surface-2);border-radius:10px">' + leg + '</div></div></div>' +
      '<div class="card"><div class="card-h"><h3>' + ic('chart') + 'Mahasiswa Aktif per Angkatan</h3><span class="sp"></span><div class="legend"><span><i style="background:#1E40AF"></i>Laki-laki</span><span><i style="background:#DC2626"></i>Perempuan</span></div></div>' +
      '<div class="card-b"><div class="vchart">' + vbars + '</div><div class="vchart-x">' + ang.map(a => '<div><b>' + a + '</b><small>Smt ' + Dom.semMhs(a, perKey) + '</small></div>').join('') + '</div>' +
      '<div class="muted" style="font-size:12.5px;margin-top:12px">Rasio keseluruhan: <b>' + pct(L, L + P) + '% L</b> / <b>' + pct(P, L + P) + '% P</b> · ' + esc(Dom.perLabel(perKey)) + '</div></div></div></div>';
    /* progres pengampu per angkatan */
    const units = Dom.units(perKey);
    h += '<div class="card" style="margin-bottom:16px"><div class="card-h"><h3>' + ic('listcheck') + 'Progres Pengampu per Angkatan Aktif</h3><span class="sp"></span><span class="badge">Total terbuka: ' + units.length + ' MK</span><div class="sub">Klik "Belum diampu" untuk membuka Realisasi Kurikulum yang sudah terfilter pada angkatan itu.</div></div><div class="card-b stack" style="gap:10px">' +
      ang.map(a => {
        const u = units.filter(x => x.angkatan === a), sudah = u.filter(x => x.dosen.length).length, belum = u.length - sudah, pr = pct(sudah, u.length), smt = Dom.semMhs(a, perKey);
        const buka = st.buka[a];
        const det = buka ? '<div class="prog-detail">' + Dom.prodi().map(pr2 => Dom.kelasProdi(pr2.Kode).map(k => { const x = u.filter(y => y.prodi === pr2.Kode && y.kelas === k.Nama); if (!x.length) return ''; const s2 = x.filter(y => y.dosen.length).length;
          return '<div>' + dotProdi(pr2.Kode) + '<span style="width:260px">' + esc(pr2.Nama) + ' · ' + esc(k.Nama) + '</span><div class="bar ' + (s2 === x.length ? 'ok' : '') + '"><i style="width:' + pct(s2, x.length) + '%"></i></div><span>' + s2 + '/' + x.length + ' diampu</span>' + (s2 < x.length ? '<button class="link-btn" data-a="belum" data-v="' + a + '">' + (x.length - s2) + ' belum →</button>' : '') + '</div>'; }).join('')).join('') + '</div>' : '';
        return '<div><div class="prog-row"><div class="yr">\'' + String(a).slice(2) + '</div><div style="min-width:150px"><b>Angkatan ' + a + '</b><div class="muted" style="font-size:12px">Semester ' + smt + ' (Tingkat ' + Dom.tingkat(smt) + ')</div></div>' +
          '<span class="badge">MK dibuka ' + u.length + '</span><span class="badge ok">Sudah diampu ' + sudah + ' (' + pr + '%)</span>' + (belum ? '<button class="badge warn" style="border:0;cursor:pointer" data-a="belum" data-v="' + a + '">Belum diampu ' + belum + ' (' + pct(belum, u.length) + '%)</button>' : '<span class="badge">Belum diampu 0</span>') +
          '<div class="bar ' + (pr === 100 ? 'ok' : '') + '"><i style="width:' + pr + '%"></i></div><button class="btn btn-ghost btn-sm btn-icon" data-a="rinci" data-v="' + a + '" title="Rinci per prodi & kelas">' + ic(buka ? 'up' : 'down', 'ic-sm') + '</button></div>' + det + '</div>';
      }).join('') + '</div></div>';
    /* tabel beban dosen */
    const beban = Dom.bebanDosen(perKey);
    let list = dosen.map(d => ({ d, mk: (beban.get(d.ID) || []).slice().sort(Dom.rombelUrut) }))
      .filter(x => st.tanpa ? true : x.mk.length)
      .filter(x => !st.prodi || x.mk.some(u => u.prodi === st.prodi))
      .filter(x => !st.q || cocok(x.d.Nama + ' ' + x.d.NIDN + ' ' + x.mk.map(u => u.kur.NamaMK + ' ' + u.kur.KodeMK).join(' '), st.q));
    list.sort((a, b) => b.mk.length - a.mk.length || norm(a.d.Nama).localeCompare(norm(b.d.Nama)));
    const per = cfg.semua ? Math.max(1, list.length) : 10, tot = list.length; st.hal = Math.min(st.hal, Math.max(1, Math.ceil(tot / per)));
    h += '<div class="card"><div class="card-h"><h3>' + ic('clipboard') + 'Beban Mengajar Dosen</h3><div class="sub">Pemantauan beban SKS dosen pengampu pada ' + esc(Dom.perLabel(perKey)) + '.</div><span class="sp" style="flex-basis:100%;height:0"></span>' +
      '<div class="input-ic" style="flex:1 1 220px">' + ic('search') + '<input class="input" data-in="q" placeholder="Cari dosen atau mata kuliah…" value="' + attr(st.q) + '"></div>' +
      '<select class="input" style="width:auto" data-ch="prodi"><option value="">Semua Prodi</option>' + opsi(Dom.prodi().map(x => ({ v: x.Kode, l: x.Nama })), st.prodi) + '</select>' +
      '<label class="chk"><input type="checkbox" data-ch="tanpa" ' + (st.tanpa ? 'checked' : '') + '> Tampilkan dosen tanpa mata kuliah</label></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">No</th><th>Dosen (Nama &amp; NIDN)</th><th>Mata Kuliah yang Diampu</th><th class="right">Jumlah SKS</th></tr></thead><tbody>' +
      (list.slice((st.hal - 1) * per, st.hal * per).map((x, i) => '<tr><td class="num">' + ((st.hal - 1) * per + i + 1) + '</td><td style="min-width:220px"><b>' + esc(x.d.Nama) + '</b><div class="t-sub">NIDN ' + esc(x.d.NIDN || '-') + '</div>' + (x.d.Keterangan ? '<span class="badge dot" style="margin-top:4px">' + esc(x.d.Keterangan) + '</span>' : '') + '</td>' +
        '<td style="min-width:340px">' + (x.mk.length ? '<ol style="margin:0;padding-left:18px;display:grid;gap:5px">' + x.mk.map(u => '<li><b>' + esc(u.kur.NamaMK) + '</b> <span class="muted">— ' + esc(Dom.prodiNama(u.prodi)) + ' · Semester ' + u.smt + '</span> ' + badgeKelas(u.kelas) + '</li>').join('') + '</ol>' : '<span class="faint">Belum mengampu mata kuliah</span>') + '</td>' +
        '<td class="right"><span class="badge info" style="font-size:14px;height:30px;padding:0 12px">' + x.mk.reduce((a, u) => a + u.sks, 0) + ' SKS</span></td></tr>').join('') || '<tr><td colspan="4">' + kosong('Tidak ada data dosen pada filter ini.', 'users') + '</td></tr>') +
      '</tbody></table></div>' + (tot > per ? pagerHtml(tot, st.hal, per, 'dosen') : '') + '</div>';
    if (cfg.html) return h;
    this.el.innerHTML = h;
  },
  /** (v1.11) PDF A4 mendatar dengan tampilan seperti layar (selalu mode terang, tata letak desktop);
   *  halaman dipotong di batas kartu/baris tabel sehingga tidak ada baris yang terbelah. */
  async unduhPdf(btn) {
    const perKey = App.perAktif(), W = 1280;
    await denganSibuk(btn, 'Membuat PDF…', async () => {
      await Lib.pdf();
      const stg = document.createElement('div');
      stg.id = 'unduh-stage'; stg.className = 'unduh-terang'; stg.setAttribute('aria-hidden', 'true');
      stg.style.cssText = 'position:fixed;left:-16000px;top:0;width:' + W + 'px;';
      const hal0 = this.st.hal, isi = this.render({ semua: true, html: true }); this.st.hal = hal0;
      stg.innerHTML = '<div class="page on unduh-ringkasan">' + isi +
        '<div class="unduh-kaki">' + esc(Doc.kampus()) + ' · Ringkasan ' + esc(Dom.perLabel(perKey)) + ' · ' + esc(Doc.dicetak()) + '</div></div>';
      document.body.appendChild(stg);
      try {
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const est = stg.scrollHeight || 3000, scale = Math.max(1, Math.min(2, 26000 / est)), titik = [];
        const canvas = await html2canvas(stg, { scale, backgroundColor: '#F1F5FB', useCORS: true, logging: false, windowWidth: 1440,
          onclone: (d) => { const c = d.getElementById('unduh-stage'); if (!c) return; c.style.left = '0px';
            /* html2canvas belum mengenal color()/color-mix() → ubah ke rgba */
            const w = d.defaultView, rgba = (v) => v.replace(/color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)/g, (m, r, g, b, a) => 'rgba(' + [r, g, b].map(x => Math.round(Math.max(0, Math.min(1, +x)) * 255)).join(',') + ',' + (a === undefined ? 1 : +a) + ')');
            c.querySelectorAll('*').forEach(el => { const cs = w.getComputedStyle(el); ['backgroundColor', 'color', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'boxShadow', 'outlineColor'].forEach(k => { const v = cs[k]; if (v && v.indexOf('color(') >= 0) el.style[k] = rgba(v); }); });
            const t0 = c.getBoundingClientRect().top; c.querySelectorAll('.ph, .kpis, .grid2, .card, .card-h, .prog-row, .prog-detail > div, tbody tr, .unduh-kaki').forEach(el => titik.push(Math.round(el.getBoundingClientRect().top - t0)));
            /* baris dosen yang panjang boleh dipotong di antara butir MK, tetapi tidak di dua baris pertama (nama & NIDN) */
            c.querySelectorAll('tbody td ol > li').forEach(li => { const tr = li.closest('tr'), y = li.getBoundingClientRect().top; if (tr && y - tr.getBoundingClientRect().top >= 52) titik.push(Math.round(y - t0)); }); } });
        const { jsPDF } = window.jspdf, doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
        const H = canvas.height / scale, mm = 281 / W, tinggi = Math.floor(186 / mm), aman = [...new Set(titik)].filter(y => y > 0 && y < H).sort((a, b) => a - b), bagian = [];
        let y = 0;
        while (y < H - 1) { const batas = y + tinggi; if (batas >= H) { bagian.push([y, H]); break; } const c = aman.filter(t => t > y + tinggi * 0.35 && t <= batas); const akhir = c.length ? c[c.length - 1] : batas; bagian.push([y, akhir]); y = akhir; }
        bagian.forEach(([a, b], i) => {
          const cv = document.createElement('canvas'); cv.width = canvas.width; cv.height = Math.max(1, Math.round((b - a) * scale));
          cv.getContext('2d').drawImage(canvas, 0, Math.round(a * scale), canvas.width, cv.height, 0, 0, canvas.width, cv.height);
          if (i) doc.addPage('a4', 'landscape');
          doc.setFillColor(241, 245, 251); doc.rect(0, 0, 297, 210, 'F');
          doc.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 8, 8, 281, (b - a) * mm, undefined, 'FAST');
          doc.setFontSize(8); doc.setTextColor(110, 120, 140); doc.text('Ringkasan · ' + Dom.perLabel(perKey) + ' · halaman ' + (i + 1) + ' / ' + bagian.length, 289, 204, { align: 'right' });
        });
        this._pdfHal = bagian.length;
        doc.save('Ringkasan ' + Dom.perLabel(perKey).replace('/', '-') + '.pdf');
      } finally { stg.remove(); }
    });
  },
  /** (v1.11) Excel data Ringkasan: ringkasan, mahasiswa per prodi & kelas, per angkatan, progres pengampu, beban mengajar dosen. */
  async unduhExcel(btn) {
    const perKey = App.perAktif(), st = this.st, G = ExcelGaya, NAVY = '1E3A8A', ABU = 'D1D5DB';
    const al = (h, wrap) => ({ horizontal: h || 'left', vertical: 'center', wrapText: wrap !== false });
    const S = { judul: { font: { bold: true, sz: 14, color: { rgb: NAVY } }, alignment: al('left', false) }, sub: { font: { sz: 10, italic: true, color: { rgb: '6B7280' } }, alignment: al('left', false) },
      head: { font: { bold: true, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: NAVY } }, alignment: al('center'), border: G.garis('1E293B') },
      sel: (h, x) => Object.assign({ font: { sz: 10.5 }, alignment: al(h), border: G.garis(ABU) }, x || {}), tebal: (h, fill) => ({ font: { bold: true, sz: 10.5 }, alignment: al(h), border: G.garis(ABU), fill: { fgColor: { rgb: fill || 'F3F4F6' } } }) };
    const mhs = Dom.mhsAktif(), aktif = mhs.filter(m => m.Kelas !== 'Khusus'), khusus = mhs.filter(m => m.Kelas === 'Khusus'), dosen = Dom.dosen(), pakaiJadwal = Dom.adaJadwal(perKey);
    const nBerj = pakaiJadwal ? Dom.dosenBerjadwal(perKey).size : Dom.bebanDosen(perKey).size, rombel = Dom.rombelMhs(perKey), perPola = {};
    rombel.forEach(r => { perPola[r.kelas] = (perPola[r.kelas] || 0) + 1; });
    const p = Dom.perObj(perKey), kelasL = Dom.kelas().map(k => k.Nama), ang = Dom.angkatanAktif(), units = Dom.units(perKey), L = aktif.filter(m => m.JK === 'L').length, P = aktif.filter(m => m.JK === 'P').length;
    const kepalaS = (judul, kol) => [[{ v: judul, s: S.judul }], [{ v: Doc.kampus() + ' · ' + Dom.perLabel(perKey) + ' · diunduh ' + Doc.dicetak().replace('Dicetak: ', ''), s: S.sub }], [], kol.map(h => ({ v: h, s: S.head }))];
    await denganSibuk(btn, 'Menyusun…', async () => {
      /* 1. Ringkasan */
      const r1 = kepalaS('RINGKASAN', ['Indikator', 'Nilai', 'Keterangan']);
      [['Tahun Akademik', p.ta, p.smt + ' · ' + (perKey === App.periode.berjalan.key ? 'Berjalan' : 'Disusun')],
        ['Dosen ' + (pakaiJadwal ? 'Berjadwal' : 'Mengampu MK'), nBerj + ' / ' + dosen.length, (dosen.length - nBerj) + ' dosen tanpa ' + (pakaiJadwal ? 'jadwal' : 'mata kuliah')],
        ['Mahasiswa Aktif', aktif.length, 'L ' + L + ' · P ' + P + ' · Rekap Mahasiswa'], ['Total Kelas (rombel)', rombel.length, Object.keys(perPola).map(k => k + ' ' + perPola[k]).join(' · ')],
        ['Kelas Khusus', khusus.length, 'Belum kuliah di kampus · tidak masuk jadwal'], ['MK Dibuka', units.length, units.filter(u => u.dosen.length).length + ' sudah diampu']]
        .forEach(r => r1.push([{ v: r[0], s: S.tebal('left') }, { v: r[1], s: S.sel('center', { font: { bold: true, sz: 11, color: { rgb: NAVY } } }) }, { v: r[2], s: S.sel('left') }]));
      /* 2. Mahasiswa per prodi × kelas */
      const r2 = kepalaS('MAHASISWA AKTIF PER PROGRAM STUDI', ['Program Studi'].concat(kelasL, ['Laki-laki', 'Perempuan', 'Jumlah']));
      const totK = kelasL.map(() => 0); let tL = 0, tP = 0;
      Dom.prodi().forEach(pr => { const ms = mhs.filter(m => m.Prodi === pr.Kode); if (!ms.length) return; const nk = kelasL.map((k, i) => { const n = ms.filter(m => m.Kelas === k).length; totK[i] += n; return n; }), l = ms.filter(m => m.JK === 'L').length, pp = ms.filter(m => m.JK === 'P').length; tL += l; tP += pp;
        r2.push([{ v: pr.Nama, s: S.tebal('left', G.muda(Dom.prodiWarna(pr.Kode), 0.85)) }].concat(nk.map(n => ({ v: n, s: S.sel('center') })), [{ v: l, s: S.sel('center') }, { v: pp, s: S.sel('center') }, { v: ms.length, s: S.tebal('center') }])); });
      r2.push([{ v: 'Jumlah', s: S.tebal('left', 'FEF3C7') }].concat(totK.map(n => ({ v: n, s: S.tebal('center', 'FEF3C7') })), [{ v: tL, s: S.tebal('center', 'FEF3C7') }, { v: tP, s: S.tebal('center', 'FEF3C7') }, { v: tL + tP, s: S.tebal('center', 'FEF3C7') }]));
      /* 3. Per angkatan */
      const r3 = kepalaS('MAHASISWA AKTIF PER ANGKATAN', ['Angkatan', 'Semester', 'Laki-laki', 'Perempuan', 'Jumlah']);
      ang.forEach(a => { const l = aktif.filter(m => m.Angkatan === a && m.JK === 'L').length, pp = aktif.filter(m => m.Angkatan === a && m.JK === 'P').length; r3.push([{ v: 'Angkatan ' + a, s: S.tebal('left') }, { v: Dom.semMhs(a, perKey), s: S.sel('center') }, { v: l, s: S.sel('center') }, { v: pp, s: S.sel('center') }, { v: l + pp, s: S.tebal('center') }]); });
      r3.push([{ v: 'Rasio: ' + pct(L, L + P) + '% L / ' + pct(P, L + P) + '% P', s: S.sub }]);
      /* 4. Progres pengampu */
      const r4 = kepalaS('PROGRES PENGAMPU PER ANGKATAN AKTIF', ['Angkatan / Prodi · Kelas', 'Semester', 'MK Dibuka', 'Sudah Diampu', 'Belum Diampu', 'Progres']), m4 = [];
      ang.forEach(a => { const u = units.filter(x => x.angkatan === a), sudah = u.filter(x => x.dosen.length).length, smt = Dom.semMhs(a, perKey);
        r4.push([{ v: 'Angkatan ' + a + ' (Tingkat ' + Dom.tingkat(smt) + ')', s: S.tebal('left', 'E0E7FF') }, { v: smt, s: S.tebal('center', 'E0E7FF') }, { v: u.length, s: S.tebal('center', 'E0E7FF') }, { v: sudah, s: S.tebal('center', 'E0E7FF') }, { v: u.length - sudah, s: S.tebal('center', 'E0E7FF') }, { v: pct(sudah, u.length) + '%', s: S.tebal('center', 'E0E7FF') }]);
        Dom.prodi().forEach(pr2 => Dom.kelasProdi(pr2.Kode).forEach(k => { const x = u.filter(y => y.prodi === pr2.Kode && y.kelas === k.Nama); if (!x.length) return; const s2 = x.filter(y => y.dosen.length).length;
          r4.push([{ v: '   ' + pr2.Nama + ' · ' + k.Nama, s: S.sel('left') }, { v: smt, s: S.sel('center') }, { v: x.length, s: S.sel('center') }, { v: s2, s: S.sel('center') }, { v: x.length - s2, s: S.sel('center', x.length - s2 ? { font: { bold: true, color: { rgb: 'B45309' } } } : {}) }, { v: pct(s2, x.length) + '%', s: S.sel('center') }]); })); });
      /* 5. Beban mengajar dosen (filter layar ikut) */
      const beban = Dom.bebanDosen(perKey);
      const list = dosen.map(d => ({ d, mk: (beban.get(d.ID) || []).slice().sort(Dom.rombelUrut) })).filter(x => st.tanpa ? true : x.mk.length).filter(x => !st.prodi || x.mk.some(u => u.prodi === st.prodi))
        .filter(x => !st.q || cocok(x.d.Nama + ' ' + x.d.NIDN + ' ' + x.mk.map(u => u.kur.NamaMK + ' ' + u.kur.KodeMK).join(' '), st.q)).sort((a, b) => b.mk.length - a.mk.length || norm(a.d.Nama).localeCompare(norm(b.d.Nama)));
      const filt = [st.prodi ? 'prodi ' + Dom.prodiNama(st.prodi) : '', st.q ? 'cari "' + st.q + '"' : '', st.tanpa ? 'termasuk dosen tanpa MK' : ''].filter(Boolean).join(' · ');
      const r5 = kepalaS('BEBAN MENGAJAR DOSEN' + (filt ? ' (' + filt + ')' : ''), ['No', 'Dosen', 'NIDN', 'Mata Kuliah yang Diampu', 'Prodi', 'Semester', 'Kelas', 'SKS', 'Jumlah SKS']), m5 = [];
      list.forEach((x, i) => { const r0 = r5.length, n = Math.max(1, x.mk.length), tot = x.mk.reduce((a, u) => a + u.sks, 0), zebra = i % 2 ? 'FFFFFF' : 'F8FAFC';
        for (let j = 0; j < n; j++) { const u = x.mk[j];
          r5.push([{ v: j ? '' : i + 1, s: S.sel('center', { fill: { fgColor: { rgb: zebra } } }) }, { v: j ? '' : x.d.Nama, s: S.sel('left', { font: { bold: true, sz: 10.5 }, fill: { fgColor: { rgb: zebra } } }) }, { v: j ? '' : (x.d.NIDN || '-'), s: S.sel('center', { fill: { fgColor: { rgb: zebra } } }) },
            u ? { v: u.kur.NamaMK, s: S.sel('left') } : { v: 'Belum mengampu mata kuliah', s: S.sel('left', { font: { italic: true, color: { rgb: '6B7280' } } }) }, { v: u ? Dom.prodiNama(u.prodi) : '', s: S.sel('left') }, { v: u ? u.smt : '', s: S.sel('center') }, { v: u ? u.kelas : '', s: S.sel('center') }, { v: u ? u.sks : '', s: S.sel('center') },
            { v: j ? '' : tot, s: S.sel('center', { font: { bold: true, sz: 11, color: { rgb: NAVY } }, fill: { fgColor: { rgb: 'EEF2FC' } } }) }]); }
        if (n > 1) [0, 1, 2, 8].forEach(c => m5.push({ s: { r: r0, c }, e: { r: r0 + n - 1, c } })); });
      if (!list.length) r5.push([{ v: 'Tidak ada data dosen pada filter ini.', s: S.sub }]);
      await G.tulis('Ringkasan ' + Dom.perLabel(perKey).replace('/', '-'), [
        { nama: 'Ringkasan', rows: r1, lebar: [28, 16, 60] }, { nama: 'Mahasiswa per Prodi', rows: r2, lebar: [34].concat(kelasL.map(() => 14), [11, 11, 10]) },
        { nama: 'Mahasiswa per Angkatan', rows: r3, lebar: [18, 10, 11, 11, 10] }, { nama: 'Progres Pengampu', rows: r4, merge: m4, lebar: [46, 10, 11, 13, 13, 10] },
        { nama: 'Beban Dosen', rows: r5, merge: m5, lebar: [5, 34, 14, 40, 26, 9, 18, 6, 11] }]);
    });
  },
  acts: {
    unduhPdf(b) { this.unduhPdf(b); }, unduhExcel(b) { this.unduhExcel(b); },
    mode(b) { this.st.mode = b.dataset.v; this.render(); },
    tanpa() { this.st.tanpa = true; this.render(); const t = $('.tbl', this.el); t && t.scrollIntoView({ behavior: 'smooth', block: 'center' }); },
    rinci(b) { this.st.buka[b.dataset.v] = !this.st.buka[b.dataset.v]; this.render(); },
    belum(b) { App.nav('realisasi', { angkatan: b.dataset.v, status: 'belum', periodeDari: App.perAktif() }); },
    pg(b) { this.st.hal = +b.dataset.p; this.render(); }
  },
  ch: { prodi(t) { this.st.prodi = t.value; this.st.hal = 1; this.render(); }, tanpa(t) { this.st.tanpa = t.checked; this.st.hal = 1; this.render(); } },
  inp: { q: debounce(function (t) { this.st.q = t.value; this.st.hal = 1; this.render(); const i = $('[data-in="q"]', this.el); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250) }
});

/* =====================================================================
   DOSEN
   ===================================================================== */
defPage('dosen', {
  deps: ['Dosen', 'Jadwal', 'Realisasi', 'JamSesi'], refreshTabel: ['Dosen', 'Jadwal'],
  st: { q: '', pola: '', isi: 'semua', hal: 1, ubah: {}, baru: [], hapus: {} },
  onParams(p, args) { if (args && args.q !== undefined) { this.st.q = args.q; this.st.hal = 1; } },
  isDirty() { const s = this.st; return Object.keys(s.ubah).length + s.baru.length + Object.keys(s.hapus).length > 0; },
  dirtyInfo() { const s = this.st, n = Object.keys(s.ubah).length + s.baru.length + Object.keys(s.hapus).length; return { judul: n + ' perubahan data dosen belum disimpan', sub: 'Tekan Simpan Perubahan agar tersimpan di server.' }; },
  buang() { this.st.ubah = {}; this.st.baru = []; this.st.hapus = {}; this.render(); App.savebar(this); },
  daftar() {
    const s = this.st, out = Dom.dosen().filter(d => !s.hapus[d.ID]).map(d => Object.assign({}, d, s.ubah[d.ID] || {}, { _kotor: !!s.ubah[d.ID] }));
    return out.concat(s.baru.map(b => Object.assign({ _kotor: true, _baru: true }, b)));
  },
  sediaDari(d, pola) { try { return new Set(Array.isArray(d['Sedia' + pola]) ? d['Sedia' + pola] : JSON.parse(d['Sedia' + pola] || '[]')); } catch (e) { return new Set(); } },
  render() {
    const s = this.st, all = this.daftar(), per = App.periode.disusun.key, berj = Dom.dosenBerjadwal(per), adaJ = Dom.adaJadwal(per), beban = Dom.bebanDosen(per);
    const terisi = d => this.sediaDari(d, 'Reguler').size + this.sediaDari(d, 'Hybrid').size > 0;
    const nIsi = all.filter(terisi).length;
    const punya = d => adaJ ? berj.has(d.ID) : beban.has(d.ID);
    let list = all.filter(d => cocok(d.Nama + ' ' + d.NIDN + ' ' + d.WA, s.q))
      .filter(d => !s.pola || this.sediaDari(d, s.pola).size > 0)
      .filter(d => s.isi === 'semua' || (s.isi === 'sudah' ? terisi(d) : !terisi(d)));
    const pp = 10, tot = list.length; s.hal = Math.min(s.hal, Math.max(1, Math.ceil(tot / pp)));
    const nKotor = Object.keys(s.ubah).length + s.baru.length + Object.keys(s.hapus).length;
    const hariRingkas = (set, pola) => Dom.hariPola(pola).map(h => { const on = [...set].some(k => k.startsWith(h + '|')); return '<span class="dpill ' + (on ? 'on' : '') + '">' + h.slice(0, 3) + '</span>'; }).join(' ');
    this.el.innerHTML = kepala({ crumb: ['Data', 'Dosen'], judul: 'Dosen', badge: ' <span class="badge info sq">' + esc(Dom.perLabel(per)) + '</span>', desc: 'Kelola data dosen pengampu dan ketersediaan sesi mengajar per pola jam.',
        aksi: '<button class="btn" data-a="template">' + ic('download') + 'Unduh Template</button><button class="btn" data-a="unggah">' + ic('sheet') + 'Unggah Excel</button>' + btnRefresh(false) +
          '<button class="btn btn-soft" data-a="tambah">' + ic('plus') + 'Tambah Dosen</button><button class="btn btn-primary" data-a="simpan" ' + (nKotor ? '' : 'disabled') + '>' + ic('save') + 'Simpan Perubahan' + (nKotor ? ' <span class="cnt">' + nKotor + '</span>' : '') + '</button>' }) +
      '<div class="kpis">' + kpi({ lb: 'Total Dosen', vl: all.length + '<small>dosen</small>', ic: 'users', ft: 'Terdaftar dalam sistem' }) +
      kpi({ lb: 'Ketersediaan Terisi', vl: nIsi + '<small>' + pct(nIsi, all.length) + '%</small>', ic: 'okc', cls: 'ok', bar: pct(nIsi, all.length), barCls: 'ok' }) +
      kpi({ lb: 'Belum Mengisi', vl: (all.length - nIsi) + '<small>dosen</small>', ic: 'alert', cls: 'warn', ft: 'Perlu tindak lanjut', act: 'isi', v: 'belum' }) +
      kpi({ lb: 'Punya Jadwal', vl: all.filter(punya).length + '<small>dari ' + all.length + '</small>', ic: 'cal', ft: adaJ ? 'Aktif mengajar ' + esc(Dom.perLabel(per)) : 'Mengampu MK (jadwal belum disimpan)' }) + '</div>' +
      '<div class="card"><div class="card-h"><div class="input-ic" style="flex:1 1 240px">' + ic('search') + '<input class="input" data-in="q" placeholder="Cari nama dosen atau NIDN…" value="' + attr(s.q) + '"></div>' +
      '<select class="input" style="width:auto" data-ch="pola"><option value="">Pola: Semua</option>' + opsi(['Reguler', 'Hybrid'].map(v => ({ v, l: 'Pola: ' + v })), s.pola) + '</select><span class="sp"></span>' +
      '<div class="seg">' + [['semua', 'Semua', all.length], ['sudah', 'Sudah diisi', nIsi], ['belum', 'Belum diisi', all.length - nIsi]].map(x => '<button data-a="isi" data-v="' + x[0] + '" class="' + (s.isi === x[0] ? 'on' : '') + '">' + x[1] + ' <small>(' + x[2] + ')</small></button>').join('') + '</div></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">No</th><th>Dosen &amp; NIDN</th><th>Nomor WhatsApp</th><th>Ketersediaan Mengajar</th><th>Status Jadwal</th><th class="right">Aksi</th></tr></thead><tbody>' +
      (list.slice((s.hal - 1) * pp, s.hal * pp).map((d, i) => {
        const r = this.sediaDari(d, 'Reguler'), hy = this.sediaDari(d, 'Hybrid'), ok = waValid(d.WA), key = d.ID || d._tmp;
        return '<tr class="' + (d._kotor ? 'kotor' : '') + '"><td class="num">' + String((s.hal - 1) * pp + i + 1).padStart(2, '0') + '</td>' +
          '<td style="min-width:240px"><div class="row" style="flex-wrap:nowrap"><div class="avatar">' + esc(inisial(d.Nama)) + '</div><div><b>' + esc(d.Nama) + '</b>' + (d._baru ? ' <span class="badge orange">Baru</span>' : '') + '<div class="t-sub">NIDN: ' + esc(d.NIDN || '-') + (d.Keterangan ? ' · ' + esc(d.Keterangan) : '') + '</div>' + (d.NamaArab ? '<div class="arab muted" dir="rtl" style="font-size:13px;text-align:left">' + esc(d.NamaArab) + '</div>' : '') + '</div></div></td>' +
          '<td class="nowrap">' + (d.WA ? (ok ? '<span class="mono">' + esc(waTampil(d.WA)) + '</span> <span style="color:#16A34A">' + ic('okc', 'ic-sm') + '</span>' + (d.StatusWA ? '<div class="t-sub">' + esc(d.StatusWA) + '</div>' : '') : '<span class="mono" style="color:var(--err)">' + esc(d.WA) + '</span> <span class="badge err sq">Format salah</span>') : '<span class="faint">—</span>') + '</td>' +
          '<td style="min-width:250px;cursor:pointer" data-a="sedia" data-id="' + attr(key) + '" title="Klik untuk mengatur ketersediaan">' + (r.size + hy.size ? '<div class="row gap-s" style="flex-wrap:nowrap"><small class="faint" style="width:52px">Reguler:</small>' + (r.size ? hariRingkas(r, 'Reguler') + ' <small>' + r.size + ' sesi</small>' : '<i class="faint" style="font-size:12px">Tidak bersedia reguler</i>') + '</div>' +
            '<div class="row gap-s" style="flex-wrap:nowrap;margin-top:4px"><small class="faint" style="width:52px">Hybrid:</small>' + (hy.size ? hariRingkas(hy, 'Hybrid') + ' <small>' + hy.size + ' sesi</small>' : '<i class="faint" style="font-size:12px">Tidak bersedia hybrid</i>') + '</div>' :
            '<span class="badge warn">' + ic('clock', 'ic-sm') + 'Belum diisi</span>') + '</td>' +
          '<td>' + (d._baru ? '<span class="faint">—</span>' : punya(d) ? '<span class="badge ok dot">Punya jadwal</span>' : '<span class="badge dot">Tanpa jadwal</span>') + '</td>' +
          '<td class="right nowrap"><button class="btn btn-sm ' + (r.size + hy.size ? 'btn-soft' : 'btn-accent') + '" data-a="sedia" data-id="' + attr(key) + '">' + ic('clock', 'ic-sm') + (r.size + hy.size ? 'Atur Sesi' : 'Isi Sekarang') + '</button> ' +
          '<button class="btn btn-ghost btn-sm btn-icon" data-a="ubah" data-id="' + attr(key) + '" title="Ubah">' + ic('edit', 'ic-sm') + '</button><button class="btn btn-ghost btn-sm btn-icon" data-a="hapus" data-id="' + attr(key) + '" title="Hapus">' + ic('trash', 'ic-sm') + '</button></td></tr>';
      }).join('') || '<tr><td colspan="6">' + kosong(all.length ? 'Tidak ada dosen pada filter ini.' : 'Belum ada data dosen. Unggah Excel atau tambah dosen.', 'users') + '</td></tr>') +
      '</tbody></table></div>' + (tot > pp ? pagerHtml(tot, s.hal, pp, 'dosen') : '') + '</div>';
    App.savebar(this);
  },
  cari(key) { return this.daftar().find(d => (d.ID || d._tmp) === key); },
  stage(key, patch) {
    const s = this.st, b = s.baru.find(x => x._tmp === key);
    if (b) Object.assign(b, patch);
    else s.ubah[key] = Object.assign({}, s.ubah[key] || {}, patch);
    this.render();
  },
  acts: {
    isi(b) { this.st.isi = b.dataset.v; this.st.hal = 1; this.render(); },
    pg(b) { this.st.hal = +b.dataset.p; this.render(); },
    tambah() { this.form(null); },
    ubah(b) { this.form(this.cari(b.dataset.id)); },
    sedia(b) { this.modalSedia(this.cari(b.dataset.id)); },
    async hapus(b) {
      const d = this.cari(b.dataset.id); if (!d) return;
      if (!(await konfirmasi('Hapus dosen <b>' + esc(d.Nama) + '</b>? Perubahan baru berlaku setelah Simpan Perubahan.', { danger: true, ok: 'Hapus' }))) return;
      if (d._baru) this.st.baru = this.st.baru.filter(x => x._tmp !== d._tmp); else { this.st.hapus[d.ID] = true; delete this.st.ubah[d.ID]; }
      this.render();
    },
    simpan(b) { this.simpan(b); },
    template() { Excel.tulis('Template Dosen — PENJADWALAN AL WAFA', [{ nama: 'Dosen', rows: [['Nama', 'NIDN', 'Nomor WA'], ['Ust. Dr. Contoh Nama, Lc., M.A.', '2100000001', '081234567890']], lebar: [40, 16, 18] }]); },
    async unggah() { this.unggah(); }
  },
  ch: { pola(t) { this.st.pola = t.value; this.st.hal = 1; this.render(); } },
  inp: { q: debounce(function (t) { this.st.q = t.value; this.st.hal = 1; this.render(); const i = $('[data-in="q"]', this.el); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250) },
  async simpan(btn) {
    const s = this.st;
    const ubah = Object.keys(s.ubah).map(id => { const d = Object.assign({}, DB.get('Dosen', 'ID', id), s.ubah[id]); return Object.assign({ ID: id, Nama: d.Nama, NIDN: d.NIDN, WA: d.WA, Keterangan: d.Keterangan, SediaReguler: [...this.sediaDari(d, 'Reguler')], SediaHybrid: [...this.sediaDari(d, 'Hybrid')] }, 'NamaArab' in s.ubah[id] ? { NamaArab: d.NamaArab || '' } : {}); })
      .concat(s.baru.map(d => Object.assign({ Nama: d.Nama, NIDN: d.NIDN, WA: d.WA, Keterangan: d.Keterangan, SediaReguler: [...this.sediaDari(d, 'Reguler')], SediaHybrid: [...this.sediaDari(d, 'Hybrid')] }, d.NamaArab ? { NamaArab: d.NamaArab } : {})));
    const r = await denganSibuk(btn, 'Menyimpan…', () => api('dosen.simpan', { ubah, hapus: Object.keys(s.hapus) }));
    if (!r.success) return false;
    s.ubah = {}; s.baru = []; s.hapus = {};
    toast(r.message); this.render(); return true;
  },
  form(d) {
    const baru = !d; d = d || {};
    Modal.buka({ title: baru ? 'Tambah Dosen' : 'Ubah Data Dosen', icon: 'user',
      body: '<div class="stack"><div class="field"><label>Nama dosen (lengkap dengan gelar) *</label><input class="input" id="ds-n" value="' + attr(d.Nama || '') + '"></div>' +
        '<div class="fgrid c2"><div class="field"><label>NIDN</label><input class="input" id="ds-i" value="' + attr(d.NIDN || '') + '" inputmode="numeric"></div>' +
        '<div class="field"><label>Nomor WhatsApp</label><input class="input" id="ds-w" value="' + attr(d.WA || '') + '" inputmode="tel" placeholder="0812xxxxxxxx"><span class="help" id="ds-wh">Dirapikan otomatis ke format 62… untuk Blast WA.</span></div></div>' +
        '<div class="field"><label>Keterangan (opsional)</label><input class="input" id="ds-k" value="' + attr(d.Keterangan || '') + '" placeholder="mis. Dosen Tetap Prodi HES"></div>' +
        '<div class="field"><label>Nama Arab (opsional — untuk jadwal Ma\'had Aly berbahasa Arab)</label><input class="input arab" dir="rtl" id="ds-a" maxlength="160" value="' + attr(d.NamaArab || '') + '" placeholder="مثال: د. ياسر شرف"></div></div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('check') + (baru ? 'Tambahkan' : 'Terapkan') + '</button>',
      onInput: (e) => { if (e.target.id === 'ds-w') { const v = e.target.value, ok = !v || waValid(v); $('#ds-wh').textContent = !v ? 'Dirapikan otomatis ke format 62… untuk Blast WA.' : ok ? 'Akan dikirim ke ' + waTampil(hp08(v)) : 'Format belum benar (contoh 0812 3456 7890).'; $('#ds-wh').style.color = ok ? '' : 'var(--err)'; } },
      acts: { ok: (b, e, m) => {
        const nama = $('#ds-n').value.trim(), wa = $('#ds-w').value.trim(), nidn = $('#ds-i').value.trim().replace(/\s/g, '');
        if (!nama) return toast('Nama dosen wajib diisi.', 'err');
        if (wa && !waValid(wa)) return toast('Format nomor WA tidak valid.', 'err');
        const dup = this.daftar().find(x => x !== d && (x.ID || x._tmp) !== (d.ID || d._tmp) && ((nidn && x.NIDN === nidn) || norm(x.Nama) === norm(nama)));
        if (dup) return toast('Data ganda: ' + dup.Nama + (nidn && dup.NIDN === nidn ? ' (NIDN sama)' : ''), 'err');
        const patch = { Nama: nama, NIDN: nidn, WA: hp08(wa), Keterangan: $('#ds-k').value.trim(), NamaArab: $('#ds-a').value.trim() };
        if (baru) this.st.baru.push(Object.assign({ _tmp: 'BARU-' + uid(6), SediaReguler: '[]', SediaHybrid: '[]' }, patch)); else this.stage(d.ID || d._tmp, patch);
        m.close(); this.render(); toast('Diterapkan. Tekan Simpan Perubahan untuk menyimpan.', 'info');
      } } });
  },
  modalSedia(d) {
    if (!d) return;
    const key = d.ID || d._tmp, sel = { Reguler: this.sediaDari(d, 'Reguler'), Hybrid: this.sediaDari(d, 'Hybrid') };
    const slR = Dom.slots('Reguler'), slH = Dom.slots('Hybrid'), hariR = Dom.hariPola('Reguler'), sesiR = Dom.sesiPola('Reguler');
    const cell = (pola, k, label) => '<div class="avail-cell ' + (sel[pola].has(k) ? 'on' : '') + '" data-a="tg" data-p="' + pola + '" data-k="' + attr(k) + '">' + ic(sel[pola].has(k) ? 'check' : 'x') + '<span>' + (label || (sel[pola].has(k) ? 'Bisa' : 'Sibuk')) + '</span></div>';
    const isi = () => '<div class="row" style="margin-bottom:14px;padding:10px 12px;background:var(--surface-2);border-radius:12px"><span class="lbl">OPSI CEPAT:</span><button class="btn btn-sm" data-a="cepat" data-v="pagi">Semua Pagi (Sesi 1–2)</button><button class="btn btn-sm" data-a="cepat" data-v="siang">Semua Siang (Sesi 3–4)</button><button class="btn btn-sm" data-a="cepat" data-v="hybrid">Semua Hybrid</button><button class="btn btn-sm btn-ghost" data-a="cepat" data-v="reset" style="color:var(--err)">Reset Semua</button></div>' +
      '<div class="row" style="margin-bottom:8px"><b>' + dotProdi('') + ' A. Pola Reguler · ' + esc(hariR[0] + '–' + hariR[hariR.length - 1]) + '</b><span class="muted">(Kelas Reguler &amp; Ma\'had Aly)</span><span class="sp"></span><b style="color:var(--primary)" id="ns-r">' + sel.Reguler.size + ' sesi dipilih</b></div>' +
      '<div class="tbl-wrap" style="margin-bottom:18px"><div class="avail-grid" style="grid-template-columns:110px repeat(' + hariR.length + ',minmax(72px,1fr));min-width:520px"><div class="lbl">WAKTU &amp; SESI</div>' + hariR.map(h => '<div class="lbl center">' + h.toUpperCase() + '</div>').join('') +
      sesiR.map(sn => { const s0 = slR.find(x => x.sesi === sn); return '<div><b>Sesi ' + sn + '</b><div class="t-sub">' + (s0 ? s0.mulai + '–' + s0.selesai : '') + '</div></div>' + hariR.map(h => slR.find(x => x.hari === h && x.sesi === sn) ? cell('Reguler', h + '|' + sn) : '<div></div>').join(''); }).join('') + '</div></div>' +
      '<div class="row" style="margin-bottom:8px"><b>B. Pola Hybrid · ' + esc(Dom.hariPola('Hybrid').join(' & ')) + '</b><span class="muted">(Kelas Hybrid)</span><span class="sp"></span><b style="color:var(--accent-h)" id="ns-h">' + sel.Hybrid.size + ' sesi dipilih</b></div>' +
      '<div class="grid2">' + Dom.hariPola('Hybrid').map(h => '<div class="card card-b" style="background:var(--surface-2)"><div class="row" style="margin-bottom:8px"><b>' + h + '</b><span class="sp"></span><small class="muted">' + slH.filter(x => x.hari === h).length + ' sesi</small></div><div class="avail-grid" style="grid-template-columns:repeat(auto-fill,minmax(130px,1fr))">' +
        slH.filter(x => x.hari === h).map(s => cell('Hybrid', s.key, 'Sesi ' + s.sesi + ' · ' + s.mulai + '–' + s.selesai)).join('') + '</div></div>').join('') + '</div>';
    const m = Modal.buka({ title: esc(d.Nama), sub: 'NIDN ' + esc(d.NIDN || '-') + ' · Ketersediaan untuk ' + esc(Dom.perLabel(App.periode.disusun.key)), icon: 'cal', size: 'lg', body: '<div id="sd-body">' + isi() + '</div>',
      foot: '<span class="muted" id="sd-tot" style="margin-right:auto">Reguler ' + sel.Reguler.size + ' sesi · Hybrid ' + sel.Hybrid.size + ' sesi</span><button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('okc') + 'Simpan Ketersediaan</button>',
      acts: {
        tg: (b) => { const set = sel[b.dataset.p], k = b.dataset.k; set.has(k) ? set.delete(k) : set.add(k); ulang(); },
        cepat: (b) => { const v = b.dataset.v;
          if (v === 'reset') { sel.Reguler.clear(); sel.Hybrid.clear(); }
          else if (v === 'hybrid') slH.forEach(s => sel.Hybrid.add(s.key));
          else slR.forEach(s => { if ((v === 'pagi' && s.sesi <= 2) || (v === 'siang' && s.sesi >= 3)) sel.Reguler.add(s.key); });
          ulang(); },
        ok: (b, e, mm) => { this.stage(key, { SediaReguler: JSON.stringify([...sel.Reguler]), SediaHybrid: JSON.stringify([...sel.Hybrid]) }); mm.close(); toast('Ketersediaan diterapkan. Tekan Simpan Perubahan untuk menyimpan.', 'info'); }
      } });
    function ulang() { $('#sd-body', m.el).innerHTML = isi(); $('#sd-tot', m.el).textContent = 'Reguler ' + sel.Reguler.size + ' sesi · Hybrid ' + sel.Hybrid.size + ' sesi · ' + (sel.Reguler.size + sel.Hybrid.size) + ' total'; }
  },
  async unggah() {
    const f = await pilihBerkas('.xlsx,.xls,.csv'); if (!f) return;
    let rows;
    try { rows = Excel.peta(await Excel.baca(f), { Nama: ['nama', 'nama dosen', 'nama lengkap'], NIDN: ['nidn', 'nidn nip', 'nip', 'nidn nidk'], WA: ['nomor wa', 'no wa', 'wa', 'whatsapp', 'nomor whatsapp', 'no hp', 'hp', 'nomor hp'], Keterangan: ['keterangan', 'status'] }); }
    catch (e) { return toast(e.message, 'err'); }
    if (!rows.length) return toast('Tidak ada baris data di berkas. Pastikan baris pertama berisi judul kolom Nama, NIDN, Nomor WA.', 'err');
    const cekL = rows.map(r => { const al = []; if (!r.Nama) al.push('nama kosong'); if (r.WA && !waValid(r.WA)) al.push('format WA salah'); if (r.NIDN && !/^[0-9A-Za-z.-]{4,20}$/.test(r.NIDN.replace(/\s/g, ''))) al.push('format NIDN salah'); return al; });
    Modal.buka({ title: 'Unggah Excel Dosen', sub: esc(f.name) + ' · ' + rows.length + ' baris', icon: 'sheet', size: 'lg',
      body: '<div class="alert info">' + ic('info') + '<div>Kolom dibaca: Nama, NIDN, Nomor WA. Ketersediaan diisi di aplikasi. <b>Data ganda dan format salah akan ditolak</b> dengan pesan jelas.</div></div>' +
        '<div class="tbl-wrap" style="max-height:46vh"><table class="tbl compact"><thead><tr><th>Baris</th><th>Nama</th><th>NIDN</th><th>Nomor WA</th><th>Periksa</th></tr></thead><tbody>' +
        rows.map((r, i) => '<tr class="' + (cekL[i].length ? 'err' : '') + '"><td class="num">' + r._baris + '</td><td>' + esc(r.Nama) + '</td><td>' + esc(r.NIDN) + '</td><td class="mono">' + esc(r.WA) + '</td><td>' + (cekL[i].length ? '<span class="badge err">' + esc(cekL[i].join(', ')) + '</span>' : '<span class="badge ok">OK</span>') + '</td></tr>').join('') + '</tbody></table></div>' +
        '<label class="chk" style="margin-top:12px"><input type="checkbox" id="up-perbarui"> Perbarui NIDN/WA dosen yang sudah terdaftar (bukan ditolak sebagai ganda)</label>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('upload') + 'Unggah ' + rows.length + ' baris</button>',
      acts: { ok: async (b, e, m) => {
        const r = await denganSibuk(b, 'Mengunggah…', () => api('dosen.import', { rows, mode: $('#up-perbarui').checked ? 'perbarui' : 'tambah' }));
        if (!r.success) return;
        m.close();
        const d = r.data;
        Modal.buka({ title: 'Hasil unggah', icon: 'okc', body: '<div class="kpis" style="grid-template-columns:repeat(3,1fr)">' + kpi({ lb: 'Ditambahkan', vl: d.ditambah, ic: 'plus', cls: 'ok' }) + kpi({ lb: 'Diperbarui', vl: d.diperbarui, ic: 'edit' }) + kpi({ lb: 'Ditolak', vl: d.ditolak.length, ic: 'x', cls: d.ditolak.length ? 'err' : '' }) + '</div>' +
          (d.ditolak.length ? '<div class="tbl-wrap" style="max-height:40vh"><table class="tbl compact"><thead><tr><th>Baris</th><th>Nama</th><th>Alasan ditolak</th></tr></thead><tbody>' + d.ditolak.map(x => '<tr><td class="num">' + x.baris + '</td><td>' + esc(x.nama || '') + '</td><td>' + esc(x.alasan) + '</td></tr>').join('') + '</tbody></table></div>' : ''),
          foot: '<button class="btn btn-primary" data-close>Selesai</button>' });
      } } });
  }
});

/* =====================================================================
   MAHASISWA (hanya lihat — dari Rekap Mahasiswa)
   ===================================================================== */
defPage('mahasiswa', {
  deps: ['Mahasiswa', 'Prodi', 'Kelas', 'Angkatan'], refreshTabel: ['Mahasiswa'],
  st: { nim: '', nama: '', prodi: '', kelas: '', angkatan: '', status: 'Aktif', jk: '', hal: 1, tutupAnomali: false },
  render() {
    const s = this.st, meta = DB.meta('Mahasiswa'), semua = Dom.mhs(), per = App.periode.berjalan.key;
    const aktif = semua.filter(m => m.Status === 'Aktif'), akt = aktif.filter(m => m.Kelas !== 'Khusus'), khusus = aktif.filter(m => m.Kelas === 'Khusus');
    let list = semua.filter(m => (!s.nim || String(m.NIM).includes(s.nim)) && cocok(m.Nama, s.nama) && (!s.prodi || m.Prodi === s.prodi) && (!s.kelas || m.Kelas === s.kelas) && (!s.angkatan || m.Angkatan === s.angkatan) && (!s.status || m.Status === s.status) && (!s.jk || m.JK === s.jk));
    list.sort((a, b) => String(b.Angkatan).localeCompare(String(a.Angkatan)) || String(a.NIM).localeCompare(String(b.NIM)));
    const pp = 20, tot = list.length; s.hal = Math.min(s.hal, Math.max(1, Math.ceil(tot / pp)));
    const stBadge = (st) => st === 'Aktif' ? '<span class="badge ok">Aktif</span>' : st === 'Cuti' ? '<span class="badge warn">Cuti</span>' : '<span class="badge err">' + esc(st) + '</span>';
    const rekapUrl = Dom.set('REKAP_URL');
    let h = kepala({ crumb: ['Data', 'Mahasiswa'], judul: 'Mahasiswa', desc: 'Data mahasiswa dibaca langsung dari aplikasi <b>Rekap Mahasiswa</b> (hanya lihat). Pembaruan data dilakukan pada aplikasi sumber.',
        aksi: (rekapUrl ? '<a class="btn" href="' + attr(rekapUrl) + '" target="_blank" rel="noopener">Buka Rekap Mahasiswa ' + ic('ext', 'ic-sm') + '</a>' : '<button class="btn" disabled title="Alamat diatur di Pengaturan">Buka Rekap Mahasiswa</button>') + btnRefresh() }) +
      '<div class="alert info side">' + ic('lock') + '<div style="flex:1"><b style="color:var(--primary)">SINKRONISASI OTOMATIS · MODE HANYA LIHAT</b><div>Penambahan, mutasi status, dan pengeditan data mahasiswa dilakukan di aplikasi Rekap Mahasiswa, lalu tekan tombol <b>Refresh</b> untuk menyinkronkan.</div></div>' +
      '<div style="text-align:right;font-size:12.5px"><span class="badge ok dot">' + esc(meta.sumber || 'Rekap Mahasiswa') + '</span><div class="faint" style="margin-top:4px">' + ic('history', 'ic-sm') + ' Sinkron terakhir: ' + esc(fmtWaktu(meta.waktu)) + '</div></div></div>' +
      (meta.gagal ? '<div class="alert ' + (meta.belumDiatur ? 'info' : 'warn') + '">' + ic('alert') + '<div>' + esc(meta.gagal) + (meta.belumDiatur && Sesi.admin() ? ' <button class="link-btn" data-a="nav" data-to="pengaturan/sumber">Atur sekarang →</button>' : '') + '</div></div>' : '') +
      '<div class="kpis">' + kpi({ lb: 'Total Aktif', vl: fmtAngka(akt.length), ic: 'users', ft: '<span class="badge info">L ' + akt.filter(m => m.JK === 'L').length + '</span> <span class="badge err">P ' + akt.filter(m => m.JK === 'P').length + '</span>' + (meta.jumlahAnomali ? ' <span class="faint">· termasuk ' + meta.jumlahAnomali + ' belum cocok</span>' : '') }) +
      Dom.prodi().map(p => { const x = akt.filter(m => m.Prodi === p.Kode); return '<div class="kpi" style="border-top:3px solid ' + attr(p.Warna) + '"><div class="lb" style="padding-right:8px">' + esc(p.Nama) + '</div><div class="vl">' + x.length + '<small>mahasiswa</small></div><div class="ft">' + Dom.kelasProdi(p.Kode).map(k => esc(k.Nama) + ': <b>' + x.filter(m => m.Kelas === k.Nama).length + '</b>').join(' · ') + '</div><div class="ft">L ' + x.filter(m => m.JK === 'L').length + ' · P ' + x.filter(m => m.JK === 'P').length + '</div></div>'; }).join('') +
      kpi({ lb: 'Kelas Khusus', vl: khusus.length + '<small>mahasiswa</small>', ic: 'pin', cls: 'orange', ft: 'Belum kuliah di kampus · tidak masuk jadwal' }) + '</div>';
    if (meta.anomali && meta.anomali.length && !s.tutupAnomali) {
      h += '<div class="alert warn" style="display:block"><div class="row">' + ic('alert') + '<b>Perhatian: ' + meta.jumlahAnomali + ' baris data di Rekap Mahasiswa memiliki penulisan prodi/kelas yang tidak cocok dengan istilah baku</b><span class="badge orange">Anomali terdeteksi</span><span class="sp"></span><button class="icon-btn" data-a="tutupAnom" title="Tutup">' + ic('x') + '</button></div>' +
        '<div class="stack" style="gap:6px;margin:10px 0">' + meta.anomali.slice(0, 8).map(a => '<div style="background:var(--surface);border-radius:8px;padding:7px 12px;font-size:13px"><b class="mono">' + esc(a.nim) + '</b> · <b>' + esc(a.nama) + '</b> · ' + esc(a.masalah) + '</div>').join('') + (meta.anomali.length > 8 ? '<div class="faint">…dan ' + (meta.anomali.length - 8) + ' baris lainnya</div>' : '') + '</div>' +
        (rekapUrl ? '<a href="' + attr(rekapUrl) + '" target="_blank" rel="noopener"><b>Perbaiki di Rekap Mahasiswa</b> ' + ic('ext', 'ic-sm') + '</a> ' : '') + '<span class="faint">Data ini sementara dikecualikan dari jadwal dan dokumen cetak hingga penulisannya dibetulkan.</span></div>';
    }
    const ang = [...new Set(semua.map(m => m.Angkatan))].filter(Boolean).sort().reverse();
    h += '<div class="card" style="margin-bottom:16px"><div class="card-b"><div class="fgrid">' +
      '<div class="field"><label>Cari NIM</label><input class="input" data-in="nim" value="' + attr(s.nim) + '" placeholder="mis. 2627001"></div>' +
      '<div class="field"><label>Cari Nama Lengkap</label><input class="input" data-in="nama" value="' + attr(s.nama) + '" placeholder="mis. Abdullah"></div>' +
      '<div class="field"><label>Program Studi</label><select class="input" data-ch="prodi"><option value="">Semua Prodi</option>' + opsi(Dom.prodi().map(p => ({ v: p.Kode, l: p.Nama })), s.prodi) + '</select></div>' +
      '<div class="field"><label>Kelas</label><select class="input" data-ch="kelas"><option value="">Semua Kelas</option>' + opsi(Dom.kelas().map(k => k.Nama), s.kelas) + '</select></div>' +
      '<div class="field"><label>Angkatan</label><select class="input" data-ch="angkatan"><option value="">Semua Angkatan</option>' + opsi(ang, s.angkatan) + '</select></div>' +
      '<div class="field"><label>Status</label><select class="input" data-ch="status">' + opsi([{ v: 'Aktif', l: 'Aktif' }, { v: 'Cuti', l: 'Cuti' }, { v: 'Mengundurkan Diri', l: 'Mengundurkan Diri' }, { v: '', l: 'Semua status' }], s.status) + '</select></div>' +
      '<div class="field"><label>Jenis Kelamin</label><select class="input" data-ch="jk">' + opsi([{ v: '', l: 'Semua' }, { v: 'L', l: 'Laki-laki' }, { v: 'P', l: 'Perempuan' }], s.jk) + '</select></div></div>' +
      '<div class="row" style="margin-top:12px"><span class="badge info">Menampilkan ' + fmtAngka(tot) + ' dari ' + fmtAngka(semua.length) + ' data mahasiswa</span><span class="sp"></span><button class="btn btn-ghost btn-sm" data-a="reset">' + ic('refresh', 'ic-sm') + 'Reset Filter</button></div></div></div>' +
      '<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">No</th><th>NIM</th><th>Nama Lengkap</th><th>Program Studi</th><th>Kelas</th><th>Angkatan</th><th>Semester</th><th>Jenis Kelamin</th><th>Status</th></tr></thead><tbody>' +
      (list.slice((s.hal - 1) * pp, s.hal * pp).map((m, i) => '<tr class="' + (m.Cocok !== 'YA' ? 'warn' : '') + '"><td class="num">' + ((s.hal - 1) * pp + i + 1) + '</td><td class="mono" style="color:var(--primary)">' + esc(m.NIM) + '</td><td><b>' + esc(m.Nama) + '</b></td>' +
        '<td class="nowrap">' + (m.Prodi ? dotProdi(m.Prodi) + ' ' + esc(Dom.prodiNama(m.Prodi)) : '<span class="badge warn">' + esc(m.ProdiAsli || '?') + '</span>') + '</td><td>' + (m.Kelas ? badgeKelas(m.Kelas) : '<span class="badge warn">' + esc(m.KelasAsli || '?') + '</span>') + '</td>' +
        '<td>' + esc(m.Angkatan) + '</td><td class="nowrap">' + (m.Angkatan ? 'Semester ' + Dom.semMhs(m.Angkatan, per) : '—') + '</td><td><span class="badge ' + (m.JK === 'L' ? 'info' : 'err') + '">' + esc(m.JK || '?') + '</span></td><td>' + stBadge(m.Status) + '</td></tr>').join('') ||
        '<tr><td colspan="9">' + kosong(semua.length ? 'Tidak ada mahasiswa pada filter ini.' : 'Belum ada data dari Rekap Mahasiswa.', 'cap') + '</td></tr>') +
      '</tbody></table></div>' + (tot > pp ? pagerHtml(tot, s.hal, pp, 'mahasiswa') : '') + '</div>';
    this.el.innerHTML = h;
  },
  acts: { pg(b) { this.st.hal = +b.dataset.p; this.render(); }, tutupAnom() { this.st.tutupAnomali = true; this.render(); }, reset() { Object.assign(this.st, { nim: '', nama: '', prodi: '', kelas: '', angkatan: '', status: 'Aktif', jk: '', hal: 1 }); this.render(); } },
  ch: ['prodi', 'kelas', 'angkatan', 'status', 'jk'].reduce((o, k) => { o[k] = function (t) { this.st[k] = t.value; this.st.hal = 1; this.render(); }; return o; }, {}),
  inp: ['nim', 'nama'].reduce((o, k) => { o[k] = debounce(function (t) { this.st[k] = t.value.trim(); this.st.hal = 1; this.render(); const i = $('[data-in="' + k + '"]', this.el); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); return o; }, {})
});

/* =====================================================================
   KURIKULUM — 3 langkah (Angkatan → Program Studi → Matriks MK)
   ===================================================================== */
const SINONIM_KUR = { Prodi: ['prodi', 'program studi', 'kode prodi'], Kelas: ['kelas', 'program', 'program kelas'], Semester: ['semester', 'smt'], KodeMK: ['kode mk', 'kode', 'kode matakuliah', 'kode mata kuliah', 'kodemk'], NamaMK: ['nama mk', 'nama mata kuliah', 'mata kuliah', 'matakuliah', 'nama matakuliah'], NamaArab: ['nama arab', 'arab', 'kitab', 'nama kitab'], SKS: ['sks', 'bobot sks'], Tahfidz: ['tahfidz', 'mk tahfidz'], Angkatan: ['angkatan', 'tahun angkatan', 'tahun masuk'],
  KodePddikti: ['kode pddikti', 'kode mk pddikti', 'kode feeder'], NamaPddikti: ['nama pddikti', 'nama mk pddikti', 'mata kuliah pddikti', 'nama feeder'], SKSPddikti: ['sks pddikti', 'sks feeder', 'sks laporan'] };
/** (v1.4) Aturan MK PDDIKTI per prodi · kode MK kurikulum (kode/nama/SKS yang dilaporkan). */
function aturanPddikti(prodi, kode) { return DB.rows('PddiktiMK').find(a => a.Prodi === prodi && String(a.KodeKur).toUpperCase() === String(kode || '').toUpperCase()) || null; }
defPage('kurikulum', {
  deps: ['Kurikulum', 'Realisasi', 'Angkatan', 'Prodi', 'Kelas', 'Mahasiswa', 'PddiktiMK'], refreshTabel: ['Kurikulum', 'Realisasi', 'Angkatan', 'PddiktiMK'],
  st: { ang: '', prodi: '', smt: 'semua', status: 'semua', q: '', centang: {}, qProdi: '', tutupInfo: false, edit: false, ubahMK: {}, hapusMK: {}, semuaKelas: false },
  onParams(p) { if ((p[0] || '') !== this.st.ang || (p[1] || '') !== this.st.prodi) this.st.semuaKelas = false; this.st.ang = p[0] || ''; this.st.prodi = p[1] || ''; },
  isDirty() { return Object.keys(this.st.centang).length > 0 || Object.keys(this.st.ubahMK).length > 0 || Object.keys(this.st.hapusMK).length > 0; },
  dirtyInfo() {
    const nC = Object.keys(this.st.centang).length, nU = Object.keys(this.st.ubahMK).length, nH = Object.keys(this.st.hapusMK).length;
    return { judul: [nH ? nH + ' mata kuliah ditandai hapus' : '', nU ? nU + ' mata kuliah diubah' : '', nC ? nC + ' perubahan centang' : ''].filter(Boolean).join(' · ') + ' belum disimpan', sub: nU ? 'Saat menyimpan, Anda memilih cakupan penerapan perubahan nama/SKS.' : 'Penyimpanan memperbarui daftar Realisasi Kurikulum ' + Dom.perLabel(App.periode.disusun.key) + '.' };
  },
  buang() { this.st.centang = {}; this.st.ubahMK = {}; this.st.hapusMK = {}; this.render(); },
  /** Nilai MK setelah ubahan layar (mode edit). */
  nilaiMK(k, f) { const u = this.st.ubahMK[k.ID]; return u && f in u ? u[f] : (f === 'Tahfidz' ? (k.Tahfidz === 'YA' ? 'YA' : 'TIDAK') : String(k[f] === undefined ? '' : k[f])); },
  setMK(k, f, v) {
    const asli = f === 'Tahfidz' ? (k.Tahfidz === 'YA' ? 'YA' : 'TIDAK') : String(k[f] === undefined ? '' : k[f]), u = Object.assign({}, this.st.ubahMK[k.ID] || {});
    if (String(v) === asli) delete u[f]; else u[f] = String(v);
    if (Object.keys(u).length) this.st.ubahMK[k.ID] = u; else delete this.st.ubahMK[k.ID];
  },
  /** (v1.5) Alasan MK tidak boleh dihapus ('' = boleh). Server tetap memeriksa ulang. */
  alasanTakHapus(k) {
    if (Dom.angkatanArsip().has(k.Angkatan)) return 'Angkatan sudah diarsipkan';
    if (k.Permanen === 'YA') return 'Sudah permanen di jadwal' + (k.DibukaPada ? ' ' + Dom.perLabel(k.DibukaPada) : '');
    const d = App.periode.disusun.key, r = DB.rows('Realisasi').find(x => x.KurikulumID === k.ID && x.TA + ' ' + x.Semester !== d);
    return r ? 'Punya riwayat perkuliahan ' + Dom.perLabel(r.TA + ' ' + r.Semester) : '';
  },
  dipilih(k) { const d = App.periode.disusun.key; return k.ID in this.st.centang ? this.st.centang[k.ID] : (k.Dicentang === 'YA' && (k.DibukaPada === d || k.Permanen === 'YA')); },
  siapArsip(th) { return !this.alasanArsip(th); },
  /** (v1.7) Alasan angkatan belum memenuhi syarat arsip otomatis ('' = siap). MK di kelas yang tidak dibuka tidak dihitung. */
  alasanArsip(th) {
    const mk = DB.rows('Kurikulum').filter(k => k.Angkatan === th && Dom.mkDibuka(k));
    if (!mk.length) return 'Belum ada kurikulum.';
    const belum = mk.filter(k => k.Permanen !== 'YA').length;
    if (belum) return belum + ' mata kuliah belum permanen (belum pernah tersimpan permanen di jadwal).';
    const tgl = Dom.setJson('PERIODE_TANGGAL', {}); let akhir = '';
    mk.forEach(k => { const p = tgl[k.DibukaPada]; const s = p && p.selesai ? p.selesai : '9999'; if (s > akhir) akhir = s; });
    return akhir < isoTgl() ? '' : 'Semester terakhir angkatan ini belum berakhir' + (akhir.startsWith('9999') ? ' (tanggal periode belum diatur).' : ' (' + fmtTgl(akhir) + ').');
  },
  /** (v1.9) Tambah satu MK secara manual (tanpa Excel) — memakai jalur impor kurikulum yang sama (validasi & MK ganda dilewati). */
  formTambahMK() {
    const th = this.st.ang, kode = this.st.prodi, kelasL = Dom.kelasProdiAng(kode, th), aktif = Dom.angkatanAktif(), smtNow = Dom.semMhs(th, App.periode.disusun.key);
    const smt0 = this.st.smt !== 'semua' ? this.st.smt : Math.max(1, Math.min(14, smtNow));
    if (!kelasL.length) return toast('Tidak ada kelas yang dibuka untuk ' + kode + ' angkatan ' + th + '.', 'warn');
    Modal.buka({ title: 'Tambah Mata Kuliah', sub: Dom.prodiNama(kode) + ' · Angkatan ' + th, icon: 'plus',
      body: '<div class="stack"><div class="fgrid c2"><div class="field"><label>Kode MK *</label><input class="input mono" id="tm-kode" maxlength="20" placeholder="mis. ESY2405"></div>' +
        '<div class="field"><label>Semester *</label><input class="input" id="tm-smt" type="number" min="1" max="14" value="' + attr(smt0) + '"></div></div>' +
        '<div class="field"><label>Nama mata kuliah *</label><input class="input" id="tm-nama" maxlength="160"></div>' +
        '<div class="field"><label>Nama Arab (opsional)</label><input class="input arab" dir="rtl" id="tm-arab" maxlength="200"></div>' +
        '<div class="fgrid c2"><div class="field"><label>SKS *</label><input class="input" id="tm-sks" type="number" min="1" max="8" value="2"></div><div class="field" style="align-self:end"><label class="chk"><input type="checkbox" id="tm-th"> MK Tahfidz (2 dosen)</label></div></div>' +
        '<div class="field"><label>Kelas</label><div class="row gap-s">' + kelasL.map(k => '<label class="chk"><input type="checkbox" class="tm-kl" value="' + attr(k.Nama) + '" checked> ' + esc(k.Nama) + '</label>').join('') + '</div></div>' +
        '<div class="field"><label>Berlaku untuk</label><label class="radio-card"><input type="radio" name="tm-ck" value="ini" checked> <span><b>Angkatan ' + esc(th) + ' saja</b></span></label>' +
        (aktif.length > 1 ? '<label class="radio-card"><input type="radio" name="tm-ck" value="semua"> <span><b>Semua angkatan aktif</b><small class="faint" style="display:block">' + esc(aktif.join(', ')) + ' — bila semua kelas dicentang, kelasnya mengikuti struktur prodi &amp; kelas tiap angkatan</small></span></label>' : '') + '</div>' +
        '<div class="help">MK berkode sama yang sudah ada di kelas/angkatan itu dilewati (tidak digandakan). Setelah ditambahkan, centang MK untuk membukanya di ' + esc(Dom.perLabel(App.periode.disusun.key)) + '.</div></div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('plus') + 'Tambahkan</button>',
      acts: { ok: async (b, e, m) => {
        const v = (id) => ($('#' + id, m.el).value || '').trim(), kodeMK = v('tm-kode').toUpperCase().replace(/\s+/g, ''), nama = v('tm-nama'), smt = num(v('tm-smt'), 0), sks = num(v('tm-sks'), 0);
        if (!kodeMK) return toast('Kode MK wajib diisi.', 'err');
        if (!nama) return toast('Nama mata kuliah wajib diisi.', 'err');
        if (!(smt >= 1 && smt <= 14 && smt === Math.floor(smt))) return toast('Semester harus 1–14.', 'err');
        if (!(sks >= 1 && sks <= 8 && sks === Math.floor(sks))) return toast('SKS harus 1–8.', 'err');
        const kls = $$('.tm-kl', m.el).filter(c => c.checked).map(c => c.value); if (!kls.length) return toast('Pilih minimal satu kelas.', 'err');
        const semuaAng = (($('input[name="tm-ck"]:checked', m.el) || {}).value) === 'semua', semuaKelas = kls.length === kelasL.length;
        const dasar = { Prodi: kode, Semester: smt, KodeMK: kodeMK, NamaMK: nama, NamaArab: v('tm-arab'), SKS: sks, Tahfidz: $('#tm-th', m.el).checked ? 'YA' : 'TIDAK' };
        const rows = semuaKelas ? [dasar] : kls.map(kl => Object.assign({ Kelas: kl }, dasar));
        const ada = DB.rows('Kurikulum').filter(k => k.Prodi === kode && String(k.KodeMK).toUpperCase() === kodeMK && (semuaAng ? aktif.includes(k.Angkatan) : k.Angkatan === th) && kls.includes(k.Kelas));
        if (ada.length && !(await konfirmasi('Kode ' + esc(kodeMK) + ' sudah ada di ' + ada.length + ' baris (' + esc([...new Set(ada.map(k => k.Kelas + ' ' + k.Angkatan))].slice(0, 6).join(', ')) + '). Baris itu dilewati; lanjutkan untuk kelas/angkatan lainnya?', { ok: 'Lanjutkan' }))) return;
        const r = await denganSibuk(b, 'Menambahkan…', () => api('kurikulum.import', Object.assign({ prodi: kode, rows, mode: 'lewati' }, semuaAng ? { angkatanList: aktif } : { angkatan: th })));
        if (!r.success) return;
        m.close(); this.render();
        toast(r.data.ditambah ? r.data.ditambah + ' baris mata kuliah ' + kodeMK + ' ditambahkan' + (r.data.dilewati ? ' · ' + r.data.dilewati + ' sudah ada (dilewati)' : '') + '.' : 'Tidak ada baris baru — ' + kodeMK + ' sudah ada.', r.data.ditambah ? 'ok' : 'warn');
      } } });
  },
  /** (v1.7) Dialog Admin Utama: prodi & kelas yang dibuka untuk satu angkatan (Pengaturan KELAS_ANGKATAN). */
  strukturDialog(th) {
    if (!Sesi.admin()) return toast('Struktur prodi & kelas angkatan hanya dapat diatur Admin Utama.', 'warn');
    const prodi = Dom.prodi(), kolom = Dom.kelasTerjadwal(), cur = Dom.strukturAng(th), kur = DB.rows('Kurikulum').filter(k => k.Angkatan === th);
    const mungkin = prodi.flatMap(p => Dom.kelasProdi(p.Kode).map(k => p.Kode + '|' + k.Nama)), pilih = new Set(cur ? [...cur].filter(x => mungkin.includes(x)) : mungkin);
    const nMK = (pk) => kur.filter(k => k.Prodi + '|' + k.Kelas === pk).length;
    const tabel = () => '<div class="tbl-wrap"><table class="tbl compact str-tbl"><thead><tr><th>Program Studi</th>' + kolom.map(k => '<th class="center">' + esc(k.Nama) + '<div class="t-sub">' + esc(k.Pola) + '</div></th>').join('') + '</tr></thead><tbody>' +
      prodi.map(p => { const milik = new Set(Dom.kelasProdi(p.Kode).map(k => k.Nama));
        return '<tr><td><b>' + esc(p.Kode) + '</b> <span class="faint">' + esc(p.Nama) + '</span></td>' + kolom.map(k => { const pk = p.Kode + '|' + k.Nama, n = nMK(pk);
          return '<td class="center">' + (milik.has(k.Nama) ? '<label class="str-c"><input type="checkbox" data-pk="' + attr(pk) + '" ' + (pilih.has(pk) ? 'checked' : '') + '><small class="faint">' + n + ' MK</small></label>' : '<span class="faint">—</span>') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    const hitung = () => { const tutup = kur.filter(k => !pilih.has(k.Prodi + '|' + k.Kelas)); return { tutup, boleh: tutup.filter(k => !this.alasanTakHapus(k)), cek: tutup.filter(k => this.dipilih(k)).length }; };
    const ringkas = (m) => {
      const { tutup, boleh, cek } = hitung();
      $('#str-ring', m.el).innerHTML = tutup.length ? '<div class="alert ' + (cek ? 'warn' : 'info') + '" style="margin:0">' + ic('info') + '<div><b>' + tutup.length + ' MK</b> berada di kelas yang ditutup dan akan disembunyikan dari kurikulum angkatan ' + th + (cek ? ' (' + cek + ' masih tercentang untuk ' + esc(Dom.perLabel(App.periode.disusun.key)) + ')' : '') + '.' +
        (boleh.length ? '<label class="chk" style="margin-top:8px"><input type="checkbox" id="str-hapus"> Hapus juga <b>' + boleh.length + ' MK</b> itu dari kurikulum angkatan ' + th + (tutup.length - boleh.length ? ' <span class="faint">(' + (tutup.length - boleh.length) + ' MK permanen/berriwayat tetap tersimpan)</span>' : '') + '</label>' : '<div class="faint" style="margin-top:6px">Semua MK itu permanen/berriwayat sehingga tetap tersimpan (hanya disembunyikan).</div>') + '</div></div>'
        : '<div class="faint" style="font-size:12.5px">Tidak ada MK di kelas yang ditutup.</div>';
      return boleh;
    };
    Modal.buka({ title: 'Prodi & Kelas Angkatan ' + th, sub: 'Hanya prodi & kelas yang dicentang yang tampil di kurikulum, Pilih Semua, dan impor kurikulum angkatan ini', icon: 'layers', size: 'lg',
      body: '<div class="stack"><div class="row gap-s"><button class="btn btn-sm" data-a="semua">Semua dibuka</button><button class="btn btn-sm" data-a="reguler">Hanya kelas Reguler</button><button class="btn btn-sm" data-a="kosong">Kosongkan</button><span class="sp"></span><span class="faint" style="font-size:12px">Contoh: angkatan 2020 &amp; 2022 → ES &amp; HES kelas Reguler saja.</span></div><div id="str-tbl">' + tabel() + '</div><div id="str-ring"></div>' +
        '<div class="help">Pengaturan ini tidak mengubah angkatan lain. Angkatan tanpa pengaturan = semua prodi &amp; kelas aktif dibuka. Impor kurikulum berikutnya tidak lagi mengisi kelas yang ditutup.</div></div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('save') + 'Simpan</button>',
      onOpen: (box, m) => ringkas(m),
      onChange: (e, m) => { const t = e.target; if (t && t.dataset && t.dataset.pk) { if (t.checked) pilih.add(t.dataset.pk); else pilih.delete(t.dataset.pk); ringkas(m); } },
      acts: {
        semua: (b, e, m) => { pilih.clear(); mungkin.forEach(x => pilih.add(x)); $('#str-tbl', m.el).innerHTML = tabel(); ringkas(m); },
        reguler: (b, e, m) => { pilih.clear(); const nm = mungkin.filter(x => /reguler/i.test(x.split('|')[1])); (nm.length ? nm : mungkin.filter(x => Dom.kelasPola(x.split('|')[1]) === 'Reguler')).forEach(x => pilih.add(x)); $('#str-tbl', m.el).innerHTML = tabel(); ringkas(m); },
        kosong: (b, e, m) => { pilih.clear(); $('#str-tbl', m.el).innerHTML = tabel(); ringkas(m); },
        ok: async (b, e, m) => {
          if (!pilih.size) return toast('Centang minimal satu kelas.', 'warn');
          const semuaBuka = mungkin.every(x => pilih.has(x)), peta = Object.assign({}, Dom.setJson('KELAS_ANGKATAN', {}) || {});
          if (semuaBuka) delete peta[th]; else peta[th] = mungkin.filter(x => pilih.has(x));
          const boleh = hitung().boleh, hapus = !!($('#str-hapus', m.el) || {}).checked;
          if (hapus && !(await konfirmasi('Hapus permanen <b>' + boleh.length + ' MK</b> di kelas yang ditutup dari kurikulum angkatan ' + th + '?\nRealisasinya di ' + esc(Dom.perLabel(App.periode.disusun.key)) + ' ikut terhapus.', { title: 'Hapus MK kelas yang ditutup', danger: true, ok: 'Hapus' }))) return;
          const r = await denganSibuk(b, 'Menyimpan…', () => api('pengaturan.simpan', { nilai: { KELAS_ANGKATAN: JSON.stringify(peta) } }));
          if (!r.success) return;
          let pesan = semuaBuka ? 'Angkatan ' + th + ': semua prodi & kelas dibuka.' : 'Struktur angkatan ' + th + ' disimpan.';
          if (hapus && boleh.length) {
            const kirim = (pk) => api('kurikulum.hapusMK', { ids: boleh.map(k => k.ID), cakupan: 'baris', base: pk ? undefined : { Kurikulum: DB.ver.Kurikulum } }, { silent: true });
            let r2 = await denganSibuk(b, 'Menghapus MK…', () => kirim(false));
            if (r2.code === 'CONFLICT') r2 = await tanganiKonflik(r2, () => kirim(true));
            if (r2.success) { pesan += ' ' + r2.message; const ada = new Set(DB.rows('Kurikulum').map(k => k.ID)); [this.st.ubahMK, this.st.centang, this.st.hapusMK].forEach(o => Object.keys(o).forEach(id => { if (!ada.has(id)) delete o[id]; })); }
            else if (r2.code !== 'CONFLICT') toast(r2.message, 'err');
          }
          toast(pesan); m.close(); this.render();
        }
      } });
  },
  /** (v1.7) Filter tampilan matriks (semester, status, pencarian). */
  lolos(k) { const s = this.st; return (s.smt === 'semua' || String(k.Semester) === String(s.smt)) && (s.status === 'semua' || (s.status === 'sudah' ? k.Permanen === 'YA' : k.Permanen !== 'YA')) && cocok(k.KodeMK + ' ' + k.NamaMK + ' ' + k.NamaArab, s.q); },
  /** (v1.7) Ringkasan struktur prodi & kelas angkatan, mis. "ES: Reguler · HES: Reguler". */
  teksStruktur(th) {
    const sk = Dom.strukturAng(th); if (!sk) return '';
    const m = new Map(); [...sk].forEach(x => { const [p, k] = x.split('|'); if (!m.has(p)) m.set(p, []); m.get(p).push(k); });
    return [...m].map(([p, l]) => p + ': ' + l.join(', ')).join(' · ');
  },
  stepper(n) { return '<div class="stepper">' + ['Angkatan', 'Program Studi', 'Matriks MK'].map((t, i) => (i ? '<span class="ln"></span>' : '') + '<span class="st ' + (i + 1 < n ? 'done' : i + 1 === n ? 'on' : '') + '"><i>' + (i + 1 < n ? '✓' : i + 1) + '</i>' + t + '</span>').join('') + '</div>'; },
  render() { if (this.st.ang && this.st.prodi) this.langkah3(); else if (this.st.ang) this.langkah2(); else this.langkah1(); App.savebar(this); },
  langkah1() {
    const per = App.periode, d = per.disusun, rg = Dom.rentang(d.key), kur = DB.rows('Kurikulum'), arsip = Dom.angkatanArsip();
    const aktif = Dom.angkatanAktif(), siap = aktif.filter(th => this.siapArsip(th));
    const kartu = aktif.map(th => {
      const mk = kur.filter(k => k.Angkatan === th && Dom.mkDibuka(k)), smt = Dom.semMhs(th, d.key), dibuka = mk.filter(k => k.Dicentang === 'YA' && k.DibukaPada === d.key), tsk = this.teksStruktur(th);
      const sks = [...new Map(dibuka.map(k => [k.Prodi + k.KodeMK, +k.SKS || 0])).values()].reduce((a, b) => a + b, 0);
      const nMk = new Set(mk.map(k => k.Prodi + '|' + k.KodeMK)).size, nPr = new Set(mk.map(k => k.Prodi)).size, sp = siap.includes(th);
      return '<div class="card angk-card' + (sp ? ' siap' : '') + '">' + (sp ? '<span class="badge orange" style="align-self:flex-end;margin:-8px -6px -6px 0">' + ic('archive', 'ic-sm') + 'Siap diarsipkan</span>' : '') +
        '<div class="row"><span class="badge info">SEMESTER ' + smt + ' (' + esc(d.smt.toUpperCase()) + ')</span><span class="sp"></span><span class="badge ok dot">Aktif</span></div><div class="yr">' + th + '</div><div class="muted">Tahun Masuk ' + th + ' · Tingkat ' + Dom.tingkat(smt) + '</div>' +
        '<div class="info"><div><span>Mata Kuliah</span><b>' + nMk + ' MK <span class="faint" style="font-weight:500">· ' + nPr + ' Prodi</span></b></div><div><span>Status Kurikulum</span><span class="badge ok">Terbuka ' + sks + ' SKS</span></div>' +
        '<div class="ang-str"><span>Prodi &amp; Kelas</span><b title="' + attr(tsk || 'Semua prodi & kelas aktif dibuka') + '">' + esc(tsk || 'Semua prodi & kelas') + '</b>' + (Sesi.admin() ? '<button class="link-btn" data-a="struktur" data-v="' + th + '" title="Atur prodi & kelas yang dibuka untuk angkatan ' + th + '">' + ic('edit', 'ic-sm') + 'Atur</button>' : '') + '</div></div>' +
        '<div class="row mt">' + (sp ? '<button class="btn" style="flex:1" data-a="arsipkan" data-v="' + th + '">' + ic('archive') + 'Arsipkan</button>' : (Sesi.admin() ? '<button class="btn" data-a="arsipkan" data-v="' + th + '" title="Arsipkan manual (Admin Utama) — angkatan belum memenuhi syarat otomatis">' + ic('archive') + '</button>' : '')) + '<button class="btn btn-primary" style="flex:2" data-a="ke2" data-v="' + th + '">Kelola Kurikulum ' + ic('arrowr', 'ic-sm') + '</button></div></div>';
    }).join('');
    this.el.innerHTML = kepala({ crumb: ['Data', 'Kurikulum', 'Pilih Angkatan'], judul: 'Kurikulum', badge: ' <span class="badge info sq">T.A. ' + esc(d.ta) + '</span>', desc: 'Pilih tahun angkatan untuk membuka struktur program studi dan pengelolaan matriks mata kuliah semester yang sedang disusun.',
        aksi: this.stepper(1) + '<button class="btn" data-a="nav" data-to="arsip/angkatan">Arsip Angkatan Lampau ' + ic('arrowr', 'ic-sm') + '</button>' + btnRefresh() }) +
      '<div class="card card-b" style="border-left:4px solid var(--primary);margin-bottom:16px"><div class="row"><div style="flex:1;min-width:260px"><div class="row gap-s"><b style="color:var(--err);font-size:12px;letter-spacing:.06em">SEMESTER YANG SEDANG DISUSUN</b>' + (per.persiapan ? '<span class="badge orange dot">Persiapan Semester Baru</span>' : '') + '</div>' +
      '<div class="row" style="margin:6px 0"><h2 style="font-size:22px">T.A. ' + esc(d.ta) + '</h2><span class="badge navy sq">' + esc(d.smt.toUpperCase()) + '</span>' + (rg ? '<span class="badge sq">' + ic('cal', 'ic-sm') + ' ' + esc(fmtTgl(rg.mulai) + ' – ' + fmtTgl(rg.selesai)) + '</span>' : '') + '</div>' +
      '<div class="muted">Mata kuliah yang dicentang pada angkatan aktif otomatis masuk ke Realisasi Kurikulum ' + esc(Dom.perLabel(d.key)) + '.</div></div>' +
      (Sesi.admin() ? '<div style="text-align:right"><button class="btn" data-a="nav" data-to="pengaturan/periode">' + ic('cal') + 'Ubah Periode</button><div class="faint" style="font-size:11.5px;margin-top:6px">Khusus Admin Utama</div></div>' : '') + '</div></div>' +
      '<div class="card card-b kur-global" style="margin-bottom:16px"><div class="row"><div class="ik-kotak">' + ic('sheet') + '</div><div style="flex:1;min-width:240px"><b style="font-size:15.5px">Impor &amp; Ekspor Kurikulum per Program Studi</b><div class="muted" style="font-size:13px">Cukup satu kali impor per prodi — langsung diterapkan ke ' + (aktif.length ? 'semua angkatan aktif (' + esc(aktif.join(', ')) + ')' : 'angkatan aktif') + '. MK yang sudah ada dilewati dan MK permanen tetap terjaga.</div></div>' +
        '<div class="row gap-s"><button class="btn" data-a="tplKur">' + ic('download') + 'Template</button><button class="btn" data-a="eksporGlobal" ' + (kur.length ? '' : 'disabled') + '>' + ic('download') + 'Ekspor Semua</button><button class="btn btn-primary" data-a="imporGlobal" ' + (aktif.length ? '' : 'disabled') + '>' + ic('upload') + 'Impor Kurikulum Prodi</button></div></div></div>' +
      (siap.length ? '<div class="alert warn">' + ic('info') + '<div><b>Pemberitahuan Sistem:</b> Angkatan ' + siap.join(', ') + ' telah menuntaskan seluruh mata kuliahnya &amp; siap diarsipkan. Pengarsipan menyembunyikan mahasiswanya dari aplikasi ini tanpa mengubah Rekap Mahasiswa.</div></div>' : '') +
      '<div class="row" style="margin:6px 0 12px"><h3 style="font-size:17px">Daftar Angkatan Aktif</h3><span class="badge">' + aktif.length + ' Angkatan Aktif</span><span class="sp"></span><span class="muted" style="font-size:12.5px">Angkatan berstatus aktif sampai diarsipkan secara manual. Semester dihitung otomatis untuk ' + esc(Dom.perLabel(d.key)) + '.</span></div>' +
      '<div class="grid3">' + kartu +
      '<div class="card angk-card add"><div class="plus-c">' + ic('plus', 'ic-lg') + '</div><h3 style="font-size:17px">Tambah Angkatan / Kurikulum Baru</h3><p class="muted">Daftarkan tahun angkatan baru, lalu impor struktur mata kuliah kurikulum dari Excel (.xlsx).</p><button class="btn" data-a="tambahAng">' + ic('plus') + 'Input Angkatan Baru</button></div>' +
      '<div class="card angk-card add" style="border-style:solid"><div class="plus-c" style="background:var(--surface-3);color:var(--text-2)">' + ic('archive', 'ic-lg') + '</div><h3 style="font-size:17px">Arsip Angkatan Lampau</h3><p class="muted">' + arsip.size + ' angkatan diarsipkan. Kurikulumnya hanya lihat dan dapat dikembalikan.</p><button class="btn" data-a="nav" data-to="arsip/angkatan">Buka Arsip ' + ic('arrowr', 'ic-sm') + '</button></div></div>';
  },
  langkah2() {
    const th = this.st.ang, d = App.periode.disusun, smt = Dom.semMhs(th, d.key), kur = DB.rows('Kurikulum').filter(k => k.Angkatan === th), arsip = Dom.angkatanArsip().has(th);
    const units = Dom.units(d.key).filter(u => u.angkatan === th), nMhs = Dom.mhsAktif().filter(m => m.Angkatan === th).length;
    const prodiAng = Dom.prodiAng(th), prodi = prodiAng.filter(p => cocok(p.Nama + ' ' + p.Kode, this.st.qProdi)), tsk = this.teksStruktur(th);
    this.el.innerHTML = '<div class="card card-b" style="margin-bottom:16px"><div class="row"><div style="flex:1"><div class="crumb">Data ' + ic('right') + ' Kurikulum ' + ic('right') + ' Angkatan ' + th + ' ' + ic('right') + ' <b>Pilih Program Studi</b></div><div class="muted" style="font-size:13px"><span class="dotc" style="background:var(--accent)"></span> Penyiapan Plotting Kurikulum &amp; Matriks SKS</div></div>' +
      this.stepper(2) + '<button class="btn" data-a="ke1">' + ic('arrowl', 'ic-sm') + 'Ganti Angkatan</button>' + btnRefresh(false) + '</div></div>' +
      '<div class="hero"><span class="tag">ANGKATAN ' + (arsip ? 'DIARSIPKAN (HANYA LIHAT)' : 'AKTIF') + ' · ' + (App.periode.persiapan ? 'PERSIAPAN ' : '') + esc(d.smt.toUpperCase() + ' ' + d.ta) + '</span><h2>Angkatan ' + th + ' (Semester ' + smt + ' · ' + esc(d.smt + ' ' + d.ta) + ')</h2>' +
      '<div class="meta"><span>' + ic('cal', 'ic-sm') + ' Tahun Masuk ' + th + '</span><span>' + ic('layers', 'ic-sm') + ' ' + new Set(kur.filter(k => Dom.mkDibuka(k)).map(k => k.Prodi)).size + ' Program Studi Terbuka</span><span>' + ic('users', 'ic-sm') + ' ' + nMhs + ' Mahasiswa Aktif</span></div>' +
      '<div style="position:absolute;right:24px;top:24px;z-index:1"><button class="btn" data-a="ke1">' + ic('history', 'ic-sm') + 'Kembali ke Angkatan</button></div></div>' +
      '<div class="card card-b" style="margin-bottom:16px"><div class="row"><div style="flex:1;min-width:240px"><b style="font-size:16px">Pilih Program Studi</b> <span class="badge">' + prodiAng.length + ' Prodi' + (tsk ? ' Dibuka' : ' Aktif') + '</span><div class="muted" style="font-size:13px">Pilih salah satu program studi untuk membuka matriks sebaran mata kuliah, penetapan kelas, dan centang kurikulum aktif.</div></div>' +
      '<div class="input-ic" style="width:min(280px,100%)">' + ic('search') + '<input class="input" data-in="qprodi" placeholder="Cari nama program studi…" value="' + attr(this.st.qProdi) + '"></div><span class="badge ok">' + ic('okc', 'ic-sm') + 'Semua Jenjang S1</span></div></div>' +
      (tsk ? '<div class="alert info" style="margin-bottom:16px">' + ic('layers') + '<div style="flex:1"><b>Struktur angkatan ' + th + ':</b> ' + esc(tsk) + '. Prodi &amp; kelas lain disembunyikan dari kurikulum angkatan ini.</div>' + (Sesi.admin() ? '<button class="btn btn-sm" data-a="struktur" data-v="' + th + '">' + ic('edit', 'ic-sm') + 'Atur Prodi &amp; Kelas</button>' : '') + '</div>' : '') +
      '<div class="grid2">' + prodi.map(p => {
        const mk = kur.filter(k => k.Prodi === p.Kode && Dom.mkDibuka(k)), kelas = Dom.kelasProdiAng(p.Kode, th), dibuka = mk.filter(k => this.dipilih(k) && (k.DibukaPada === d.key || k.ID in this.st.centang));
        const sks = [...new Map(dibuka.map(k => [k.KodeMK, +k.SKS || 0])).values()].reduce((a, b) => a + b, 0), nMk = new Set(mk.map(k => k.KodeMK)).size;
        const dsn = new Set(units.filter(u => u.prodi === p.Kode).flatMap(u => u.dosen)).size;
        const terakhir = mk.reduce((a, k) => (k.DiubahPada > (a.DiubahPada || '') ? k : a), {});
        return '<div class="card prodi-card" style="--c:' + attr(p.Warna) + '"><div class="row"><span class="badge sq" style="background:color-mix(in srgb,' + p.Warna + ' 14%,transparent);color:' + p.Warna + '">' + esc(p.Kode) + '</span><span class="badge sq">Jenjang ' + esc(p.Jenjang || 'S1') + '</span><span class="sp"></span>' + (p.NamaArab ? '<span class="arab muted">' + esc(p.NamaArab) + '</span>' : '') + '</div>' +
          '<h3>' + esc(p.Nama) + '</h3><div><span class="badge sq">' + ic('building', 'ic-sm') + kelas.length + ' Kelas: ' + esc(kelas.map(k => k.Nama).join(', ')) + '</span></div>' + (p.Deskripsi ? '<p class="muted">' + esc(p.Deskripsi) + '</p>' : '') +
          '<div class="mini-stats"><div><small>Beban SKS</small><b>' + sks + ' SKS</b><small>dibuka semester ini</small></div><div><small>Mata Kuliah</small><b>' + nMk + ' MK</b><small>di kurikulum</small></div><div><small>Dosen Ditetapkan</small><b style="color:var(--primary)">' + dsn + ' Dosen</b><small>sudah diplot</small></div></div>' +
          '<div class="row" style="margin-top:auto"><span class="muted" style="font-size:12.5px">' + ic('clock', 'ic-sm') + ' ' + (terakhir.DiubahPada ? 'Diperbarui ' + esc(relatif(terakhir.DiubahPada)) + ' · ' + esc(terakhir.DiubahOleh || '') : 'Belum ada mata kuliah') + '</span><span class="sp"></span><button class="btn btn-primary" data-a="ke3" data-v="' + attr(p.Kode) + '">Pilih &amp; Kelola Mata Kuliah ' + ic('arrowr', 'ic-sm') + '</button></div></div>';
      }).join('') + '</div>' +
      '<div class="alert info" style="margin-top:16px">' + ic('info') + '<div><b>Catatan Tata Kelola Kurikulum:</b> Program studi dan kelas diatur pada menu Pengaturan oleh Admin Utama. Kelas Khusus tidak dijadwalkan. Pilihan mata kuliah yang disimpan pada Langkah 3 (Matriks MK) diteruskan ke Realisasi Kurikulum ' + esc(Dom.perLabel(d.key)) + '.</div></div>';
  },
  langkah3() {
    const s = this.st, th = s.ang, kode = s.prodi, d = App.periode.disusun, smtNow = Dom.semMhs(th, d.key), arsip = Dom.angkatanArsip().has(th);
    const p = DB.get('Prodi', 'Kode', kode) || { Nama: kode }, semuaMK = DB.rows('Kurikulum').filter(k => k.Angkatan === th && k.Prodi === kode);
    /* (v1.7) struktur angkatan: hanya kelas yang dibuka untuk angkatan ini yang ditampilkan (kecuali "tampilkan semua") */
    const kelasBuka = Dom.kelasProdiAng(kode, th), kelas = s.semuaKelas ? Dom.kelasProdi(kode) : kelasBuka, namaK = new Set(kelas.map(k => k.Nama));
    const semua = semuaMK.filter(k => namaK.has(k.Kelas)), sembunyi = semuaMK.filter(k => !Dom.mkDibuka(k)), sembCek = sembunyi.filter(k => this.dipilih(k)).length;
    const lolos = k => this.lolos(k), filterOn = s.smt !== 'semua' || s.status !== 'semua' || !!s.q;
    const nKotor = Object.keys(s.centang).length + Object.keys(s.ubahMK).length + Object.keys(s.hapusMK).length, admin = Sesi.admin(), totalSks = [...new Map(semua.map(k => [k.KodeMK, +k.SKS || 0])).values()].reduce((a, b) => a + b, 0);
    const terpilih = semua.filter(k => this.dipilih(k)), sksPilih = [...new Map(terpilih.map(k => [k.KodeMK, +k.SKS || 0])).values()].reduce((a, b) => a + b, 0);
    const terakhir = semua.reduce((a, k) => (k.DiubahPada > (a.DiubahPada || '') ? k : a), {});
    const status = (k) => {
      if (k.Permanen === 'YA' && s.centang[k.ID] === false) return '<span class="badge err">' + ic('trash', 'ic-sm') + 'Dibatalkan · jadwalnya ikut dihapus</span> <span class="badge orange">Belum disimpan</span>';
      if (k.Permanen === 'YA') return '<span class="badge navy">' + ic('lock', 'ic-sm') + 'Terjadwal · permanen' + (k.DibukaPada && k.DibukaPada !== d.key ? ' (' + esc(Dom.perLabel(k.DibukaPada)) + ')' : '') + '</span>';
      if (this.dipilih(k)) return '<span class="badge ok">Sudah dipilih</span>' + (k.ID in s.centang ? ' <span class="badge orange">Belum disimpan</span>' : '');
      if (k.Dicentang === 'YA' && k.DibukaPada) return '<span class="badge info">Dibuka di ' + esc(Dom.perLabel(k.DibukaPada)) + '</span>';
      return '<span class="badge">Tidak dibuka</span>' + (k.ID in s.centang ? ' <span class="badge orange">Belum disimpan</span>' : '');
    };
    const box = (kl) => {
      const mk = semua.filter(k => k.Kelas === kl.Nama).sort((a, b) => num(a.Semester) - num(b.Semester) || String(a.KodeMK).localeCompare(b.KodeMK)), tampil = mk.filter(lolos);
      const sks = [...mk.filter(k => this.dipilih(k))].reduce((a, k) => a + (+k.SKS || 0), 0), w = kl.Warna || '#1E3A8A';
      return '<div class="card box-kelas"><div class="bh"><div class="lt" style="background:' + attr(w) + '">' + esc(kl.Kode || kl.Nama[0]) + '</div><div style="flex:1;min-width:0"><div class="row gap-s"><b style="font-size:15.5px">Kelas ' + esc(kl.Nama) + '</b><span class="badge">' + mk.length + ' MK</span><span class="badge ok">' + sks + ' SKS Terpilih</span></div><div class="t-sub">Pola ' + esc(kl.Pola) + (kl.Pola === 'Hybrid' ? ' · Jumat sore & Sabtu' : ' · Senin–Jumat') + '</div></div>' +
        (arsip ? '' : '<button class="link-btn" data-a="semuaBox" data-v="' + attr(kl.Nama) + '" title="' + (filterOn ? 'Centang semua MK yang tampil sesuai filter' : 'Centang semua MK kelas ini') + '">' + (s.smt !== 'semua' ? 'Pilih Semua MK Smt ' + esc(s.smt) : filterOn ? 'Pilih Semua yang Tampil' : 'Pilih Semua MK') + '</button>') + '</div>' +
        '<div class="tbl-wrap" style="max-height:' + (s.edit ? '70vh' : '520px') + '"><table class="tbl compact' + (s.edit ? ' kur-edit' : '') + '"><thead><tr><th class="num">No</th><th>Smt</th><th>Kode MK</th><th>Nama Mata Kuliah' + (s.edit ? ' / Nama Arab' : '') + '</th><th>SKS</th><th class="center">' + (s.edit ? 'Tahfidz' : 'Pilih') + '</th><th>Status</th>' + (s.edit && !arsip ? '<th class="center" title="Tandai MK yang tidak dipelajari untuk dihapus">Hapus</th>' : '') + '</tr></thead><tbody>' +
        (tampil.map((k, i) => { const perm = k.Permanen === 'YA', on = this.dipilih(k), at = aturanPddikti(k.Prodi, k.KodeMK);
          if (s.edit && !arsip) {
            const kunciStr = perm && !admin, v = (f) => attr(this.nilaiMK(k, f)), t = kunciStr ? ' disabled title="MK permanen (sudah terjadwal) — SKS/semester hanya dapat diubah Admin Utama"' : '';
            const tak = this.alasanTakHapus(k), dh = !!s.hapusMK[k.ID];
            return '<tr class="' + (s.ubahMK[k.ID] ? 'kotor' : '') + (dh ? ' kur-del' : '') + '" data-row="' + attr(k.ID) + '"><td class="num">' + (i + 1) + '</td><td><input class="input sm" type="number" min="1" max="14" style="width:60px" data-in="mk" data-f="Semester" data-id="' + attr(k.ID) + '" value="' + v('Semester') + '"' + t + '></td><td class="mono">' + esc(k.KodeMK) + '</td>' +
              '<td style="min-width:260px"><input class="input sm" maxlength="160" data-in="mk" data-f="NamaMK" data-id="' + attr(k.ID) + '" value="' + v('NamaMK') + '"><input class="input sm kur-arab" dir="rtl" maxlength="200" placeholder="Nama Arab (opsional)" data-in="mk" data-f="NamaArab" data-id="' + attr(k.ID) + '" value="' + v('NamaArab') + '"></td>' +
              '<td><input class="input sm" type="number" min="1" max="8" style="width:60px" data-in="mk" data-f="SKS" data-id="' + attr(k.ID) + '" value="' + v('SKS') + '"' + t + '></td>' +
              '<td class="center"><input type="checkbox" style="width:18px;height:18px;accent-color:var(--accent)" data-ch="mkTh" data-id="' + attr(k.ID) + '" ' + (this.nilaiMK(k, 'Tahfidz') === 'YA' ? 'checked' : '') + (kunciStr ? ' disabled' : '') + '></td><td class="nowrap">' + status(k) + (perm && admin ? '<div class="t-sub" style="color:var(--warn)">' + ic('alert', 'ic-sm') + ' ubah SKS → atur ulang jadwal</div>' : '') + '</td>' +
              '<td class="center"><label class="kur-delc" title="' + attr(tak || 'Tandai untuk dihapus dari kurikulum') + '"><input type="checkbox" data-ch="mkDel" data-id="' + attr(k.ID) + '" ' + (dh ? 'checked' : '') + (tak ? ' disabled' : '') + '>' + ic('trash', 'ic-sm') + '</label></td></tr>';
          }
          return '<tr class="' + (k.ID in s.centang ? 'kotor' : '') + '"><td class="num">' + (i + 1) + '</td><td><b>' + esc(k.Semester) + '</b></td><td class="mono">' + esc(k.KodeMK) + '</td><td style="min-width:200px"><b>' + esc(k.NamaMK) + '</b>' + (k.Tahfidz === 'YA' ? ' <span class="badge orange sq">Tahfidz</span>' : '') +
            (at && (at.SKS !== '' || at.NamaMK || at.KodePddikti) ? ' <span class="badge info sq" title="Aturan PDDIKTI: ' + attr([at.KodePddikti, at.NamaMK, at.SKS !== '' ? at.SKS + ' SKS' : ''].filter(Boolean).join(' · ')) + '">PDDIKTI' + (at.SKS !== '' ? ' ' + esc(at.SKS) + ' SKS' : '') + '</span>' : '') +
            (arsip ? '' : ' <span class="kur-aksi"><button class="icon-btn kur-ed" data-a="ubahMK" data-id="' + attr(k.ID) + '" title="Ubah nama / SKS / aturan PDDIKTI">' + ic('edit', 'ic-sm') + '</button>' + (this.alasanTakHapus(k) ? '' : '<button class="icon-btn kur-ed kur-hp" data-a="hapusMK" data-id="' + attr(k.ID) + '" title="Hapus MK ini dari kurikulum (tidak dipelajari)">' + ic('trash', 'ic-sm') + '</button>') + '</span>') + (k.NamaArab ? '<div class="arab muted" style="font-size:13px">' + esc(k.NamaArab) + '</div>' : '') + '</td>' +
            '<td class="center"><b>' + esc(k.SKS) + '</b></td><td class="center"><input type="checkbox" class="chk-in" style="width:18px;height:18px;accent-color:var(--primary)" data-ch="cek" data-id="' + attr(k.ID) + '" ' + (on ? 'checked' : '') + ' ' + ((perm && !this.bisaBatalPerm(k)) || arsip ? 'disabled' : '') + ' title="' + (perm ? (this.bisaBatalPerm(k) ? 'Permanen di ' + Dom.perLabel(d.key) + ' — Admin Utama dapat membatalkannya (jadwal & ujian MK ini ikut dihapus saat disimpan)' : k.DibukaPada === d.key ? 'Sudah permanen — hanya Admin Utama yang dapat membatalkan' : 'Sudah permanen — tidak dapat dibatalkan') : '') + '"></td><td class="nowrap">' + status(k) + '</td></tr>'; }).join('') ||
          '<tr><td colspan="' + (s.edit && !arsip ? 8 : 7) + '">' + kosong(mk.length ? 'Tidak ada MK pada filter ini.' : 'Belum ada mata kuliah. Gunakan Impor Kurikulum Prodi.', 'book') + '</td></tr>') + '</tbody></table></div>' +
        '<div class="bf"><span>Menampilkan ' + tampil.length + ' dari ' + mk.length + ' mata kuliah</span>' + (arsip ? '' : (s.edit ? '<button class="link-btn" style="color:var(--err)" data-a="delBox" data-v="' + attr(kl.Nama) + '" title="Tandai semua MK yang tampil (filter aktif) untuk dihapus">' + ic('trash', 'ic-sm') + 'Tandai hapus yang tampil</button>' : '') + '<button class="link-btn" data-a="resetBox" data-v="' + attr(kl.Nama) + '">Reset pilihan</button>') + '</div></div>';
    };
    const smtList = [...new Set(semua.map(k => +k.Semester))].sort((a, b) => a - b);
    const smtChips = (smtList.length ? smtList : [1, 2, 3, 4, 5, 6, 7, 8]).filter(x => x <= 14);
    this.el.innerHTML = '<div class="card card-b" style="margin-bottom:14px"><div class="row"><div style="flex:1;min-width:260px"><div class="crumb">Data ' + ic('right') + ' <a href="#/kurikulum">Kurikulum</a> ' + ic('right') + ' <a href="#/kurikulum/' + th + '">Angkatan ' + th + '</a> ' + ic('right') + ' ' + esc(p.Nama) + ' ' + ic('right') + ' <b>Matriks Mata Kuliah</b></div>' +
      '<h1 style="font-size:24px;font-weight:800">Matriks Mata Kuliah <span class="muted" style="font-weight:600">— Angkatan ' + th + ' (Semester ' + smtNow + ')</span></h1><div class="row gap-s" style="margin-top:6px"><span class="badge sq" style="background:color-mix(in srgb,' + p.Warna + ' 14%,transparent);color:' + p.Warna + '">' + esc(p.Nama) + '</span><span class="badge ok">' + ic('okc', 'ic-sm') + (arsip ? 'Angkatan diarsipkan — hanya lihat' : 'Kurikulum Aktif') + '</span><span class="badge info">' + esc(Dom.perLabel(d.key)) + '</span></div></div>' + this.stepper(3) + '<button class="btn" data-a="ke2" data-v="' + th + '" title="Kembali ke daftar program studi angkatan ' + th + '">' + ic('arrowl', 'ic-sm') + 'Kembali</button></div></div>' +
      '<div class="card card-b" style="margin-bottom:14px"><div class="row">' + (nKotor ? '<span class="badge orange">' + ic('alert', 'ic-sm') + nKotor + ' perubahan belum disimpan</span>' : '<span class="badge ok">' + ic('okc', 'ic-sm') + 'Semua tersimpan</span>') + '<span class="muted" style="font-size:12.5px">Terakhir diperbarui: ' + esc(terakhir.DiubahPada ? fmtWaktu(terakhir.DiubahPada) + ' · ' + (terakhir.DiubahOleh || '') : '—') + '</span><span class="sp"></span>' +
      (arsip ? '' : '<button class="btn" data-a="tambahMK" title="Tambah satu mata kuliah tanpa berkas Excel">' + ic('plus') + 'Tambah MK</button><button class="btn' + (s.edit ? ' btn-accent' : '') + '" data-a="modeEdit">' + ic('edit') + (s.edit ? 'Selesai Edit' : 'Edit Nama & SKS') + '</button><button class="btn" data-a="import">' + ic('upload') + 'Impor Kurikulum Prodi</button>') + '<button class="btn" data-a="export">' + ic('download') + 'Export ke Excel</button>' + btnRefresh(false) + (arsip ? '' : '<button class="btn btn-primary" data-a="simpan" ' + (nKotor ? '' : 'disabled') + '>' + ic('save') + 'Simpan Perubahan</button>') + '</div></div>' +
      (s.edit ? '<div class="alert warn">' + ic('edit') + '<div style="flex:1"><b>Mode edit mata kuliah:</b> ubah nama, nama Arab, SKS, semester, atau tanda tahfidz langsung di tabel (baris berubah ditandai oranye). Tekan <b>Simpan Perubahan</b>, lalu pilih cakupan: baris ini saja, semua angkatan aktif (kelas sama), atau semua kelas &amp; angkatan aktif prodi ini.' + (admin ? '' : ' SKS/semester MK permanen hanya dapat diubah Admin Utama.') + ' Centang kolom <b>' + ic('trash', 'ic-sm') + 'Hapus</b> untuk membuang MK yang tidak dipelajari (MK permanen atau yang punya riwayat perkuliahan terlindungi).</div></div>' : '') +
      (s.tutupInfo || s.edit ? '' : '<div class="alert info">' + ic('info') + '<div style="flex:1"><b>Petunjuk Penyusunan Matriks:</b> Centang mata kuliah yang dibuka untuk semester yang sedang disusun, lalu klik <b>Simpan Perubahan</b> agar muncul di Realisasi Kurikulum. Klik ganda nomor semester untuk mencentang sekaligus semua mata kuliah semester itu. Mata kuliah yang telah berstatus <span class="badge navy">' + ic('lock', 'ic-sm') + 'permanen</span> terkunci otomatis' + (Sesi.admin() ? ' — Admin Utama tetap dapat membatalkan MK permanen semester ini dengan melepas centangnya (jadwal &amp; ujian MK itu ikut dihapus saat disimpan)' : '') + '. Tombol <b>Tambah MK</b> menambah mata kuliah satu per satu tanpa berkas Excel.</div><button class="icon-btn" data-a="tutupInfo">' + ic('x') + '</button></div>') +
      '<div class="card card-b" style="margin-bottom:14px"><div class="row"><span class="lbl">SEMESTER:</span><div class="semchips"><button data-a="smt" data-v="semua" class="' + (s.smt === 'semua' ? 'on' : '') + '">Semua</button>' + smtChips.map(x => '<button data-a="smt" data-dbl="smtAll" data-v="' + x + '" class="' + (String(s.smt) === String(x) ? 'on' : '') + (x === smtNow ? ' cur' : '') + '" title="Klik ganda: centang semua MK semester ' + x + '">' + x + '</button>').join('') + '</div><span class="sp"></span>' +
      '<div class="seg">' + [['semua', 'Semua', semua.length], ['belum', 'Belum Terjadwal', semua.filter(k => k.Permanen !== 'YA').length], ['sudah', 'Sudah Terjadwal', semua.filter(k => k.Permanen === 'YA').length]].map(x => '<button data-a="status" data-v="' + x[0] + '" class="' + (s.status === x[0] ? 'on' : '') + '">' + x[1] + ' <small>(' + x[2] + ')</small></button>').join('') + '</div>' +
      '<div class="input-ic" style="width:min(260px,100%)">' + ic('search') + '<input class="input" data-in="q" placeholder="Cari mata kuliah atau kode…" value="' + attr(s.q) + '"></div></div></div>' +
      '<div class="row" style="margin:0 2px 12px"><b style="color:var(--primary)">' + ic('chart', 'ic-sm') + ' ' + sksPilih + ' / ' + totalSks + ' SKS Terpilih</b><span class="muted">· ' + kelas.length + ' Kelas Aktif (' + esc(kelas.map(k => k.Nama).join(', ')) + ')</span><span class="sp"></span><div class="legend"><span><i style="background:var(--primary);border-radius:50%"></i>Terkunci</span><span><i style="background:#16A34A;border-radius:50%"></i>Dipilih</span><span><i style="background:var(--border-2);border-radius:50%"></i>Tidak dibuka</span></div></div>' +
      ((sembunyi.length || s.semuaKelas) && Dom.strukturAng(th) ? '<div class="alert ' + (sembCek && !s.semuaKelas ? 'warn' : 'info') + '">' + ic('layers') + '<div style="flex:1"><b>Struktur angkatan ' + th + ':</b> ' + esc(this.teksStruktur(th)) + '. ' + (s.semuaKelas ? 'Sedang menampilkan semua kelas prodi ini, termasuk yang tidak dibuka.' : sembunyi.length + ' MK di kelas yang tidak dibuka disembunyikan' + (sembCek ? ' — <b>' + sembCek + ' di antaranya masih tercentang</b> (ikut ke Realisasi). Tampilkan untuk melepas centangnya, atau hapus lewat Atur Prodi &amp; Kelas.' : '.')) + '</div>' +
        '<button class="btn btn-sm" data-a="semuaKelas">' + ic(s.semuaKelas ? 'eyeoff' : 'eye', 'ic-sm') + (s.semuaKelas ? 'Sembunyikan kelas tertutup' : 'Tampilkan semua kelas') + '</button>' + (Sesi.admin() && !arsip ? '<button class="btn btn-sm" data-a="struktur" data-v="' + th + '">' + ic('edit', 'ic-sm') + 'Atur Prodi &amp; Kelas</button>' : '') + '</div>' : '') +
      (kelas.length ? '<div class="grid2"' + (s.edit ? ' style="grid-template-columns:minmax(0,1fr)"' : '') + '>' + kelas.map(box).join('') + '</div>' : '<div class="card card-b">' + kosong('Prodi ' + esc(p.Nama) + ' tidak dibuka untuk angkatan ' + th + '.', 'layers') + '</div>');
  },
  acts: {
    ke1() { App.nav('kurikulum'); }, ke2(b) { App.nav('kurikulum/' + b.dataset.v); }, ke3(b) { App.nav('kurikulum/' + this.st.ang + '/' + b.dataset.v); },
    smt(b) { this.st.smt = b.dataset.v; this.render(); }, status(b) { this.st.status = b.dataset.v; this.render(); }, tutupInfo() { this.st.tutupInfo = true; this.render(); },
    semuaBox(b) {
      /* (v1.7) hanya MK yang tampil sesuai filter semester/status/pencarian */
      const mk = DB.rows('Kurikulum').filter(k => k.Angkatan === this.st.ang && k.Prodi === this.st.prodi && k.Kelas === b.dataset.v && k.Permanen !== 'YA' && this.lolos(k));
      mk.forEach(k => this.setCek(k, true)); this.render();
      toast(mk.length ? mk.length + ' MK kelas ' + b.dataset.v + (this.st.smt !== 'semua' ? ' semester ' + this.st.smt : '') + ' dicentang. Tekan Simpan Perubahan.' : 'Tidak ada MK yang dapat dicentang pada filter ini.', mk.length ? 'info' : 'warn');
    },
    semuaKelas() { this.st.semuaKelas = !this.st.semuaKelas; this.render(); },
    struktur(b) { this.strukturDialog(b.dataset.v); },
    resetBox(b) { DB.rows('Kurikulum').filter(k => k.Angkatan === this.st.ang && k.Prodi === this.st.prodi && k.Kelas === b.dataset.v).forEach(k => { delete this.st.centang[k.ID]; delete this.st.hapusMK[k.ID]; }); this.render(); },
    delBox(b) {
      const s = this.st, lolos = k => this.lolos(k);
      const mk = DB.rows('Kurikulum').filter(k => k.Angkatan === s.ang && k.Prodi === s.prodi && k.Kelas === b.dataset.v && lolos(k)), boleh = mk.filter(k => !this.alasanTakHapus(k));
      boleh.forEach(k => { s.hapusMK[k.ID] = true; }); this.render();
      toast(boleh.length + ' MK ditandai hapus' + (mk.length - boleh.length ? ' · ' + (mk.length - boleh.length) + ' dilindungi' : '') + '. Tekan Simpan Perubahan.', boleh.length ? 'info' : 'warn');
    },
    hapusMK(b) { const k = DB.get('Kurikulum', 'ID', b.dataset.id); if (k) this.hapusSatu(b, k); },
    simpan(b) { this.simpan(b); },
    modeEdit() { this.st.edit = !this.st.edit; this.render(); },
    tambahMK() { this.formTambahMK(); },
    ubahMK(b) { const k = DB.get('Kurikulum', 'ID', b.dataset.id); if (k) this.formUbahMK(k); },
    async export() {
      const th = this.st.ang, kode = this.st.prodi, rows = [['Prodi', 'Kelas', 'Semester', 'Kode MK', 'Nama MK', 'Nama Arab', 'SKS', 'Tahfidz', 'Dipilih', 'Status']];
      DB.rows('Kurikulum').filter(k => k.Angkatan === th && k.Prodi === kode).sort((a, b) => String(a.Kelas).localeCompare(b.Kelas) || num(a.Semester) - num(b.Semester)).forEach(k => rows.push([Dom.prodiNama(k.Prodi), k.Kelas, +k.Semester, k.KodeMK, k.NamaMK, k.NamaArab, +k.SKS, k.Tahfidz, this.dipilih(k) ? 'YA' : 'TIDAK', k.Permanen === 'YA' ? 'Permanen' : '']));
      await Excel.tulis('Kurikulum ' + kode + ' Angkatan ' + th, [{ nama: 'Kurikulum ' + kode + ' ' + th, rows, lebar: [26, 18, 9, 12, 42, 34, 6, 8, 8, 10] }]);
    },
    import() { this.imporGlobal(this.st.prodi, this.st.ang); },
    imporGlobal() { this.imporGlobal('', ''); },
    tplKur() { this.unduhTemplate(); },
    eksporGlobal(b) { this.eksporGlobal(b); },
    tambahAng() { this.tambahAngkatan(); },
    async arsipkan(b) {
      const th = b.dataset.v, mk = DB.rows('Kurikulum').filter(k => k.Angkatan === th).length, mhs = Dom.mhsAktif().filter(m => m.Angkatan === th).length, alasan = this.alasanArsip(th);
      if (alasan && !Sesi.admin()) return toast('Angkatan ' + th + ' belum memenuhi syarat arsip: ' + alasan, 'warn');
      if (!(await konfirmasi((alasan ? '<div class="alert warn" style="margin:0 0 10px">' + ic('alert') + '<div><b>Belum memenuhi syarat arsip otomatis:</b> ' + esc(alasan) + '<br>Sebagai Admin Utama Anda tetap dapat mengarsipkannya secara manual (mis. angkatan lama yang jadwalnya tidak disusun di aplikasi ini).</div></div>' : '') +
        'Arsipkan <b>Angkatan ' + th + '</b>?\n\n• ' + mk + ' mata kuliah menjadi hanya lihat\n• ' + mhs + ' mahasiswa disembunyikan dari semua menu aplikasi ini\n• Data di Rekap Mahasiswa tidak berubah\n\nAngkatan dapat dikembalikan dari menu Arsip.', { title: alasan ? 'Arsipkan angkatan (manual)' : 'Arsipkan angkatan', icon: 'archive', ok: 'Arsipkan', danger: !!alasan }))) return;
      const r = await denganSibuk(b, 'Mengarsipkan…', () => api('angkatan.arsip', alasan ? { tahun: th, paksa: true } : { tahun: th }));
      if (r.success) toast(r.message);
    }
  },
  dbl: { smtAll(b) { const v = b.dataset.v; DB.rows('Kurikulum').filter(k => k.Angkatan === this.st.ang && k.Prodi === this.st.prodi && String(k.Semester) === v && k.Permanen !== 'YA' && (this.st.semuaKelas || Dom.mkDibuka(k))).forEach(k => this.setCek(k, true)); this.st.smt = v; this.render(); toast('Semua mata kuliah semester ' + v + ' dicentang. Tekan Simpan Perubahan.', 'info'); } },
  ch: { cek(t) { const k = DB.get('Kurikulum', 'ID', t.dataset.id); if (k) { this.setCek(k, t.checked); this.render(); } },
    mkTh(t) { const k = DB.get('Kurikulum', 'ID', t.dataset.id); if (!k) return; this.setMK(k, 'Tahfidz', t.checked ? 'YA' : 'TIDAK'); this.tandaiBaris(k.ID); },
    mkDel(t) { const id = t.dataset.id; if (t.checked) this.st.hapusMK[id] = true; else delete this.st.hapusMK[id]; const tr = t.closest('tr'); if (tr) tr.classList.toggle('kur-del', t.checked); this.tandaiBaris(id); } },
  inp: {
    mk(t) { const k = DB.get('Kurikulum', 'ID', t.dataset.id); if (!k) return; this.setMK(k, t.dataset.f, t.value.trim()); this.tandaiBaris(k.ID); },
    q: debounce(function (t) { this.st.q = t.value; this.render(); const i = $('[data-in="q"]', this.el); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250),
    qprodi: debounce(function (t) { this.st.qProdi = t.value; this.render(); const i = $('[data-in="qprodi"]', this.el); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250)
  },
  /** (v1.9) MK permanen semester yang sedang disusun boleh dibatalkan Admin Utama. */
  bisaBatalPerm(k) { return k.Permanen === 'YA' && k.DibukaPada === App.periode.disusun.key && Sesi.admin() && !Dom.angkatanArsip().has(k.Angkatan); },
  setCek(k, on) {
    if (k.Permanen === 'YA' && !this.bisaBatalPerm(k)) return;
    const asli = k.Dicentang === 'YA' && k.DibukaPada === App.periode.disusun.key;
    if (on === asli) delete this.st.centang[k.ID]; else this.st.centang[k.ID] = on;
  },
  tandaiBaris(id) { const tr = $('tr[data-row="' + CSS.escape(id) + '"]', this.el); if (tr) tr.classList.toggle('kotor', !!this.st.ubahMK[id]); App.savebar(this); const b = $('[data-a="simpan"]', this.el); if (b) b.disabled = !this.isDirty(); },
  /** Hitung baris yang ikut berubah per cakupan (untuk dialog). */
  cakupanHitung(ids) {
    const kur = DB.rows('Kurikulum'), aktif = new Set(Dom.angkatanAktif()), set = { baris: new Set(), angkatan: new Set(), semua: new Set() };
    ids.forEach(id => { const o = DB.get('Kurikulum', 'ID', id); if (!o) return; set.baris.add(id); set.angkatan.add(id); set.semua.add(id);
      kur.forEach(x => { if (x.ID === id || x.Prodi !== o.Prodi || String(x.KodeMK).toUpperCase() !== String(o.KodeMK).toUpperCase() || !aktif.has(x.Angkatan)) return; set.semua.add(x.ID); if (x.Kelas === o.Kelas) set.angkatan.add(x.ID); }); });
    return { baris: set.baris.size, angkatan: set.angkatan.size, semua: set.semua.size };
  },
  /** Dialog cakupan + konfirmasi MK permanen. Hasil: {cakupan, paksa} atau null. */
  tanyaCakupan(ubah) {
    const n = this.cakupanHitung(ubah.map(u => u.id)), admin = Sesi.admin();
    const permStr = ubah.filter(u => { const k = DB.get('Kurikulum', 'ID', u.id); return k && k.Permanen === 'YA' && ('SKS' in u || 'Semester' in u || 'Tahfidz' in u); }).length;
    const opsiC = [['baris', 'Hanya baris yang diubah', n.baris + ' baris'], ['angkatan', 'Juga angkatan aktif lain — kelas yang sama', n.angkatan + ' baris (kode MK sama)'], ['semua', 'Juga semua kelas & angkatan aktif prodi ini', n.semua + ' baris (kode MK sama)']];
    return new Promise(res => { let hasil = null; Modal.buka({ title: 'Terapkan perubahan mata kuliah', sub: ubah.length + ' mata kuliah diubah', icon: 'edit',
      body: '<div class="stack">' + opsiC.map((c, i) => '<label class="radio-card"><input type="radio" name="kc" value="' + c[0] + '" ' + (i === 0 ? 'checked' : '') + '> <span><b>' + c[1] + '</b><small class="faint" style="display:block">' + c[2] + '</small></span></label>').join('') +
        (permStr ? (admin ? '<label class="chk" style="margin-top:4px"><input type="checkbox" id="kc-paksa"> Ubah juga SKS/semester/tahfidz pada ' + permStr + ' MK permanen <span class="faint">(jadwal tersimpan perlu diatur ulang di Generate Jadwal lalu disimpan)</span></label>' : '<div class="alert warn" style="margin:0">' + ic('lock') + '<div>' + permStr + ' MK sudah permanen: namanya diperbarui, tetapi SKS/semester/tahfidz hanya dapat diubah Admin Utama.</div></div>') : '') +
        '<div class="help">MK berkode sama di angkatan yang diarsipkan tidak ikut berubah.</div></div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('save') + 'Simpan</button>', onClose: () => res(hasil),
      acts: { ok: (b, e, m) => { hasil = { cakupan: ($('input[name="kc"]:checked', m.el) || {}).value || 'baris', paksa: !!($('#kc-paksa', m.el) || {}).checked }; m.close(); } } }); });
  },
  async simpanMK(btn, ubah) {
    const pilih = await this.tanyaCakupan(ubah); if (!pilih) return false;
    const kirim = (pk) => api('kurikulum.ubahMK', { ubah, cakupan: pilih.cakupan, paksa: pilih.paksa, base: pk ? undefined : { Kurikulum: DB.ver.Kurikulum } }, { silent: true });
    let r = await denganSibuk(btn, 'Menyimpan…', () => kirim(false));
    if (r.code === 'CONFLICT') r = await tanganiKonflik(r, () => kirim(true));
    if (!r.success) { if (r.code !== 'CONFLICT') toast(r.message, 'err'); return false; }
    toast(r.message, r.data && r.data.terkunci ? 'warn' : 'ok'); return true;
  },
  /** (v1.5) Sasaran hapus per cakupan: {baris|angkatan|semua: {hapus:[k], lindung:[k]}}. */
  sasaranHapus(ids) {
    const kur = DB.rows('Kurikulum'), aktif = new Set(Dom.angkatanAktif()), out = {};
    ['baris', 'angkatan', 'semua'].forEach(c => {
      const set = new Map();
      ids.forEach(id => { const o = DB.get('Kurikulum', 'ID', id); if (!o) return; set.set(o.ID, o);
        if (c !== 'baris') kur.forEach(x => { if (x.ID !== o.ID && x.Prodi === o.Prodi && String(x.KodeMK).toUpperCase() === String(o.KodeMK).toUpperCase() && aktif.has(x.Angkatan) && (c === 'semua' || x.Kelas === o.Kelas)) set.set(x.ID, x); }); });
      const v = [...set.values()]; out[c] = { hapus: v.filter(k => !this.alasanTakHapus(k)), lindung: v.filter(k => this.alasanTakHapus(k)) };
    });
    return out;
  },
  /** (v1.5) Dialog pilih cakupan + konfirmasi hapus, lalu kirim ke server. Hasil true bila terhapus. */
  hapusDialog(btn, ids) {
    const sas = this.sasaranHapus(ids), k0 = DB.get('Kurikulum', 'ID', ids[0]) || {};
    const daftar = ids.slice(0, 6).map(id => DB.get('Kurikulum', 'ID', id)).filter(Boolean).map(k => '<li><span class="mono">' + esc(k.KodeMK) + '</span> ' + esc(k.NamaMK) + ' <span class="faint">· ' + esc(k.Kelas) + ' · ' + esc(k.Angkatan) + '</span></li>').join('') + (ids.length > 6 ? '<li class="faint">… dan ' + (ids.length - 6) + ' lainnya</li>' : '');
    const opsi = [['baris', ids.length > 1 ? 'Hanya baris yang ditandai' : 'Baris ini saja', 'angkatan ' + esc(k0.Angkatan || '') + ' · kelas ' + esc(k0.Kelas || '')], ['angkatan', 'Semua angkatan aktif — kelas yang sama', 'kode MK sama'], ['semua', 'Semua kelas & angkatan aktif prodi ini', 'kode MK sama · semua jenjang semester & angkatan']];
    const ket = (c) => '<b style="color:var(--err)">' + sas[c].hapus.length + ' baris dihapus</b>' + (sas[c].lindung.length ? ' · <span title="' + attr(sas[c].lindung.slice(0, 10).map(k => k.KodeMK + ' ' + k.Kelas + ' ' + k.Angkatan + ': ' + this.alasanTakHapus(k)).join('\n')) + '">' + sas[c].lindung.length + ' dilindungi</span>' : '');
    return new Promise(res => { let hasil = false;
      Modal.buka({ title: 'Hapus mata kuliah dari kurikulum', sub: ids.length + ' mata kuliah dipilih', icon: 'trash',
        body: '<div class="stack"><ul class="kur-dlist">' + daftar + '</ul><div class="lbl">Cakupan penghapusan</div>' +
          opsi.map((c, i) => '<label class="radio-card"><input type="radio" name="kh" value="' + c[0] + '" ' + (i === 0 ? 'checked' : '') + ' ' + (sas[c[0]].hapus.length ? '' : 'disabled') + '> <span><b>' + esc(c[1]) + '</b><small class="faint" style="display:block">' + c[2] + ' — ' + ket(c[0]) + '</small></span></label>').join('') +
          '<div class="alert warn" style="margin:0">' + ic('alert') + '<div>MK dihapus permanen dari kurikulum beserta realisasinya di ' + esc(Dom.perLabel(App.periode.disusun.key)) + ' (pengampu, gabung &amp; draf jadwal MK itu). MK yang sudah permanen di jadwal, punya riwayat perkuliahan, atau angkatannya diarsipkan <b>tidak ikut terhapus</b>.</div></div></div>',
        foot: '<button class="btn" data-close>Batal</button><button class="btn btn-danger" data-a="ok">' + ic('trash') + 'Hapus</button>', onClose: () => res(hasil),
        acts: { ok: async (b, e, m) => {
          const cak = ($('input[name="kh"]:checked', m.el) || {}).value || 'baris';
          if (!sas[cak].hapus.length) return toast('Tidak ada MK yang dapat dihapus pada cakupan ini.', 'warn');
          const kirim = (pk) => api('kurikulum.hapusMK', { ids, cakupan: cak, base: pk ? undefined : { Kurikulum: DB.ver.Kurikulum } }, { silent: true });
          let r = await denganSibuk(b, 'Menghapus…', () => kirim(false));
          if (r.code === 'CONFLICT') r = await tanganiKonflik(r, () => kirim(true));
          if (!r.success) { if (r.code !== 'CONFLICT') toast(r.message, 'err'); return; }
          const ada = new Set(DB.rows('Kurikulum').map(k => k.ID));
          [this.st.ubahMK, this.st.centang, this.st.hapusMK].forEach(o => Object.keys(o).forEach(id => { if (!ada.has(id)) delete o[id]; }));
          toast(r.message, r.data && r.data.diblok && r.data.diblok.length ? 'warn' : 'ok'); hasil = true; m.close();
        } } });
    });
  },
  async hapusSatu(btn, k) { if (await this.hapusDialog(btn, [k.ID])) this.render(); },
  /** Ubah satu MK lewat dialog (nama, SKS, semester, tahfidz + aturan PDDIKTI prodi). */
  formUbahMK(k) {
    const at = aturanPddikti(k.Prodi, k.KodeMK) || {}, perm = k.Permanen === 'YA', admin = Sesi.admin(), kunci = perm && !admin;
    Modal.buka({ title: 'Ubah Mata Kuliah', sub: esc(k.KodeMK) + ' · ' + esc(Dom.prodiNama(k.Prodi)) + ' · Kelas ' + esc(k.Kelas) + ' · Angkatan ' + esc(k.Angkatan), icon: 'edit', size: 'lg',
      body: '<div class="stack"><div class="fgrid c2"><div class="field" style="grid-column:1/-1"><label>Nama mata kuliah *</label><input class="input" id="um-n" maxlength="160" value="' + attr(k.NamaMK) + '"></div>' +
        '<div class="field" style="grid-column:1/-1"><label>Nama Arab (opsional)</label><input class="input kur-arab" dir="rtl" id="um-a" maxlength="200" value="' + attr(k.NamaArab || '') + '"></div>' +
        '<div class="field"><label>SKS jadwal kuliah</label><input class="input" type="number" min="1" max="8" id="um-s" value="' + attr(k.SKS) + '"' + (kunci ? ' disabled' : '') + '></div><div class="field"><label>Semester</label><input class="input" type="number" min="1" max="14" id="um-m" value="' + attr(k.Semester) + '"' + (kunci ? ' disabled' : '') + '></div>' +
        '<label class="chk" style="grid-column:1/-1"><input type="checkbox" id="um-t" ' + (k.Tahfidz === 'YA' ? 'checked' : '') + (kunci ? ' disabled' : '') + '> Mata kuliah tahfidz (2 dosen)</label></div>' +
        (perm ? '<div class="alert ' + (admin ? 'warn' : 'info') + '" style="margin:0">' + ic('lock') + '<div>MK ini sudah permanen (terjadwal). ' + (admin ? 'Mengubah SKS/semester memerlukan pengaturan ulang di Generate Jadwal lalu Simpan.' : 'SKS/semester/tahfidz hanya dapat diubah Admin Utama; nama tetap bisa diubah.') + '</div></div>' : '') +
        '<div class="lbl" style="margin-top:4px">Terapkan ke</div>' + [['baris', 'Baris ini saja'], ['angkatan', 'Semua angkatan aktif · kelas ' + k.Kelas], ['semua', 'Semua kelas & angkatan aktif prodi ini']].map((c, i) => '<label class="radio-card" style="padding:9px 12px"><input type="radio" name="um-c" value="' + c[0] + '" ' + (i === 0 ? 'checked' : '') + '> <span><b>' + esc(c[1]) + '</b></span></label>').join('') +
        '<div class="card card-b" style="background:var(--surface-2);margin-top:4px"><div class="row gap-s" style="margin-bottom:8px">' + ic('report') + '<b>Pelaporan PDDIKTI</b><span class="faint" style="font-size:12px">berlaku untuk semua kelas &amp; angkatan ' + esc(k.Prodi) + ' berkode ' + esc(k.KodeMK) + ' — kosongkan agar mengikuti kurikulum</span></div>' +
        '<div class="fgrid" style="grid-template-columns:1fr 2fr 1fr"><div class="field"><label>Kode PDDIKTI</label><input class="input mono" id="um-pk" maxlength="30" placeholder="' + attr(k.KodeMK) + '" value="' + attr(at.KodePddikti || '') + '"></div><div class="field"><label>Nama MK PDDIKTI</label><input class="input" id="um-pn" maxlength="160" placeholder="' + attr(k.NamaMK) + '" value="' + attr(at.NamaMK || '') + '"></div><div class="field"><label>SKS PDDIKTI</label><input class="input" type="number" min="0" max="12" id="um-ps" placeholder="' + attr(k.SKS) + '" value="' + attr(at.SKS === undefined ? '' : at.SKS) + '"></div></div></div></div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('save') + 'Simpan</button>',
      acts: { ok: async (b, e, m) => {
        const v = (id) => $('#' + id, m.el).value.trim(), u = { id: k.ID };
        if (!v('um-n')) return toast('Nama mata kuliah wajib diisi.', 'err');
        if (v('um-n') !== k.NamaMK) u.NamaMK = v('um-n'); if (v('um-a') !== (k.NamaArab || '')) u.NamaArab = v('um-a');
        if (!kunci) { if (v('um-s') !== String(k.SKS)) u.SKS = v('um-s'); if (v('um-m') !== String(k.Semester)) u.Semester = v('um-m'); const th = $('#um-t', m.el).checked ? 'YA' : 'TIDAK'; if (th !== (k.Tahfidz === 'YA' ? 'YA' : 'TIDAK')) u.Tahfidz = th; }
        const cak = ($('input[name="um-c"]:checked', m.el) || {}).value || 'baris';
        const atBaru = { Prodi: k.Prodi, KodeKur: k.KodeMK, KodePddikti: v('um-pk'), NamaMK: v('um-pn'), SKS: v('um-ps') }, atUbah = atBaru.KodePddikti !== (at.KodePddikti || '') || atBaru.NamaMK !== (at.NamaMK || '') || String(atBaru.SKS) !== String(at.SKS === undefined ? '' : at.SKS);
        if (Object.keys(u).length === 1 && cak === 'baris' && !atUbah) { m.close(); return; }
        const paksa = perm && admin && ('SKS' in u || 'Semester' in u || 'Tahfidz' in u);
        if (paksa && !(await konfirmasi('MK ini sudah permanen di jadwal. Ubah SKS/semester/tahfidz? Jadwal tersimpan perlu diatur ulang di Generate Jadwal lalu disimpan.', { ok: 'Ubah', danger: true }))) return;
        await denganSibuk(b, 'Menyimpan…', async () => {
          if (Object.keys(u).length > 1 || cak !== 'baris') {
            if (Object.keys(u).length === 1) { u.NamaMK = v('um-n'); }
            const r = await api('kurikulum.ubahMK', { ubah: [u], cakupan: cak, paksa }); if (!r.success) return; toast(r.message, r.data && r.data.terkunci ? 'warn' : 'ok');
          }
          if (atUbah) { const r2 = await api('pddiktiMK.simpan', { aturan: [atBaru] }); if (!r2.success) return; toast(r2.message); }
          m.close();
        });
      } } });
  },
  async simpan(btn, paksa) {
    const hapusIds = Object.keys(this.st.hapusMK);
    if (hapusIds.length) {
      const ok = await this.hapusDialog(btn, hapusIds); if (!ok) return false;
      this.st.hapusMK = {};
      if (!Object.keys(this.st.ubahMK).length && !Object.keys(this.st.centang).length) { this.render(); return true; }
    }
    const ubahMK = Object.keys(this.st.ubahMK).map(id => Object.assign({ id }, this.st.ubahMK[id]));
    if (ubahMK.length) { if (!(await this.simpanMK(btn, ubahMK))) return false; this.st.ubahMK = {}; if (!Object.keys(this.st.centang).length) { this.render(); return true; } }
    const perubahan = Object.keys(this.st.centang).map(id => ({ id, centang: this.st.centang[id] }));
    if (!perubahan.length) return true;
    /* (v1.9) pembatalan MK permanen: konfirmasi + jumlah sesi jadwal yang ikut terhapus */
    const batalP = perubahan.filter(p => !p.centang).map(p => DB.get('Kurikulum', 'ID', p.id)).filter(k => k && k.Permanen === 'YA');
    if (batalP.length) {
      const dk = App.periode.disusun.key, ids = new Set(batalP.map(k => k.ID)), rIds = new Set(DB.rows('Realisasi').filter(r => ids.has(r.KurikulumID) && r.TA + ' ' + r.Semester === dk).map(r => r.ID));
      const nJ = DB.rows('Jadwal').filter(j => rIds.has(j.RealisasiID) && j.Posisi === 'GRID').length, nU = DB.rows('Ujian').filter(u => rIds.has(u.RealisasiID)).length;
      if (!(await konfirmasi('Batalkan <b>' + batalP.length + ' MK permanen</b> di ' + esc(Dom.perLabel(dk)) + '?\n\n' + batalP.slice(0, 8).map(k => '• ' + esc(k.KodeMK + ' ' + k.NamaMK) + ' — ' + esc(k.Kelas) + ' ' + esc(k.Angkatan)).join('\n') + (batalP.length > 8 ? '\n• … dan ' + (batalP.length - 8) + ' lainnya' : '') +
        '\n\nIkut dihapus: ' + nJ + ' sesi di jadwal tersimpan' + (nU ? ', ' + nU + ' jadwal ujian' : '') + ', serta pengampu di Realisasi. Setelah itu simpan ulang Generate Jadwal bila perlu.', { title: 'Batalkan MK permanen', danger: true, ok: 'Batalkan MK' }))) return false;
    }
    const kirim = (pk) => api('kurikulum.simpan', { perubahan, base: { Kurikulum: DB.ver.Kurikulum }, paksa: !!pk, batalPermanen: batalP.length ? true : undefined }, { silent: true });
    let r = await denganSibuk(btn, 'Menyimpan…', () => kirim(paksa));
    if (r.code === 'CONFLICT') r = await tanganiKonflik(r, () => kirim(true));
    if (!r.success) { if (r.code !== 'CONFLICT') toast(r.message, 'err'); return false; }
    this.st.centang = {}; toast(r.message); this.render(); return true;
  },
  tambahAngkatan() {
    let rows = null;
    const tahunDepan = Math.max(...Dom.angkatanSemua().map(a => +a.Tahun), new Date().getFullYear() - 1) + 1;
    const m = Modal.buka({ title: 'Tambah Angkatan / Kurikulum Baru', icon: 'plus',
      body: '<div class="stack"><div class="field"><label>Tahun angkatan *</label><input class="input" id="ta-th" inputmode="numeric" maxlength="4" value="' + tahunDepan + '"></div>' +
        '<div class="field"><label>Struktur kurikulum (opsional)</label><div class="row"><button class="btn" data-a="pilih">' + ic('upload') + 'Pilih berkas Excel…</button><button class="link-btn" data-a="tpl">Unduh template</button></div><span class="help" id="ta-info">Kolom: Prodi, Kelas (kosong = semua kelas prodi yang dibuka untuk angkatan itu), Semester, Kode MK, Nama MK, Nama Arab, SKS, Tahfidz.</span></div></div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('check') + 'Tambahkan</button>',
      acts: {
        tpl: () => this.unduhTemplate(),
        pilih: async () => { const f = await pilihBerkas('.xlsx,.xls,.csv'); if (!f) return; try { rows = Excel.peta(await Excel.baca(f), SINONIM_KUR); $('#ta-info', m.el).innerHTML = '<b>' + esc(f.name) + '</b> · ' + rows.length + ' baris siap diimpor.'; } catch (e) { toast(e.message, 'err'); } },
        ok: async (b, e, mm) => {
          const th = $('#ta-th', mm.el).value.trim(); if (!/^\d{4}$/.test(th)) return toast('Tahun angkatan harus 4 angka.', 'err');
          const r = await denganSibuk(b, 'Menyimpan…', () => api('angkatan.tambah', { tahun: th, rows: rows || [] }));
          if (r.success) { mm.close(); toast(r.message); if (r.data && r.data.ditolak && r.data.ditolak.length) this.hasilImport(r.data); }
        }
      } });
  },
  unduhTemplate() {
    Excel.tulis('Template Kurikulum — PENJADWALAN AL WAFA', [{ nama: 'Kurikulum', rows: [['Prodi', 'Kelas', 'Semester', 'Kode MK', 'Nama MK', 'Nama Arab', 'SKS', 'Tahfidz', 'Kode PDDIKTI', 'Nama MK PDDIKTI', 'SKS PDDIKTI'],
      ['Hukum Ekonomi Syariah', '', 1, 'HES101', 'Ushul Fiqih I', 'أصول الفقه', 2, '', '', '', ''], ['Hukum Ekonomi Syariah', "Ma'had Aly Ikhwan", 1, 'MAL101', 'Fiqih Muamalah (Bidayatul Mujtahid)', 'بداية المجتهد', 3, '', '', '', ''], ['Hukum Ekonomi Syariah', '', 1, 'WAF101', 'Tahfidz & Tahsin Al-Qur\'an Juz 1', '', 2, 'YA', '', '', ''],
      ['Ekonomi Syariah', 'Reguler', 1, 'ES105', 'Bahasa Inggris I', '', 2, '', 'ESY1105', 'Bahasa Inggris I', 4], ['Ekonomi Syariah', 'Hybrid', 1, 'ES105', 'Bahasa Inggris I', '', 2, '', '', '', ''],
    ], lebar: [26, 20, 9, 11, 40, 30, 6, 8, 14, 30, 12] }, { nama: 'Petunjuk', rows: [['Petunjuk pengisian'], ['• Kelas kosong = mata kuliah dibuat untuk semua kelas prodi. Isi Kelas bila nama/SKS berbeda antara Reguler, Hybrid, Ma\'had Aly.'],
      ['• Kode PDDIKTI, Nama MK PDDIKTI, SKS PDDIKTI opsional — isi bila yang dilaporkan ke PDDIKTI berbeda dari jadwal kuliah (berlaku per prodi · kode MK, semua kelas & angkatan).'], ['• Kolom Angkatan (opsional) membatasi baris ke angkatan tertentu.']], lebar: [120] }]);
  },
  importExcel(th, kode) {
    pilihBerkas('.xlsx,.xls,.csv').then(async f => {
      if (!f) return;
      let rows; try { rows = Excel.peta(await Excel.baca(f), SINONIM_KUR); } catch (e) { return toast(e.message, 'err'); }
      if (!rows.length) return toast('Tidak ada baris data. Pastikan baris pertama berisi judul kolom.', 'err');
      Modal.buka({ title: 'Import Kurikulum dari Excel', sub: esc(f.name) + ' · ' + rows.length + ' baris · Angkatan ' + th + ' · ' + esc(Dom.prodiNama(kode)), icon: 'sheet', size: 'lg',
        body: '<div class="alert info">' + ic('info') + '<div>Kolom Kelas kosong = mata kuliah dibuat untuk semua kelas prodi ini (' + esc(Dom.kelasProdi(kode).map(k => k.Nama).join(', ')) + '). Data ganda & format salah ditolak.</div></div>' +
          '<div class="tbl-wrap" style="max-height:44vh"><table class="tbl compact"><thead><tr><th>Baris</th><th>Kelas</th><th>Smt</th><th>Kode</th><th>Nama MK</th><th>SKS</th><th>Tahfidz</th></tr></thead><tbody>' +
          rows.map(r => '<tr><td class="num">' + r._baris + '</td><td>' + esc(r.Kelas || 'Semua kelas') + '</td><td>' + esc(r.Semester) + '</td><td class="mono">' + esc(r.KodeMK) + '</td><td>' + esc(r.NamaMK) + (r.NamaArab ? ' <span class="arab muted">' + esc(r.NamaArab) + '</span>' : '') + '</td><td>' + esc(r.SKS) + '</td><td>' + esc(r.Tahfidz) + '</td></tr>').join('') + '</tbody></table></div>' +
          '<label class="chk" style="margin-top:12px"><input type="checkbox" id="ik-perb"> Perbarui nama/SKS mata kuliah yang sudah ada (MK permanen tetap dijaga)</label>',
        foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('upload') + 'Import</button>',
        acts: { ok: async (b, e, m) => {
          const r = await denganSibuk(b, 'Mengimpor…', () => api('kurikulum.import', { angkatan: th, prodi: kode, rows: rows.map(x => Object.assign({ Prodi: x.Prodi || kode }, x)), mode: $('#ik-perb').checked ? 'perbarui' : 'tambah' }));
          if (r.success) { m.close(); this.hasilImport(r.data); }
        } } });
    });
  },
  /** Impor satu berkas kurikulum (per prodi atau beberapa prodi) ke banyak angkatan aktif sekaligus. */
  imporGlobal(prodiAwal, angAwal) {
    pilihBerkas('.xlsx,.xls,.csv').then(async f => {
      if (!f) return;
      let rows; try { rows = Excel.peta(await Excel.baca(f), SINONIM_KUR); } catch (e) { return toast(e.message, 'err'); }
      if (!rows.length) return toast('Tidak ada baris data. Pastikan baris pertama berisi judul kolom.', 'err');
      const aktif = Dom.angkatanAktif(), prodiL = Dom.prodi(), adaAng = rows.some(r => r.Angkatan), d = App.periode.disusun.key;
      const kodeP = (x) => { const n = norm(x); const p = prodiL.find(q => norm(q.Kode) === n || norm(q.Nama) === n); return p ? p.Kode : ''; };
      const dariBerkas = [...new Set(rows.map(r => kodeP(r.Prodi)).filter(Boolean))];
      if (!prodiAwal && dariBerkas.length === 1 && rows.every(r => !r.Prodi || kodeP(r.Prodi))) prodiAwal = dariBerkas[0];
      const st = { prodi: prodiAwal || '', ang: new Set(aktif) };
      const isi = () => {
        const cocokP = rows.filter(r => !st.prodi || !r.Prodi || kodeP(r.Prodi) === st.prodi);
        return '<div class="alert info">' + ic('info') + '<div>Berkas diterapkan ke <b>setiap angkatan yang dicentang</b>. Kolom <b>Kelas</b> kosong = semua kelas prodi yang dibuka untuk tiap angkatan (lihat Prodi &amp; Kelas di kartu angkatan); kolom <b>Angkatan</b> (opsional) membatasi baris ke angkatan tertentu. MK permanen tidak diubah SKS/semesternya.</div></div>' +
          '<div class="fgrid c2"><div class="field"><label>Program studi</label><select class="input" id="ig-p"><option value="">Sesuai kolom Prodi di berkas</option>' + opsi(prodiL.map(p => ({ v: p.Kode, l: p.Nama })), st.prodi) + '</select><span class="help">' + cocokP.length + ' dari ' + rows.length + ' baris akan diproses' + (dariBerkas.length ? ' · prodi di berkas: ' + esc(dariBerkas.join(', ')) : '') + '</span></div>' +
          '<div class="field"><label>Bila mata kuliah sudah ada</label><select class="input" id="ig-m">' + opsi([{ v: 'lewati', l: 'Lewati (tidak diubah)' }, { v: 'perbarui', l: 'Perbarui nama / SKS / semester' }], 'lewati') + '</select></div></div>' +
          '<div class="field" style="margin-top:4px"><label>Angkatan tujuan <span class="faint">(' + st.ang.size + ' dari ' + aktif.length + ' angkatan aktif)</span>' + (angAwal ? ' <button class="link-btn" data-a="hanya">Hanya ' + esc(angAwal) + '</button>' : '') + ' <button class="link-btn" data-a="semuaAng">Semua</button></label><div class="row gap-s">' +
            aktif.map(th => '<button class="chip ' + (st.ang.has(th) ? 'on' : '') + '" data-a="ang" data-v="' + th + '">' + (st.ang.has(th) ? ic('check', 'ic-sm') : '') + 'Angkatan ' + th + ' <small>(Smt ' + Dom.semMhs(th, d) + ')</small></button>').join('') + '</div></div>' +
          '<div class="tbl-wrap" style="max-height:40vh;margin-top:10px"><table class="tbl compact"><thead><tr><th>Baris</th><th>Prodi</th>' + (adaAng ? '<th>Angkatan</th>' : '') + '<th>Kelas</th><th>Smt</th><th>Kode</th><th>Nama MK</th><th>SKS</th><th>Tahfidz</th></tr></thead><tbody>' +
          rows.map(r => { const kp = r.Prodi ? kodeP(r.Prodi) : st.prodi, beda = st.prodi && r.Prodi && kp !== st.prodi; return '<tr' + (beda ? ' style="opacity:.45"' : '') + '><td class="num">' + r._baris + '</td><td>' + (kp ? esc(kp) : '<span class="badge err">' + esc(r.Prodi || 'kosong') + '</span>') + '</td>' + (adaAng ? '<td>' + esc(r.Angkatan || 'Semua') + '</td>' : '') + '<td>' + esc(r.Kelas || 'Semua kelas') + '</td><td>' + esc(r.Semester) + '</td><td class="mono">' + esc(r.KodeMK) + '</td><td>' + esc(r.NamaMK) + (r.NamaArab ? ' <span class="arab muted">' + esc(r.NamaArab) + '</span>' : '') + '</td><td>' + esc(r.SKS) + '</td><td>' + esc(r.Tahfidz) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      };
      const m = Modal.buka({ title: 'Impor Kurikulum ke Angkatan Aktif', sub: esc(f.name) + ' · ' + rows.length + ' baris', icon: 'sheet', size: 'lg', body: '<div id="ig-isi">' + isi() + '</div>',
        foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('upload') + 'Impor ke Angkatan Terpilih</button>',
        acts: {
          ang: (b) => { const th = b.dataset.v; if (st.ang.has(th)) st.ang.delete(th); else st.ang.add(th); $('#ig-isi', m.el).innerHTML = isi(); },
          hanya: () => { st.ang = new Set([angAwal]); $('#ig-isi', m.el).innerHTML = isi(); },
          semuaAng: () => { st.ang = new Set(aktif); $('#ig-isi', m.el).innerHTML = isi(); },
          ok: async (b, e, mm) => {
            const target = aktif.filter(th => st.ang.has(th));
            if (!target.length) return toast('Pilih minimal satu angkatan tujuan.', 'err');
            const semua = target.length === aktif.length, mode = $('#ig-m', mm.el).value;
            const kirim = { prodi: st.prodi || undefined, rows: rows.map(x => Object.assign({}, x)), mode };
            if (semua) kirim.angkatan = '*'; else kirim.angkatanList = target;
            const r = await denganSibuk(b, 'Mengimpor…', () => api('kurikulum.import', kirim));
            if (r.success) { mm.close(); toast(r.message); await this.aturanDariImpor(rows, st.prodi, kodeP); this.hasilImport(r.data); }
          }
        } });
      m.el.addEventListener('change', (e) => { if (e.target.id === 'ig-p') { st.prodi = e.target.value; const mode = $('#ig-m', m.el).value; $('#ig-isi', m.el).innerHTML = isi(); $('#ig-m', m.el).value = mode; } });
    });
  },
  /** Kolom opsional Kode/Nama/SKS PDDIKTI pada berkas impor → aturan MK PDDIKTI (per prodi · kode MK). */
  async aturanDariImpor(rows, prodiPilih, kodeP) {
    const aturan = new Map();
    rows.forEach(r => { if (!r.KodePddikti && !r.NamaPddikti && !r.SKSPddikti) return; const p = r.Prodi ? kodeP(r.Prodi) : prodiPilih, kode = String(r.KodeMK || '').toUpperCase().replace(/\s+/g, ''); if (!p || !kode) return;
      aturan.set(p + '|' + kode, { Prodi: p, KodeKur: kode, KodePddikti: r.KodePddikti || '', NamaMK: r.NamaPddikti || '', SKS: r.SKSPddikti || '' }); });
    if (!aturan.size) return;
    const r = await api('pddiktiMK.simpan', { aturan: [...aturan.values()] }, { silent: true });
    if (r.success) toast(r.message); else toast('Kolom PDDIKTI pada berkas tidak tersimpan: ' + r.message, 'warn');
  },
  async eksporGlobal(btn) {
    const aktif = new Set(Dom.angkatanAktif()), kur = DB.rows('Kurikulum').filter(k => aktif.has(k.Angkatan)), d = App.periode.disusun.key;
    const pil = await new Promise(res => Modal.buka({ title: 'Ekspor Kurikulum Semua Angkatan', icon: 'download', body: '<div class="stack"><label class="radio-card"><input type="radio" name="ek" value="prodi" checked> <span><b>Satu kurikulum per prodi</b><small class="faint" style="display:block">Satu lembar per prodi tanpa kolom Angkatan — siap diimpor ulang ke semua angkatan.</small></span></label>' +
      '<label class="radio-card"><input type="radio" name="ek" value="lengkap"> <span><b>Lengkap per angkatan</b><small class="faint" style="display:block">Semua MK setiap angkatan aktif beserta status centang & permanen.</small></span></label></div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('download') + 'Ekspor</button>', onClose: () => res(null),
      acts: { ok: (b, e, mm) => { const v = ($('input[name="ek"]:checked', mm.el) || {}).value; res(v); mm.close(); } } }));
    if (!pil) return;
    const urut = (a, b) => num(a.Semester) - num(b.Semester) || String(a.Kelas).localeCompare(b.Kelas) || String(a.KodeMK).localeCompare(b.KodeMK);
    const sheets = Dom.prodiSemua().map(p => {
      const mk = kur.filter(k => k.Prodi === p.Kode);
      if (pil === 'prodi') {
        const m = new Map(); mk.slice().sort((a, b) => num(b.Angkatan) - num(a.Angkatan)).forEach(k => { const key = k.Kelas + '|' + String(k.KodeMK).toUpperCase(); if (!m.has(key)) m.set(key, k); });
        const kelasP = Dom.kelasProdi(p.Kode).map(x => x.Nama), list = [...m.values()].sort(urut), rows = [['Prodi', 'Kelas', 'Semester', 'Kode MK', 'Nama MK', 'Nama Arab', 'SKS', 'Tahfidz']];
        /* MK yang sama di semua kelas prodi digabung menjadi satu baris (Kelas kosong) */
        const grup = new Map(); list.forEach(k => { const g = String(k.KodeMK).toUpperCase() + '|' + k.NamaMK + '|' + k.SKS + '|' + k.Semester; if (!grup.has(g)) grup.set(g, []); grup.get(g).push(k); });
        grup.forEach(l => { const semuaK = kelasP.length > 1 && kelasP.every(n => l.some(k => k.Kelas === n)); (semuaK ? [l[0]] : l).forEach(k => rows.push([p.Nama, semuaK ? '' : k.Kelas, +k.Semester, k.KodeMK, k.NamaMK, k.NamaArab, +k.SKS, k.Tahfidz === 'YA' ? 'YA' : ''])); });
        return { nama: p.Kode, rows, lebar: [26, 20, 9, 12, 42, 34, 6, 8] };
      }
      const rows = [['Angkatan', 'Prodi', 'Kelas', 'Semester', 'Kode MK', 'Nama MK', 'Nama Arab', 'SKS', 'Tahfidz', 'Dipilih ' + Dom.perLabel(d), 'Status']];
      mk.slice().sort((a, b) => num(b.Angkatan) - num(a.Angkatan) || urut(a, b)).forEach(k => rows.push([k.Angkatan, p.Nama, k.Kelas, +k.Semester, k.KodeMK, k.NamaMK, k.NamaArab, +k.SKS, k.Tahfidz === 'YA' ? 'YA' : '', this.dipilih(k) ? 'YA' : 'TIDAK', k.Permanen === 'YA' ? 'Permanen' : '']));
      return { nama: p.Kode, rows, lebar: [9, 26, 18, 9, 12, 42, 34, 6, 8, 10, 10] };
    }).filter(x => x.rows.length > 1);
    if (!sheets.length) return toast('Belum ada data kurikulum pada angkatan aktif.', 'warn');
    await denganSibuk(btn, 'Menyusun…', () => Excel.tulis('Kurikulum ' + (pil === 'prodi' ? 'per Prodi' : 'Semua Angkatan Aktif') + ' — ' + Dom.perLabel(d).replace('/', '-'), sheets));
  },
  hasilImport(d) {
    const per = d.perAngkatan && Object.keys(d.perAngkatan).length > 1 ? d.perAngkatan : null;
    Modal.buka({ title: 'Hasil import kurikulum', icon: 'okc', body: '<div class="kpis" style="grid-template-columns:repeat(' + (d.dilewati !== undefined ? 4 : 3) + ',minmax(0,1fr))">' + kpi({ lb: 'Ditambahkan', vl: d.ditambah, ic: 'plus', cls: 'ok' }) + kpi({ lb: 'Diperbarui', vl: d.diperbarui, ic: 'edit' }) + (d.dilewati !== undefined ? kpi({ lb: 'Sudah ada (dilewati)', vl: d.dilewati, ic: 'okc' }) : '') + kpi({ lb: 'Ditolak', vl: d.ditolak.length, ic: 'x', cls: d.ditolak.length ? 'err' : '' }) + '</div>' +
      (per ? '<div class="tbl-wrap" style="margin-bottom:12px"><table class="tbl compact"><thead><tr><th>Angkatan</th><th class="right">Ditambahkan</th><th class="right">Diperbarui</th><th class="right">Dilewati</th></tr></thead><tbody>' + Object.keys(per).sort().reverse().map(th => '<tr><td><b>' + esc(th) + '</b> <span class="faint">· Smt ' + Dom.semMhs(th, App.periode.disusun.key) + '</span></td><td class="right">' + per[th].ditambah + '</td><td class="right">' + per[th].diperbarui + '</td><td class="right">' + per[th].dilewati + '</td></tr>').join('') + '</tbody></table></div>' : '') +
      (d.ditolak.length ? '<div class="tbl-wrap" style="max-height:40vh"><table class="tbl compact"><thead><tr><th>Baris</th><th>Alasan ditolak</th></tr></thead><tbody>' + d.ditolak.map(x => '<tr><td class="num">' + x.baris + '</td><td>' + esc(x.alasan) + '</td></tr>').join('') + '</tbody></table></div>' : ''),
      foot: '<button class="btn btn-primary" data-close>Selesai</button>' });
  }
});

/* =====================================================================
   KALENDER AKADEMIK (editor sekaligus pratinjau)
   ===================================================================== */
const WARNA_KAL = ['#2563EB', '#7C3AED', '#059669', '#BAE6FD', '#F59E0B', '#B45309', '#FACC15', '#DC2626', '#1E3A8A', '#DB2777', '#0D9488', '#64748B'];
defPage('kalender', {
  deps: ['Kalender', 'KalenderTeks', 'Pengaturan', 'Prodi', 'Aset'], refreshTabel: ['Kalender', 'KalenderTeks'],
  st: { per: '', keg: null, teks: null, kotor: false, tataBuka: false },
  isDirty() { return this.st.kotor; },
  dirtyInfo() { return { judul: 'Perubahan kalender ' + Dom.perLabel(this.st.per) + ' belum disimpan', sub: 'Kegiatan & teks kotak informasi.' }; },
  buang() { this.st.keg = null; this.st.teks = null; this.st.kotor = false; this.render(); },
  muat() {
    const s = this.st, p = Dom.perObj(s.per);
    if (!s.keg) s.keg = DB.rows('Kalender').filter(k => k.TA === p.ta && k.Semester === p.smt).sort(by(k => num(k.Urutan))).map(k => Object.assign({}, k));
    if (!s.teks) { const t = DB.rows('KalenderTeks').find(k => k.TA === p.ta && k.Semester === p.smt); let data = {}; try { data = t ? JSON.parse(t.Data || '{}') : {}; } catch (e) {} s.teks = Object.assign(Doc.teksKalenderBawaan(s.per), data); if (t && t.LabelSemester) s.teks.label = t.LabelSemester; }
  },
  pilihanPeriode() {
    const set = new Set([App.periode.berjalan.key, App.periode.disusun.key]);
    DB.rows('Kalender').forEach(k => set.add(k.TA + ' ' + k.Semester));
    const y = parseInt(App.periode.berjalan.ta, 10); [y - 1, y, y + 1].forEach(t => ['Ganjil', 'Genap'].forEach(s => set.add(t + '/' + (t + 1) + ' ' + s)));
    return [...set].sort();
  },
  render() {
    const s = this.st; if (!s.per) s.per = App.periode.disusun.key;
    this.muat();
    const p = Dom.perObj(s.per), tt = Doc.tataKal(s.teks);
    this.el.innerHTML = kepala({ crumb: ['Data', 'Kalender Akademik', 'T.A. ' + p.ta], judul: 'Kalender Akademik', badge: ' <span class="badge info sq">' + esc(Dom.perLabel(s.per)) + '</span> <span class="badge orange sq">' + ic('edit', 'ic-sm') + 'Mode Editor &amp; Pratinjau Cetak</span>',
        desc: 'Klik teks pada lembar untuk mengubahnya langsung. Klik batang atau nama kegiatan untuk mengubah kegiatan' + (tt.tema === 'warna' ? '; seret batang untuk menggeser tanggal, tarik ujung batang untuk mengubah tanggal mulai/selesai' : '') + '. Tampilan ini sama dengan hasil cetak.',
        aksi: '<button class="btn" data-a="salin">' + ic('copy') + 'Salin dari Semester Sebelumnya</button>' + btnRefresh(false) + '<button class="btn' + (s.tataBuka ? ' btn-primary' : '') + '" data-a="tata">' + ic('layers') + 'Tata Letak</button><button class="btn btn-soft" data-a="tambah">' + ic('plus') + 'Tambah Kegiatan</button><button class="btn btn-primary" data-a="simpan" ' + (s.kotor ? '' : 'disabled') + '>' + ic('save') + 'Simpan</button><button class="btn btn-accent" data-a="cetak">' + ic('printer') + 'Cetak (A4 Landscape)</button>' }) +
      '<div class="card card-b" style="margin-bottom:14px"><div class="kal-tools"><div class="field" style="min-width:240px"><label>Periode</label><select class="input" data-ch="per">' + opsi(this.pilihanPeriode().map(k => ({ v: k, l: Dom.perLabel(k) + (k === App.periode.berjalan.key ? ' (Berjalan)' : k === App.periode.disusun.key && App.periode.persiapan ? ' (Disusun)' : '') })), s.per) + '</select></div>' +
      '<div class="field" style="min-width:240px"><label>Label semester</label><input class="input" data-in="label" value="' + attr(s.teks.label) + '"></div>' +
      '<div class="field"><label>Rentang</label><div class="badge sq" style="height:38px">' + Doc.bulanKalender(s.per).length + ' bulan · ' + s.keg.length + ' kegiatan</div></div><span class="sp"></span>' +
      '<div class="field"><label>Kegiatan</label><div class="row gap-s" style="max-width:640px">' + s.keg.map((k, i) => '<button class="chip" data-a="ubah" data-i="' + i + '"><span class="dotc" style="background:' + attr(k.Warna) + '"></span>' + esc(k.Nama) + (tt.tema === 'warna' && Doc.gayaKeg(k, s.teks).mode === 'latar' ? ' <small class="faint">· latar</small>' : '') + '</button>').join('') + (s.keg.length ? '' : '<span class="faint">Belum ada kegiatan — tekan Tambah Kegiatan</span>') + '</div></div></div></div>' +
      (s.tataBuka ? '<div class="card card-b kal-tata" id="kal-tata" style="margin-bottom:14px">' + this.panelTata(tt) + '</div>' : '') +
      '<div class="kal-stage kal-edit" id="kal-stage"><div class="pv-pages" id="kal-pages"></div></div>';
    const pages = $('#kal-pages', this.el);
    pages.addEventListener('pointerdown', (e) => this.seret(e));
    pages.addEventListener('pointermove', (e) => { const b = e.target.closest('.k2bar'); if (!b) return; const r = b.getBoundingClientRect(), x = e.clientX; b.style.cursor = (x - r.left < 8 && !b.classList.contains('dari')) || (r.right - x < 8 && !b.classList.contains('lanjut')) ? 'ew-resize' : 'grab'; });
    this.lembar();
    App.savebar(this);
  },
  /** Gambar ulang lembar saja (tanpa membangun ulang halaman) — dipakai panel Tata Letak & seret. */
  lembar() {
    const s = this.st, stage = $('#kal-stage', this.el), pages = $('#kal-pages', this.el); if (!pages) return;
    const doc = Doc.kalender(s.per, s.keg, s.teks, { edit: true, kode: 'KAL-PRATINJAU' });
    pages.innerHTML = doc.halaman[0];
    const pg = $('.a4', pages);
    Cetak.isiQr(pages);
    pages.style.zoom = 1;
    requestAnimationFrame(() => { Cetak.fit(pg); const z = Math.min(1, (stage.clientWidth - 40) / pg.offsetWidth); pages.style.zoom = z; });
    $$('[contenteditable]', pages).forEach(el => el.addEventListener('input', () => this.catatTeks(el)));
    if (pg.classList.contains('kl2')) { $$('[data-ki]', pages).forEach(el => { el.style.pointerEvents = 'auto'; el.style.cursor = el.matches('.k2bar,.k2lt') ? 'grab' : 'pointer'; }); return; }
    $$('.bar', pages).forEach(el => { el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer'; el.addEventListener('click', () => { const i = s.keg.findIndex(k => k.Nama === el.title); if (i >= 0) this.formKeg(i); }); });
    $$('.rk b', pages).forEach(el => { el.style.cursor = 'pointer'; el.addEventListener('click', () => { const i = s.keg.findIndex(k => k.Nama === el.textContent); if (i >= 0) this.formKeg(i); }); });
  },
  /** Panel Tata Letak: tema, porsi, ukuran huruf, urutan/tampil panel, gaya & lajur tiap kegiatan. */
  panelTata(tt) {
    const s = this.st, rng = (k, lo, hi, v, sat) => '<input type="range" min="' + lo + '" max="' + hi + '" step="1" value="' + v + '" data-in="tataR" data-k="' + k + '"><b class="mono" id="kt-' + k + '">' + v + sat + '</b>';
    const panel = tt.panel.map((q, i) => '<div class="kt-pn' + (q.on ? '' : ' off') + '"><span class="kt-no">' + (i + 1) + '</span><b>' + esc(Doc.KAL_PANEL[q.id]) + '</b><span class="sp"></span>' +
      '<label class="chk" title="Letakkan di bawah panel sebelumnya (satu kolom)"><input type="checkbox" data-ch="tataTumpuk" data-v="' + q.id + '" ' + (q.tumpuk ? 'checked' : '') + (i === 0 ? ' disabled' : '') + '> tumpuk</label>' +
      '<label class="chk"><span class="switch"><input type="checkbox" data-ch="tataOn" data-v="' + q.id + '" ' + (q.on ? 'checked' : '') + '><i></i></span></label>' +
      '<button class="icon-btn" data-a="tataGeser" data-v="' + q.id + '" data-d="-1" title="Naik / ke kiri" ' + (i === 0 ? 'disabled' : '') + '>' + ic('up', 'ic-sm') + '</button><button class="icon-btn" data-a="tataGeser" data-v="' + q.id + '" data-d="1" title="Turun / ke kanan" ' + (i === tt.panel.length - 1 ? 'disabled' : '') + '>' + ic('down', 'ic-sm') + '</button></div>').join('');
    const keg = s.keg.map((k, i) => { const g = Doc.gayaKeg(k, s.teks), sg = (s.teks.gaya || {})[k.Nama] || {};
      return '<div class="kt-kg"><span class="dotc" style="background:' + attr(k.Warna) + '"></span><b class="ell" title="' + attr(k.Nama) + '">' + esc(k.Nama) + '</b><span class="sp"></span>' +
        '<select class="input sm" data-ch="tataMode" data-i="' + i + '">' + opsi([{ v: '', l: 'Otomatis (' + (g.hari >= 28 ? 'latar' : 'batang') + ')' }, { v: 'batang', l: 'Batang — menimpa' }, { v: 'latar', l: 'Latar samar' }], sg.mode || '') + '</select>' +
        '<select class="input sm" data-ch="tataLajur" data-i="' + i + '" ' + (g.mode === 'latar' ? 'disabled title="Latar samar tidak memakai lajur"' : '') + '>' + opsi([{ v: '0', l: 'Lajur otomatis' }, { v: '1', l: 'Lajur 1' }, { v: '2', l: 'Lajur 2' }, { v: '3', l: 'Lajur 3' }, { v: '4', l: 'Lajur 4' }], String(sg.lajur || 0)) + '</select></div>'; }).join('');
    return '<div class="row" style="margin-bottom:10px"><h3 style="font-size:15.5px">' + ic('layers') + ' Tata Letak Kalender</h3><span class="muted" style="font-size:12.5px">Tersimpan bersama kalender periode ini (tekan Simpan).</span><span class="sp"></span><button class="btn btn-sm btn-ghost" data-a="tataReset">' + ic('refresh', 'ic-sm') + 'Kembalikan bawaan</button></div>' +
      '<div class="kt-grid"><div class="kt-sec"><div class="lbl">Tampilan</div><div class="seg">' + [['warna', 'Berwarna (baru)'], ['klasik', 'Klasik']].map(x => '<button data-a="tataTema" data-v="' + x[0] + '" class="' + (tt.tema === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>' +
        (tt.tema === 'warna' ? '<div class="kt-rg"><label>Porsi tinggi kalender</label>' + rng('porsi', 30, 78, tt.porsi, '%') + '</div><div class="kt-rg"><label>Huruf kalender</label>' + rng('fsKal', 70, 170, tt.fsKal, '%') + '</div><div class="kt-rg"><label>Huruf panel bawah</label>' + rng('fsPanel', 70, 160, tt.fsPanel, '%') + '</div>' +
          '<label class="chk"><input type="checkbox" data-ch="tataCek" data-v="minggu" ' + (tt.minggu ? 'checked' : '') + '> Warnai hari Minggu</label><label class="chk"><input type="checkbox" data-ch="tataCek" data-v="legenda" ' + (tt.legenda ? 'checked' : '') + '> Tampilkan baris keterangan warna</label><label class="chk"><input type="checkbox" data-ch="tataProdi" ' + (s.teks.pentingProdi !== false ? 'checked' : '') + '> Daftar prodi di Informasi Penting</label>' +
          '<div class="kt-rg" style="display:block"><label>Info Semester</label><div id="kt-infosem">' + this.infoSemStatus() + '</div></div>' : '<p class="muted" style="font-size:13px;margin-top:8px">Tampilan klasik memakai susunan lama (tanpa pengaturan porsi, panel, dan lajur).</p>') +
        '<label class="chk"><input type="checkbox" data-ch="tataCek" data-v="qr" ' + (tt.qr ? 'checked' : '') + '> QR verifikasi di kaki lembar</label></div>' +
        (tt.tema === 'warna' ? '<div class="kt-sec"><div class="lbl">Panel bawah — urutan (kiri → kanan) &amp; tampil</div>' + panel + '<div class="help">"Tumpuk" menaruh panel di bawah panel sebelumnya dalam satu kolom.</div></div>' +
          '<div class="kt-sec"><div class="lbl">Lajur kegiatan di kalender</div>' + (keg || '<span class="faint">Belum ada kegiatan.</span>') + '<div class="help"><b>Latar samar</b> (mis. perkuliahan) diwarnai tipis di belakang tanpa memakan baris, sehingga UTS/UAS menimpa di atasnya tanpa bergeser. Seret batang di lembar untuk menggeser tanggal.</div></div>' : '') + '</div>';
  },
  ubahTata(fn) { const s = this.st, tt = Doc.tataKal(s.teks); fn(tt); s.teks.tata = tt; this.tandai(); },
  /** (v1.13) Status panel Info Semester: ringkasan otomatis atau isian manual (+ tombol kembalikan). */
  infoSemStatus() {
    return Array.isArray(this.st.teks.infoSem)
      ? '<span class="badge orange sq">Diedit manual</span> <button class="btn btn-sm btn-ghost" data-a="infoOto">' + ic('refresh', 'ic-sm') + 'Kembalikan ringkasan otomatis</button>'
      : '<span class="badge ok sq">Ringkasan otomatis</span> <span class="muted" style="font-size:12px">masa perkuliahan, pekan efektif, UTS/UAS, libur — klik teks di lembar untuk mengubah.</span>';
  },
  ubahGaya(i, f, v) {
    const s = this.st, k = s.keg[i]; if (!k) return;
    const g = Object.assign({}, ((s.teks.gaya || {})[k.Nama]) || {}); if (v === '' || v === '0' || v === 0) delete g[f]; else g[f] = f === 'lajur' ? num(v, 0) : v;
    s.teks.gaya = Object.assign({}, s.teks.gaya || {}); if (Object.keys(g).length) s.teks.gaya[k.Nama] = g; else delete s.teks.gaya[k.Nama];
    this.tandai();
  },
  segarTata() { const el = $('#kal-tata', this.el); if (el) el.innerHTML = this.panelTata(Doc.tataKal(this.st.teks)); this.lembar(); },
  /** Tanggal (ISO) di bawah penunjuk pada lembar kalender berwarna. */
  tglDi(x, y) {
    const el = document.elementFromPoint(x, y), rw = el && el.closest('.k2rw'); if (!rw || !this.el.contains(rw)) return null;
    const r = $('.dd', rw).getBoundingClientRect(), n = +rw.dataset.n;
    const d = Math.max(1, Math.min(n, Math.floor((x - r.left) / (r.width / 31)) + 1));
    return isoTgl(new Date(+rw.dataset.y, +rw.dataset.m, d));
  },
  /** Seret batang/latar: geser tanggal; tarik ujung: ubah mulai/selesai; klik tanpa geser: buka formulir. */
  seret(e) {
    const el = e.target.closest('[data-ki]'); if (!el || e.button > 0 || e.target.closest('[contenteditable]')) return;
    const s = this.st, i = +el.dataset.ki, k = s.keg[i]; if (!k) return;
    const bisa = el.matches('.k2bar,.k2lt'), r = el.getBoundingClientRect();
    const mode = !bisa ? '' : el.matches('.k2bar') && e.clientX - r.left < 8 && !el.classList.contains('dari') ? 'awal' : el.matches('.k2bar') && r.right - e.clientX < 8 && !el.classList.contains('lanjut') ? 'akhir' : 'geser';
    const t0 = bisa ? this.tglDi(e.clientX, e.clientY) : null, x0 = e.clientX, y0 = e.clientY;
    let gerak = false, baru = null, tip = null;
    const tambahH = (iso, n) => { const d = tgl(iso); d.setDate(d.getDate() + n); return isoTgl(d); }, selisih = (a, b) => Math.round((tgl(b) - tgl(a)) / 864e5);
    const pindah = (ev) => {
      if (!gerak && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      if (!bisa || !t0) return;
      gerak = true; ev.preventDefault();
      const t1 = this.tglDi(ev.clientX, ev.clientY); if (!t1) return;
      const m0 = k.Mulai, s0 = k.Selesai || k.Mulai, dlt = selisih(t0, t1);
      baru = mode === 'awal' ? { Mulai: t1 > s0 ? s0 : t1, Selesai: s0 } : mode === 'akhir' ? { Mulai: m0, Selesai: t1 < m0 ? m0 : t1 } : { Mulai: tambahH(m0, dlt), Selesai: tambahH(s0, dlt) };
      if (!tip) { tip = document.createElement('div'); tip.className = 'kal-tip'; document.body.appendChild(tip); el.classList.add('kal-seret'); }
      tip.textContent = k.Nama + ': ' + Doc.rentangKal(baru);
      tip.style.left = (ev.clientX + 14) + 'px'; tip.style.top = (ev.clientY + 12) + 'px';
    };
    const lepas = () => {
      document.removeEventListener('pointermove', pindah); document.removeEventListener('pointerup', lepas); document.removeEventListener('pointercancel', lepas);
      if (tip) tip.remove(); el.classList.remove('kal-seret');
      if (!gerak) { this.formKeg(i); return; }
      if (baru && (baru.Mulai !== k.Mulai || baru.Selesai !== (k.Selesai || k.Mulai))) { k.Mulai = baru.Mulai; k.Selesai = baru.Selesai; s.keg.sort(by('Mulai')); this.tandai(); this.render(); toast(k.Nama + ': ' + Doc.rentangKal(k) + '. Tekan Simpan.', 'info'); }
    };
    document.addEventListener('pointermove', pindah, { passive: false }); document.addEventListener('pointerup', lepas); document.addEventListener('pointercancel', lepas);
  },
  catatTeks(el) {
    const t = this.st.teks, k = el.dataset.k, v = el.innerText.replace(/\n+$/, '').trim();
    const parts = k.split('.');
    if (parts[0] === 'info') { t.info = t.info || []; t.info[+parts[1]] = t.info[+parts[1]] || {}; t.info[+parts[1]][parts[2]] = /^Teks (tautan|tombol) \(opsional\)$/.test(v) ? '' : v; }
    else if (parts[0] === 'catatan') { t.catatan = (t.catatan || []).slice(); if (v && v !== '+ Tambah poin…') t.catatan[+parts[1]] = v; else t.catatan.splice(+parts[1], 1); }
    else if (parts[0] === 'penting') { t.penting = (t.penting || []).slice(); if (v && v !== '+ Tambah poin…') t.penting[+parts[1]] = v; else t.penting.splice(+parts[1], 1); }
    else if (parts[0] === 'infoSem') {
      /* (v1.13) Info Semester: edit pertama menyalin ringkasan otomatis menjadi isian manual */
      const l = Array.isArray(t.infoSem) ? t.infoSem.map(x => Object.assign({}, x)) : Doc.infoSemOtomatis(this.st.per, this.st.keg), i = +parts[1], f = parts[2] === 'v' ? 'v' : 'l';
      if (!l[i]) l[i] = { l: '', v: '', w: '', ik: '' };
      l[i][f] = v === '+ Tambah poin…' ? '' : v;
      t.infoSem = l;   /* baris kosong dibiarkan (indeks tetap) — tidak dicetak */
      const st = $('#kt-infosem', this.el); if (st) st.innerHTML = this.infoSemStatus();
    }
    else t[k] = v;
    if (k === 'label') { const inp = $('[data-in="label"]', this.el); if (inp) inp.value = v; }
    this.tandai();
  },
  tandai() { if (!this.st.kotor) { this.st.kotor = true; const b = $('[data-a="simpan"]', this.el); if (b) b.disabled = false; } App.savebar(this); },
  acts: {
    tambah() { this.formKeg(-1); }, ubah(b) { this.formKeg(+b.dataset.i); }, simpan(b) { this.simpan(b); },
    tata() { this.st.tataBuka = !this.st.tataBuka; this.render(); },
    tataTema(b) { this.ubahTata(tt => { tt.tema = b.dataset.v; }); this.render(); },
    tataGeser(b) { this.ubahTata(tt => { const i = tt.panel.findIndex(q => q.id === b.dataset.v), j = i + num(b.dataset.d, 0); if (i < 0 || j < 0 || j >= tt.panel.length) return; const [q] = tt.panel.splice(i, 1); tt.panel.splice(j, 0, q); if (j === 0) q.tumpuk = false; }); this.segarTata(); },
    infoOto() { delete this.st.teks.infoSem; this.tandai(); const st = $('#kt-infosem', this.el); if (st) st.innerHTML = this.infoSemStatus(); this.lembar(); },
    async tataReset() { if (!(await konfirmasi('Kembalikan tata letak kalender (tema, porsi, huruf, panel, lajur) ke bawaan?', { ok: 'Kembalikan' }))) return; delete this.st.teks.tata; delete this.st.teks.gaya; this.tandai(); this.render(); },
    async salin() {
      const s = this.st, p = Dom.perObj(s.per), y = parseInt(p.ta, 10), kandidat = [(y - 1) + '/' + y + ' ' + p.smt, p.smt === 'Genap' ? p.ta + ' Ganjil' : (y - 1) + '/' + y + ' Genap'];
      const src = kandidat.find(k => DB.rows('Kalender').some(x => x.TA + ' ' + x.Semester === k) || DB.rows('KalenderTeks').some(x => x.TA + ' ' + x.Semester === k));
      if (!src) return toast('Belum ada kalender semester sebelumnya untuk disalin.', 'warn');
      if (!(await konfirmasi('Salin kegiatan &amp; teks dari <b>' + esc(Dom.perLabel(src)) + '</b> ke ' + esc(Dom.perLabel(s.per)) + '?' + (src.split(' ')[1] === p.smt ? '\nTanggal kegiatan digeser +1 tahun.' : '\nTanggal kegiatan perlu disesuaikan.'), { ok: 'Salin' }))) return;
      const ps = Dom.perObj(src), geser = ps.smt === p.smt ? 1 : 0, gs = (d) => { if (!d || !geser) return d; const t = tgl(d); t.setFullYear(t.getFullYear() + geser); return isoTgl(t); };
      s.keg = DB.rows('Kalender').filter(k => k.TA === ps.ta && k.Semester === ps.smt).sort(by(k => num(k.Urutan))).map(k => Object.assign({}, k, { ID: '', TA: p.ta, Semester: p.smt, Mulai: gs(k.Mulai), Selesai: gs(k.Selesai) }));
      const t = DB.rows('KalenderTeks').find(k => k.TA === ps.ta && k.Semester === ps.smt);
      if (t) { try { s.teks = Object.assign(Doc.teksKalenderBawaan(s.per), JSON.parse(t.Data || '{}')); } catch (e) {} if (t.LabelSemester && ps.smt === p.smt) s.teks.label = t.LabelSemester; }
      s.kotor = true; this.render(); toast('Disalin. Periksa tanggal lalu tekan Simpan.', 'info');
    },
    cetak() {
      const s = this.st; this.muat();
      if (s.kotor) toast('Catatan: perubahan belum disimpan, tetapi dicetak sesuai tampilan saat ini.', 'info');
      Cetak.buka({ judul: 'Pratinjau — Kalender Akademik', sub: Dom.perLabel(s.per) + ' · A4 Landscape', periode: s.per, folder: 'Kalender Akademik', prefix: 'KAL', jenis: 'KALENDER', bisaOrientasi: false,
        namaFile: 'Kalender Akademik ' + Dom.perLabel(s.per).replace('/', '-'), buat: (ctx) => [Doc.kalender(s.per, s.keg, s.teks, { kode: ctx.kode })],
        dok: { jenis: 'KALENDER', judul: 'Kalender Akademik ' + Dom.perLabel(s.per), ringkasan: { semester: Dom.perObj(s.per).smt, jumlah: s.keg.length + ' kegiatan' } } });
    }
  },
  ch: {
    tataOn(t) { this.ubahTata(tt => { const q = tt.panel.find(x => x.id === t.dataset.v); if (q) q.on = t.checked; }); this.segarTata(); },
    tataTumpuk(t) { this.ubahTata(tt => { const q = tt.panel.find(x => x.id === t.dataset.v); if (q) q.tumpuk = t.checked; }); this.segarTata(); },
    tataCek(t) { this.ubahTata(tt => { tt[t.dataset.v] = t.checked; }); this.lembar(); },
    tataProdi(t) { this.st.teks.pentingProdi = t.checked; this.tandai(); this.lembar(); },
    tataMode(t) { this.ubahGaya(+t.dataset.i, 'mode', t.value); this.segarTata(); },
    tataLajur(t) { this.ubahGaya(+t.dataset.i, 'lajur', t.value); this.lembar(); },
    async per(t) {
    if (this.st.kotor && !(await konfirmasi('Perubahan kalender ' + esc(Dom.perLabel(this.st.per)) + ' belum disimpan. Buang dan pindah periode?', { danger: true, ok: 'Buang & pindah' }))) { t.value = this.st.per; return; }
    Object.assign(this.st, { per: t.value, keg: null, teks: null, kotor: false }); this.render();
  } },
  inp: {
    tataR(t) { const k = t.dataset.k, v = num(t.value, 0); const b = $('#kt-' + k, this.el); if (b) b.textContent = v + '%'; this.ubahTata(tt => { tt[k] = v; }); clearTimeout(this._tl); this._tl = setTimeout(() => this.lembar(), 120); },
    label: debounce(function (t) { this.st.teks.label = t.value; this.tandai(); const el = $('[data-k="label"]', this.el); if (el && document.activeElement !== el) el.textContent = t.value; }, 200) },
  formKeg(i) {
    const s = this.st, k = i >= 0 ? s.keg[i] : { Nama: '', Mulai: '', Selesai: '', Warna: WARNA_KAL[s.keg.length % WARNA_KAL.length], Ikon: 'cal', SubKegiatan: '', Tampil: 'YA' };
    const b = Doc.bulanKalender(s.per)[0], awal = isoTgl(new Date(b[0], b[1], 1));
    let warna = k.Warna, ikon = k.Ikon || 'cal';
    const gy = Object.assign({}, ((s.teks && s.teks.gaya) || {})[k.Nama] || {}), namaLama = k.Nama;
    const m = Modal.buka({ title: i >= 0 ? 'Ubah Kegiatan' : 'Tambah Kegiatan', icon: 'cal', size: 'lg',
      body: '<div class="stack"><div class="field"><label>Nama kegiatan *</label><input class="input" id="kg-n" value="' + attr(k.Nama) + '" placeholder="mis. Pekan Ujian Tengah Semester (UTS)"></div>' +
        '<div class="fgrid c2"><div class="field"><label>Tanggal mulai *</label><input class="input" type="date" id="kg-m" value="' + attr(k.Mulai || awal) + '"></div><div class="field"><label>Tanggal selesai</label><input class="input" type="date" id="kg-s" value="' + attr(k.Selesai || k.Mulai || awal) + '"></div></div>' +
        '<div class="field"><label>Warna batang</label><div class="row gap-s" id="kg-w">' + WARNA_KAL.map(w => '<button class="swatch ' + (w === warna ? 'on' : '') + '" data-a="w" data-v="' + w + '" style="background:' + w + '"></button>').join('') + '<input type="color" id="kg-wc" value="' + attr(warna) + '" style="width:38px;height:30px;border:0;background:none"></div></div>' +
        '<div class="field"><label>Ikon</label><div class="iconpick" id="kg-i">' + Doc.KAL_IKON.map(n => '<button data-a="i" data-v="' + n + '" class="' + (n === ikon ? 'on' : '') + '">' + ic(n) + '</button>').join('') + '</div></div>' +
        '<div class="field"><label>Sub-kegiatan (satu baris satu sub-kegiatan)</label><textarea class="input" id="kg-sub" rows="3" placeholder="Ujian Tahfidz&#10;Ujian Mata Kuliah">' + esc(k.SubKegiatan || '') + '</textarea></div>' +
        '<label class="chk"><span class="switch"><input type="checkbox" id="kg-t" ' + (k.Tampil !== 'TIDAK' ? 'checked' : '') + '><i></i></span> Tampilkan di Rangkaian Kegiatan</label>' +
        '<div class="fgrid c2"><div class="field"><label>Tampilan di kalender</label><select class="input" id="kg-g">' + opsi([{ v: '', l: 'Otomatis (≥ 28 hari = latar samar)' }, { v: 'batang', l: 'Batang — menimpa di atas latar' }, { v: 'latar', l: 'Latar samar — di belakang, tanpa lajur' }], gy.mode || '') + '</select></div>' +
        '<div class="field"><label>Lajur (baris di dalam bulan)</label><select class="input" id="kg-l">' + opsi([{ v: '0', l: 'Otomatis' }, { v: '1', l: 'Lajur 1 (atas)' }, { v: '2', l: 'Lajur 2' }, { v: '3', l: 'Lajur 3' }, { v: '4', l: 'Lajur 4' }], String(gy.lajur || 0)) + '</select></div></div></div>',
      foot: (i >= 0 ? '<button class="btn btn-danger" data-a="hapus" style="margin-right:auto">' + ic('trash') + 'Hapus</button>' : '') + '<button class="btn" data-close>Batal</button><button class="btn btn-primary" data-a="ok">' + ic('check') + 'Terapkan</button>',
      acts: {
        w: (bt) => { warna = bt.dataset.v; $$('#kg-w .swatch', m.el).forEach(x => x.classList.toggle('on', x === bt)); $('#kg-wc', m.el).value = warna; },
        i: (bt) => { ikon = bt.dataset.v; $$('#kg-i button', m.el).forEach(x => x.classList.toggle('on', x === bt)); },
        hapus: async (bt, e, mm) => { if (!(await konfirmasi('Hapus kegiatan <b>' + esc(k.Nama) + '</b>?', { danger: true, ok: 'Hapus' }))) return; s.keg.splice(i, 1); if (s.teks.gaya && s.teks.gaya[k.Nama] && !s.keg.some(x => x.Nama === k.Nama)) { s.teks.gaya = Object.assign({}, s.teks.gaya); delete s.teks.gaya[k.Nama]; } mm.close(); this.tandai(); this.render(); },
        ok: (bt, e, mm) => {
          const v = { Nama: $('#kg-n', mm.el).value.trim(), Mulai: $('#kg-m', mm.el).value, Selesai: $('#kg-s', mm.el).value || $('#kg-m', mm.el).value, Warna: $('#kg-wc', mm.el).value || warna, Ikon: ikon, SubKegiatan: $('#kg-sub', mm.el).value.trim(), Tampil: $('#kg-t', mm.el).checked ? 'YA' : 'TIDAK' };
          if (!v.Nama) return toast('Nama kegiatan wajib diisi.', 'err');
          if (!v.Mulai) return toast('Tanggal mulai wajib diisi.', 'err');
          if (v.Selesai < v.Mulai) return toast('Tanggal selesai lebih awal dari tanggal mulai.', 'err');
          if (i >= 0) Object.assign(s.keg[i], v); else s.keg.push(v);
          /* (v1.6) gaya tampilan & lajur disimpan per nama kegiatan di teks kalender */
          const g2 = {}, gm = $('#kg-g', mm.el).value, gl = num($('#kg-l', mm.el).value, 0); if (gm) g2.mode = gm; if (gl) g2.lajur = gl;
          s.teks.gaya = Object.assign({}, s.teks.gaya || {}); if (i >= 0 && namaLama !== v.Nama) delete s.teks.gaya[namaLama];
          if (Object.keys(g2).length) s.teks.gaya[v.Nama] = g2; else delete s.teks.gaya[v.Nama];
          s.keg.sort(by('Mulai')); mm.close(); this.tandai(); this.render();
        }
      } });
    $('#kg-wc', m.el).addEventListener('input', e => { warna = e.target.value; $$('#kg-w .swatch', m.el).forEach(x => x.classList.remove('on')); });
  },
  async simpan(btn) {
    const s = this.st, p = Dom.perObj(s.per);
    const teks = Object.assign({}, s.teks); delete teks.label;
    const r = await denganSibuk(btn, 'Menyimpan…', () => api('kalender.simpan', { ta: p.ta, smt: p.smt, kegiatan: s.keg, teks: { LabelSemester: s.teks.label, Data: teks } }));
    if (!r.success) return false;
    s.kotor = false; s.keg = null; s.teks = null; toast(r.message); this.render(); return true;
  }
});

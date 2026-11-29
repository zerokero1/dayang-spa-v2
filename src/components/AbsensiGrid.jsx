import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ATTENDANCE_TYPES, OUTLETS, SHIFT_LABEL } from '../lib/constants';
import {
  deleteAttendance, getAttendanceRange, deleteOvertime, recordAttendance, saveOvertime
} from '../lib/attendanceService';
import { clockToMinutes, minutesToClock, minutesToDuration, shiftStartMinutes } from '../lib/shiftService';
import { notifyError, notifySuccess } from '../lib/notifications';
import {
  DOW, QUICK, cellClass, cellText, todayWib, DEFAULT_RECAP,
  buildGridRows, buildRecMap, computeRecap, computeRecapTotals, presentCount
} from '../lib/attendanceGrid';

function invalidateLoadRequest(requestIdRef) {
  requestIdRef.current++;
}

/**
 * Grid absensi dipakai dua halaman: Absensi (tab Bulanan) dan Laporan
 * Absensi. Semula grid ini hanya hidup di dalam AbsensiBulanan.jsx, jadi
 * laporan hanya bisa menampilkan daftar kartu — pola per tanggal tidak
 * terlihat. Semua logika sel, editor, dan rekap sekarang tinggal di sini.
 *
 * Bentuknya meniru spreadsheet "ABSENSI PER OUTLET":
 *   baris = orang, kolom = tanggal, sel = status singkat + jam datang.
 *
 * Halaman laporan memakai prop tambahan (recapColumns, showTotals, hint)
 * supaya tampilannya lebih lengkap tanpa mengubah perilaku input absensi.
 */

export default function AbsensiGrid({
  active,
  employees,
  outletFilter,
  onOutletChange,
  user,
  days,
  first,
  last,
  controls,
  actions,
  hint,
  showBulk = false,
  showTotals = false,
  recapColumns = DEFAULT_RECAP,
  recapContext = null,
  onRecordsLoaded
}) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [cellEdit, setCellEdit] = useState(null);   // { employeeId, date }
  const [cellDraft, setCellDraft] = useState({});
  const [savingCell, setSavingCell] = useState(false);
  const [bulkDate, setBulkDate] = useState(todayWib);
  const loadRequestId = useRef(0);

  // Callback parent selalu berubah tiap render. Simpan di ref supaya `load`
  // tidak ikut berubah dan memicu muat ulang tanpa henti.
  const notifyRef = useRef(onRecordsLoaded);
  notifyRef.current = onRecordsLoaded;

  const list = Array.isArray(days) ? days : [];

  const load = useCallback(async ({ throwOnError = false } = {}) => {
    const requestId = ++loadRequestId.current;
    setMessage('');
    if (!list.length) {
      // Beri tahu parent juga: tanpa tanggal, ringkasan dan Excel ikut dikosongkan.
      setRecords([]);
      if (notifyRef.current) notifyRef.current([]);
      setLoading(false);
      return [];
    }
    setLoading(true);
    try {
      const rows = await getAttendanceRange(list[0].date, list[list.length - 1].date, outletFilter || undefined);
      if (loadRequestId.current !== requestId) return null;
      setRecords(rows);
      if (notifyRef.current) notifyRef.current(rows);
      return rows;
    } catch (e) {
      if (loadRequestId.current === requestId) {
        setRecords([]);
        if (notifyRef.current) notifyRef.current([]);
        setMessage('Gagal memuat absensi: ' + e.message);
      }
      if (throwOnError) throw e;
      return null;
    } finally {
      if (loadRequestId.current === requestId) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list[0]?.date, list[list.length - 1]?.date, outletFilter]);

  useEffect(() => {
    if (active) load();
    return () => invalidateLoadRequest(loadRequestId);
  }, [active, load]);

  // Editor sel menyimpan ke `cellEdit.date`. Kalau periode diganti saat editor
  // masih terbuka, tanggal itu bisa di luar rentang baru — tutup dulu supaya
  // koreksi tidak diam-diam menulis ke tanggal lama.
  useEffect(() => {
    setCellEdit(null);
    setCellDraft({});
  }, [first, last]);

  // employeeId|date -> record. Satu baris attendance per orang per tanggal,
  // jadi tidak mungkin ada dua entri untuk sel yang sama.
  const recMap = useMemo(() => buildRecMap(records), [records]);

  const rows = useMemo(
    () => buildGridRows(employees, records, outletFilter),
    [employees, records, outletFilter]
  );

  // Rekap per orang. Nilai selalu dihitung dari sel yang sudah terisi, tidak
  // pernah diisi manual, supaya tidak mungkin beda dengan isi tabel.
  const recap = useMemo(
    () => computeRecap(rows, records, recapColumns, recapContext),
    [rows, records, recapColumns, recapContext]
  );

  const recapTotals = useMemo(
    () => computeRecapTotals(rows, recap, recapColumns),
    [rows, recap, recapColumns]
  );

  function openCell(employee, date) {
    const rec = recMap[`${employee.id}|${date}`];
    setCellEdit({ employeeId: employee.id, date });
    setCellDraft({
      status: rec?.type || '',
      checkIn: rec?.checkIn != null ? minutesToClock(rec.checkIn) : '',
      checkOut: rec?.checkOut != null ? minutesToClock(rec.checkOut) : '',
      lembur: rec?.overtimeMinutes > 0 ? String(rec.overtimeMinutes) : '',
      // Kotak telat sengaja dikosongkan saat membuka sel, supaya yang tampil
      // adalah hitungan otomatis. Baru diisi kalau kasir memang mau
      // mengoreksinya.
      telat: '',
      note: rec?.note || ''
    });
  }

  /** Simpan hanya kolom kehadiran + jam, lalu muat ulang. */
  async function persistPresence(employee, draft, { closeEditor }) {
    const rec = recMap[`${employee.id}|${cellEdit.date}`];
    let attendanceSaved = false;
    let refreshAttempted = false;
    setSavingCell(true);
    try {
      // Telat boleh dikoreksi manual, sama seperti lembur. Kotak yang dikosongkan
      // berarti "pakai hitungan sistem", jadi null, bukan 0.
      //
      // Status Hadir dikecualikan: aturannya sudah lama disepakati bahwa hadir
      // selalu 0 menit telat. Kalau override ikut terkirim, aturan itu bisa
      // dilanggar tanpa sengaja.
      const telatTerisi = (draft.telat ?? '').toString().trim() !== '';
      const lateMinutesOverride =
        draft.status === ATTENDANCE_TYPES.HADIR || !telatTerisi
          ? null
          : Math.max(0, Number(draft.telat) || 0);

      const { lateMinutes } = await recordAttendance({
        outletId: employee.outletId || outletFilter || null,
        employeeId: employee.id,
        employeeName: employee.name,
        type: draft.status,
        note: draft.note || '',
        date: cellEdit.date,
        checkIn: clockToMinutes(draft.checkIn),
        checkOut: clockToMinutes(draft.checkOut),
        shift: employee.shift || null,
        recordedBy: user?.email || user?.name || null,
        lateMinutesOverride
      });
      attendanceSaved = true;

      // Lembur lama harus dihapus kalau kasir mengosongkan atau menurunkannya.
      // Kalau tidak, record lama di attendance_overtime tetap ikut terhitung di
      // laporan padahal selnya sudah tidak punya angka lembur.
      const lemburBaru = Number(draft.lembur) || 0;
      const lemburLama = rec?.overtimeMinutes || 0;
      if (lemburBaru > 0) {
        await saveOvertime({
          outletId: employee.outletId || outletFilter || null,
          employeeId: employee.id,
          employeeName: employee.name,
          minutes: lemburBaru,
          date: cellEdit.date,
          note: draft.note,
          recordedBy: user?.email || user?.name || null
        });
      } else if (lemburLama > 0) {
        await deleteOvertime(employee.id, cellEdit.date);
      }

      refreshAttempted = true;
      const refreshedRows = await load({ throwOnError: true });
      const savedRow = refreshedRows?.find(
        (row) => row.employeeId === employee.id && row.date === cellEdit.date
      );
      if (!savedRow || savedRow.type !== draft.status) {
        throw new Error('data belum muncul di tabel setelah dimuat ulang. Periksa outlet dan tekan Muat ulang.');
      }

      if (closeEditor) setCellEdit(null);
      const telat = lateMinutes > 0 ? ` (telat ${minutesToDuration(lateMinutes)})` : '';
      setMessage(`${employee.name} ${cellEdit.date}: ${draft.status}${telat}`);
      notifySuccess(`Absensi ${employee.name} berhasil disimpan.`);
    } catch (e) {
      const detail = e.message || e;
      const message = attendanceSaved && refreshAttempted
        ? `Absensi ${employee.name} sudah tersimpan, tetapi belum tampil setelah dimuat ulang: ${detail}`
        : attendanceSaved
          ? `Absensi ${employee.name} sudah tersimpan, tetapi data tambahan gagal disimpan: ${detail}`
          : 'Gagal menyimpan: ' + detail;
      setMessage(message);
      notifyError(attendanceSaved && refreshAttempted
        ? `Absensi tersimpan, tetapi tampilan belum terbarui: ${detail}`
        : attendanceSaved
          ? `Absensi tersimpan, tetapi data tambahan gagal disimpan: ${detail}`
          : 'Gagal menyimpan absensi: ' + detail);
    } finally {
      setSavingCell(false);
    }
  }

  /**
   * Status clicked langsung tersimpan supaya kasir tidak perlu menekan
   * Simpan cuma untuk menandai hadir. Editor tetap terbuka supaya jam pulang
   * dan menit lembur bisa langsung diisi setelahnya.
   */
  async function pickStatus(value) {
    const draftNext = {
      ...cellDraft,
      status: value,
      lembur: value === ATTENDANCE_TYPES.LIBUR ? '' : cellDraft.lembur,
      // Pilih Hadir berarti hadir tepat waktu. Catatan telat dihapus supaya
      // angka lama tidak terbawa ke status baru.
      telat: value === ATTENDANCE_TYPES.HADIR ? '' : cellDraft.telat
    };
    setCellDraft(draftNext);
    if (!cellEdit) return;
    const employee = rows.find((e) => e.id === cellEdit.employeeId);
    if (!employee) return;
    await persistPresence(employee, draftNext, { closeEditor: false });
  }

  async function saveCell() {
    if (!cellEdit) return;
    const employee = rows.find((e) => e.id === cellEdit.employeeId);
    if (!employee) return;
    if (!cellDraft.status) { setMessage('Pilih status dulu (atau kosongkan sel).'); return; }
    await persistPresence(employee, cellDraft, { closeEditor: true });
  }

  async function clearCell() {
    if (!cellEdit) return;
    const employee = rows.find((e) => e.id === cellEdit.employeeId);
    if (!employee) return;
    if (!window.confirm(`Kosongkan absensi ${employee.name} tanggal ${cellEdit.date}? Kehadiran dan menit lembur hari itu dihapus.`)) return;
    setSavingCell(true);
    try {
      await deleteAttendance(employee.id, cellEdit.date);
      setCellEdit(null);
      setMessage(`${employee.name} ${cellEdit.date} dikosongkan.`);
      notifySuccess(`Absensi ${employee.name} berhasil dikosongkan.`);
      await load();
    } catch (e) {
      setMessage('Gagal mengosongkan: ' + (e.message || e));
      notifyError('Gagal mengosongkan absensi: ' + (e.message || e));
    } finally {
      setSavingCell(false);
    }
  }

  /** Isi satu hari untuk semua orang: satu klik, bukan 30x ketik. */
  async function fillWholeDay(dateStr, status) {
    const targets = rows;
    // Isi ulang Daily Rekap hanya menulis kolom kehadiran. Kalau di hari itu
    // ada lembur, lembur itu HARUS ikut dibuang, kalau tidak laporan lembur
    // tetap menghitungnya padahal selnya sudah tidak menampilkan angka.
    const punyaLembur = targets.filter((e) => (recMap[`${e.id}|${dateStr}`]?.overtimeMinutes || 0) > 0);
    const list = targets.map((e) => `${e.name}: ${status}`).join(', ');
    const catatan = punyaLembur.length
      ? `\n\nPERINGATAN: ${punyaLembur.length} orang punya catatan lembur tanggal ini. `
        + 'Catatan lembur ikut terhapus.'
      : '';
    if (!window.confirm(`Isi ${targets.length} orang dengan "${status}" pada ${dateStr}?\n${list}${catatan}`)) return;
    setSavingCell(true);
    let ok = 0;
    let gagal = 0;
    for (const e of targets) {
      try {
        await recordAttendance({
          outletId: e.outletId || outletFilter || null,
          employeeId: e.id,
          employeeName: e.name,
          type: status,
          date: dateStr,
          shift: e.shift || null,
          recordedBy: user?.email || user?.name || null
        });
        if ((recMap[`${e.id}|${dateStr}`]?.overtimeMinutes || 0) > 0) {
          await deleteOvertime(e.id, dateStr);
        }
        ok++;
      } catch {
        gagal++;
      }
    }
    let refreshedRows;
    try {
      refreshedRows = await load({ throwOnError: true });
    } catch (e) {
      setSavingCell(false);
      setMessage(`${dateStr}: ${ok} tersimpan${gagal ? `, ${gagal} gagal` : ''}, tetapi gagal memuat ulang: ${e.message}`);
      notifyError(`Absensi ${dateStr} tersimpan, tetapi tampilan gagal dimuat ulang: ${e.message}`);
      return;
    }

    const belumTampil = targets.filter((employee) => {
      const saved = refreshedRows?.find(
        (row) => row.employeeId === employee.id && row.date === dateStr
      );
      return saved?.type !== status;
    }).length;
    setSavingCell(false);
    setMessage(
      `${dateStr}: ${ok} tersimpan${gagal ? `, ${gagal} gagal` : ''}`
      + `${belumTampil ? `, ${belumTampil} belum tampil` : ''}.`
    );
    if (gagal || belumTampil) {
      notifyError(`Absensi ${dateStr}: ${ok} tersimpan, ${gagal} gagal, ${belumTampil} belum tampil.`);
    } else {
      notifySuccess(`Absensi ${dateStr} untuk ${ok} terapis berhasil disimpan.`);
    }
  }

  const editEmployee = cellEdit ? rows.find((e) => e.id === cellEdit.employeeId) : null;
  const editRec = cellEdit ? recMap[`${cellEdit.employeeId}|${cellEdit.date}`] : null;

  /** Telat = jam datang - jam mulai shift; null kalau tidak bisa dihitung. */
  const editLate = useMemo(() => {
    if (!editEmployee || cellDraft?.status !== ATTENDANCE_TYPES.TELAT || !cellDraft?.checkIn) return null;
    const inMin = clockToMinutes(cellDraft.checkIn);
    const start = shiftStartMinutes(editEmployee.shift);
    if (inMin == null || start == null) return null;
    return Math.max(0, inMin - start);
  }, [editEmployee, cellDraft]);

  // Petunjuk untuk kotak Telat. Menampilkan hitungan otomatis sebagai
  // placeholder bikin kasir bisa lihat berapa yang dihitung sistem tanpa
  // perlu masuk ke tab Harian.
  const editLateOtomatis = useMemo(() => {
    if (!editEmployee || !cellDraft?.checkIn) return null;
    if (cellDraft.status === ATTENDANCE_TYPES.HADIR) return 0;
    const inMin = clockToMinutes(cellDraft.checkIn);
    const start = shiftStartMinutes(editEmployee.shift);
    if (inMin == null || start == null) return null;
    return Math.max(0, inMin - start);
  }, [editEmployee, cellDraft]);

  // Tanggal borongan harus selalu berada di dalam periode yang sedang dibuka,
  // kalau tidak tombolnya diam-diam menulis ke periode lain.
  const bulkDateValid = (bulkDate >= first && bulkDate <= last) ? bulkDate : (first || todayWib());

  const colCount = list.length + 2 + recapColumns.length;

  return (
    <div className="att-month">
      <section className="filters">
        {controls}
        <label>
          Outlet
          <select value={outletFilter} onChange={(e) => onOutletChange && onOutletChange(e.target.value)}>
            <option value="">Semua outlet</option>
            {OUTLETS.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
        <button type="button" onClick={load} disabled={loading}>
          {loading ? 'Memuat...' : 'Muat ulang'}
        </button>
        {actions}
      </section>

      {message && <p className="message">{message}</p>}

      {loading && <p className="muted">Memuat data…</p>}

      {!loading && (
        <section className="table-wrap att-month-wrap">
          <table className="att-month-grid">
            <thead>
              <tr>
                <th className="sticky-col sticky-name">Nama</th>
                <th className="sticky-col sticky-job">Shift</th>
                {list.map((d) => (
                  <th key={d.date} className={d.isToday ? 'is-today' : undefined} title={`${DOW[d.dow]}, ${d.date}`}>
                    <span className="dow">{DOW[d.dow]}</span>
                    <span className="dnum">{d.day}</span>
                  </th>
                ))}
                {recapColumns.map((c) => (
                  <th key={c.key} className="recap" title={c.title || c.label}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((e, i) => (
                <tr key={e.id}>
                  <td className="sticky-col sticky-name">
                    <span className="no">{i + 1}.</span> {e.name}
                  </td>
                  <td className="sticky-col sticky-job" title={SHIFT_LABEL[e.shift] || e.shift || ''}>
                    {(e.shift || e.role || '-').toUpperCase()}
                  </td>
                  {list.map((d) => {
                    const rec = recMap[`${e.id}|${d.date}`];
                    // Jam pulang tidak dicetak di sel (hanya "0"/"-17" dan
                    // "+menit lembur"). Tetap tersimpan dan bisa dilihat di
                    // kotak edit — judul tooltip menampilkan nilainya.
                    const jamPulang = rec && rec.checkOut != null ? minutesToClock(rec.checkOut) : null;
                    return (
                      <td
                        key={d.date}
                        className={cellClass(rec)}
                        onClick={() => openCell(e, d.date)}
                        title={jamPulang ? `Jam pulang ${jamPulang}` : undefined}
                      >
                        {cellText(rec)}
                        {rec && rec.overtimeMinutes > 0 && <span className="ot">+{rec.overtimeMinutes}</span>}
                      </td>
                    );
                  })}
                  {recapColumns.map((c) => (
                    <td key={c.key} className="recap">{recap[e.id]?.[c.key] || ''}</td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={colCount}>Tidak ada karyawan untuk outlet ini.</td></tr>
              )}
            </tbody>
            {showTotals && rows.length > 0 && (
              <tfoot>
                <tr>
                  <td className="sticky-col sticky-name">TOTAL ({rows.length} orang)</td>
                  <td className="sticky-col sticky-job" />
                  {list.map((d) => (
                    <td key={d.date} className="recap">
                      {presentCount(records, d.date) || ''}
                    </td>
                  ))}
                  {recapColumns.map((c) => (
                    <td key={c.key} className="recap">{recapTotals[c.key] || ''}</td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </section>
      )}

      <p className="muted">
        {hint || (
          <>
            Klik sel untuk mengisi. <strong>H</strong> hadir, <strong>T</strong> telat,
            <strong> S</strong> sakit, <strong>I</strong> izin, <strong>A</strong> alpha,
            <strong> OFF</strong> libur. Angka di sel = menit telat dengan tanda
            minus (<strong>-17</strong> = telat 17 menit, <strong>0</strong> = tepat waktu),
            <span className="ot">+..</span> = menit lembur. Jam pulang tersimpan tapi
            tidak dicetak di sel — lihat judul sel saat ditahan kursor.
            Kolom di kanan dihitung otomatis dari sel yang sudah terisi.
            <br />
            <strong>Lembur diisi di dalam kotak edit sel</strong>, bukan di kolom terpisah: klik sel →
            isi “Lembur (menit)” → Simpan. Terapis tetap berstatus Hadir.
          </>
        )}
      </p>

      {cellEdit && editEmployee && (
        <div className="att-cell-editor">
          <div className="oil-card">
            <div className="att-editor-head">
              <strong>{editEmployee.name}</strong>
              <span className="muted">{cellEdit.date}</span>
            </div>
            {editEmployee.shift && (
              <p className="muted att-editor-sub">
                Shift {SHIFT_LABEL[editEmployee.shift] || editEmployee.shift} mulai{' '}
                {minutesToClock(shiftStartMinutes(editEmployee.shift)) || '-'}
              </p>
            )}

            <p className="att-editor-label">Status</p>
            <div className="att-editor-status">
              {QUICK.map((q) => (
                <button
                  key={q.value}
                  type="button"
                  className={cellDraft.status === q.value ? 'pos-chip active' : 'pos-chip'}
                  onClick={() => pickStatus(q.value)}
                  disabled={savingCell}
                >
                  {q.token} {q.label}
                </button>
              ))}
            </div>

            <div className="att-editor-fields">
              <label>
                Jam datang
                <input
                  type="time"
                  step="300"
                  value={cellDraft.checkIn}
                  onChange={(e) => setCellDraft((d) => ({ ...d, checkIn: e.target.value }))}
                />
              </label>
              <label>
                Jam pulang
                <input
                  type="time"
                  step="300"
                  value={cellDraft.checkOut}
                  onChange={(e) => setCellDraft((d) => ({ ...d, checkOut: e.target.value }))}
                />
              </label>
            </div>

            <div className="att-editor-fields">
              <label>
                Telat (menit)
                <input
                  type="number"
                  min="0"
                  placeholder={
                    editLateOtomatis == null
                      ? 'otomatis'
                      : 'otomatis: ' + editLateOtomatis
                  }
                  value={cellDraft.telat || ''}
                  disabled={cellDraft.status === ATTENDANCE_TYPES.HADIR}
                  onChange={(e) => setCellDraft((d) => ({ ...d, telat: e.target.value }))}
                />
              </label>
              <label>
                Lembur (menit)
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={cellDraft.lembur}
                  onChange={(e) => setCellDraft((d) => ({ ...d, lembur: e.target.value }))}
                />
              </label>
              <label>
                Catatan
                <input
                  type="text"
                  placeholder="opsional"
                  value={cellDraft.note}
                  onChange={(e) => setCellDraft((d) => ({ ...d, note: e.target.value }))}
                />
              </label>
            </div>

            <p className="muted att-editor-hint">
              {editDraftLateText(cellDraft, editLate)}
            </p>

            <div className="att-editor-actions">
              <button type="button" className="btn btn-primary" onClick={saveCell} disabled={savingCell || !cellDraft.status}>
                {savingCell ? 'Menyimpan...' : 'Simpan'}
              </button>
              {editRec && (
                <button type="button" className="btn btn-danger-outline" onClick={clearCell} disabled={savingCell}>
                  Kosongkan
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={() => setCellEdit(null)} disabled={savingCell}>
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {showBulk && !loading && list.length > 0 && (
        <section className="att-bulk">
          <p>Isi satu hari untuk semua orang (Shortcut):</p>
          <div className="att-bulk-row">
            <input
              type="date"
              value={bulkDateValid}
              min={first}
              max={last}
              onChange={(e) => setBulkDate(e.target.value)}
            />
            {QUICK.slice(0, 2).map((q) => (
              <button key={q.value} type="button" className="btn btn-outline btn-sm" onClick={() => fillWholeDay(bulkDateValid, q.value)} disabled={savingCell}>
                Semua {q.label}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => {
                const d = list.find((x) => x.isToday);
                fillWholeDay((d || list[0]).date, ATTENDANCE_TYPES.HADIR);
              }}
              disabled={savingCell}
            >
              Semua Hadir (hari ini)
            </button>
          </div>
          <p className="muted att-editor-hint">
            Borongan ini menimpa sel yang sudah terisi di tanggal tersebut.
          </p>
        </section>
      )}
    </div>
  );
}

function editDraftLateText(draft, late) {
    const terisi = (draft?.telat ?? '').toString().trim() !== '';
    if (draft?.status === ATTENDANCE_TYPES.HADIR) {
      return 'Status Hadir selalu dihitung 0 menit telat, berapa pun jam datangnya.';
    }
    if (terisi) {
      return 'Telat diisi manual ' +
        Math.max(0, Number(draft.telat) || 0) +
        ' menit. Kosongkan lagi kalau mau kembali ke hitungan otomatis.';
    }
    if (draft?.status !== ATTENDANCE_TYPES.TELAT) return 'Telat dihitung otomatis dari jam datang dibanding mulai shift.';
    if (!draft?.checkIn) return 'Isi jam datang untuk menghitung menit telat.';
    if (late == null) return 'Shift belum diatur, telat tidak bisa dihitung.';
    return `Telat diperkirakan ${late} menit.`;
  }

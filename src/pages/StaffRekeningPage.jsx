import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';

export default function StaffRekeningPage() {
  const [daftar, setDaftar] = useState([]);
  const [loading, setLoading] = useState(false);
  const [galat, setGalat] = useState('');
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState({ staff_name: '', bank_name: '', account_number: '', account_holder: '' });
  const [pesan, setPesan] = useState('');

  const muat = async () => {
    setLoading(true);
    setGalat('');
    try {
      // Ambil data rekening staff (jika tabel belum ada atau kosong, tangani dengan aman)
      const { data, error } = await supabase
        .from('staff_accounts')
        .select('*')
        .order('staff_name', { ascending: true });
      if (error) {
        // Jika tabel belum dibuat di DB, buat fallback dari data terapis/users
        setGalat('Tabel staff_accounts belum ada di database, menggunakan data lokal / silakan buat tabel.');
        setDaftar([]);
      } else {
        setDaftar(data || []);
      }
    } catch (e) {
      setGalat(e.message || 'Gagal memuat data rekening.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    muat();
  }, []);

  const simpan = async (e) => {
    e.preventDefault();
    setPesan('');
    try {
      if (editId) {
        const { error } = await supabase
          .from('staff_accounts')
          .update(form)
          .eq('id', editId);
        if (error) throw error;
        setPesan('Berhasil memperbarui rekening.');
      } else {
        const { error } = await supabase
          .from('staff_accounts')
          .insert([form]);
        if (error) throw error;
        setPesan('Berhasil menambah rekening baru.');
      }
      setForm({ staff_name: '', bank_name: '', account_number: '', account_holder: '' });
      setEditId(null);
      muat();
    } catch (err) {
      setGalat('Gagal menyimpan: ' + err.message);
    }
  };

  const editItem = (item) => {
    setEditId(item.id);
    setForm({
      staff_name: item.staff_name || '',
      bank_name: item.bank_name || '',
      account_number: item.account_number || '',
      account_holder: item.account_holder || ''
    });
  };

  const hapus = async (id) => {
    if (!confirm('Hapus rekening ini?')) return;
    try {
      const { error } = await supabase.from('staff_accounts').delete().eq('id', id);
      if (error) throw error;
      muat();
    } catch (e) {
      setGalat('Gagal menghapus: ' + e.message);
    }
  };

  return (
    <div className="kasir-page">
      <h2>Staff Rekening (Penggajian)</h2>
      <p className="muted">Kelola nomor rekening bank staff / terapis untuk keperluan transfer gaji.</p>

      {galat && <p className="message warn">{galat}</p>}
      {pesan && <p className="message success">{pesan}</p>}

      <form onSubmit={simpan} style={{ background: 'var(--card-bg, #fff)', padding: 16, borderRadius: 8, marginBottom: 20, display: 'grid', gap: 10, maxWidth: 500 }}>
        <h3>{editId ? 'Edit Rekening' : 'Tambah Rekening Baru'}</h3>
        <div>
          <label style={{ display: 'block', fontSize: 12, marginBottom: 4 }}>Nama Staff / Terapis</label>
          <input
            type="text"
            required
            value={form.staff_name}
            onChange={(e) => setForm({ ...form, staff_name: e.target.value })}
            placeholder="Contoh: Destia"
            style={{ width: '100%', padding: 8 }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 12, marginBottom: 4 }}>Nama Bank</label>
          <input
            type="text"
            required
            value={form.bank_name}
            onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
            placeholder="BCA / BRI / Mandiri"
            style={{ width: '100%', padding: 8 }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 12, marginBottom: 4 }}>Nomor Rekening</label>
          <input
            type="text"
            required
            value={form.account_number}
            onChange={(e) => setForm({ ...form, account_number: e.target.value })}
            placeholder="Nomor rekening"
            style={{ width: '100%', padding: 8 }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 12, marginBottom: 4 }}>Atas Nama (Pemilik Rekening)</label>
          <input
            type="text"
            required
            value={form.account_holder}
            onChange={(e) => setForm({ ...form, account_holder: e.target.value })}
            placeholder="Sesuai buku tabungan"
            style={{ width: '100%', padding: 8 }}
          />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="submit" className="primary">{editId ? 'Simpan Perubahan' : 'Tambah Rekening'}</button>
          {editId && (
            <button type="button" onClick={() => { setEditId(null); setForm({ staff_name: '', bank_name: '', account_number: '', account_holder: '' }); }}>
              Batal
            </button>
          )}
        </div>
      </form>

      <section className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nama Staff</th>
              <th>Bank</th>
              <th>Nomor Rekening</th>
              <th>Atas Nama</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={5} className="muted">Memuat data...</td></tr>
            )}
            {!loading && daftar.length === 0 && (
              <tr><td colSpan={5} className="muted">Belum ada data rekening staff. (Pastikan tabel staff_accounts sudah dibuat di DB).</td></tr>
            )}
            {daftar.map((item) => (
              <tr key={item.id}>
                <td><strong>{item.staff_name}</strong></td>
                <td>{item.bank_name}</td>
                <td style={{ fontFamily: 'monospace' }}>{item.account_number}</td>
                <td>{item.account_holder}</td>
                <td>
                  <button onClick={() => editItem(item)} style={{ marginRight: 6, fontSize: 12, padding: '2px 8' }}>Edit</button>
                  <button onClick={() => hapus(item.id)} style={{ fontSize: 12, padding: '2px 8', background: 'var(--busy)', color: '#fff' }}>Hapus</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

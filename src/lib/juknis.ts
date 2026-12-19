export const CRITICAL_AREAS = [
  { areaNumber: 1, defaultCam: "CAM-01", name: "Lobby penerimaan bahan baku", hint: "Pintu masuk bahan baku, meja penerimaan, timbangan, cek suhu" },
  { areaNumber: 2, defaultCam: "CAM-02", name: "Ruang gudang kering", hint: "Pintu masuk, rak/palet (tidak di lantai), prinsip FIFO/FEFO" },
  { areaNumber: 3, defaultCam: "CAM-03", name: "Ruang gudang basah", hint: "Pintu masuk, pintu chiller & freezer, keluar-masuk bahan dingin" },
  { areaNumber: 4, defaultCam: "CAM-04", name: "Ruang persiapan protein nabati", hint: "Meja kerja, bak cuci, alat sesuai kode warna, APD" },
  { areaNumber: 5, defaultCam: "CAM-05", name: "Ruang persiapan protein hewani", hint: "Pemisahan bahan mentah, talenan/pisau kode warna, cuci tangan, APD" },
  { areaNumber: 6, defaultCam: "CAM-06", name: "Ruang pemasakan", hint: "Seluruh stasiun kompor/alat masak, APD, cek suhu makanan" },
  { areaNumber: 7, defaultCam: "CAM-07", name: "Ruang pendinginan", hint: "Rak/trolley pendinginan, wadah stainless food grade, pencatatan suhu" },
  { areaNumber: 8, defaultCam: "CAM-08", name: "Ruang pemorsian", hint: "Jalur meja pemorsian, APD lengkap, penutupan ompreng, cek label" },
  { areaNumber: 9, defaultCam: "CAM-09", name: "Area penyaluran", hint: "Area muat & kendaraan, ompreng di atas palet/rak, waktu berangkat" },
  { areaNumber: 10, defaultCam: "CAM-10", name: "Ruang pencucian", hint: "Bak cuci, mesin pencuci, rak pengering, pemisahan alat masak & ompreng" },
] as const;

export const BAST_8_POINTS = [
  "Seluruh kamera CCTV (minimal 10 unit, min. 3 MP, LAN, IR, IP67, H.264) terpasang aktif tanpa blind spot pada 10 area kritis.",
  "Perangkat perekam NVR/DVR (storage min. 1 TB) berfungsi merekam 24 jam dengan retensi penyimpanan minimal 30 hari.",
  "Mini PC dedicated Ubuntu terpasang di ruang/lemari terkunci berventilasi dengan kabel LAN dalam conduit pelindung.",
  "Koneksi internet dedicated telah diuji dari Mini PC dengan kecepatan minimal 50 Mbps (rasio upload:download 1:1).",
  "Tunnel VPN Tailscale aktif (interface tailscale0, IP 10.128.*.*) dan ping ke argus-core-sipgn.bgn.go.id 0% packet loss.",
  "Service onvif-agent aktif, seluruh channel kamera terdaftar dan terlabeli cakupan ruangannya di portal cctv-sipgn.bgn.go.id.",
  "Kepatuhan keamanan & privasi terpenuhi: password default diganti, file installer dihapus, tidak mengarah ke toilet/ruang ganti/ibadah, papan pemberitahuan CCTV terpasang.",
  "Serah terima akses admin kepada Kepala SPPG serta sosialisasi pengisian logbook pemeliharaan berkala telah dilaksanakan.",
] as const;

export const LOGBOOK_FREQUENCY_LABELS: Record<string, { label: string; pic: string; checklist: string }> = {
  HARIAN: {
    label: "Harian",
    pic: "Kepala SPPG",
    checklist: "Cek kamera aktif, perekaman berjalan, dan status koneksi SIPGN sebelum operasional.",
  },
  MINGGUAN: {
    label: "Mingguan",
    pic: "Kepala SPPG / Petugas",
    checklist: "Bersihkan lensa & rumah kamera (terutama area pemasakan dan pencucian).",
  },
  BULANAN: {
    label: "Bulanan",
    pic: "Kepala SPPG",
    checklist: "Cek sudut pandang, NVR, Mini PC, retensi rekaman >= 30 hari, dan uji kecepatan internet.",
  },
  ENAM_BULAN: {
    label: "Per 6 Bulan",
    pic: "Yayasan / Mitra",
    checklist: "Inspeksi menyeluruh kabel, konektor, catu daya, pembaruan firmware & OS Ubuntu.",
  },
};

import type { legalEn } from "./legal.en";

/**
 * Bahasa Indonesia untuk Kebijakan Privasi dan Ketentuan Penggunaan.
 * Bertipe dari file Inggris, jadi kunci yang kurang atau berlebih adalah error tipe.
 * Tanpa tanda pisah panjang.
 */
export const legalId: typeof legalEn = {
  common: {
    lastUpdatedLabel: "Terakhir diperbarui",
    lastUpdated: "4 Desember 2026",
    navLabel: "Hukum",
    privacyLink: "Privasi",
    termsLink: "Ketentuan",
  },
  privacy: {
    meta: {
      title: "Kebijakan Privasi",
      description: "Data apa yang dikumpulkan Cadence, untuk apa, siapa yang menerimanya, dan cara menghapusnya.",
    },
    title: "Kebijakan Privasi",
    intro:
      "Cadence adalah alat untuk merencanakan, menjadwalkan, dan memublikasikan postingan ke Instagram dan Threads. Cadence dijalankan oleh Thomas Stefen Mardianto, perorangan (operator, \"kami\"). Kebijakan ini menjelaskan apa yang disimpan aplikasi, untuk apa, siapa lagi yang menerima data, dan cara kamu menghapusnya.",
    sections: {
      operator: {
        heading: "Siapa yang menjalankan Cadence",
        p1: "Cadence dijalankan oleh Thomas Stefen Mardianto, perorangan di Indonesia. Operator dapat dihubungi di thomasstefenm@gmail.com.",
      },
      collect: {
        heading: "Data yang kami kumpulkan dan simpan",
        p1: "Kami hanya menyimpan yang dibutuhkan aplikasi agar berfungsi:",
        li1: "Akun anggota: namamu, alamat email, dan hash kata sandi. Proses masuk ditangani Convex Auth. Kami tidak pernah menyimpan kata sandimu sebagai teks biasa.",
        li2: "Kontenmu: postingan, draf, ide, jadwal, komentar, dan profil merek yang kamu tulis, serta file yang kamu unggah.",
        li3: "Koneksi Instagram dan Threads: saat kamu menghubungkan akun, token akses dari Meta disimpan, dan token akses untuk akun yang terhubung dienkripsi at rest dengan AES-256-GCM. Token hanya dipakai untuk memublikasikan dan membaca analitik akun itu.",
        li4: "Koneksi Google Photos: jika kamu menghubungkan Google, token akses dari Google dienkripsi at rest dengan AES-256-GCM, seperti token akun terhubung lainnya.",
        li5: "Media yang diimpor: saat kamu memilih foto dari Google Photos, file yang dipilih disalin ke penyimpanan Cadence agar bisa dilampirkan ke postingan.",
        li6: "Catatan aktivitas: log audit tentang siapa mengubah apa di workspace (tidak pernah berisi token atau kata sandi), penghitung pemakaian AI per anggota per hari (hanya jumlah, bukan prompt), dan catatan pembatasan laju.",
        li7: "Sesi masuk: saat kamu masuk, token sesi disimpan di local storage browsermu (bukan cookie). Token akses di dalamnya berlaku sekitar 1 jam dan diperbarui selama sesimu berlangsung, dan sesi berakhir paling lama setelah 30 hari. Keluar menghapusnya.",
        li8: "Statistik situs publik: halaman publik menghitung tampilan halaman dan klik tombol tanpa cookie. Yang dicatat adalah id sesi acak per tab, path halaman, nama host situs perujuk, dan kelas perangkat kasar (ponsel, tablet, atau desktop). Alamat IP dan user agent tidak dicatat. Peristiwa mentah dihapus setelah 90 hari dan hanya total harian yang disimpan.",
      },
      use: {
        heading: "Untuk apa kami memakainya",
        p1: "Kami memakai datamu hanya untuk menyediakan fitur yang kamu minta: memublikasikan dan menjadwalkan postingan, menampilkan analitik, menjalankan kotak masuk dan kalender, serta menggerakkan asisten AI. Kami tidak menjual datamu, tidak menampilkan iklan, dan tidak membuat profil iklan.",
      },
      thirdParties: {
        heading: "Siapa lagi yang menerima data",
        p1: "Cadence bergantung pada layanan berikut. Masing-masing hanya menerima apa yang dibutuhkan fiturnya:",
        li1: "Meta (API Instagram dan Threads): caption, media, dan detail jadwal postingan yang kamu publikasikan, serta token akun yang dibutuhkan untuk bertindak atas akun yang kamu hubungkan. Meta mengembalikan analitik dan komentar untuk akun itu.",
        li2: "Google (Photos Picker API): hanya dipakai untuk anggota yang menghubungkan Google. Google menerima proses masuk dan pilihan foto yang kamu buat di pemilihnya. Kami menerima foto yang kamu pilih.",
        li3: "Anthropic (model Claude): saat kamu memakai copilot AI, prompt dan bagian kontenmu serta profil merek yang dibutuhkan untuk menjawab dikirim ke Anthropic untuk membuat balasan.",
        li4: "OpenAI atau Voyage AI (embedding teks): aplikasi memakai salah satunya, tergantung pengaturannya, untuk mengubah teks kontenmu menjadi embedding numerik agar copilot dapat menemukan materi yang relevan. Teks yang di-embed dikirim ke penyedia itu.",
        p3: "Tepatnya: Anthropic menerima prompt dan konten yang dibutuhkan untuk menjawabnya. OpenAI atau Voyage AI menerima teks kontenmu untuk di-embed. Kebijakan retensi mereka sendiri berlaku: https://www.anthropic.com/legal/privacy, https://openai.com/policies/privacy-policy dan https://www.voyageai.com/privacy. Foto dan data lain dari Google Photos tidak dikirim ke penyedia AI ini.",
        li5: "Vercel: meng-host situs web dan aplikasi web.",
        li6: "Convex: meng-host basis data dan penyimpanan file, termasuk akun, konten, token terenkripsi, dan media yang diimpor.",
        p2: "Penyedia ini memproses data berdasarkan ketentuan dan kebijakan privasi mereka sendiri. Kami tidak memberikan datamu kepada pihak lain, kecuali jika hukum mewajibkannya.",
      },
      googleLimitedUse: {
        heading: "Kebijakan Data Pengguna Layanan API Google (Limited Use)",
        p1: "Penggunaan Cadence atas informasi yang diterima dari API Google, dan pengalihannya ke aplikasi lain, akan mematuhi Kebijakan Data Pengguna Layanan API Google, termasuk persyaratan Limited Use: https://developers.google.com/terms/api-services-user-data-policy",
        p1b: "Cadence meminta satu scope Google, https://www.googleapis.com/auth/photospicker.mediaitems.readonly, yang memungkinkan kamu memilih foto di pemilih milik Google dan memungkinkan kami hanya membaca foto yang kamu pilih. Cadence tidak meminta scope Google lain.",
        p2: "Dengan bahasa sederhana:",
        li1: "Data dari API Google hanya dipakai untuk mengimpor foto yang kamu pilih ke Cadence, agar bisa kamu pakai di postinganmu.",
        li2: "Pengalihan: kami mengalihkannya ke pihak lain hanya seperlunya untuk menyediakan atau meningkatkan fitur yang dilihat pengguna, untuk keperluan keamanan, atau untuk mematuhi hukum yang berlaku.",
        li3: "Iklan: kami tidak memakainya untuk iklan, termasuk retargeting atau iklan berbasis minat.",
        li4: "Manusia: tidak ada yang membacanya, kecuali dengan persetujuanmu, untuk keamanan atau penyelidikan penyalahgunaan, untuk alasan hukum, atau untuk operasi internal yang bersifat agregat dan anonim.",
        li5: "Data itu tidak dipakai untuk melatih model AI atau pembelajaran mesin yang bersifat umum.",
      },
      retention: {
        heading: "Berapa lama data disimpan dan cara menghapusnya",
        p1: "Kami menyimpan datamu selama akunmu ada. Kamu dapat menghapusnya dengan cara berikut:",
        li1: "Hapus item Galeri: menghapus item di Galeri menghapus file itu dari penyimpanan Cadence, termasuk foto yang diimpor dari Google Photos.",
        li2: "Putuskan Google: memutuskan koneksi di Integrasi mencabut token Google dan menghapusnya. Kamu juga bisa mencabut akses kapan saja di https://myaccount.google.com/permissions.",
        li3: "Putuskan akun Meta: memutuskan akun Instagram atau Threads menghapus token yang tersimpan.",
        li4: "Hapus akunmu: belum ada penghapusan akun mandiri. Minta pemilik workspace menghapus akunmu, atau kirim email ke thomasstefenm@gmail.com. Kami akan menghapus data anggotamu dan data yang terkait. Permintaan penghapusan ditangani dalam 30 hari.",
        p2: "Cadangan di penyedia hosting kami mungkin menyimpan data yang sudah dihapus untuk waktu singkat sebelum ditimpa.",
      },
      security: {
        heading: "Keamanan",
        p1: "Token akun yang terhubung dienkripsi at rest dengan AES-256-GCM, kata sandi hanya disimpan sebagai hash, dan akses ke workspace dibatasi oleh peran anggota. Tidak ada sistem yang benar-benar aman, jadi kami tidak bisa menjanjikan perlindungan mutlak. Jika kamu menemukan masalah keamanan, tolong kirim email kepada kami.",
      },
      children: {
        heading: "Anak-anak",
        p1: "Cadence bukan untuk anak di bawah 13 tahun, dan kami tidak dengan sengaja mengumpulkan data anak. Jika kamu merasa seorang anak telah memberi kami data, hubungi kami dan kami akan menghapusnya.",
      },
      changes: {
        heading: "Perubahan kebijakan ini",
        p1: "Jika kebijakan ini berubah, kami akan memperbarui tanggal di bagian atas. Untuk perubahan penting, kami juga akan memberi tahu anggota di dalam aplikasi atau lewat email jika memungkinkan.",
      },
      contact: {
        heading: "Kontak",
        p1: "Pertanyaan atau permintaan tentang datamu: Thomas Stefen Mardianto, thomasstefenm@gmail.com.",
      },
    },
  },
  terms: {
    meta: {
      title: "Ketentuan Penggunaan",
      description: "Aturan untuk memakai Cadence.",
    },
    title: "Ketentuan Penggunaan",
    intro:
      "Ketentuan ini berlaku saat kamu memakai Cadence, alat pribadi dan tim kecil untuk merencanakan dan memublikasikan ke Instagram dan Threads, yang dijalankan oleh Thomas Stefen Mardianto (operator, \"kami\").",
    sections: {
      acceptance: {
        heading: "Persetujuan",
        p1: "Dengan membuat akun atau memakai Cadence, kamu menyetujui ketentuan ini dan Kebijakan Privasi kami. Jika tidak setuju, jangan pakai layanan ini.",
      },
      accounts: {
        heading: "Akun dan peran",
        p1: "Akun dibuat lewat undangan atau oleh pemilik workspace. Jaga kerahasiaan data masukmu dan beri tahu kami jika kamu merasa orang lain memakainya. Anggota memiliki peran (misalnya pemilik, admin, editor, dan penonton) yang menentukan apa yang boleh mereka lakukan. Kamu bertanggung jawab atas apa yang terjadi di akunmu.",
      },
      use: {
        heading: "Penggunaan yang diperbolehkan",
        p1: "Pakai Cadence secara sah dan dengan itikad baik. Jangan:",
        li1: "memublikasikan konten yang ilegal, penuh kebencian, menipu, atau melanggar hak orang lain;",
        li2: "mengirim spam atau mencoba menghindari batasan platform;",
        li3: "mencoba merusak, menyelidiki, atau membebani layanan, atau mengakses data yang bukan milikmu;",
        li4: "melanggar aturan platform yang kamu hubungkan. Kamu wajib mematuhi Platform Terms Meta, kebijakan Instagram dan Threads, serta Kebijakan Data Pengguna Layanan API Google dan ketentuan Google.",
        p2: "Kami dapat menangguhkan akses yang melanggar aturan ini.",
      },
      content: {
        heading: "Kontenmu",
        p1: "Apa yang kamu buat dan unggah tetap milikmu. Kamu memberi kami lisensi terbatas untuk menyimpan, memproses, dan mengirimkannya hanya seperlunya untuk menjalankan layanan untukmu, misalnya memublikasikan postingan yang kamu jadwalkan atau menjawab permintaan AI. Kamu bertanggung jawab memastikan punya hak atas konten dan media yang kamu tambahkan.",
      },
      thirdParty: {
        heading: "Layanan pihak ketiga",
        p1: "Cadence bekerja dengan Meta, Google, Anthropic, OpenAI atau Voyage AI, Vercel, dan Convex. Layanan itu punya ketentuan sendiri dan dapat berubah atau berhenti berfungsi tanpa pemberitahuan. Kami tidak bertanggung jawab atas gangguan, batasan, atau keputusan mereka, misalnya platform yang menolak sebuah postingan.",
      },
      ai: {
        heading: "Keluaran AI",
        p1: "Copilot AI bisa salah, tidak lengkap, atau tidak cocok. Kamulah editor dari semua yang kamu publikasikan. Periksa saran AI sebelum dipakai.",
      },
      warranty: {
        heading: "Tanpa jaminan",
        p1: "Cadence disediakan \"apa adanya\" dan \"sebagaimana tersedia\", tanpa jaminan apa pun. Kami tidak menjanjikan layanan ini tanpa gangguan, bebas kesalahan, atau bahwa postingan terjadwal selalu terbit tepat waktu.",
      },
      liability: {
        heading: "Batasan tanggung jawab",
        p1: "Sejauh diizinkan hukum, kami tidak bertanggung jawab atas kerugian tidak langsung atau lanjutan, hilangnya keuntungan, data, atau jangkauan akibat pemakaian Cadence. Total tanggung jawab kami untuk klaim apa pun dibatasi sebesar jumlah yang kamu bayarkan kepada kami untuk layanan ini dalam 12 bulan terakhir, yang untuk layanan gratis adalah nol.",
      },
      termination: {
        heading: "Penghentian",
        p1: "Kamu dapat berhenti memakai Cadence kapan saja dan meminta akunmu dihapus. Kami dapat menangguhkan atau mengakhiri akses jika kamu melanggar ketentuan ini atau jika layanan kami tutup. Bagian yang menurut sifatnya harus tetap berlaku, seperti tanggung jawab dan hukum yang berlaku, akan tetap berlaku.",
      },
      law: {
        heading: "Hukum yang berlaku",
        p1: "Ketentuan ini diatur oleh hukum Indonesia. Sengketa akan diselesaikan oleh pengadilan yang berwenang di Indonesia.",
      },
      changes: {
        heading: "Perubahan",
        p1: "Kami dapat memperbarui ketentuan ini. Tanggal di bagian atas menunjukkan versi terbaru. Jika kamu tetap memakai Cadence setelah ada perubahan, kamu menerima ketentuan yang baru.",
      },
      contact: {
        heading: "Kontak",
        p1: "Thomas Stefen Mardianto, thomasstefenm@gmail.com.",
      },
    },
  },
};

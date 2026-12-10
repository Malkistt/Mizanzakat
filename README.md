# ⚖️ Mizanzakat — Platform Audit Fairness & Debiasing Algoritma Prediksi Kelayakan Penerima Zakat

**Mizanzakat** adalah purwarupa sistem informasi berbasis web yang dirancang untuk mengaudit dan memitigasi bias algoritma pada klasifikasi kelayakan calon penerima zakat (*mustahik*) berdasarkan prinsip keadilan distributif (*Al-'Adl*), kesetaraan (*Al-Musawah*), dan perlindungan harta (*Hifz al-Mal*) dalam kerangka Maqashid Syariah.

Proyek ini dikembangkan untuk memenuhi Tugas Besar **Topik B (Sistem Audit dan Mitigasi Bias Algoritma)** pada Mata Kuliah **ICT dan Islam**, Program Studi Teknik Informatika, UIN Sunan Gunung Djati Bandung.

## 📋 Daftar Isi

1. [Arsitektur Sistem & Dependensi](#1-arsitektur-sistem--dependensi)
2. [Struktur Direktori Proyek](#2-struktur-direktori-proyek)
3. [Prasyarat & Instruksi Instalasi](#3-prasyarat--instruksi-instalasi)
4. [Cara Menjalankan Aplikasi](#4-cara-menjalankan-aplikasi)
5. [Alur Metodologi Audit & Debiasing](#5-alur-metodologi-audit--debiasing)
6. [Dokumentasi API (REST Endpoints)](#6-dokumentasi-api-rest-endpoints)
7. [Tim Pengembang & Pembagian Peran](#7-tim-pengembang--pembagian-peran)

## 1. Arsitektur Sistem & Dependensi

Sistem dibagi menjadi empat lapisan terpisah (*decoupled architecture*) agar proses validasi data, pelatihan model, audit keadilan, dan mitigasi bias dapat diuji secara transparan:

```text
+-------------------------------------------------------------------+
|                   1. Lapisan Antarmuka (Frontend)                 |
|         HTML5 · CSS3 · Vanilla JavaScript (index.html, app.js)    |
+---------------------------------+---------------------------------+
                                  | HTTP REST (JSON / Multipart)
                                  v
+-------------------------------------------------------------------+
|                   2. Lapisan Layanan API (Backend)                |
|             Python 3.11+ · FastAPI · Uvicorn · Pydantic           |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|                 3. Modul Inti ML & Fairness Engine                |
|   - Preprocessing & Klasifikasi : Pandas, NumPy, Scikit-Learn     |
|   - Audit Metrik Keadilan       : Fairlearn (MetricFrame)         |
|   - Mitigasi Bias (Debiaser)    : Reweighing & Exp. Gradient      |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|                     4. Lapisan Data Masukan                       |
|        Dataset Calon Mustahik (.csv / .xlsx via OpenPyXL)         |
+-------------------------------------------------------------------+
```

### Dependensi Utama (`backend/requirements.txt`)

| Paket / Pustaka | Versi Teruji | Peran dalam Sistem |
| :--- | :--- | :--- |
| **`fastapi`** | `0.165.0` | Kerangka kerja utama penyedia *RESTful API* dan dokumentasi interaktif (`/docs`). |
| **`uvicorn`** | `0.54.0` | Server ASGI untuk menjalankan aplikasi FastAPI secara lokal maupun produksi. |
| **`pydantic`** | `2.14.4` | Validasi skema dan tipe data masukan pada *endpoint* simulasi individu. |
| **`python-multipart`** | `0.0.34` | Menangani unggahan berkas dataset (`multipart/form-data`). |
| **`pandas`** | `3.1.1` | Pembacaan berkas tabel, pembersihan data, dan konversi label target. |
| **`numpy`** | `2.5.5` | Komputasi array numerik untuk pembobotan sampel dan metrik evaluasi. |
| **`scikit-learn`** | `1.9.1` | Penskalaan fitur (`StandardScaler`), *encoding* (`OneHotEncoder`), dan model klasifikasi dasar (`LogisticRegression`). |
| **`fairlearn`** | `0.15.0` | Penghitungan metrik audit keadilan (*Demographic Parity*, *Equalized Odds*, *Disparate Impact*) dan algoritma mitigasi *Exponentiated Gradient*. |
| **`scipy`** | `1.18.1` | Komputasi optimasi matematis pendukung pustaka *scikit-learn* dan *fairlearn*. |
| **`openpyxl`** | *(untuk `.xlsx`)* | *Engine* pembacaan berkas dataset berformat Microsoft Excel (`.xlsx`). |

## 2. Struktur Direktori Proyek

```text
mizanzakat/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── routes.py          # Definisi endpoint API (/audit-mitigate, /predict-single)
│   │   ├── ml/
│   │   │   ├── classifier.py      # Preprocessing (ColumnTransformer) & model baseline
│   │   │   ├── auditor.py         # Evaluator metrik keadilan (Fairlearn)
│   │   │   └── debiaser.py        # Implementasi Reweighing & Exponentiated Gradient
│   │   ├── schemas/
│   │   │   └── zakat_schema.py    # Skema validasi Pydantic untuk simulasi individu
│   │   └── main.py                # Entry point FastAPI, konfigurasi CORS & static mount
│   └── requirements.txt           # Daftar dependensi Python
├── frontend/
│   └── Mizanzakat/
│       ├── index.html             # Struktur antarmuka 6 langkah & modal panduan
│       ├── style.css              # Tata letak responsif & sistem desain
│       └── app.js                 # Logika interaksi, visualisasi grafik & konsumsi API
└── README.md                      # Dokumentasi proyek
```

## 3. Prasyarat & Instruksi Instalasi

Pastikan perangkat Anda telah terinstal **Python 3.11 atau versi lebih baru** dan **Git**.

### Langkah 1: Kloning Repositori

```bash
git clone https://github.com/Malkistt/Mizanzakat.git
cd Mizanzakat
```

### Langkah 2: Buat & Aktifkan Virtual Environment (`venv`)

Masuk ke direktori `backend`, lalu buat lingkungan virtual Python agar dependensi terisolasi:

```bash
cd backend
python -m venv venv
```

Aktifkan *virtual environment*:

* **Windows (PowerShell / CMD):**
  ```powershell
  venv\Scripts\activate
  ```
* **Linux / macOS / Git Bash:**
  ```bash
  source venv/bin/activate
  ```

### Langkah 3: Instal Dependensi dari `requirements.txt`

Instal seluruh paket yang terdaftar pada `requirements.txt` beserta `openpyxl` untuk dukungan pembacaan berkas Excel (`.xlsx`):

```bash
pip install --upgrade pip
pip install -r requirements.txt
pip install openpyxl
```

## 4. Cara Menjalankan Aplikasi

1. Pastikan terminal berada di dalam direktori `backend` dengan `(venv)` aktif.
2. Jalankan server FastAPI menggunakan Uvicorn:
   ```bash
   python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```
   (Alternatif: `uvicorn app.main:app --reload --port 8000`. Pada sebagian komputer Windows perintah `uvicorn` langsung diblokir kebijakan keamanan, sehingga `python -m uvicorn` lebih aman.)
3. Buka peramban (*browser*) dan akses alamat berikut:
   * **Antarmuka Web Mizanzakat:** `http://127.0.0.1:8000`
   * **Dokumentasi Interaktif API (Swagger UI):** `http://127.0.0.1:8000/docs`

## 5. Alur Metodologi Audit & Debiasing

1. **Validasi & Pembagian Data (*Stratified Split*):**
   Sistem menerima dataset `.csv` atau `.xlsx` yang memuat kolom wajib (`penghasilan`, `jumlah_tanggungan`, `pekerjaan`, `kondisi_rumah`, `lokasi`, dan `layak`). Data dibagi menjadi **75% data latih** dan **25% data uji** sebelum transformasi diterapkan guna mencegah kebocoran data (*data leakage*).
2. **Pemodelan Dasar (*Baseline*):**
   Melatih `LogisticRegression(max_iter=1000, random_state=42)` untuk memprediksi status kelayakan (`Layak` = `1`, `Tidak Layak` = `0`).
3. **Audit Keadilan (*Fairness Audit*):**
   Mengevaluasi keluaran model dasar terhadap atribut sensitif ($S$, misalnya `lokasi`: *Perdesaan* vs. *Perkotaan*) menggunakan tiga metrik utama:
   * **Demographic Parity Difference (DPD):** Selisih tingkat kelulusan (*selection rate*) antarkelompok (ambang toleransi $\le 0,10$).
   * **Equalized Odds Difference (EOD):** Selisih maksimum *True Positive Rate* (TPR) dan *False Positive Rate* (FPR) antarkelompok (ambang toleransi $\le 0,10$).
   * **Disparate Impact Ratio (DIR):** Rasio $\min(\text{selection\_rate}) \div \max(\text{selection\_rate})$ (ambang minimum $\ge 0,80$).
4. **Mitigasi Bias Terpisah (*Dual Debiasing Experiments*):**
   * **Reweighing (*Pre-processing*):** Menghitung bobot sampel $w(s,y) = \frac{P(S=s) \times P(Y=y)}{P(S=s, Y=y)}$ pada data latih tanpa mengubah label asli.
   * **Exponentiated Gradient (*In-processing*):** Melatih ulang *Logistic Regression* secara iteratif di bawah kendala matematis (`DemographicParity` atau `EqualizedOdds` dengan `difference_bound=0.01`, `eps=0.005`, dan `max_iter=100`). Prediksi EG memakai `random_state=42` agar hasilnya tetap pada setiap pengujian.
5. **Evaluasi & Keputusan Amil:**
   Kedua hasil mitigasi dibandingkan terhadap model awal pada data uji yang identik. Sistem memberikan rekomendasi model terbaik sebagai alat bantu pertimbangan, sementara penetapan akhir mustahik tetap berada di tangan amil zakat.

## 6. Dokumentasi API (REST Endpoints)

### 6.1. Pemeriksaan Status Server

* **Endpoint:** `GET /api/health`
* **Deskripsi:** Memastikan layanan backend FastAPI aktif dan siap menerima permintaan.
* **Contoh Respons (`200 OK`):**
  ```json
  {
    "status": "ok",
    "message": "Server Audit & Mitigasi Bias Zakat Aktif",
    "docs_url": "/docs"
  }
  ```

### 6.2. Audit & Mitigasi Bias Dataset

* **Endpoint:** `POST /api/audit-mitigate`
* **Content-Type:** `multipart/form-data`
* **Parameter Form:**

  | Parameter | Tipe | Wajib | Default | Keterangan |
  | :--- | :--- | :--- | :--- | :--- |
  | `file` | `File` | Ya | `-` | Berkas dataset `.csv` atau `.xlsx`. |
  | `sensitive_col` | `string` | Tidak | `"lokasi"` | Kolom atribut sensitif (`lokasi`, `pekerjaan`, `kondisi_rumah`). |
  | `constraint_type` | `string` | Tidak | `"demographic_parity"` | Batasan keadilan untuk *Exponentiated Gradient* (`demographic_parity` atau `equalized_odds`). |

* **Contoh Respons (`200 OK`):**
  ```json
  {
    "status": "success",
    "dataset_summary": {
      "filename": "dataset_simulasi_calon_mustahik_indonesia_revisi.xlsx",
      "raw_rows": 500,
      "dropped_rows": 0,
      "total_rows": 500,
      "train_rows": 375,
      "test_rows": 125,
      "sensitive_attribute": "lokasi",
      "reference_group": "Perkotaan",
      "monitored_group": "Perdesaan",
      "recommended_method": "exponentiated_gradient"
    },
    "before_mitigation": {
      "accuracy": 0.848,
      "demographic_parity_diff": 0.1190,
      "equalized_odds_diff": 0.2250,
      "disparate_impact": 0.7620,
      "is_biased": true
    },
    "after_reweighing": {
      "accuracy": 0.840,
      "demographic_parity_diff": 0.1029,
      "equalized_odds_diff": 0.1833,
      "disparate_impact": 0.7874,
      "is_biased": true
    },
    "after_eg": {
      "accuracy": 0.872,
      "demographic_parity_diff": 0.0392,
      "equalized_odds_diff": 0.1236,
      "disparate_impact": 0.9164,
      "is_biased": true
    }
  }
  ```

### 6.3. Simulasi Prediksi Individu

* **Endpoint:** `POST /api/predict-single`
* **Content-Type:** `application/json`
* **Deskripsi:** Menguji satu profil calon mustahik secara bersamaan pada model *Baseline*, *Reweighing*, dan *Exponentiated Gradient* yang aktif di memori server.
* **Request Body:**
  ```json
  {
    "penghasilan": 1500000,
    "jumlah_tanggungan": 4,
    "pekerjaan": "Pekerja Serabutan",
    "kondisi_rumah": "Layak Huni",
    "lokasi": "Perdesaan"
  }
  ```
* **Contoh Respons (`200 OK`):**
  ```json
  {
    "status": "success",
    "input": {
      "penghasilan": 1500000,
      "jumlah_tanggungan": 4,
      "pekerjaan": "Pekerja Serabutan",
      "kondisi_rumah": "Layak Huni",
      "lokasi": "Perdesaan"
    },
    "prediction_before_mitigation": "Tidak Layak",
    "probability_before_mitigation": 0.012,
    "prediction_after_reweighing": "Tidak Layak",
    "probability_after_reweighing": 0.010,
    "prediction_after_eg": "Tidak Layak",
    "probability_after_eg": 0.000,
    "decision_changed": false
  }
  ```

### 6.4. Unduh Dataset Contoh

* **Endpoint:** `GET /api/sample-dataset`
* **Deskripsi:** Mengunduh berkas simulasi `sample_mustahik_zakat.csv` untuk keperluan pengujian cepat.

## 7. Tim Pengembang & Pembagian Peran

**Kelompok 8 — Informatika, UIN Sunan Gunung Djati Bandung**

| Nama Mahasiswa | NIM | Peran |
| :--- | :--- | :--- |
| **Novita Hanum** | `1247050027` | Project Leader & Sharia Compliance Analyst |
| **Muhammad Hamzah Al Farisi** | `1247050041` | Lead Software Engineer / AI Developer |
| **Neli Siti Nurohmah** | `1247050113` | Data Engineer & Quality Assurance |
| **Nadiin Nur’Azizah Widiyanto** | `1247050128` | UI/UX & Technical Writer |

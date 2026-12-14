# Kiến trúc & Cấu trúc Logic Mã nguồn — Xây dựng Website Quản lý Quán ăn (Bếp Việt POS)

Tài liệu này mô tả chi tiết tổ chức mã nguồn theo **kiến trúc 3 tầng (3-Tier Architecture)** và phân rã trách nhiệm của toàn bộ **21 tệp mã nguồn** (`25.367` dòng code) cùng tài nguyên dữ liệu trong kho lưu trữ `KLTN_BepVietPos`.

---

## 1. Sơ đồ Kiến trúc Tổng thể 3 Tầng

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  TẦNG 1: GIAO DIỆN NGƯỜI DÙNG (FRONTEND — src/)                            │
│  React 19 + Vite 6 + Tailwind CSS v4 (@container) + Lucide Icons           │
│                                                                            │
│  [main.jsx] ──► [App.jsx] (Phiên đăng nhập, RBAC điều phối 7 phân hệ)      │
│                    ├── portals/    (7 phân hệ chuyên biệt theo vai trò)    │
│                    ├── components/ (5 mô-đun giao diện dùng chung)         │
│                    └── lib/        (HTTP API client & đa ngôn ngữ VI/EN)   │
└──────────────────────────────────┬─────────────────────────────────────────┘
                                   │ HTTP / JSON (RESTful API — 69 endpoints)
                                   ▼
┌────────────────────────────────────────────────────────────────────────────┐
│  TẦNG 2: XỬ LÝ NGHIỆP VỤ & API (BACKEND — server/)                         │
│  Node.js v24 + Express 5 (Single-Port :3001 phục vụ API + Static SPA)      │
│                                                                            │
│  [index.mjs]     (69 RESTful API endpoints, nghiệp vụ POS/KDS/Kho/Lương)   │
│  [db.mjs]        (Khởi tạo 41 bảng SQLite WAL, migration, syncPayroll)     │
│  [seed.mjs]      (Bộ nạp dữ liệu chuẩn từ Excel 54 sheet -> SQLite)        │
│  [xlsxReader.mjs](Trình đọc tệp .xlsx thuần ES Modules không phụ thuộc)    │
└──────────────────────────────────┬─────────────────────────────────────────┘
                                   │ SQLite WAL Transaction (node:sqlite)
                                   ▼
┌────────────────────────────────────────────────────────────────────────────┐
│  TẦNG 3: DỮ LIỆU & TÀI NGUYÊN TĨNH (DATA & ASSETS — data/, public/)        │
│                                                                            │
│  data/bepviet.sqlite            (41 bảng: 5.892 đơn, 89 NL, 21 NS, 80 KH)  │
│  data/Bep_Viet_POS_Du_Lieu.xlsx (Bộ dữ liệu gốc đối soát 54 sheet)         │
│  data/Danh_sach_mon_an.xlsx     (Danh mục 30 món ăn chuẩn 3 miền)          │
│  public/images/dishes/          (30 ảnh món ăn thực tế + favicon.svg)      │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Bản đồ Chi tiết Toàn bộ 21 Tệp Mã nguồn Theo Logic

### A. Tầng Giao diện — Frontend (`src/` — 17 tệp, `19.325` dòng)

#### A1. Khởi tạo & Cấu hình Giao diện gốc
| Tệp mã nguồn | Quy mô | Vai trò & Trách nhiệm logic |
| :--- | :---: | :--- |
| `src/main.jsx` | 10 dòng | Điểm khởi chạy React DOM, gắn `<App />` vào phần tử `#root` của `index.html`. |
| `src/App.jsx` | 209 dòng | Điều phối toàn ứng dụng: quản lý phiên đăng nhập 7 vai trò, nạp dữ liệu khởi tạo `/api/bootstrap`, thanh chuyển phân hệ đáp ứng đa thiết bị, bảng tài khoản demo, trạng thái ngôn ngữ & thông báo toast. |
| `src/index.css` | 343 dòng | Cấu hình Tailwind CSS v4, hệ thống biến giao diện thương hiệu Bếp Việt (`#0B5B33`, `#FBF8F3`), hiệu ứng chuyển động mượt và quy tắc in hóa đơn nhiệt `@media print`. |

#### A2. Thư viện Tiện ích & Giao tiếp API (`src/lib/`)
| Tệp mã nguồn | Quy mô | Vai trò & Trách nhiệm logic |
| :--- | :---: | :--- |
| `src/lib/api.js` | 77 dòng | Bọc `fetch` chuẩn hóa (`apiGet`, `apiPost`, `apiPatch`, `apiDelete`), định dạng tiền tệ VNĐ (`formatVND`), ngày giờ Việt Nam (`formatShortDate`) và xử lý lỗi HTTP thống nhất. |
| `src/lib/i18n.js` | 341 dòng | Bộ từ điển song ngữ **Tiếng Việt (`vi`)** / **Tiếng Anh (`en`)** phục vụ chuyển đổi ngôn ngữ trực tiếp trên phân hệ Khách hàng và Cài đặt hệ thống. |

#### A3. Thành phần Dùng chung (`src/components/`)
| Tệp mã nguồn | Quy mô | Vai trò & Trách nhiệm logic |
| :--- | :---: | :--- |
| `src/components/SharedUI.jsx` | 1.700 dòng | Bộ UI cốt lõi dùng chung cho cả 7 phân hệ: `PortalShell` (bố cục sidebar + header `@container`), `FormattedNumberInput`, biểu đồ SVG (`AreaLineChart`, `DonutChart`), `VietQRModal`, `PrintableReceiptModal`, thanh thông báo & hộp thoại xác nhận. |
| `src/components/WeeklyShiftCalendar.jsx` | 837 dòng | Ma trận lịch phân ca 7 ngày (Ca Sáng `07:00–15:00`, Ca Tối `15:00–23:00`), trực quan hóa trạng thái slot (`10–18 người/ca`), hỗ trợ đăng ký ca, đổi ca và xem nhân sự trực theo ngày. |
| `src/components/AttendanceBoard.jsx` | 495 dòng | Bảng giám sát lịch sử Check-in / Check-out toàn quán theo ca làm việc, lọc theo ngày và theo từng nhân sự. |
| `src/components/ShiftDutyWorkspace.jsx` | 462 dòng | Không gian **Chấm công & Trực ca** thống nhất cho các vai trò vận hành: Check-in/Check-out cá nhân, **Checklist ca trực theo đúng chức danh** và **Bảng lương cá nhân** tách theo kỳ tháng. |
| `src/components/FeedbackWorkspace.jsx` | 414 dòng | Hộp thư góp ý & phản ánh nội bộ/khách hàng: gửi góp ý mới, theo dõi trạng thái xử lý và đọc phản hồi từ Chủ quán. |

#### A4. 7 Phân hệ Nghiệp vụ Theo Vai trò (`src/portals/`)
| Tệp mã nguồn | Vai trò | Quy mô | Nhóm chức năng chính |
| :--- | :--- | :---: | :--- |
| `src/portals/OwnerPortal.jsx` | **Chủ quán** | 4.307 dòng | Tổng quan KPI, Báo cáo KQKD & Dòng tiền 50/50 (quy đổi trước VAT & DV khớp 0 đ), Target & KPI Hub, Nhân sự & Bảng lương đồng bộ sổ quỹ, Thực đơn/Bàn, Khách hàng RFM, Voucher, Duyệt đề xuất, Cài đặt hệ thống. |
| `src/portals/CustomerPortal.jsx` | **Khách hàng** | 3.737 dòng | Trang chủ giới thiệu Bếp Việt, Thực đơn 30 món lọc theo vùng miền & danh mục, Đánh giá 1–5★, Khuyến mãi & Tích điểm thành viên (`50đ = 1 điểm`), Giỏ hàng đa kênh (Tại quán/Mang đi/Giao hàng), Gọi nhân viên tại bàn & Theo dõi đơn. |
| `src/portals/ManagerPortal.jsx` | **Quản lý** | 2.641 dòng | Điều hành 20 bàn & quân số ca, Lịch & Phân ca tuần (modal cấu hình giới hạn slot `10–18 người/ca`), Duyệt đăng ký/đổi ca, Chấm công toàn quán, Quản lý thực đơn, Giám sát tồn kho 89 nguyên liệu & Lập phiếu đặt mua PO, Đề xuất lên Chủ quán. |
| `src/portals/CashierPortal.jsx` | **Thu ngân** | 1.263 dòng | Tổng quan thu ngân, Xác nhận thanh toán Tiền mặt / VietQR & in hóa đơn, Lịch sử giao dịch, Quản lý sổ quỹ Thu – Chi, Chốt ca đối chiếu két tiền mặt (`Δ = Thực tế − Dự kiến`) và Tổng kết tháng. |
| `src/portals/StaffPortal.jsx` | **Nhân viên phục vụ** | 1.194 dòng | Sơ đồ 20 bàn trực quan, Nhập đơn POS 3 kênh, Tiếp nhận & xác nhận đơn web/QR, Chuông gọi bàn, Theo dõi món hoàn thành từ Bếp KDS, Phối hợp thanh toán và Đăng ký ca tuần. |
| `src/portals/KitchenPortal.jsx` | **Đầu bếp (KDS)** | 1.169 dòng | Màn hình KDS 4 cột (`Đơn mới` → `Đã nhận` → `Đang chế biến` → `Hoàn thành`), Bếp chính phân công Bếp phụ, kích hoạt trừ kho định lượng tự động khi hoàn thành món, Checklist thích ứng Bếp chính/Bếp phụ. |
| `src/portals/SupportPortal.jsx` | **Bảo vệ & Tạp vụ** | 126 dòng | Tích hợp gọn không gian Chấm công & Trực ca, Checklist chuyên biệt cho Bảo vệ (bãi xe/an ninh) và Tạp vụ (vệ sinh/chén đĩa), Bảng lương cá nhân, Lịch ca và Góp ý kiến. |

---

### B. Tầng Xử lý Nghiệp vụ — Backend (`server/` — 4 tệp, `6.042` dòng)

| Tệp mã nguồn | Quy mô | Vai trò & Các nhóm logic chính |
| :--- | :---: | :--- |
| `server/index.mjs` | 3.676 dòng | Máy chủ **Express 5** (`http://localhost:3001`) tích hợp 69 RESTful API endpoints chia theo 9 nhóm nghiệp vụ: `(1)` Xác thực & Bootstrap, `(2)` Khách hàng & Đặt món / Voucher / Điểm 60 phút, `(3)` POS Nhân viên & Sơ đồ bàn / Chuông gọi bàn, `(4)` Điều phối Bếp KDS & Trừ kho định lượng tự động, `(5)` Thu ngân, Sổ quỹ & Chốt ca tiền mặt, `(6)` Phân ca cứng `10–18 người/ca`, Chấm công & Bảng lương động, `(7)` Quản lý Thực đơn, Kho 89 NL & Phiếu nhập PO, `(8)` Chủ quán Dashboard, KQKD, RFM & Dự báo 7 ngày, `(9)` Phục vụ tĩnh SPA từ `dist/` & `public/images/`. |
| `server/db.mjs` | 1.177 dòng | Quản lý kết nối SQLite (`node:sqlite`, bật chế độ `WAL` và `foreign_keys = ON`), khởi tạo đủ **41 bảng quan hệ**, tự động di trú cột thuế `VAT 8%` + `DV 2%`, đồng bộ tự động quỹ lương vào sổ quỹ (`syncPayrollCashbook`) và đồng bộ cấu hình hệ thống. |
| `server/seed.mjs` | 1.014 dòng | Bộ khởi tạo dữ liệu sạch (`npm run seed`): đọc đồng bộ bộ dữ liệu Excel **54 sheet** (`data/Bep_Viet_POS_Du_Lieu.xlsx`) nạp toàn bộ 5.892 đơn hàng, 17.429 dòng món, 193 định lượng công thức, 89 nguyên liệu, 21 nhân sự, 80 khách hàng và 5.729 bút toán sổ quỹ vào `data/bepviet.sqlite`. |
| `server/xlsxReader.mjs` | 175 dòng | Bộ giải nén & phân tích cú pháp tệp `.xlsx` thuần JavaScript (dùng `node:zlib` tích hợp), loại bỏ hoàn toàn sự phụ thuộc vào thư viện đọc Excel bên thứ ba. |

---

### C. Tầng Dữ liệu, Tài nguyên & Tài liệu (`data/`, `public/`, `docs/`)

| Đường dẫn | Nội dung |
| :--- | :--- |
| `data/bepviet.sqlite` | Cơ sở dữ liệu quan hệ SQLite (41 bảng) đã thực hiện `WAL checkpoint` đầy đủ, sẵn sàng chạy ngay không cần nạp lại. |
| `data/Bep_Viet_POS_Du_Lieu.xlsx` | Bộ dữ liệu gốc 54 sheet dùng để đối soát 0 sai lệch và khôi phục dữ liệu (`npm run seed`). |
| `data/Danh_sach_mon_an.xlsx` | Danh mục chuẩn 30 món ăn, đồ uống, tráng miệng 3 miền. |
| `public/images/dishes/` | 30 ảnh món ăn thực tế đặt tên theo mã món (`MC01–MC12`, `MP01–MP07`, `NU01–NU06`, `TM01–TM05`). |
| `docs/diagrams/` | 4 sơ đồ thiết kế hệ thống: `01_kien_truc_3_tang.png`, `02_use_case_tong_quat.png`, `03_quy_trinh_nghiep_vu.png`, `04_so_do_erd.png`. |
| `package.json`, `vite.config.js`, `index.html` | Cấu hình phụ thuộc npm, lệnh chạy (`dev`, `build`, `start`, `seed`) và cấu hình đóng gói Vite 6 + Tailwind CSS v4. |

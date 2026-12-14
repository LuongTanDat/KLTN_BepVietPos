# Xây dựng Website Quản lý Quán ăn – Thương hiệu Bếp Việt (Bếp Việt POS)

> **Khóa luận Tốt nghiệp** – Khoa Công nghệ Thông tin – Trường Đại học Nguyễn Tất Thành  
> **Đề tài:** Xây dựng website quản lý quán ăn • **Sinh viên:** Lương Tấn Đạt (`2311554085`) • **GVHD:** ThS. Vương Xuân Chí

Hệ thống Website đặt món trực tuyến & Quản lý vận hành quán ăn **Full-Stack** dành cho **Thương hiệu Bếp Việt** (*Ẩm thực Việt – Trọn vị nhà*). Hệ thống đồng bộ 100% hai chiều giữa cơ sở dữ liệu SQLite (`data/bepviet.sqlite`, 41 bảng) và bộ dữ liệu Excel **54 sheet** (`data/Bep_Viet_POS_Du_Lieu.xlsx`), phục vụ đồng bộ **7 phân hệ người dùng**, **30 món ăn kèm ảnh thực tế**, **20 bàn ăn**, **21 nhân sự** và **89 nguyên liệu kho**.

---

## 1. Công nghệ & Ngôn ngữ sử dụng

| Hạng mục | Công nghệ / Ngôn ngữ | Phiên bản / Ghi chú |
| :--- | :--- | :--- |
| **Ngôn ngữ lập trình** | JavaScript (ES Modules – `.jsx`, `.mjs`), HTML5, CSS3, SQL (SQLite) | Chuẩn ECMAScript hiện đại (`"type": "module"`) |
| **Frontend Framework** | React & React DOM | `React 19.1` |
| **Build Tool & Dev Server** | Vite + `@vitejs/plugin-react` | `Vite 6.3+` (HMR nhanh, đóng gói production vào `dist/`) |
| **Giao diện & Responsive** | Tailwind CSS v4 (`@tailwindcss/vite`) | Hỗ trợ CSS Container Queries (`@container`), tối ưu tự động cho Mobile (`390px`), Tablet/Split-pane (`600–768px`) và Desktop (`1440–1920px`) |
| **Biểu tượng (Icons)** | Lucide React | `lucide-react 0.511` |
| **Biểu đồ & Trực quan hóa** | SVG Charts tự xây dựng (`AreaLineChart`, `DonutChart`) | Nhẹ, sắc nét, tương tác trực tiếp không phụ thuộc thư viện nặng |
| **Backend & REST API** | Node.js + Express | `Node.js v24` (`>= v22.5`), `Express 5.1` |
| **Cơ sở dữ liệu** | SQLite tích hợp sẵn (`node:sqlite` – `DatabaseSync`) | Chạy trực tiếp trên `data/bepviet.sqlite` (chế độ WAL), không cần cài dịch vụ DB ngoài |
| **Xử lý dữ liệu Excel** | Trình đọc `.xlsx` thuần (`server/xlsxReader.mjs`) + đồng bộ 54 sheet | Đọc/nạp toàn bộ dữ liệu từ `data/Bep_Viet_POS_Du_Lieu.xlsx` |
| **Đa ngôn ngữ giao diện** | Tiếng Việt (`vi-VN`, mặc định) & Tiếng Anh (`en-US`) | Chuyển đổi nhanh trên giao diện Khách hàng và mục Cài đặt |
| **Tiện ích phát triển** | `concurrently` | Chạy song song Express API (`3001`) và Vite Dev (`5173`) |

---

## 2. Danh sách 7 Nhóm người dùng & Tài khoản đăng nhập

Mật khẩu mặc định của tất cả tài khoản demo là **`123`** (có thể chuyển nhanh ngay trên thanh trên cùng hoặc mở **Bảng tài khoản**).

| STT | Nhóm người dùng | Tên đăng nhập | Mật khẩu | Hồ sơ ca tiêu biểu |
| :-: | :--- | :---: | :---: | :--- |
| 1 | **Chủ quán** | `admin` | `123` | Lê Minh Khang (`NV001`) |
| 2 | **Quản lý** | `Quanly` | `123` | Trần Thu Hà (`NV002`), Nguyễn Hữu Tín (`QL002`) |
| 3 | **Nhân viên** | `Nhanvien` | `123` | 6 Nhân viên phục vụ (`NV003`..`NV008`) |
| 4 | **Đầu bếp** | `Daubep` | `123` | 2 Bếp chính (`BP001`–`BP002`) & 4 Bếp phụ (`BA001`–`BA004`) |
| 5 | **Thu ngân** | `Thungan` | `123` | 2 Thu ngân (`TN001`–`TN002`) |
| 6 | **Bảo vệ & Tạp vụ** | `Baovetapvu` | `123` | 2 Bảo vệ (`BV001`–`BV002`) & 2 Tạp vụ (`TV001`–`TV002`) |
| 7 | **Khách hàng** | `Khachhang` *(hoặc `KH001`..`KH080`)* | `123` | Khách thành viên tích điểm & khách vãng lai |

---

## 3. Chức năng chi tiết của từng nhóm người dùng

### 3.1. Chủ quán (`src/portals/OwnerPortal.jsx`)
- **Tổng quan kinh doanh:** Theo dõi doanh thu thuần, đơn hoàn thành, tỷ lệ đạt mục tiêu (Target), tổng chi, biểu đồ doanh thu theo khoảng ngày & dự báo 7 ngày tới, biểu đồ trạng thái đơn hàng, Top 5 món bán chạy, chi phí nguyên liệu theo nhóm (kèm giải thích giá vốn **COGS** & **Lãi gộp**), nhật ký hoạt động gần nhất.
- **Tài chính:**
  - **Báo cáo Kết quả Kinh doanh & Dòng tiền** và **Bảng chi tiết Thu nhập − Chi tiêu = Lợi nhuận** (tách rõ doanh thu món thuần, thuế GTGT VAT 8% thu hộ, phí dịch vụ 2%, doanh thu theo 3 kênh Tại quán / Mang đi / Giao hàng, chi nguyên liệu, chi lương, mặt bằng, vận hành, lợi nhuận trước & sau trừ VAT thu hộ).
  - **Chi tiết phiếu chi:** Lọc theo phương thức thanh toán, tìm kiếm và sắp xếp toàn bộ chứng từ chi.
- **Mục tiêu tháng (Target & KPI Hub):** Thiết lập mục tiêu doanh thu, số đơn, lợi nhuận, giá trị đơn trung bình; đặt mục tiêu số lượng bán theo từng món; theo dõi & thưởng KPI nhân sự gắn trực tiếp vào bảng lương.
- **Nhân sự & Lương:** Quản lý danh sách 21 nhân sự, chỉnh sửa thông tin, vị trí, quy tắc ca và đơn giá/ca.
- **Chấm công nhân sự:** Giám sát lịch sử Check-in / Check-out toàn quán theo ca Sáng / Ca Tối.
- **Bảng lương:** Tính lương theo kỳ công, điều chỉnh thưởng KPI trực tiếp và tự động đồng bộ chi phí lương vào Sổ thu chi.
- **Thực đơn & Bàn ăn:** Quản lý 30 món ăn (giá bán, giá vốn, trạng thái, hình ảnh), thêm/xóa và phân khu 20 bàn ăn (Trong nhà / Sân vườn).
- **Khách hàng RFM & Voucher / Tích điểm:** Phân nhóm khách hàng (VIP, Trung thành, Tiềm năng, Nguy cơ rời bỏ), tạo/bật/tắt mã Voucher theo ngày hoặc giới hạn lượt dùng.
- **Đề xuất Quản lý & Hộp thư Góp ý:** Xét duyệt/phản hồi đề xuất từ Quản lý và đọc/trả lời góp ý từ nhân viên & khách hàng.
- **Cài đặt hệ thống:** Cấu hình tên thương hiệu, địa chỉ, hotline, giờ mở cửa 2 ca, thuế suất VAT (%), phí dịch vụ (%), tỷ lệ tích/đổi điểm và ngôn ngữ.

### 3.2. Quản lý (`src/portals/ManagerPortal.jsx`)
- **Tổng quan vận hành:** Trung tâm điều hành trực tiếp tình trạng 20 bàn ăn, số món đang bán, quân số trực trong ngày, cảnh báo tồn kho nguyên liệu và nhật ký thao tác.
- **Chấm công & Trực ca:** Check-in / Check-out ca trực cá nhân, lịch sử chấm công, **Checklist ca trực (Quản lý)** lưu trạng thái riêng và **Bảng lương cá nhân** tách theo tháng (`Tháng 11: 07/11–30/11`, `Tháng 12: 01/12–Hiện tại`).
- **Lịch & Phân ca tuần:** Ma trận phân ca 7 ngày (Ca Sáng / Ca Tối), kiểm tra tự động quy tắc cứng **10–18 người/ca**, chỉnh sửa giới hạn slot tối đa và thêm/gỡ nhân sự trực tiếp.
- **Đăng ký ca của tôi & Duyệt đăng ký ca:** Xem lịch trực cá nhân, đăng ký nhận ca hoặc đổi ca Sáng ↔ Tối giữa các Quản lý; duyệt/từ chối yêu cầu đăng ký & đổi ca của toàn bộ nhân viên.
- **Chấm công toàn quán:** Theo dõi tình trạng Check-in / Check-out thực tế của toàn bộ 20 nhân sự vận hành.
- **Quản lý thực đơn:** Thêm món ăn/đồ uống mới (hỗ trợ tải ảnh món), cập nhật giá bán, giá vốn và trạng thái `Đang bán` / `Tạm hết`.
- **Nguyên liệu & Kho / Đặt mua thực phẩm / Nhà cung cấp:** Giám sát tồn kho 89 nguyên liệu, cảnh báo sắp hết/hết hàng, lập phiếu đặt mua thực phẩm (PO) tự động cộng tồn kho và ghi nhận phiếu chi vào sổ quỹ.
- **Đề xuất & Góp ý kiến:** Gửi đề xuất nhân sự/lương thưởng/thiết bị/món mới và phản ánh vận hành lên Chủ quán.

### 3.3. Nhân viên (`src/portals/StaffPortal.jsx`)
- **Tổng quan POS:** Sơ đồ 20 bàn trực quan theo trạng thái (`Trống`, `Chờ xác nhận`, `Đang phục vụ`, `Cần dọn`), dọn bàn nhanh và nhập đơn POS tại quán / mang đi / giao hàng.
- **Chấm công & Trực ca:** Check-in / Check-out cá nhân, **Checklist ca trực (Nhân viên phục vụ)** và **Bảng lương cá nhân** theo tháng.
- **Đơn hàng đang mở:** Tiếp nhận đơn khách đặt qua web/QR bàn, xác nhận đơn, gửi đơn xuống Bếp KDS hoặc hủy đơn (tự động hoàn điểm & lượt voucher nếu có).
- **Chuông gọi bàn:** Nhận và đánh dấu xử lý yêu cầu gọi nhân viên trực tiếp từ bàn khách.
- **Món từ Bếp KDS:** Theo dõi tiến độ nấu từng đơn và nhận thông báo ngay khi Bếp hoàn thành món để mang phục vụ.
- **Chờ thanh toán:** Phối hợp với Thu ngân xác nhận tiền mặt / VietQR và in hóa đơn cho khách.
- **Lịch & Đăng ký ca / Lịch sử cá nhân / Góp ý kiến:** Xem lịch tuần có màu trạng thái (`Đăng ký thành công`, `Đã đăng ký`, `Còn slot`, `Hết slot`), đăng ký ca trống, xem lịch sử đơn đã xử lý và gửi góp ý.

### 3.4. Đầu bếp (`src/portals/KitchenPortal.jsx`)
- **Bảng KDS Bếp (4 cột trực tuyến):** `Đơn mới` → `Đã nhận` → `Đang chế biến` → `Hoàn thành`, hiển thị thời gian chờ, ghi chú đặc biệt từng món, hỗ trợ **Bếp chính** phân công đơn cho **Bếp phụ** và tự động trừ kho nguyên liệu theo định lượng công thức khi hoàn thành.
- **Chấm công & Trực ca:** Check-in / Check-out cá nhân, **Checklist ca trực tự động thay đổi theo chức danh** (`Bếp chính` hoặc `Bếp phụ`) và **Bảng lương cá nhân** theo tháng.
- **Các tab chuyên biệt:** Lọc nhanh `Đơn mới chờ nhận`, `Đang chế biến`, `Món hoàn thành`.
- **Lịch ca Bếp & Yêu cầu đổi lịch / Đăng ký ca:** Bếp chính (ca cố định) gửi yêu cầu đổi lịch lên Quản lý; Bếp phụ đăng ký nhận các ca còn trống slot.
- **Góp ý kiến:** Phản ánh chất lượng nguyên liệu, thiết bị bếp và quy trình chế biến gửi Chủ quán.

### 3.5. Thu ngân (`src/portals/CashierPortal.jsx`)
- **Tổng quan thu ngân:** Theo dõi tiền mặt trong ngày, chuyển khoản VietQR, đơn chờ xác nhận, chênh lệch chốt ca gần nhất, form chốt ca nhanh và 10 giao dịch vừa xác nhận gần nhất.
- **Chấm công & Trực ca:** Check-in / Check-out cá nhân, **Checklist ca trực (Thu ngân)** và **Bảng lương cá nhân** theo tháng.
- **Chờ xác nhận thanh toán:** Đối chiếu tiền mặt / mã VietQR, xác nhận thanh toán, phản hồi tự động cho Nhân viên và in hóa đơn nhiệt.
- **Lịch sử giao dịch:** Tra cứu chi tiết mã giao dịch, phương thức thanh toán, VAT 8% + Phí DV 2% và người thu.
- **Quản lý thu chi (Sổ quỹ):** Theo dõi dòng tiền Thu – Chi và lập phiếu thu/chi phát sinh trong ca.
- **Chốt ca & Đối chiếu két tiền mặt:** Tự động tính tồn quỹ tiền mặt dự kiến (`Đầu ca + Thu tiền mặt − Chi tiền mặt`), nhập tiền kiểm đếm thực tế và ghi nhận chênh lệch bàn giao.
- **Tổng kết tháng / Đăng ký ca làm / Góp ý kiến:** Báo cáo tổng kết thu chi tháng, đăng ký ca tuần và gửi góp ý.

### 3.6. Bảo vệ & Tạp vụ (`src/portals/SupportPortal.jsx`)
- **Chấm công & Trực ca:** Check-in / Check-out cá nhân, lịch sử chấm công, **Checklist ca trực riêng cho Bảo vệ** (bãi xe, thẻ xe, tuần tra an ninh) và **Tạp vụ** (vệ sinh sảnh, rửa & tiệt trùng chén đĩa), cùng **Bảng lương cá nhân** theo tháng.
- **Lịch & Đăng ký ca:** Xem lịch phân ca 7 ngày và đăng ký ca Bảo vệ / Tạp vụ còn trống slot.
- **Lịch sử chấm công & Góp ý kiến:** Tra cứu chi tiết lượt Check-in/Check-out, tổng thời lượng làm việc và gửi góp ý về dụng cụ/bãi xe/ca trực.

### 3.7. Khách hàng (`src/portals/CustomerPortal.jsx`)
- **Trang chủ & Giới thiệu:** Giới thiệu không gian, câu chuyện ẩm thực 3 miền, món nổi bật và thông tin liên hệ của Thương hiệu Bếp Việt.
- **Thực đơn 30 món:** Tìm kiếm, lọc theo danh mục & vùng miền (Miền Bắc / Miền Trung / Miền Nam), xem chi tiết nguyên liệu định lượng, đánh giá sao (1–5★) và bình luận thực tế.
- **Khuyến mãi & Thành viên:** Xem mã Voucher hiện hành (`BV5K`, `BV10K`, ...), quản lý tài khoản thành viên (`KH001`..`KH080`), số điểm khả dụng và hạng thành viên.
- **Giỏ hàng & Đặt món:** Chọn ăn tại bàn (chọn số bàn), mang đi hoặc giao hàng; áp dụng đồng thời **Voucher + Điểm tích lũy**, hiển thị minh bạch tạm tính, VAT 8%, Phí DV 2% và thanh toán Tiền mặt / VietQR.
- **Đơn hàng của tôi & Tiện ích tại bàn:** Theo dõi trạng thái đơn theo thời gian thực (`Chờ xác nhận` → `Đang chế biến` → `Hoàn thành`), bấm **Gọi nhân viên tại bàn**, đánh giá món ăn và gửi góp ý trực tiếp cho quán.

---

## 4. Quy tắc Nghiệp vụ Cốt lõi

1. **Luồng vận hành khép kín:** Khách đặt món ➔ Nhân viên xác nhận & nhập POS ➔ Thu ngân xác nhận Tiền mặt / VietQR ➔ Nhân viên gửi Bếp ➔ Bếp KDS chế biến & tự động trừ kho theo công thức định lượng ➔ Nhân viên phục vụ ➔ Hệ thống tự động ghi nhận điểm thưởng.
2. **Quy tắc phân ca cứng mỗi ca (Ca Sáng `07:00–15:00`, Ca Tối `15:00–23:00`):**
   - **Tối thiểu (`10 người/ca`):** `1 Quản lý`, `1 Thu ngân`, `1 Đầu bếp`, `2 Bếp phụ`, `3 Nhân viên`, `1 Bảo vệ`, `1 Tạp vụ`.
   - **Tối đa (`18 người/ca`):** `1 Quản lý`, `1 Thu ngân`, `2 Đầu bếp`, `4 Bếp phụ`, `6 Nhân viên`, `2 Bảo vệ`, `2 Tạp vụ`.
3. **Chính sách thuế, phí & thành viên:**
   - Thuế GTGT (**VAT 8%**) thu hộ kê khai nộp ngân sách + Phí dịch vụ (**2%**).
   - Tích điểm: `50 VNĐ = 1 điểm` • Quy đổi: `1 điểm = 1 VNĐ` • Điểm mới mở khóa sau **60 phút** • Cho phép dùng đồng thời **Voucher + Điểm cũ**.
4. **Thanh điều hướng thông minh (Container-Aware Responsive):** Khi thu hẹp chiều ngang màn hình (điện thoại hoặc chia đôi cửa sổ), thanh chuyển phân hệ và thanh công cụ header tự động thu gọn sang dạng **chỉ hiển thị biểu tượng (icon)** kèm tooltip, đảm bảo luôn nằm trên 1 hàng duy nhất, không rớt dòng hay che khuất nội dung.

---

## 5. Cấu trúc thư mục & Phân tầng logic mã nguồn

Hệ thống được tổ chức chuẩn theo **kiến trúc 3 tầng** gồm **21 tệp mã nguồn** (`25.367` dòng code — xem phân tích chi tiết từng tệp tại [docs/CAU_TRUC_MA_NGUON.md](docs/CAU_TRUC_MA_NGUON.md)):

```text
KLTN_BepVietPos/
├── src/                                  # TẦNG 1: Frontend SPA (React 19 + Vite 6 + Tailwind v4 — 17 tệp)
│   ├── main.jsx                          # Điểm khởi chạy React DOM
│   ├── App.jsx                           # Điều phối phiên đăng nhập & chuyển đổi 7 phân hệ
│   ├── index.css                         # Thiết kế thương hiệu, animation & @media print hóa đơn
│   ├── lib/                              # Thư viện tiện ích dùng chung
│   │   ├── api.js                        # HTTP client (GET/POST/PATCH/DELETE) & định dạng tiền/ngày
│   │   └── i18n.js                       # Từ điển song ngữ Tiếng Việt / Tiếng Anh
│   ├── components/                       # 5 thành phần giao diện tái sử dụng xuyên suốt
│   │   ├── SharedUI.jsx                  # PortalShell (@container), biểu đồ SVG, VietQR & in hóa đơn
│   │   ├── WeeklyShiftCalendar.jsx       # Ma trận lịch phân ca 7 ngày & ràng buộc 10–18 người/ca
│   │   ├── AttendanceBoard.jsx           # Bảng giám sát Check-in / Check-out toàn quán
│   │   ├── ShiftDutyWorkspace.jsx        # Chấm công, Checklist theo vai trò & Bảng lương cá nhân
│   │   └── FeedbackWorkspace.jsx         # Hộp thư góp ý & phản ánh nội bộ/khách hàng
│   └── portals/                          # 7 phân hệ nghiệp vụ tách biệt theo vai trò (RBAC)
│       ├── OwnerPortal.jsx               # Chủ quán: Dashboard, Tài chính 50/50, KPI, Lương, RFM
│       ├── ManagerPortal.jsx             # Quản lý: Điều hành bàn, Phân ca, Thực đơn, Kho 89 NL & PO
│       ├── StaffPortal.jsx               # Nhân viên: POS 20 bàn, Chuông gọi bàn, Món từ bếp KDS
│       ├── KitchenPortal.jsx             # Đầu bếp: Bảng KDS 4 cột & Tự động trừ kho định lượng
│       ├── CashierPortal.jsx             # Thu ngân: Tiền mặt/VietQR, Sổ quỹ & Chốt ca đối chiếu két
│       ├── SupportPortal.jsx             # Bảo vệ & Tạp vụ: Chấm công, Checklist riêng & Lịch ca
│       └── CustomerPortal.jsx            # Khách hàng: Thực đơn 30 món, Giỏ hàng, Voucher + Điểm 60p
├── server/                               # TẦNG 2: Backend RESTful API (Node.js v24 + Express 5 — 4 tệp)
│   ├── index.mjs                         # 69 RESTful API endpoints & Static server (cổng 3001)
│   ├── db.mjs                            # Lược đồ 41 bảng SQLite (WAL), migration & syncPayrollCashbook
│   ├── seed.mjs                          # Nạp dữ liệu chuẩn từ Excel 54 sheet vào SQLite
│   └── xlsxReader.mjs                    # Trình đọc tệp .xlsx thuần ES Modules không thư viện ngoài
├── data/                                 # TẦNG 3: Cơ sở dữ liệu & Đối soát Excel
│   ├── bepviet.sqlite                    # Cơ sở dữ liệu SQLite chính (đã WAL checkpoint sạch)
│   ├── Bep_Viet_POS_Du_Lieu.xlsx         # Bộ dữ liệu đối soát 54 sheet
│   └── Danh_sach_mon_an.xlsx             # Danh mục 30 món ăn chuẩn 3 miền
├── public/                               # Tài nguyên tĩnh
│   ├── favicon.svg                       # Biểu tượng thương hiệu Bếp Việt
│   └── images/dishes/                    # 30 hình ảnh món ăn thực tế (MC*, MP*, NU*, TM*)
├── docs/                                 # Tài liệu kỹ thuật & sơ đồ thiết kế hệ thống
│   ├── CAU_TRUC_MA_NGUON.md              # Bản đồ chi tiết logic từng tệp mã nguồn
│   └── diagrams/                         # 4 sơ đồ kiến trúc, Use Case, Quy trình & Core ERD
├── index.html                            # Khung HTML gốc nạp ứng dụng SPA
├── package.json & package-lock.json      # Khai báo phụ thuộc & kịch bản npm
├── vite.config.js                        # Cấu hình đóng gói Vite 6 + Tailwind CSS v4
└── README.md                             # Tài liệu tổng quan & hướng dẫn cài đặt
```

---

## 6. Hướng dẫn Cài đặt & Khởi chạy

> **Yêu cầu môi trường:** `Node.js >= 22.5` (khuyên dùng `Node.js v24+` để chạy `node:sqlite` ổn định).

1. **Cài đặt thư viện:**
   ```bash
   npm install
   ```
2. **Build giao diện Production:**
   ```bash
   npm run build
   ```
3. **Khởi chạy bản Production (1 cổng duy nhất tại `http://localhost:3001`):**
   ```bash
   npm start
   ```
4. **Chạy chế độ Phát triển (Express API `3001` + Vite HMR `5173`):**
   ```bash
   npm run dev
   ```
5. **Khôi phục dữ liệu gốc từ Excel vào SQLite (chỉ chạy khi muốn reset DB):**
   ```bash
   npm run seed
   ```

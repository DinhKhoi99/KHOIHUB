# Hướng dẫn Deploy KHOIHUB 0 Đồng (24/7, Không Cần Bật PC)

Kiến trúc Phương án 1 (**0 đồng, không cần thẻ ngân hàng**):
- **Backend (`services/api`):** Deploy Docker miễn phí lên **Render Free** (kèm sẵn `FFmpeg`, `FFprobe`, `Deno`, `yt-dlp`, bảo vệ mật khẩu và tự xóa file sau 20 phút).
- **Frontend (`apps/web`):** Deploy miễn phí 24/7 lên **Vercel** (hoặc **GitHub Pages**), nối thẳng tới Backend Render qua HTTPS.

---

## Bước 1 — Đẩy code lên GitHub
1. Mở **GitHub Desktop** → **File → Add Local Repository...** → chọn **`D:\app\TienLoi\KHOIHUB`** *(hoặc bản sạch `E:\GitHub\KHOIHUB`)* → bấm **Publish repository**.
2. Nên để repo tên `KHOIHUB` (có thể chọn **Public** nếu muốn dùng thêm GitHub Pages, hoặc **Private** nếu chỉ dùng Render + Vercel).

---

## Bước 2 — Deploy Backend lên Render Free (0 đồng, không cần thẻ)
1. Truy cập https://render.com → đăng nhập bằng tài khoản **GitHub** của bạn.
2. Bấm **New +** → chọn **Blueprint** → chọn repo `KHOIHUB` vừa đẩy lên.
3. Render sẽ tự đọc file `render.yaml` ở gốc dự án:
   - Mục **`KHOIHUB_ACCESS_TOKEN`**: nhập **mật khẩu bạn muốn đặt để chia sẻ cho bạn bè** (ví dụ: `KhoiHub2026!`).
   - Bấm **Apply** → chờ khoảng 3–5 phút để Render build Docker (có sẵn FFmpeg + Deno + yt-dlp).
4. Khi thấy trạng thái **Live**, copy URL Backend của bạn, dạng:
   `https://khoihub-api-xxxx.onrender.com`
5. Mở thử `https://khoihub-api-xxxx.onrender.com/api/v1/health` — thấy `"status": "ok"` là thành công!

---

## Bước 3 — Deploy Frontend lên Vercel (0 đồng, siêu nhanh, link đẹp)
1. Truy cập https://vercel.com → đăng nhập bằng tài khoản **GitHub**.
2. Bấm **Add New... → Project** → chọn repo `KHOIHUB` → bấm **Import**.
3. Chỉnh **2 mục duy nhất**:
   - **Root Directory:** bấm **Edit** → chọn **`apps/web`**.
   - **Environment Variables:** thêm 1 biến:
     - Name: `NEXT_PUBLIC_API_URL`
     - Value: `https://khoihub-api-xxxx.onrender.com` *(link Render ở Bước 2, không có dấu `/` ở cuối)*.
4. Bấm **Deploy** → chờ ~1–2 phút là có link riêng HTTPS dạng:
   `https://khoihub.vercel.app` (hoặc tên bạn chọn).

---

## Bước 4 — Gửi link cho bạn bè sử dụng
1. Gửi link **`https://khoihub.vercel.app`** + **mật khẩu** bạn đặt ở Bước 2 (`KHOIHUB_ACCESS_TOKEN`).
2. Bạn bè mở trên iPhone / Android / PC → nhập mật khẩu 1 lần → dán link YouTube / Facebook / TikTok → chọn chất lượng → tải xong bấm **Tải về thiết bị**!
3. **Lưu ý gói Free của Render:**
   - Sau 15 phút không có ai dùng, Render Free sẽ tạm ngủ; lần mở đầu tiên trang sẽ hiện dòng *"Đang đánh thức máy chủ KHOIHUB Cloud (~30–50 giây)..."* và tự kết nối lại.
   - File video tải xong được giữ **20 phút** để người dùng lưu về máy rồi tự xóa nhằm tránh đầy ổ đĩa miễn phí (`KHOIHUB_FILE_TTL_MINUTES=20`).
   - Giới hạn 1 tác vụ đồng thời và tối đa `1200 MB`/file để tránh tràn RAM 512 MB.
   - Vì dùng IP datacenter của Render, một số video YouTube có thể thỉnh thoảng yêu cầu xác minh bot; nếu cần tải 4K ổn định 100% ở nhà, vẫn dùng bản chạy trên PC Windows (`.\scripts\start.ps1`).

---

## Nâng cấp sau lên Phương án 2 (Oracle Cloud Always Free — 24/7 không ngủ)
Khi bạn đăng ký được **Oracle Cloud Always Free** (Ubuntu ARM VM):
1. Cài Docker trên VM Ubuntu.
2. Clone chính repo `KHOIHUB` này về VM, tạo `.env` chứa `KHOIHUB_ACCESS_TOKEN=...` và chạy:
   ```bash
   docker compose up -d --build
   ```
3. Trỏ Caddy HTTPS (hoặc Cloudflare Tunnel) tới cổng `8000` và cập nhật lại biến `NEXT_PUBLIC_API_URL` trên Vercel là xong — không cần sửa 1 dòng code nào!

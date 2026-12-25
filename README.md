# Secret Gift — Quay quà Giáng sinh

Game bốc quà ngẫu nhiên dành cho 30 người, dùng HTML, CSS và JavaScript thuần, kết nối Supabase REST API.

## Chạy local

Mở `index.html` qua một static server. Ví dụ nếu đã cài Python:

```bash
python -m http.server 8000
```

Truy cập http://localhost:8000. Không cần npm, Node.js hoặc build.

## Đưa lên GitHub Pages

1. Tạo repository trên GitHub và tải tất cả file trong ZIP lên thư mục gốc.
2. Vào Settings → Pages, chọn Deploy from a branch, branch main, thư mục / (root).
3. Chờ GitHub Pages tạo URL. Mở URL để chơi.

## Database

`config.js` đã được cấu hình bằng URL và publishable key của project Supabase hiện tại. Mọi bản triển khai dùng config này sẽ dùng chung bảng `secret_gift_2026_winners`.

- Nếu tiếp tục dùng database hiện tại, không chạy lại `schema.sql`. Với phiên bản cũ 20 món, chạy `upgrade_30_prizes.sql` một lần (giữ nguyên kết quả đã lưu).
- Nếu dùng một project Supabase mới, chạy `schema.sql` trong SQL Editor của project mới và thay URL cùng publishable key trong `config.js`.
- Tuyệt đối không đưa service_role/secret key vào frontend. Publishable key được thiết kế cho frontend. RLS và quyền cột giới hạn thao tác: đọc kết quả, gửi tên để quay; giải thưởng được gán trong database, không thể tự chọn, sửa hoặc xóa kết quả qua client.
- Game không có đăng nhập, chỉ kiểm tra trùng tên và không trùng giải. Không nên dùng cho hoạt động có giải thưởng giá trị cao hoặc cần xác minh danh tính.

## Cách dùng

- Trang chủ: nhập tên, quay nhanh và xem kết quả.
- Kết quả: bấm vào người trúng ở bảng bên phải hoặc trang tổng hợp để xem lại màn chúc mừng; không phát sinh lượt quay mới. Có tìm kiếm và tải CSV.
- Dùng `?demo=1` để trải nghiệm riêng trên trình duyệt, không ghi vào database thật.
- 30 món quà được định nghĩa trong `app.js` (PRIZES), hình minh họa nằm trong `gifts.png` và `gifts-extra.webp`; số lượng trong `schema.sql` đồng bộ với danh sách này.
"# GIFT4ECOM"

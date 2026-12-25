# Secret Gift Party v3.1

Web game Giáng sinh cho 30 người, mỗi người một món quà. HTML/CSS/JavaScript thuần, dùng Supabase để lưu quà, người chơi, quyền năng và lịch sử.

## Chạy ngay
- Giải nén file ZIP và upload đè toàn bộ các file lên thư mục gốc repository GIFT4ECOM.
- GitHub Pages: main, / (root). Nếu trình duyệt còn phiên bản cũ, tải lại (Ctrl+F5).
- Cấu hình Supabase hiện tại đã sẵn sàng. **Không cần chạy SQL lại**.
- Phiên bản 3 dùng bảng game mới, độc lập với phiên bản 2. Dữ liệu cũ được bảo toàn; dùng cùng URL web phiên bản 3 cho tất cả người chơi.
- Muốn thử mà không ghi dữ liệu thật: thêm `?demo=1` vào URL. Demo dùng danh mục thật nhưng lưu lượt quay và thao tác tại trình duyệt.

## Chơi
- Nhập tên và quay quà. Mọi hướng dẫn cần thiết sẽ xuất hiện theo tình huống trong game.
- Dùng trình duyệt ban đầu để xem và thao tác với kết quả của mình.

## Supabase
`game_schema.sql` là schema hoàn chỉnh (chạy một lần nếu chuyển sang project trống). Production hiện tại đã được khởi tạo.
- `secret_gift_game_prizes`: danh mục 30 món, tên, emoji, sprite, ảnh URL tùy chọn, trạng thái và giải đặc biệt.
- `secret_gift_game_players`: kết quả hiện tại, quyền năng, trạng thái đã dùng.
- `secret_gift_game_events`: lịch sử draw và các lần đổi/quay lại.
- Schema private chứa mã hóa quyền sở hữu và deck quyền năng; trình duyệt không đọc được.
- RPC dùng transaction lock, cập nhật gift ownership nguyên tử và bảo đảm UNIQUE prize_id. Các bảng công khai chỉ cấp quyền đọc; không cho phép tự sửa kết quả từ frontend.
- `config.js` dùng duy nhất publishable key. Không đưa service_role/secret key lên GitHub.

## Ghi nhận kiểm thử
- 30 request quay cùng lúc: 30 thành công, 30 quà khác nhau, 12 quyền năng, 1 Jackpot (6,009 giây).
- 12 quyền năng kích hoạt đồng thời: 12 thành công, vẫn đủ 30 quà độc nhất.
- Kiểm tra đủ 4 quyền năng, 42 lịch sử, chặn dùng lại, retry idempotent, chặn người không có mã sở hữu và chặn sửa trực tiếp bảng.
- Kiểm thử logic JavaScript bằng DOM mô phỏng: quay, đổi quà qua danh sách, jackpot, replay, lịch sử, trạng thái quyền đã sử dụng. Kiểm tra ảnh/chuyển động trên Chromium thực tế chưa thực hiện được trong môi trường hiện tại.

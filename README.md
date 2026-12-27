# My Extensions

Các extension VSCode tự viết cho riêng mình. Mỗi thư mục là một extension.

| Extension | Làm gì |
|---|---|
| [claude-usage-bar](claude-usage-bar/) | Hiện mức dùng gói Claude (`S · D · W`) ở thanh trạng thái |

## Cài trên máy mới

1. Tải repo về (hoặc `git clone`).
2. Bấm đúp `install.bat`. File này cài mọi `.vsix` trong các thư mục con.
3. Trong VSCode, chạy **Developer: Reload Window**.

Máy cần có VSCode với lệnh `code` trong `PATH`.

## Thêm extension mới

1. Tạo một thư mục mới cạnh `claude-usage-bar`.
2. Đóng gói ra file `.vsix` nằm ngay trong thư mục đó. `install.bat` sẽ tự tìm thấy.
3. Thêm một dòng vào bảng ở trên.

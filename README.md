# My Extensions

Các extension VSCode tự viết cho riêng mình. Mỗi thư mục là một extension.

| Extension | Làm gì | Tải về |
|---|---|---|
| [claude-usage-bar](claude-usage-bar/) | Hiện mức dùng gói Claude (`S · D · W`) ở thanh trạng thái | [**⬇ Tải .vsix**](https://github.com/phantranthelinh/my-extensions/raw/main/claude-usage-bar/claude-usage-bar.vsix) |

Repo đang riêng tư nên cần đăng nhập GitHub trên trình duyệt thì link mới tải được.

## Cài một extension

1. Bấm **⬇ Tải .vsix** ở bảng trên.
2. Trong VSCode, mở tab Extensions, bấm `...` ở góc trên, chọn **Install from VSIX...** rồi chọn file vừa tải.
3. Chạy **Developer: Reload Window**.

VSCode không tự cập nhật extension cài kiểu này. Khi có bản mới, tải và cài lại.

## Cài tất cả

1. Tải repo về (hoặc `git clone`).
2. Bấm đúp `install.bat`. File này cài mọi `.vsix` trong các thư mục con. Máy cần có lệnh `code` trong `PATH`.
3. Trong VSCode, chạy **Developer: Reload Window**.

## Thêm extension mới

1. Tạo một thư mục mới cạnh `claude-usage-bar`.
2. Đóng gói ra file `.vsix` nằm ngay trong thư mục đó, đặt tên trùng tên thư mục. `install.bat` sẽ tự tìm thấy.
3. Thêm một dòng vào bảng ở trên, với link tải:

   ```
   https://github.com/phantranthelinh/my-extensions/raw/main/<tên>/<tên>.vsix
   ```

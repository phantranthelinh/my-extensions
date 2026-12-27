# Claude Usage Bar

Xem nhanh mức dùng gói Claude ở góc phải thanh trạng thái: `S 30% · D 1.2% · W 5.5%`

| Chữ | Nghĩa |
|---|---|
| `S` | Giới hạn 5 giờ. Ẩn khi không có phiên đang tính |
| `D` | Hôm nay đã dùng bao nhiêu % của giới hạn tuần (tự tính từ `W`, về 0 lúc 0 giờ) |
| `W` | Giới hạn tuần, mọi model |

`D` màu xanh lá, `W` màu cam. `S` hoặc `W` từ 75% thì mục đó có nền vàng, từ 90% nền đỏ. Đổi màu chữ bằng `claudeUsageBar.daily` và `claudeUsageBar.weekly` trong `workbench.colorCustomizations`. Rê chuột để xem giờ reset và lúc số được lấy.

## Khi nào lấy số mới

- Mỗi 60 giây đọc lại `~/.claude.json` nếu file đổi (không gọi gì cả).
- Tự nhờ Claude Code chạy `/usage` khi số cũ quá 15 phút, cửa sổ đang được focus và Claude trên máy này có chạy từ lần lấy trước. Ngoài ra, khi `S` hoặc `W` vừa qua giờ reset thì làm mới một lần.
- **Bấm vào** để lấy ngay. Phần dùng trên web hay điện thoại hiện ra theo cách này.

Nếu một lần lấy số có tốn token, việc tự làm mới sẽ tắt và hiện biểu tượng cảnh báo. Bấm vào, chọn **Thử lại** nếu muốn chạy tiếp.

## Cài đặt

Bấm đúp `install.bat` ở thư mục gốc, hoặc chạy trong thư mục này:

```
code --install-extension claude-usage-bar.vsix --force
```

Rồi chạy **Developer: Reload Window**. Nếu không tìm thấy Claude Code, đặt đường dẫn `claude.exe` ở cài đặt `claudeUsageBar.claudePath`.

Sau khi sửa code, tăng `version` trong `package.json`, chạy `npm test` rồi `npm run package` để đóng gói lại.

## Lưu ý

Số được lấy từ mục `cachedUsageUtilization` trong `~/.claude.json` và lệnh `claude -p "/usage"`. Cả hai **không có trong tài liệu chính thức**, nên một bản cập nhật Claude Code có thể làm extension ngừng hoạt động. Extension không đọc token đăng nhập và không ghi vào file của Claude.

Máy cần có Claude Code đã đăng nhập bằng gói Claude.

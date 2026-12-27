# Claude Usage Bar: thiết kế

Ngày: 2026-12-27. Cỡ: nhỏ.

## Mục đích

Extension VSCode cho một người dùng, xem nhanh mức dùng gói Claude ở thanh trạng thái. Phải nhẹ và gần như không gọi API, vì các extension có sẵn gọi quá nhiều.

**Không làm:** biểu đồ, lịch sử, chi phí USD, nhiều tài khoản, đăng lên Marketplace.

**Coi là hỏng nếu:** tốn token của gói để đo mức dùng, đụng tới token đăng nhập, hoặc làm VSCode chậm đi.

## Hiển thị

```
S 30% · D 1.2% · W 5.5%
```

| Chữ | Nghĩa | Nguồn |
|---|---|---|
| `S` | Giới hạn 5 giờ | `five_hour`. Ẩn khi trống hoặc đã qua giờ reset |
| `D` | Hôm nay đã dùng bao nhiêu % của giới hạn tuần | Tự tính từ `W` |
| `W` | Giới hạn tuần, mọi model | `seven_day` |

- `D` chữ xanh lá, `W` chữ cam, `S` màu thường. Mỗi mục trên thanh trạng thái chỉ có một màu chữ, nên đây là ba mục đứng cạnh nhau, không có dấu `·` ở giữa. Số ưu tiên của chúng sát nhau (99.123, 99.122, 99.121) để mục của extension khác không chen vào giữa.
- Mọi chữ trên giao diện và README dùng tiếng Anh.
- Bấm vào: lấy số mới ngay, có icon xoay trong lúc chờ. Tự làm mới thì không hiện icon, để các mục khác không bị đẩy qua lại.
- Rê chuột: giờ reset của `S` và `W`, số được lấy lúc nào, `D` tính từ lúc nào.
- `S` hoặc `W` từ 75% thì mục đó có nền vàng, từ 90% nền đỏ. Đây là ngưỡng Claude Code ghi trong file.

## Các cách đã xem xét

| Cách | Đánh đổi |
|---|---|
| A. Chỉ đọc file | Không gọi gì thêm, nhưng số đứng yên hơn 20 phút khi Claude vẫn chạy |
| **B. Đọc file, số cũ thì nhờ Claude Code làm mới (đã chọn)** | Mỗi lần làm mới chạy một tiến trình khoảng 1,6 giây |
| C. Tự gọi API usage | Phải đọc token đăng nhập, API không có tài liệu chính thức |

Người dùng chọn B, tự làm mới mỗi 15 phút, và bấm vào khi cần số ngay. Đã duyệt ngày 2026-12-27, kèm phần bỏ qua làm mới khi Claude không chạy.

## Cách hoạt động

**Đọc số.** Mục `cachedUsageUtilization` trong `~/.claude.json`: `fetchedAtMs`, `accountUuid`, `utilization.five_hour`, `utilization.seven_day` (`utilization_precise`, nếu thiếu thì `utilization`; và `resets_at`). Mỗi 60 giây kiểm tra giờ sửa file, chỉ đọc lại khi file đổi. Không bao giờ ghi vào file này.

**Làm mới.** Chạy ngầm, không qua shell, không hiện cửa sổ, tối đa 30 giây:

```
claude -p "/usage" --model haiku --max-turns 1 --no-session-persistence
  --strict-mcp-config --setting-sources local --output-format json
```

Đo ngày 2026-12-27 với Claude Code 2.1.358: 1,6 giây, `total_cost_usd` 0, `num_turns` 0, `fetchedAtMs` được cập nhật, không để lại phiên.

- Tự chạy khi đủ cả ba: số cũ quá 15 phút, cửa sổ VSCode đang được focus, và Claude trên máy này có chạy kể từ lần lấy số trước.
- "Claude có chạy" nghĩa là có file phiên trong `~/.claude/projects/*/*.jsonl` được sửa sau `fetchedAtMs`. Lệnh làm mới không tạo file ở đó nên không tự kích hoạt lại chính nó.
- Ngoại lệ: `S` hoặc `W` vừa qua giờ reset thì vẫn làm mới một lần, dù Claude không chạy, vì số cũ đã sai.
- Phần dùng trên web hay điện thoại chỉ hiện khi bấm vào, hoặc khi Claude trên máy chạy lại.
- Các cửa sổ dùng chung một file khóa, nên mỗi lúc chỉ một cửa sổ làm mới.
- Lần tự chạy kế tiếp cách lần trước ít nhất 15 phút, kể cả khi lần trước lỗi.
- Bấm vào thì chạy ngay, trừ khi đang có một lần chạy dở.

**Tính `D`.** Mỗi lần có số mới, cộng phần `W` tăng thêm vào `D`. Sang ngày mới (0 giờ máy) thì `D` về 0.

- Tuần vừa reset (`resets_at` lệch hơn 1 giờ): phần tăng là toàn bộ `W` mới.
- `W` giảm trong cùng một tuần: phần tăng là 0.
- Lần đọc đầu tiên hoặc vừa đổi tài khoản: `D` bắt đầu từ 0.
- Phần dùng lúc VSCode đóng được tính vào ngày mở lại.

Trạng thái nằm trong một file JSON ở thư mục lưu trữ của extension. Mỗi `fetchedAtMs` chỉ tính một lần, nên nhiều cửa sổ không cộng trùng.

## Khi có lỗi

- **Lệnh lỗi, mất mạng, hoặc số không mới hơn:** giữ số cũ, làm mờ, thêm icon báo lỗi, ghi lý do khi rê chuột.
- **Lệnh có tốn token** (`num_turns` hoặc `total_cost_usd` lớn hơn 0, ví dụ sau một bản cập nhật Claude Code): tắt tự làm mới, chỉ còn đọc file, hiện icon cảnh báo. Bấm vào sẽ hỏi trước khi thử lại.
- **Không đọc được số trong file:** hiện `Claude –` và lý do khi rê chuột.

## Kỹ thuật (người viết tự quyết)

- JavaScript thuần, không thư viện, không bước build.
- `usage.js` chứa phần tính toán, test bằng `node --test`. `extension.js` lo phần VSCode.
- Tìm Claude ở `~/.local/bin/claude.exe`, rồi tới `PATH`. Có một cài đặt để chỉ đường dẫn khác.
- Đóng gói thành file `.vsix` và cài trên máy này.

## Rủi ro

Mục trong `~/.claude.json` và việc `/usage` chạy được với `-p` đều không có trong tài liệu chính thức. Một bản cập nhật Claude Code có thể làm hỏng extension. Phần "Khi có lỗi" giữ cho lúc đó không tốn token.

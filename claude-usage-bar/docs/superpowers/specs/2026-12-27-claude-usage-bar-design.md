# Claude Usage Bar: thiết kế

Ngày: 2026-12-27. Cỡ: nhỏ. Khớp với code bản 0.2.4.

## Mục đích

Extension VSCode cho một người dùng, xem nhanh mức dùng gói Claude ở thanh trạng thái. Phải nhẹ và gần như không gọi API, vì các extension có sẵn gọi quá nhiều.

**Không làm:** biểu đồ, lịch sử, chi phí USD, nhiều tài khoản, đăng lên Marketplace.

**Coi là hỏng nếu:** tốn token của gói để đo mức dùng, đụng tới token đăng nhập, hoặc làm VSCode chậm đi.

## Hiển thị

```
S 30%  D 1.2%  W 5.5%
```

| Chữ | Nghĩa | Màu | Nguồn |
|---|---|---|---|
| `S` | Giới hạn 5 giờ | Màu thường | `five_hour`. Ẩn khi trống hoặc đã qua giờ reset |
| `D` | Hôm nay đã dùng bao nhiêu % của giới hạn tuần | Xanh lá (`claudeUsageBar.daily`) | Tự tính từ `W` |
| `W` | Giới hạn tuần, mọi model | Cam (`claudeUsageBar.weekly`) | `seven_day`. Hiện `W –` khi trống hoặc đã qua giờ reset |

- **Ba mục riêng:** mỗi mục trên thanh trạng thái chỉ có một màu chữ. Số ưu tiên của chúng sát nhau (99.123, 99.122, 99.121) để mục của extension khác không chen vào giữa.
- **Màu:** nền tối dùng `#89D185` và `#FF9E4A`, nền sáng dùng `#2E7D32` và `#B84A00`. Trên theme có thanh trạng thái xanh dương thì khó đọc, README chỉ cách đổi trong `workbench.colorCustomizations`.
- **Sắp hết hạn mức:** `S` hoặc `W` từ 75% thì mục đó có nền vàng, từ 90% nền đỏ. Hai ngưỡng này đặt cố định trong code, bằng với ngưỡng Claude Code đang dùng.
- **Ngôn ngữ:** mọi chữ trên giao diện và README dùng tiếng Anh.
- **Trình đọc màn hình:** mỗi mục có nhãn đầy đủ, ví dụ "Claude weekly limit used today: 0.5%", kèm tình trạng lỗi nếu có.

**Rê chuột.** Cả ba mục hiện cùng một nội dung, dòng nào không có số thì bỏ hoặc ghi "no reading yet":

```
5-hour 30% · resets in 2h 10m (18:45)
Week 7.5% · resets in 1d 14h (Tue 07:00)
Today 0.5% · since 16:35
Updated 16:41 · Click to refresh
```

Giờ trong ngày thì chỉ ghi giờ, trong vòng 6 ngày thì thêm thứ, xa hơn thì ghi ngày và tháng (`3 Jan 07:00`).

**Icon.** Mỗi lúc nhiều nhất một icon, nằm ở mục đầu tiên đang hiện. Xếp theo thứ tự ưu tiên:

| Icon | Khi nào |
|---|---|
| Xoay | Đang lấy số vì người dùng bấm. Tự làm mới thì không hiện, để các mục khác không bị đẩy qua lại |
| Cảnh báo | Tự làm mới đang tắt vì lần chạy trước có tốn token, hoặc vì 3 lần liền không biết có tốn hay không |
| Lỗi | Lần lấy số gần nhất thất bại. Chữ chuyển sang xám |

**Icon của extension** (`icon.png`, hiện trong danh sách Extensions): hai vòng đo cùng màu với thanh trạng thái, vòng ngoài cam cho tuần, vòng trong xanh lá cho hôm nay. Không dùng logo Claude.

## Các cách đã xem xét

| Cách | Đánh đổi |
|---|---|
| A. Chỉ đọc file | Không gọi gì thêm, nhưng số đứng yên hơn 20 phút khi Claude vẫn chạy |
| **B. Đọc file, số cũ thì nhờ Claude Code làm mới (đã chọn)** | Mỗi lần làm mới chạy một tiến trình vài giây |
| C. Tự gọi API usage | Phải đọc token đăng nhập, API không có tài liệu chính thức |

Người dùng chọn B, tự làm mới mỗi 15 phút, và bấm vào khi cần số ngay. Đã duyệt ngày 2026-12-27, kèm phần bỏ qua làm mới khi Claude không chạy.

## Cách hoạt động

**Đọc số.** Mục `cachedUsageUtilization` trong `~/.claude.json`: `fetchedAtMs`, `accountUuid`, `utilization.five_hour`, `utilization.seven_day` (`utilization_precise`, nếu thiếu thì `utilization`; và `resets_at`). Kiểm tra giờ sửa file mỗi 60 giây, lúc khởi động và khi cửa sổ được focus, chỉ đọc lại khi file đổi. Không bao giờ ghi vào file này.

**Làm mới.** Chạy ngầm, không qua shell, không hiện cửa sổ, tối đa 30 giây:

```
claude -p "/usage" --model haiku --max-turns 1 --no-session-persistence
  --strict-mcp-config --setting-sources local --output-format json
```

Đo ngày 2026-12-27 với Claude Code 2.1.358: 1,6 đến 4,2 giây, `total_cost_usd` 0, `num_turns` 0, `fetchedAtMs` được cập nhật, không để lại phiên.

- Tự chạy khi đủ cả ba: số cũ từ 15 phút trở lên, cửa sổ VSCode đang được focus, và Claude trên máy này có chạy kể từ lần lấy số trước.
- "Claude có chạy" nghĩa là có file phiên trong `~/.claude/projects/*/*.jsonl` được sửa sau `fetchedAtMs`. Lệnh làm mới không tạo file ở đó nên không tự kích hoạt lại chính nó.
- Ngoại lệ, vẫn làm mới dù Claude không chạy: `S` hoặc `W` vừa qua giờ reset (số cũ đã sai), hoặc chưa đọc được số nào.
- Phần dùng trên web hay điện thoại chỉ hiện khi bấm vào, hoặc khi Claude trên máy chạy lại.
- Lần tự chạy kế tiếp cách lần chạy trước ít nhất 15 phút, kể cả khi lần trước lỗi hoặc do bấm.
- Các cửa sổ dùng chung một file khóa, nên mỗi lúc chỉ một cửa sổ làm mới. Khóa bỏ lại quá 60 giây thì coi như hết hạn.
- Bấm vào thì chạy ngay. Nếu đang có một lần chạy dở, ở cửa sổ này hay cửa sổ khác, thì đợi kết quả của lần đó (đợi cửa sổ khác tối đa 35 giây).

**Tính `D`.** Mỗi lần có số mới, cộng phần `W` tăng thêm vào `D`. Sang ngày mới (0 giờ máy) thì `D` về 0.

- Tuần vừa reset (`resets_at` lệch hơn 1 giờ): phần tăng là toàn bộ `W` mới.
- `W` giảm trong cùng một tuần: phần tăng là 0.
- Lần đọc đầu tiên hoặc vừa đổi tài khoản: `D` bắt đầu từ 0.
- Phần dùng giữa hai lần đọc được tính vào ngày của lần đọc sau, nên phần dùng lúc VSCode đóng rơi vào ngày mở lại. Dòng `since` khi rê chuột cho biết `D` tính từ lúc nào.

**Lưu trữ.** Ba file trong thư mục lưu trữ của extension, dùng chung cho mọi cửa sổ:

| File | Nội dung |
|---|---|
| `daily.json` | Số liệu để tính `D`. Mỗi `fetchedAtMs` chỉ tính một lần, nên nhiều cửa sổ không cộng trùng |
| `refresh.json` | Lần chạy gần nhất, tự làm mới có đang tắt không và vì sao, số lần liền không rõ có tốn token, lỗi gần nhất |
| `refresh.lock` | Khóa trong lúc làm mới |

## Khi có lỗi

- **Lệnh lỗi, mất mạng, hoặc số không mới hơn:** giữ số cũ, chữ xám, icon lỗi, ghi lý do khi rê chuột. Số không đổi mà mới lấy trong vòng 2 phút thì không coi là lỗi, vì Claude Code dùng lại số vừa đọc. Khi có số mới hơn lần chạy lỗi thì lỗi tự hết.
- **Lệnh có tốn token** (`num_turns` hoặc `total_cost_usd` lớn hơn 0, ví dụ sau một bản cập nhật Claude Code): tắt tự làm mới, chỉ còn đọc file, hiện icon cảnh báo. Bấm vào sẽ hỏi, chọn **Retry** thì mới chạy lại.
- **Không biết lệnh có tốn token không** (bị dừng vì quá 30 giây, hoặc trả về nội dung không đọc được): báo lỗi như trên. Sau 3 lần liền như vậy thì cũng tắt tự làm mới và chờ **Retry**. Một lần chạy tốt sẽ đếm lại từ đầu. Mất mạng không tính vào đây, vì lúc đó Claude Code vẫn trả lời là không tốn lượt nào; không tìm thấy Claude Code cũng không tính, vì chưa chạy gì.
- **`~/.claude.json` đang ghi dở hoặc không đọc được:** giữ số cũ, ghi lý do khi rê chuột, thử lại ở lần kiểm tra sau.
- **Chưa có số nào:** hiện `Claude –` và lý do khi rê chuột.

## Kỹ thuật (người viết tự quyết)

- JavaScript thuần, không thư viện, không bước build.
- `usage.js` chứa phần tính toán và định dạng, test bằng `npm test`. `extension.js` lo phần VSCode, file và tiến trình.
- `test-host/run.js` chạy extension trong một cửa sổ VSCode riêng với hồ sơ tạm.
- Tìm Claude ở `~/.local/bin/claude.exe`, rồi tới `PATH`. Cài đặt `claudeUsageBar.claudePath` để chỉ đường dẫn khác.

## Phát hành

- Tác giả: Alex Phan. Mã extension: `alex-phan.claude-usage-bar` (tới bản 0.2.3 là `local.claude-usage-bar`).
- Nằm trong repo công khai `phantranthelinh/my-extensions`, mỗi extension một thư mục.
- `npm run package` tạo `claude-usage-bar.vsix` ngay trong thư mục và được commit cùng code, nên link tải trong README luôn trỏ tới bản mới nhất trên `main`.
- Cài bằng file `.vsix` tải về, hoặc bấm đúp `install.bat` ở gốc repo để cài mọi extension.

## Rủi ro

- Mục trong `~/.claude.json` và việc `/usage` chạy được với `-p` đều không có trong tài liệu chính thức. Một bản cập nhật Claude Code có thể làm hỏng extension.
- Nếu lệnh bắt đầu tốn token, extension chỉ biết sau khi đã chạy xong một lần, rồi mới tắt. Lần đó dùng Haiku và tối đa một lượt nên tốn ít.
- Nếu không đọc được câu trả lời, extension không biết lần đó có tốn token không, nên có thể tốn tối đa 3 lần chạy trước khi tự tắt.

# Kiểm thử luồng tin nhắn trên Chromium

Bộ test bám theo mục 5.4.1 của workshop OmniInbox. Chạy từ thư mục frontend với Node.js 22. Trên Windows có thể dùng `npm.cmd` và `npx.cmd` nếu PowerShell chặn script.

```bash
npm ci --ignore-scripts
npx playwright install chromium
npm run test:e2e
```

- Chạy một kịch bản bằng `npm run test:e2e -- --grep MF-05 --headed`.
- Kiểm tra độ ổn định bằng `npm run test:e2e -- --repeat-each=2 --reporter=list`. Mỗi lần chạy có dữ liệu riêng, không tự retry.
- Nếu có lỗi ngoài dự kiến, xem ảnh và trace trong `test-results/`. Mở trace bằng `npx playwright show-trace <đường-dẫn-trace.zip>`.
- Chạy unit test riêng bằng `npm test`.

## Môi trường

Playwright khởi động Vite riêng trên `127.0.0.1:5189` và dừng nếu cổng đang bận. Không cần chạy `dev:aws`, đổi `.env.local` hay cung cấp tài khoản. Mỗi test dùng một browser context mới. Hai tab trong cùng test dùng hai phiên mock và chia sẻ dữ liệu qua localStorage cùng BroadcastChannel.

[Server kiểm thử](server.mjs) giữ đăng nhập mock và bật nhánh tạo requestId, fetch và WebSocket của ứng dụng. [Fixture](fixtures.js) chặn HTTP ngoài máy, nhận các request `/prod/*` và gọi `mockBackend.handle` trong tab gửi. WebSocket được Playwright mô phỏng bằng vé do mock cấp. Fixture chuyển tiếp sự kiện theo loại kết nối. Việc tách Telegram khỏi socket Simulator là quy tắc mô phỏng của fixture. Cần xác nhận riêng trên AWS.

## Phạm vi

| Ca | Kiểm tra trên máy |
| --- | --- |
| MF-01 | Payload Telegram giả lập, trạng thái OPEN, unread và messageId sau khi tải lại |
| MF-02 | Trả lời có dấu, tự nhận ca, IN_PROGRESS, SENT và kênh nhận |
| MF-03 | WebChat, Shopee, Zalo chạy riêng qua Simulator và Portal, kiểm tra socket Simulator |
| MF-04 | Hai request trùng chỉ lưu một tin, khách khác được dùng cùng ID |
| MF-05 | Giữ hai PATCH cùng version trước khi ghi, một 200 và một 409, giữ nháp phiên thua |
| MF-06 | FAILED giữ preview và unread, retry đúng messageId sang SENT |
| MF-07 | Đóng socket Portal, giữ yêu cầu cấp vé mới, tải bù và nhận tin trực tiếp sau nối lại |
| MF-08 | Dấu đọc, nhận ca, hoàn tất, hoàn tác, xung đột, version legacy và version không hợp lệ |
| MF-09 | 51 tin, tab ẩn giả lập, nhân viên khác, sự kiện trùng ID, cùng version và đến trễ |
| MF-10 | Giữ phản hồi HTTP sau khi mock đã ghi, cho tin mới vào qua socket rồi kiểm tra unread và số bản ghi |
| MF-11 | Nạp lịch sử SENDING và UNKNOWN, kiểm tra đồng bộ, 409 khi ca đổi chủ trước lúc gửi |

MF-10 kiểm tra số bong bóng trước khi ghi, sau khi nhận WebSocket và khi POST hoàn tất. Cả ba thời điểm đều phải có đúng một bong bóng. Khi đang chờ POST, nút gửi vẫn bị khóa và người dùng có thể soạn nháp tiếp. Phản hồi cũ phải giữ nguyên bản nháp mới.

Mock ghi phản hồi trong một thao tác. MF-10 trên máy chưa xác nhận thứ tự ghi khi inbound xen giữa lúc Lambda Outbound đọc và cập nhật DynamoDB. Các ca trên cũng chưa kiểm chứng Cognito, CloudFront, WAF, SQS, API Gateway, phân phối WebSocket thật hay thiết bị Telegram. Giữ trạng thái chờ minh chứng AWS của workshop.

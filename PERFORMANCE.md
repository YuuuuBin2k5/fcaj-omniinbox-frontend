# Đo hiệu năng cho workshop 5.4.4

## Chạy thử cục bộ

Chạy `npm run dev` với `VITE_USE_MOCK=true`. Trong Hộp thư, chọn **Công cụ QA và đo độ trễ** và kiểm tra nhãn **mock** trước khi thao tác. Mock gọi hàm nội bộ, dùng BroadcastChannel giữa các tab và có độ trễ giả lập. Nhãn **local-e2e** chỉ bài Playwright có HTTP và WebSocket được chặn tại máy. Nhãn **http** cho biết ứng dụng dùng kết nối HTTP, không xác nhận phiên bản đã triển khai.

1. Mở hai tab riêng trên cùng một máy. Chọn A để gửi từ Simulator và B để nhận trên Portal. Dùng dữ liệu thử, tách từng kênh và tránh thao tác nền của người khác.
2. Chờ khởi tạo xong, thử một tin để kiểm tra đường đi. Ở Hộp thư của **cả hai tab**, chọn **Phiên mới**. Mở Simulator từ A trong cùng tab, giữ B ở Hộp thư. Đóng bảng QA vẫn tiếp tục ghi. Tải lại trang, đăng xuất hoặc mở phiên mới sẽ xóa số liệu trong tab đó.
3. Ví dụ một lượt đo gồm 20 lần gửi WebChat tuần tự với các ID tin khác nhau, cùng kích thước nội dung và cùng nhịp gửi. Chọn trước thời gian chờ sau tin cuối và ghi lại. Tách lần thử chống trùng, gây lỗi hoặc retry thành lượt riêng.
4. Chờ hết khoảng quan sát và kiểm tra cột **Đang chờ**. Chọn **Dừng đo** ở B. Tại A, quay lại Hộp thư bằng điều hướng trong ứng dụng và dừng đo. Mỗi tab có tối đa 1.000 dòng chung cho REST và WS. Phiên đầy sẽ ngừng nhận mẫu mới. Dừng đo giữ nguyên cả dòng đang chờ, không hủy request.
5. Chọn **Tải CSV** tại từng tab hoặc **Xuất CSV** để sao chép. Lưu riêng tệp A và B. Portal có thể vẫn nhận sự kiện ở tab A khi Simulator đang mở. Chỉ dùng dòng REST webhook của A và WS của B cho lượt đo này.
6. Đo các API khác bằng cách thao tác danh sách, mở hội thoại, đổi trạng thái hoặc gửi trả lời. Ghi riêng workload cho từng lượt, nhất là khi so sánh các loại PATCH trên cùng endpoint.

Để kiểm tra lại phép tính tự động bằng trình duyệt local, chạy `npm run test:e2e -- performance.spec.js --workers=1`. Bài thử gửi 20 tin qua client, tải hai CSV và tính lại p50/p95 từ từng dòng. Không dùng số liệu mock làm minh chứng AWS.

## Đọc dữ liệu

| Phép đo | Bắt đầu và kết thúc | Diễn giải |
| --- | --- | --- |
| REST | Sau bước lấy token, trước khi gửi đến khi đọc xong JSON, dùng `performance.now()` | Một lần gọi mỗi dòng. Nhóm theo HTTP method và mẫu đường dẫn. Mock thành công để trống mã HTTP. Lỗi xác thực trước khi gọi API không có dòng REST. |
| WS | `clientSentAtMs` từ Simulator đến `Date.now()` tại callback `NEW_MESSAGE` của Portal | Tính một lần theo `messageId` trong phiên. Bao gồm cả thời gian xử lý trước WebSocket. Loại Telegram, tin thiếu mốc, mốc trước phiên hoặc độ trễ âm. Thời gian render và chiều trả lời đo riêng. |
| Lambda | CloudWatch REPORT | Ghi riêng theo hàm, phiên bản và cấu hình. Chỉ phân loại cold khi có `Init Duration`. |

- Lọc theo tệp, `kind` và `operation`. Đếm tổng dòng, đếm `ok`, `pending`, `timeout` và cộng các lỗi còn lại. `timeout` gồm 408, 504 và lỗi timeout được trình duyệt hoặc mock báo. Công cụ không tự gửi lại, đặt hạn chờ hay biến dòng đang chờ thành timeout. `business_error` gồm phản hồi `ok: false` hoặc trạng thái gửi FAILED, UNKNOWN hay SENDING, kể cả HTTP 200. Với UNKNOWN và SENDING, kết quả gửi chưa được xác nhận. Kiểm tra lịch sử trước khi kết luận, không tự gửi lại.
- Xếp `latencyMs` của các dòng `ok` tăng dần, lấy vị trí `ceil(p × n / 100)` tính từ 1. Với 20 mẫu, lấy dòng 10 và 19 cho p50 và p95. Không có mẫu thành công thì để trống. `groupSuccess`, `groupP50Ms`, `groupP95Ms` lặp lại trên từng dòng trong nhóm, không cộng các cột này. Dùng `latencyMs` cho REST vì đồng hồ đơn điệu có độ phân giải khác thời gian hệ thống.
- `sessionStartMs`, `startedAtMs`, `finishedAtMs` và `clientSentAtMs` là Unix mili giây. Đối chiếu mốc `clientSentAtMs` giữa A và B theo kênh trong lượt gửi tuần tự. Mốc này có thể trùng trong cùng mili giây. Bí danh M và C chỉ nhất quán trong một phiên của một tab.
- Webhook trả QUEUED chỉ xác nhận tiếp nhận. WS chỉ biết số tin đã quan sát. Đối chiếu số lần gửi, số webhook thành công và số tin duy nhất nhận được trong khoảng đã chọn. Ghi riêng chênh lệch chưa giải thích. Không tự quy phần thiếu thành timeout, nhất là khi có gửi trùng, mất kết nối hay dữ liệu nền.
- Khi bàn giao, kèm thời gian và múi giờ, phiên bản FE/BE, môi trường, cấu hình Lambda, trình duyệt và mạng, số tab, kênh, kích thước tin, nhịp gửi, số lần thử và khoảng chờ. Kiểm tra tệp và ảnh trước khi chia sẻ. Không đính kèm token, nội dung tin nhắn hay thông tin khách hàng.

# Nghiệm thu OmniInbox trên AWS Sydney

Bộ này có 17 bài Chromium cho MF-01 đến MF-11 trong mục 5.4.1. Hai cấu hình dùng chung thao tác giao diện và tiêu chí kiểm tra. Chỉ cấu hình diễn tập nạp `offline.js`. Luôn ghi rõ môi trường khi báo kết quả.

## Chạy trên máy

Từ thư mục frontend, dùng Node.js 22, cài các gói và Chromium theo README chính. Để trống cổng 5189 và chạy lần lượt.

```bash
npm run test:e2e
npm run test:e2e:aws:local
```

Lệnh đầu chạy bộ regression mock có sẵn. Lệnh thứ hai chạy các bài kiểm tra điều kiện an toàn, sau đó tự mở Vite trên `127.0.0.1:5189`. Chromium chặn máy chủ ngoài, dùng hai tab chung kho dữ liệu giả, mô phỏng đăng nhập, REST, Telegram và WebSocket. Không cần `.env.local` hay tài khoản. Để diễn tập riêng một ca, dùng `npm run test:e2e:aws:local -- --grep MF-10`.

## Chỉ chạy trên AWS trong đợt kiểm thử đã duyệt

Chế độ này đăng nhập Cognito bằng hai browser context độc lập trên cùng máy. Mở Portal có thể cấp vé, mở kết nối và tự đánh dấu đã đọc. Các ca có thể tạo hội thoại, thay đổi trạng thái, gửi tin thật và phát sinh chi phí. Bộ test không xóa dữ liệu hoặc tự bật, tắt cấu hình AWS.

1. Xác nhận bản phát hành HN-19, ba Lambda ghi conversation, các phép thử E01–E05 và đường dẫn CloudFront `/prod` cùng nhóm triển khai. Sử dụng manifest đáng tin cậy của bản đã phát hành. Bộ test kiểm tra SHA-256 và kích thước của HTML cùng các asset trình duyệt tải. Vẫn cần đối chiếu đầy đủ 14 URL theo handoff, cấu hình cache, S3 và phiên bản Lambda riêng. Playwright routing làm thay đổi hành vi cache của trình duyệt.
2. Với ca tạo tin Simulator, xác nhận `POST /prod/simulator/webhook/{channel}` có Cognito, `ALLOW_SIMULATOR=true` trong cửa sổ thử và `REQUIRE_SIMULATOR_AUTH=true`. Ghi lại cờ ban đầu với người phụ trách Ingest. Bộ test chỉ dùng route có xác thực.
3. Dùng hai tài khoản thử đã hoàn tất đổi mật khẩu lần đầu, có định danh nhân viên khác nhau. Nạp biến qua môi trường của tiến trình hoặc trình quản lý bí mật. Không truyền tài khoản qua tham số lệnh, tệp trong repo, biến `VITE_*` hay ảnh chụp. Bộ test không tự đọc tệp dotenv.
4. Chọn một mã MF. Dùng ca MF-03 với WebChat để kiểm tra trước bằng bộ lọc `--grep webchat`. Mỗi lượt tạo dữ liệu mới có mã riêng. Nếu mất phản hồi khi gửi, đối soát lịch sử và người nhận trước khi cân nhắc chạy lại.

| Biến của tiến trình | Giá trị cần cung cấp |
| --- | --- |
| `OMNI_MANIFEST` | Đường dẫn tới `build-manifest.json` của đúng bản FE, có `public_build_inputs` và `files`. |
| `OMNI_A_USER`, `OMNI_A_PASSWORD` | Tài khoản A dùng cho Portal. |
| `OMNI_B_USER`, `OMNI_B_PASSWORD` | Tài khoản B dùng cho Portal và Simulator. |
| `OMNI_AWS_CASE` | Một mã từ `MF-01` đến `MF-11`. Xem điều kiện bổ sung ở bảng dưới. |
| `OMNI_AWS_CONFIRM` | Chỉ đặt `SYDNEY_PROD_HN19` trong tiến trình chạy thử đã được duyệt. |

Khi các điều kiện trên đã đáp ứng, lệnh chạy là `npm run test:e2e:aws`. Lệnh này không khởi động Vite. Không dùng debug, trace, quay video, ảnh, reporter khác, retry hoặc chạy lặp. Reporter chỉ in tên bài, trạng thái, thời gian và vị trí lỗi nếu có. Kết thúc phiên, gỡ các biến khỏi tiến trình, nhờ người phụ trách khôi phục cờ Simulator ban đầu và xác nhận lại.

## Phạm vi kiểm thử

| Mã | Tự động kiểm tra | Chuẩn bị hoặc đối chiếu thêm trên AWS |
| --- | --- | --- |
| MF-01 | `NEW_MESSAGE` đúng chat, OPEN, unread và một tin sau reload. | Chat Telegram thử mới chưa có chủ. Gửi mã sau tín hiệu bên dưới. Đối chiếu Ingest, SQS và DynamoDB với backend. |
| MF-02 | Nhận tin mới ở chat thử chưa có chủ, gửi một phản hồi tiếng Việt từ Portal, đối chiếu ID, SENT, chủ ca, IN_PROGRESS, đúng socket và lịch sử. | Cần thêm `OMNI_SEND_TELEGRAM=ONCE`. Kiểm tra phản hồi trên điện thoại. |
| MF-03 | WebChat, Shopee, Zalo mỗi kênh một bài. Đối chiếu QUEUED, sự kiện, nhãn mô phỏng, phản hồi đúng socket Simulator và lịch sử. | Chạy không có bộ lọc để kiểm tra cả ba kênh. |
| MF-04 | Hai lần gửi cùng ID cho một khách, sau đó dùng lại ID cho khách khác. Kiểm tra version, unread và số tin lưu. | Đối chiếu khóa chống trùng và kết quả cuối khi hàng đợi đã xử lý hết. |
| MF-05 | Giữ hai PATCH cùng phiên bản rồi thả đồng thời. Kiểm tra 200/409, chủ ca, nháp phiên thua, số lần PATCH và dữ liệu sau reload. | Hai tài khoản riêng. |
| MF-06 | Kiểm tra một tin FAILED có sẵn, retry đúng ID một lần, xác minh SENT và lịch sử. | `OMNI_CUSTOMER` cùng `OMNI_RETRY_FAILED=ONCE`. Chuẩn bị ca ở bảng bên dưới. Không tự gây lỗi. |
| MF-07 | Đóng socket Portal A, giữ lần xin vé tiếp theo, gửi tin từ B, kiểm tra GET tải bù rồi nhận tin mới trên kết nối mới. | Chỉ tác động kết nối trong trình duyệt thử. |
| MF-08 | Đọc, chưa đọc, phân công, hoàn tất, hoàn tác, PATCH cũ 409 và lần ghi legacy đầu tiên. | `OMNI_LEGACY` cho bài legacy. Kiểm tra version sai kiểu và giới hạn số nguyên bằng bộ mock. |
| MF-09 | 51 tin, phân trang, người khác mở ca, tab chủ ca ẩn và khi hiện lại. | `OMNI_CUSTOMER`. Sự kiện đảo thứ tự và cùng version được kiểm soát trong bộ mock. |
| MF-10 | Giữ phản hồi POST để WS đến trước, kiểm tra một bong bóng, nút gửi, nháp tiếp theo, unread và lịch sử. | GAP C cần bằng chứng backend cho thấy inbound ghi sau khi Outbound đọc và trước khi ghi xong. Thứ tự ở trình duyệt chưa chứng minh được điều này. |
| MF-11 | Với SENDING và UNKNOWN, kiểm tra WebChat trước và sau khi đồng bộ, cùng mã tin, một bong bóng, không có nút thử lại và 0 POST reply. Ca riêng kiểm tra đổi chủ khi POST đang chờ, 409 và giữ nháp. | `OMNI_SENDING` và `OMNI_UNKNOWN` cho hai bài đọc trạng thái. Ca đổi chủ tự tạo dữ liệu qua Simulator. |

### MF-11 chỉ đọc hai ca WebChat có sẵn

Trong đợt thử AWS đã duyệt, dùng manifest đúng bản đang phục vụ, đặt `OMNI_AWS_CASE` thành `MF-11` và cung cấp cả `OMNI_SENDING` lẫn `OMNI_UNKNOWN`. Chạy `npm run test:e2e:aws -- --grep "MF-11 (SENDING|UNKNOWN)"` để loại ca đổi chủ. Hai ca này dùng lịch sử có sẵn, không cần bật Simulator. Chỉ ghi nhận đủ hai ca khi cả hai đều đạt và không có bài bị bỏ qua.

Giữ nguyên trạng thái hai tin QA trong lúc thử. SENDING hiển thị đang gửi tới kênh mô phỏng. Từ frontend #15, cảnh báo UNKNOWN phải ghi “WebChat (mô phỏng)” và không nhắc Telegram. Bản #14 sẽ không qua tiêu chí mới này.

### Telegram

Đặt `OMNI_CHAT_ID` thành ID số dương của đúng chat thử riêng và `OMNI_MARKER` thành mã mới bắt đầu bằng `qa-`, theo sau là 8–40 chữ thường ASCII, chữ số hoặc dấu gạch ngang. Mỗi bài MF-01 và MF-02 cần một tin mới riêng. Khi reporter in `TELEGRAM_READY`, gửi đúng mã từ tài khoản Telegram thử tới bot trong 90 giây. Tránh tin khác chen vào. Bộ test chỉ cho gửi từ Portal về đúng chat đó trong MF-02 sau khi đã đối chiếu tin đến. Nếu webhook bị chặn, ghi lại ca chưa xác minh và dừng thử Telegram.

### Hội thoại WebChat chuẩn bị trước

Dùng `customerId` có tiền tố `qa` và 6–38 ký tự tiếp theo gồm chữ thường ASCII, chữ số, `_` hoặc `-`. Tên hiển thị phải đúng `QA <customerId>`. Chọn các ca riêng biệt còn nằm trong 50 hội thoại đầu. Dùng dữ liệu thử do nhóm đã xác nhận. Không sửa trực tiếp DynamoDB để tạo dữ liệu. Thiếu biến tùy chọn thì bài tương ứng bị bỏ qua.

| Ca | Điều kiện ban đầu |
| --- | --- |
| MF-06 | Ca OPEN, một tin chưa đọc với preview `qa-in-0`, đúng một tin đi FAILED có nội dung `qa-reply-<customerId>`. A có quyền retry, nguyên nhân lỗi đã được xử lý. |
| MF-08 legacy | Ca chưa có chủ, bản ghi cũ thiếu thuộc tính version, API trả 0. |
| MF-09 | Ca chưa có chủ và đúng 51 tin chưa đọc để kiểm tra ranh giới trang 50 tin. |
| MF-11 | Mỗi trạng thái dùng một ca riêng với tin đi `qa-reply-<customerId>` và trạng thái phù hợp, trong trang lịch sử mới nhất. |

### Đọc kết quả

- Mỗi lần gửi tin hoặc PATCH chỉ được phép ở đúng phiên đã chọn. Với PATCH, bộ test đối chiếu hội thoại, version, trường cần đổi và thời điểm tin cuối nếu có. Quyền cho phép hết hiệu lực ngay khi yêu cầu đi qua, kể cả khi chưa có phản hồi.
- Lệnh chạy không thực thi được bài nào sẽ trả lỗi. Khi một mã MF có nhiều bài, xem số bài bị bỏ qua và ghi riêng phần chưa xác minh. Có thể liệt kê các bài mà không mở trình duyệt bằng `npm run test:e2e:aws -- --list --reporter=list`.
- Portal vẫn có thể chạy nền khi xem Simulator. Bộ test ghép `clientType` của lần cấp vé với đúng socket và kiểm tra từng sự kiện của hội thoại thử. Ở MF-05, MF-06, MF-08 legacy, MF-09, MF-10 và MF-11, một số bước điều khiển `visibilityState` trong trang để tách hành vi tự đọc. Khi nghiệm thu giao diện, kiểm tra thêm thao tác chuyển tab thật.
- Báo cáo riêng từng ca đã chạy, bị chặn hoặc bị bỏ qua. Lưu thời gian và múi giờ, phiên bản FE/BE, kênh và mã thử đã làm sạch. Che định danh, token, vé, URL query và nội dung khách. Không dùng kết quả diễn tập hay ca bị bỏ qua làm minh chứng AWS.

# Chuẩn bị và tổng hợp nghiệm thu OmniInbox

Chạy từ thư mục frontend với Node.js 22. Công cụ đọc tệp trên máy, không gọi AWS, đăng nhập, gửi tin, thay đổi cờ hoặc tự chạy Playwright. Đầu ra nằm trong `.acceptance/<mã lượt>/`, được Git bỏ qua. Mỗi lượt dùng một mã mới gồm chữ R và 2–8 chữ số.

## Diễn tập trọn quy trình trên máy

Sau khi cài npm dependencies và Chromium, dùng PowerShell. Để trống cổng 5189. Chạy lần lượt hai bộ vì chúng dùng chung cổng.

```powershell
npm.cmd run acceptance -- init R01 local-e2e
$env:OMNI_REPORT_RUN = "R01"
try {
    npm.cmd run test:e2e:aws:local
    npm.cmd run test:e2e -- performance.spec.js --workers=1
} finally {
    Remove-Item Env:OMNI_REPORT_RUN -ErrorAction SilentlyContinue
}
npm.cmd run acceptance -- report R01
```

Lệnh có hậu tố `:local` chạy 9 bài kiểm tra an toàn và 17 bài MF trong môi trường giả lập. Chín bài kiểm tra an toàn không cộng vào số bài MF. Bài hiệu năng tải hai CSV thật từ Chromium với dữ liệu giả lập, gồm 20 lần gửi WebChat. Không dùng kết quả này để xác nhận Sydney.

- `plan.json` chứa chế độ, phiên bản, thông tin lượt đo và các xác nhận. `prepare.md` là danh sách ban đầu. Sau khi sửa plan, dùng `npm run acceptance -- check R01` để xem lại.
- `results-*.json` chỉ lưu mã lượt, chế độ, dấu vân tay manifest nếu có, thời điểm UTC dạng mili giây, trạng thái lần chạy và các trường tên bài cố định, trạng thái, thời lượng. Không ghi lỗi gốc, DOM, thông tin xác thực hay nội dung chat.
- `sender.csv` của B và `receiver.csv` của A là một cặp duy nhất. Công cụ không ghi đè tệp đã có. Nếu chỉ cần phân tích tệp đã tải từ ứng dụng mock, khởi tạo bằng `init R02 mock` rồi đặt hai tệp đúng tên trong thư mục R02.
- `report-<thời điểm>.md` là bản tổng hợp. Mỗi lần xuất tạo tệp riêng. Không đặt dữ liệu cần giữ trong `test-results/` vì Playwright có thể dọn thư mục đó.

Nếu không đặt `OMNI_REPORT_RUN`, Playwright vẫn chạy như trước. Đừng đổi reporter trong lượt cần thu kết quả. Khi cần đo lại hiệu năng hoặc đổi bản build, tạo lượt mới.

## Chuẩn bị cho Sydney khi chưa chạy AWS

Chỉ đọc manifest của gói đã bàn giao. Lệnh sau không cần tài khoản hay cờ xác nhận AWS.

```powershell
npm.cmd run acceptance -- init R03 http "<đường dẫn tới build-manifest.json>"
npm.cmd run acceptance -- check R03
```

Kiểm tra `prepare.md` và điền `plan.json`. Giữ nguyên `id`, `mode`, `digest` và phiên bản frontend từ manifest. Với local, có thể ghi commit nền ở `frontend`. Trường `backend` là commit thực tế đã xác nhận, có thể để null. Ghi `attempts` là số lần gửi thực của lượt đo, `waitSeconds` là khoảng chờ sau tin cuối. Để null khi chưa biết.

Chỉ chuyển mục trong `checks` sang true khi có xác nhận. Ba nhóm bài trong [bộ 17 bài](../../e2e-aws/README.md) có điều kiện riêng.

| Bài | Chuẩn bị |
| --- | --- |
| 10 bài tự tạo qua Simulator | MF-03 cả 3 kênh, MF-04, 05, 07, hai bài đầu MF-08, MF-10 và bài đổi chủ MF-11. Xác minh route riêng, cờ Ingest và cửa sổ được duyệt. |
| 5 bài dùng hội thoại có sẵn | MF-06 FAILED, MF-08 legacy, MF-09 có 51 tin chưa đọc, MF-11 SENDING và UNKNOWN. Chuẩn bị năm ca WebChat riêng trong 50 ca đầu. Chỉ dùng ví dụ trong checklist để đối chiếu định dạng. Không sửa dữ liệu thật để tạo điều kiện. |
| 2 bài Telegram | MF-01 và MF-02 dùng chat thử riêng, mỗi bài một mã mới. Xác nhận trên thiết bị và chỉ phản hồi khi được phép. |

Khi người vận hành đã chọn một mã MF, nạp đủ biến thử theo hướng dẫn hiện hành và đặt `OMNI_REPORT_RUN` bằng mã lượt HTTP, có thể chạy `npm run acceptance -- inputs R03` để kiểm tra các biến của tiến trình bằng preflight hiện có. Không truyền giá trị bí mật trên dòng lệnh hoặc lưu trong plan. Lệnh kiểm tra cả biến tùy chọn cho toàn bộ bài con của mã MF đã chọn. Lệnh không xác thực mật khẩu hoặc kiểm tra trạng thái thực của hội thoại. Không bật xác nhận AWS chỉ để thử lệnh này.

Sau khi có phê duyệt chạy riêng, vẫn dùng đúng quy trình và reporter AWS hiện hành. Với `OMNI_REPORT_RUN` đã đặt, preflight kiểm tra manifest trước khi tạo phiên và reporter chỉ lưu các bài thuộc MF đã chọn. Bỏ biến sau lượt thử. Với số liệu HTTP, đặt cặp CSV đã làm sạch của cùng lượt đo vào thư mục này theo [hướng dẫn đo](../../PERFORMANCE.md). B gửi, A nhận theo quy ước của workshop 5.4.1. Chọn theo vai trò vì tài liệu frontend đặt tên hai tab theo thứ tự ngược lại.

## Đọc kết quả

Chạy `npm run acceptance -- report R03` ngay cả khi chỉ có một phần số liệu. Bài chưa có kết quả được ghi BLOCKED nếu thiếu điều kiện hoặc NOT_RUN nếu chưa chạy. SKIPPED giữ riêng. Một bài lỗi, bị gián đoạn hay hết thời gian luôn tính FAIL dù có lần chạy sau thành công. Lần sau đạt có thể bổ sung cho lần bị bỏ qua. PASS cấp MF yêu cầu đủ mọi bài con đạt và đủ xác nhận đã khai báo. Báo cáo không thay thế kiểm tra Telegram trên thiết bị, thứ tự ghi backend ở MF-10, xác minh E01–E05 hoặc CloudWatch REPORT.

Chỉ dùng CSV nguyên bản 15 cột PR #11, UTF-8, tối đa 1.000 dòng mỗi tab. Không gộp phiên hoặc đổi dấu phân cách. Tệp có cột thừa, tên thao tác lạ, ID thô, công thức hay dữ liệu không hợp lệ bị từ chối. Công cụ kiểm tra theo định dạng, không thay thế việc tự che dữ liệu nhạy cảm trước khi chia sẻ.

- Đối chiếu theo kênh và `clientSentAtMs`. Bỏ WS của B. Tách mốc không có hoặc trùng mili giây khỏi số thiếu và dư. Tin không thấy ở A chưa đủ để suy ra timeout.
- Tính lại p50/p95 theo hạng gần nhất trên `latencyMs` của các dòng `ok` cho từng tab, loại và thao tác. Không cộng cột thống kê lặp lại. Kiểm tra sai lệch với thống kê của ứng dụng.
- Mã thoát 0 khi lệnh hoàn thành, 1 khi đầu vào không hợp lệ hoặc không ghi được tệp. Mã 2 báo `inputs` còn thiếu điều kiện hoặc `report` đã xuất nhưng chưa đủ 17 bài, thiếu cả cặp CSV hoặc có cảnh báo. Trường hợp chỉ có một CSV bị từ chối để tránh ghép nhầm.

Trước khi bàn giao, kiểm tra thủ công ảnh và kết quả đã làm sạch. Giữ báo cáo local tách riêng khỏi bằng chứng AWS. Không đưa nguyên thư mục lượt chạy vào Git.

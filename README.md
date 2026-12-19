# OmniInbox Frontend — Agent Portal & Customer Simulator

Giao diện **OmniInbox Agent Portal** và **Omnichannel Customer Simulator** thuộc đồ án **AWS First Cloud Journey (FCAJ)** — hộp thư CSKH hợp nhất theo kiến trúc Serverless Event-Driven tại **Sydney (`ap-southeast-2`)**, phân phối web & REST API qua Amazon CloudFront + AWS WAF Global (`us-east-1`).

> [!IMPORTANT]
> **Phân định kênh thật & mô phỏng:**
> - **Telegram (`telegram`)** là kênh **THẬT duy nhất** (nhận qua Webhook thật có secret token và phản hồi 2 chiều qua Telegram Bot API).
> - **Shopee (`shopee`), Zalo (`zalo`), WebChat (`webchat`)** là các kênh **Mô phỏng (Simulated)** phát sinh từ trang **Customer Simulator** và luôn gắn nhãn **`Mô phỏng`** trên giao diện cũng như `deliveredVia: "simulator"`.

## Chạy local với mock hoặc AWS

Giữ `VITE_USE_MOCK=true` trong `.env.local` để `npm run dev` dùng mock.
Để thử AWS, điền URL REST CloudFront kết thúc bằng `/prod`, URL WebSocket và hai ID Cognito theo `.env.example`.
Chạy `npm run dev:aws` và mở http://127.0.0.1:5174/#login.

`dev:aws` luôn đặt `VITE_SIMULATOR_WEBHOOK_AUTH=true`. Simulator gửi ID token Cognito
đến `POST /prod/simulator/webhook/{channel}`. Chờ backend bật `ALLOW_SIMULATOR=true` trước khi thử gửi tin.

Chế độ này tạm tắt mock trong tiến trình Vite. Trình duyệt gọi `/prod/*` cùng origin,
Vite chuyển tiếp tới CloudFront và giữ nguyên đường dẫn. Cognito và WebSocket vẫn kết nối trực tiếp.
Thao tác ghi sẽ tác động tới dữ liệu AWS thật. Dừng bằng Ctrl+C. Proxy chỉ áp dụng cho dev, không áp dụng cho build hoặc preview.

## Đo hiệu năng cho workshop 5.4.4

Xem [quy trình đo REST và Simulator → Portal](./PERFORMANCE.md) để tạo phiên,
đối chiếu hai tab và xuất CSV đã thay ID bằng bí danh.

## Chuẩn bị nghiệm thu và báo cáo MF-01 đến MF-11

Xem [hướng dẫn chạy local](./scripts/acceptance/README.md) để khởi tạo hồ sơ bằng
`npm run acceptance -- init R01 local-e2e`, thu 17 kết quả Playwright và hai CSV,
rồi xuất Markdown cho mục 5.4.1 và 5.4.4. Công cụ chạy bằng Node.js, độc lập với ứng dụng web.

## Công nghệ sử dụng

- **React 19** + **Vite 6** + **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Amazon Cognito SRP** qua `amazon-cognito-identity-js` (tự động xử lý `NEW_PASSWORD_REQUIRED` và refresh token)
- **API Gateway WebSocket** xác thực bằng **ticket một lần** (`POST /ws-ticket`, TTL 60s), ping giữ kết nối 5 phút, reconnect exponential backoff + `onResync`
- **`motion`** + **`lucide-react`**

## Khởi chạy nhanh ở Local (Mock Mode)

```bash
npm.cmd install
npm.cmd test
npm.cmd run dev
```

Ở Local Mock Mode (`VITE_USE_MOCK=true` trong `.env.local`), toàn bộ 7 REST route và 3 sự kiện WebSocket (`NEW_MESSAGE`, `OUTBOUND_MESSAGE`, `CONVERSATION_UPDATED`) chạy ngay trên trình duyệt bằng `localStorage` + `BroadcastChannel` (test 2 tab song song không cần AWS).

## Kiểm thử E2E trên máy

Sau khi cài các gói với Node.js 22, chạy `npx playwright install chromium` một lần rồi chạy `npm run test:e2e`. Xem [hướng dẫn Playwright và phạm vi MF-01 đến MF-11](e2e/README.md) để chạy từng ca hoặc đọc kết quả. Bộ test tự mở Vite riêng, dùng dữ liệu mô phỏng và không cần tài khoản AWS.

## Diễn tập nghiệm thu MF-01 đến MF-11

Chạy `npm run test:e2e:aws:local` để kiểm tra điều kiện an toàn và diễn tập các bước nghiệm thu bằng Chromium trên máy. Lệnh này dùng cổng 5189, chạy riêng với `npm run test:e2e`. Xem [hướng dẫn Playwright cho AWS Sydney](e2e-aws/README.md) về điều kiện kích hoạt, dữ liệu thử và phần cần xác nhận thủ công. Chế độ AWS thật có thể ghi dữ liệu và gửi tin.

## Kết nối AWS thật (Cloud Mode)

Sao chép `.env.example` thành `.env.local` (khi dev cloud) hoặc `.env.production.local` (khi build CloudFront) — **không commit các file `.env*.local` lên Git**.

| Biến môi trường | Ý nghĩa | Nguồn bàn giao |
| :--- | :--- | :--- |
| `VITE_USE_MOCK` | `"true"` (local mock) hoặc `"false"` (AWS thật) | Tự cấu hình |
| `VITE_REST_API_URL` | `PUBLIC_API_BASE_URL` qua CloudFront + WAF (`https://<CLOUDFRONT_DOMAIN>/prod`) | Duy |
| `VITE_WS_URL` | WebSocket URL (`wss://.../prod`) | Duy |
| `VITE_COGNITO_USER_POOL_ID` | Cognito User Pool ID (`ap-southeast-2_...`) | Vi |
| `VITE_COGNITO_CLIENT_ID` | Cognito App Client ID (`Public client`) | Vi |
| `VITE_AUTH_HEADER_PREFIX` | Sydney dùng ID token trực tiếp. Giữ dòng `VITE_AUTH_HEADER_PREFIX=` trống. | Vĩ / Hoài Nam |
| `VITE_SIMULATOR_WEBHOOK_AUTH` | Sydney dùng `true` cho route `/simulator/webhook/{channel}` có Cognito. Mock bỏ qua cờ này. | Hoài Nam / Nhật Anh |
| `VITE_ENABLE_AI` | `"false"` mặc định; chỉ bật `"true"` nếu Go AI ở Ngày 9 | Duy |
| `VITE_ENABLE_FAULT_UI` | `"false"` mặc định; chỉ bật tạm khi test DLQ | Trung Nam |
| `VITE_AGENT_LIST` | Tùy chọn cho danh sách phân công. Bỏ biến này khi tái tạo bản #15 dùng danh sách mặc định. | Vĩ / Cả nhóm |

## Build Production & Bàn giao CloudFront

Bản Sydney #15 dùng mã nguồn `ccd188e`. PR #16 chỉ cập nhật bộ kiểm thử AWS. Để tái tạo bản phát hành, dùng cây mã nguồn sạch và đối chiếu chín biến công khai trong manifest. Giữ `.env.local` cho mock. Trong `.env.production.local`, điền bốn URL/ID được bàn giao và kiểm tra các dòng sau.

```dotenv
VITE_USE_MOCK=false
VITE_SIMULATOR_WEBHOOK_AUTH=true
VITE_AUTH_HEADER_PREFIX=
VITE_ENABLE_AI=false
VITE_ENABLE_FAULT_UI=false
```

`npm run build` chạy `scripts/check-env.mjs` trước Vite. Script kiểm tra mock, các trường bắt buộc, CloudFront HTTPS với đường dẫn `/prod`, tiền tố `wss://` và một số tên biến nhạy cảm. Chỉ đưa cấu hình công khai vào `VITE_*`. Kiểm tra cả biến môi trường của terminal vì chúng có thể ghi đè tệp.

Khi thấy cảnh báo Simulator, xác nhận API Gateway có route riêng với Cognito. Giữ `REQUIRE_SIMULATOR_AUTH=true` và `ALLOW_SIMULATOR=false` ngoài đợt thử đã duyệt. Build frontend không thay đổi hai cờ của Ingest.

```bash
# Đã điền giá trị AWS thật và VITE_USE_MOCK=false trong .env.production.local
npm.cmd run build
```

Nén nội dung `dist/` để `index.html` ở gốc ZIP. Đối chiếu SHA-256 từng tệp với manifest phát hành và lưu riêng gói khôi phục. Bàn giao cho Duy triển khai qua S3 riêng tư và CloudFront OAC. Giữ asset cũ, tải asset mới trước và HTML cuối cùng. Tránh chuyển hướng toàn bộ lỗi 403/404 sang `index.html` vì distribution còn phục vụ REST API và webhook. Frontend dùng hash `#inbox` và `#simulator`.

## Fixtures & Hợp đồng dùng chung

- `src/fixtures/telegramUpdate.json` — Payload Telegram Bot webhook chuẩn.
- `src/fixtures/simulatorPayload.json` — Payload Simulator Shopee/Zalo/WebChat (kèm `sentAtMs` đo độ trễ Kịch bản 5B).
- `src/services/apiClient.js` — Tầng gọi REST/WS hợp nhất (luôn `encodeURIComponent(conversationId)` vì ID chứa `#`, cô lập `sendSimulatorMessage()`).

# Nâng cấp giao diện ePay demo

Ngày: 2026-12-13. Bản mẫu đã duyệt: [2026-12-13-nang-cap-giao-dien-mockup.html](2026-12-13-nang-cap-giao-dien-mockup.html), mở thẳng bằng trình duyệt. Đã duyệt ngày 2026-12-13. Kế hoạch làm: [2026-12-13-nang-cap-giao-dien.md](../plans/2026-12-13-nang-cap-giao-dien.md).

Ký hiệu: **[Chốt]** là điều chủ dự án đã quyết. **[Đề xuất]** là lựa chọn của người viết, có thể sửa.

## 1. Mục đích

Chủ dự án muốn giao diện hiện đại và đẹp hơn. Người xem là bên sắp tích hợp cổng thanh toán ePay, vào để **dùng thử quy trình nạp/rút trước khi kết nối** [Chốt].

Vì vậy đẹp thôi chưa đủ. Bản hiện tại che mất đoạn họ cần xem nhất, là lúc ePay gửi callback và lệnh đổi trạng thái:

- Báo "Rút Tiền Thành Công" khi lệnh mới tạo. Nạp crypto thì báo thành công ngay khi bấm "Đã chuyển tiền".
- Nạp VietQR mở tab thanh toán rồi quay về màn chọn phương thức, không để lại gì để theo dõi.
- Callback về nhưng trang không tự cập nhật. Lệnh hủy hiện là "Đang xử lý".

**Làm xong thì:** một người chưa biết dự án tạo được lệnh, thấy lệnh đang chờ gì, và thấy nó đổi trạng thái khi callback về mà không phải tải lại trang.

## 2. Phạm vi

**Làm**

- Làm lại ba trang: Nạp tiền, Rút tiền, Lịch sử [Chốt].
- Thêm trang tiến trình cho từng lệnh, tự cập nhật [Chốt].
- Dùng tốt trên điện thoại.
- Các sửa đổi server ở mục 6, chỉ ở mức giao diện mới cần.

**Không làm**

- Không chuyển dữ liệu từ file JSON sang bảng Supabase (cách 3, chưa chọn).
- Không hiện nội dung callback thô [Chốt].
- Không thêm đăng nhập, chế độ tối, hay các trang Tài khoản, Ví, Phân tích, Sao chép giao dịch, Hiệu suất, Hỗ trợ.
- Không nâng phiên bản Next.js, không thêm thư viện.

**Nếu rơi vào các trường hợp sau thì coi như hỏng, dù code chạy**

- Trang nói "thành công" khi chưa có callback `SUCCEED`.
- Hiện địa chỉ ví của một mạng trong khi ô chọn đang để mạng khác.
- Có nút hay mục menu bấm vào không xảy ra gì.

## 3. Hiện trạng cần biết

- Next.js 14.2 (App Router), React 18, Tailwind 4, shadcn kiểu "new-york". Toàn bộ trang là client component.
- Dữ liệu là hai file trong bucket Supabase Storage `epay`: `transactions.json` (`{ transactions: [...] }`, mới nhất ở đầu) và `account.json` (số dư ở `balances[0].available`). Mỗi lần ghi là ghi đè cả file.
- Một lệnh có `transactionId`, `method` (`vietqr` | `crypto`), `type` (`deposit` | `withdraw`), `amount` (USD), `status` (`pending` | `success` | `cancel`, bản mới thêm `verifying`), `createdAt`, `updatedAt`, `ref` (mã ePay), `hashId` (đường dẫn trang thanh toán VietQR).
- **Nạp crypto không tạo lệnh trước.** Trang chỉ xin địa chỉ ví. Bản ghi chỉ xuất hiện khi callback về, và đã ở trạng thái `success`.
- Tỷ giá 23.000 đang viết cứng ở bốn nơi.

Hành vi của ePay, đọc từ code `epay-api` (nhánh `main`, commit `d6ea465`), chưa chạy thử:

- `orderStatus` trong callback có thể là `SUCCEED`, `CANCELED`, `FAILED`, `VERIFYING`, `PENDING`.
  - `VERIFYING`: khách chuyển khoản **khác số tiền của lệnh**. `orderAmount` là số VND thực nhận. Nhân viên ePay đối soát xong thì gửi tiếp `SUCCEED`.
  - `FAILED`: nhân viên ePay đặt tay cho lệnh rút.
  - `PENDING`: khi nhân viên bấm gửi lại callback của lệnh còn chờ.
- Lệnh nạp VietQR quá hạn thì ePay tự hủy và gửi `CANCELED`.
- `orderCode` của lệnh nạp là duy nhất, nạp crypto cũng sinh mã mới mỗi lần. Callback nạp crypto luôn là `SUCCEED`.
- Không nhận được mã 2xx trong 10 giây thì ePay gửi lại, tối đa năm lần, gần như liên tiếp.
- `isCrypto` là đúng cho cả callback nạp lẫn rút crypto.
- Xin địa chỉ ví nhiều lần cho cùng khách và cùng mạng thì nhận lại đúng địa chỉ cũ.
- Rút crypto bị làm tròn xuống số USD nguyên.
- Khi từ chối lệnh nạp (ví dụ ngoài hạn mức), ePay vẫn trả mã 201 với nội dung lỗi, không có `code` và `hashId`.
- Không có chế độ thử nghiệm. Lệnh có dùng tiền thật hay không tùy vào máy chủ mà trang đang trỏ tới.

- Font Playfair và Source Sans có tải nhưng không được gắn vào Tailwind, nên trang hiện font hệ thống.
- `next.config.mjs` bỏ qua lỗi TypeScript khi build, nên build qua không có nghĩa là kiểu đúng.

## 4. Cách làm đã cân nhắc

1. **Mỗi lệnh có trang riêng, hỏi lại trạng thái định kỳ** [Chốt]. Tải lại không mất, có link để gửi, chỉ viết màn tiến trình một lần. Đổi lại, trạng thái trễ vài giây.
2. Tiến trình nằm trong trang nạp/rút, lịch sử mở cửa sổ nổi. Gần code cũ nhất, nhưng tải lại là mất, không có link, và phải xử lý cùng nội dung ở ba chỗ.
3. Như cách 1, kèm chuyển sang bảng Supabase và realtime. Cập nhật tức thì, hết nguy cơ ghi đè mất lệnh, nhưng tốn công hơn hẳn và cần chuyển dữ liệu cũ. Có thể nâng lên sau mà không phải làm lại giao diện.

## 5. Giao diện

Hướng "Sàn quen thuộc" [Chốt]: menu trái, nền trắng, xanh cổ vịt. Bản mẫu là chuẩn về bố cục, màu và cỡ chữ. Phần dưới chỉ ghi điều bản mẫu không thể hiện hết.

### Nền tảng

| Vai trò | Giá trị |
|---|---|
| Chính (nút, mục đang chọn) | `#007489`, rê chuột `#005f71` |
| Nền nhạt của mục đang chọn | `#e3f2f5` |
| Chữ / chữ phụ | `#1d2b31` / `#4d626b` |
| Đường kẻ / nền khối | `#dfe7ea` / `#f3f7f8` |
| Đang chờ | chữ `#6f4900` trên `#fff3d9` |
| Hoàn thành | chữ `#0b5c45` trên `#e0f1ec` |
| Đã hủy, lỗi | chữ `#a32c24` trên `#fbe9e7` |

- Đặt màu qua các biến có sẵn trong `app/globals.css` để thành phần shadcn tự đổi theo. Biến `--accent` hiện là màu cam và là màu rê chuột của nút phụ, cần đổi sang nền nhạt.
- Font Be Vietnam Pro (400, 500, 600) qua `next/font/google`, bắt buộc có subset `vietnamese`, gắn vào `--font-sans`. Gỡ Playfair và Source Sans.
- Số tiền dùng chữ số đều cột (`tabular-nums`).
- Số tiền nạp và rút cùng màu chữ, phân biệt bằng dấu `+` và `−`. Màu đỏ chỉ dành cho lệnh hủy và lỗi.

### Khung trang

- Tên hiển thị "ePay demo". Đầu trang có số dư và nút đổi ngôn ngữ (VI/EN).
- Menu còn ba mục: Nạp tiền, Rút tiền, Lịch sử. Dưới 768px menu chuyển thành thanh ở cạnh dưới màn hình [Đề xuất].
- Bỏ các mục dẫn tới trang 404, hai menu con rỗng và bốn nút không tác dụng.
- Khung nằm ở `app/layout.tsx`, các trang không tự lắp lại.
- Trang `/` chuyển thẳng tới `/deposit` từ server.

### Nạp tiền (`/deposit`)

- Chọn phương thức và nhập liệu trên cùng một trang.
- **VietQR:** ô số tiền VND tự thêm dấu phân cách hàng nghìn. Bên dưới hiện số USD nhận được. Ngoài khoảng 230.000 đến 253.000.000 VND thì báo lỗi ngay dưới ô và không cho gửi. Không xóa số khách đã nhập (bản cũ có xóa). Ô trống thì chưa báo lỗi, chỉ khóa nút.
- Tạo lệnh xong: mở trang thanh toán ở tab mới như hiện nay, còn tab hiện tại chuyển tới trang của lệnh. Nếu trình duyệt chặn tab mới, nút "Mở lại trang thanh toán" trên trang lệnh là đường dự phòng.
- **Crypto:** chọn phương thức hoặc đổi mạng thì trang tự xin địa chỉ ví và hiện địa chỉ, mã QR, cảnh báo đúng mạng, tiến trình. Không có nút "Đã chuyển tiền".
  - Khi đổi mạng phải **ẩn địa chỉ cũ ngay**, và bỏ qua phản hồi đến muộn của mạng trước. Gửi nhầm mạng là mất tiền.
  - Trang ghi nhớ các lệnh nạp crypto đã có lúc địa chỉ hiện ra, rồi hỏi lại định kỳ. Có lệnh mới thì chuyển tới trang của lệnh đó.

### Rút tiền (`/withdraw`)

- Cùng khung với trang nạp. Số tiền nhập bằng USD, dùng ô số gốc của trình duyệt.
- **Ngân hàng:** hiện số VND khách nhận. Chọn ngân hàng, số tài khoản, tên chủ tài khoản. **Crypto:** mạng và địa chỉ ví, chỉ nhận số USD nguyên vì ePay làm tròn xuống.
- Hạn mức áp dụng đúng con số trang đang ghi: ngân hàng 50 đến 50.000 USD, crypto 20 đến 100.000 USD [Đề xuất]. Vượt số dư thì báo riêng.
- Tạo lệnh xong chuyển tới trang của lệnh.

### Trang lệnh (`/transactions/[transactionId]`)

Gồm tiêu đề theo trạng thái, khối số tiền kèm một nút hành động, và tiến trình.

| Loại lệnh | Các bước |
|---|---|
| Nạp VietQR | Đã tạo lệnh (giờ tạo, mã ePay) → Chờ khách chuyển khoản → ePay gửi callback (giờ cập nhật) → Cộng vào số dư |
| Nạp crypto | Khách đã gửi coin → ePay đã gửi callback (giờ tạo) → Đã cộng vào số dư |
| Rút | Đã tạo lệnh, trừ số dư (giờ tạo, mã ePay) → ePay chuyển tiền cho khách → ePay gửi callback (giờ cập nhật) → Hoàn tất |
| Nạp VietQR lệch số tiền (`verifying`) | Đã tạo lệnh → Đã nhận 2.000.000 VND, khác số tiền của lệnh → ePay đang đối soát → Cộng vào số dư |
| Nạp bị hủy | Đã tạo lệnh → ePay gửi callback: đã hủy vì quá hạn chưa nhận được tiền. Số dư không đổi |
| Rút bị hủy hoặc thất bại | Đã tạo lệnh → ePay gửi callback: đã hủy → Đã hoàn tiền vào số dư |

- Chỉ hiện giờ nào có trong dữ liệu. Lệnh hủy cũ không có `updatedAt` thì để trống, không suy ra.
- Nút hành động: lệnh nạp VietQR đang chờ là "Mở lại trang thanh toán". Lệnh đã xong hoặc đã hủy là tạo lệnh khác cùng loại. Lệnh rút đang chờ không có nút.
- Khi lệnh còn `pending` hoặc `verifying`, hỏi lại khoảng 4 giây một lần. Dừng khi lệnh kết thúc hoặc tab bị ẩn, hỏi ngay khi tab hiện lại. Lỗi mạng thì giữ nội dung đang có và thử tiếp. Lỗi ba lần liền thì hiện dòng "Chưa cập nhật được trạng thái, đang thử lại".
- Khi lệnh kết thúc, số dư trên đầu trang cập nhật theo.
- Trạng thái lạ xử lý như đang chờ. Mã không tồn tại thì báo không tìm thấy kèm link về Lịch sử.
- Việc chuyển từ các bước dữ liệu thành tiến trình nên là một hàm thuần để kiểm tra riêng.

### Lịch sử (`/transactions`)

- Một dòng tổng: Đã nạp, Đã rút, Chênh lệch. Thay cho bốn thẻ màu.
- Tìm theo mã lệnh hoặc mã ePay, lọc Tất cả / Nạp / Rút. Đổi bộ lọc hoặc từ khóa thì về trang 1.
- Mỗi hàng là một link tới trang lệnh. Trên điện thoại gộp thành hai dòng như bản mẫu. Lệnh không có mã ePay thì hiện mã lệnh.
- Phân trang gồm Trước, Tiếp và "Trang 2 / 7". Bản cũ chỉ bấm được năm trang đầu.
- Có trạng thái đang tải, chưa có lệnh nào (kèm link tạo lệnh nạp), không tìm thấy, và lỗi (kèm nút thử lại).

### Câu chữ, lỗi, khả năng tiếp cận

- Mọi câu chữ có đủ tiếng Việt và tiếng Anh trong `lib/translations.ts`. Xóa khóa không còn dùng.
- Gọi API lỗi thì nút trở lại bấm được, lỗi hiện gần nút, dữ liệu đã nhập còn nguyên. Câu lỗi nói rõ cách xử lý. Thông báo nổi chỉ dùng cho "đã sao chép".
- Dùng được bằng bàn phím, viền focus rõ, ô nhập có nhãn, vùng bấm tối thiểu 44px trên điện thoại, đổi trạng thái được trình đọc màn hình đọc lên.
- Chuyển động duy nhất là lúc một bước chuyển sang hoàn thành. Tôn trọng cài đặt giảm chuyển động.

## 6. Thay đổi phía server

1. **Đưa khóa ePay về server** [Đề xuất, chủ dự án đã được báo]. Thêm hai route: lấy địa chỉ ví (chỉ nhận `BSC`, `TRON`, `ETHEREUM`) và lấy danh sách ngân hàng. Không client component nào còn import `lib/epay-api.ts`. Khóa đọc từ `EPAY_API_KEY`, chưa có thì dùng tên cũ `NEXT_PUBLIC_EPAY_API_KEY` để bản đang chạy không gãy.
2. **Luôn đọc dữ liệu mới nhất.** Đặt `force-dynamic` cho các route GET đọc dữ liệu, vì Next.js 14 có thể giữ lại kết quả `fetch` mà thư viện Supabase gọi bên trong. Khi ghi file lên Supabase Storage, đặt `cacheControl: "0"` (mặc định của thư viện là một giờ). Đây là phòng ngừa, chưa xác nhận được có lỗi thật. `app/api/deposit/route.ts` đang có bản sao riêng của hàm đọc/ghi, chuyển sang dùng chung `lib/supabase.ts`.
3. **Callback:**
   - Ánh xạ trạng thái: `SUCCEED` thành `success`. `CANCELED` và `FAILED` thành `cancel`, lệnh rút thì hoàn tiền. `VERIFYING` thành `verifying`, chưa cộng tiền. Giá trị khác thì giữ nguyên lệnh và trả 200.
   - Lưu `updatedAt` mỗi khi trạng thái đổi, kể cả lúc hủy.
   - Nạp VietQR cộng số dư theo số tiền thực nhận (`orderAmount`), không theo số tiền của lệnh [Đề xuất]. Hiện khách chuyển thiếu vẫn được cộng đủ.
   - Nạp crypto xử lý ở nhánh riêng: chỉ tạo lệnh và cộng tiền khi `orderType` là `DEPOSIT` và `orderStatus` là `SUCCEED`, lưu `ref` bằng `orderCode`. Hiện mọi callback có `isCrypto` đều sinh ra một lệnh nạp "success", kể cả callback của lệnh rút hoặc lệnh hủy.
   - Callback nạp crypto không phải `SUCCEED` thì không ghi gì và trả 200.
   - Các callback khác không khớp lệnh nào thì trả 404 thay vì lỗi 500.
   - Callback gửi lại cho lệnh đã kết thúc, tính cả nạp crypto trùng `ref`: không ghi gì và trả 200. Hiện trả 400 nên ePay gửi lại thêm bốn lần, còn nạp crypto thì bị cộng tiền lặp.
   - Ngoại lệ: lệnh đã hủy mà nhận `SUCCEED` thì vẫn xử lý [Đề xuất, thêm khi lập kế hoạch]. ePay cho nhân viên khớp tay lệnh đã quá hạn khi khách chuyển muộn. Lệnh nạp được cộng tiền, lệnh rút đã hoàn thì trừ lại.
4. **Lưu nơi nhận của lệnh rút** để trang lệnh hiển thị: tên ngân hàng và **bốn số cuối** tài khoản, hoặc mạng và địa chỉ ví [Đề xuất]. Không lưu số tài khoản đầy đủ và tên chủ tài khoản, vì lịch sử mở cho mọi người xem. Trang lệnh hiện "Về Vietcombank, •••3456" thay vì đủ số như bản mẫu.
5. **Kiểm tra số tiền ở server** cho cả nạp và rút: là số hữu hạn, trong hạn mức. Hiện số âm lọt qua được bước kiểm tra số dư. Tỷ giá và hạn mức đặt ở một nơi, trang và server dùng chung. Rút crypto thì địa chỉ ví phải đúng dạng của mạng đã chọn [Đề xuất, thêm khi lập kế hoạch], vì gửi sai mạng là mất tiền.
6. **Sửa phân trang:** trang gửi `offset` là số trang, server lại hiểu là số dòng, nên trang 2 đang hiện từ dòng thứ hai.
7. **Lưu số VND gốc** của lệnh VietQR, cả nạp lẫn rút. Hiện chỉ lưu USD đã làm tròn, tính ngược sẽ ra số sai (500.000 thành 500.020) và trang sẽ bảo khách chuyển sai tiền. Lệnh cũ không có số VND thì chỉ hiện USD.
8. **Kiểm tra phản hồi của ePay khi tạo lệnh.** Thiếu `code` (hoặc thiếu `hashId` với nạp VietQR) thì coi là thất bại: không lưu lệnh, không trừ số dư, báo lỗi cho người dùng.
9. Tìm kiếm khớp thêm `ref`. Lỗi "Insufficient balance" từ server được đưa tới người dùng thay vì nuốt mất.

## 7. Dọn dẹp

Xóa khi không còn nơi nào dùng: `header.tsx` và `sidebar.tsx` (gộp thành một khung), `transaction-card.tsx`, `transaction-success.tsx`, `transaction-success-modal.tsx`, `styles/globals.css` (bảng màu mặc định của shadcn, không nơi nào import), và `public/images/exness-logo.png`, vốn là ảnh chụp trang của Exness đang được phục vụ công khai. Không đụng tới các thành phần `components/ui` chưa dùng.

## 8. Kiểm tra trước khi coi là xong

- `next build` qua, file mới và file sửa không có lỗi TypeScript.
- Tìm khóa ePay và `X-API-KEY` trong `.next/static` không ra kết quả.
- Một bài kiểm tra nhỏ, chạy bằng `node`, không cài framework, cho: hàm tạo tiến trình (mọi dòng trong bảng ở mục 5 và trạng thái lạ), và kiểm tra hạn mức (biên dưới, biên trên, số âm, không phải số).
- Chạy thử trên trình duyệt ở 375px và 1440px cho mọi màn, cả hai ngôn ngữ, không cuộn ngang.
- Chạy hết luồng với callback giả lập gửi vào `/api/callback`: nạp thành công, nạp lệch số tiền rồi thành công, nạp quá hạn, rút thành công, rút bị hủy, rút thất bại, nạp crypto, rút crypto, và một callback gửi hai lần (số dư chỉ đổi một lần). Trang tự đổi mà không tải lại.
- Chạy thử không được gọi ePay thật hay ghi vào dữ liệu Supabase thật. Dùng bản giả lập cục bộ.
- Bản giả lập không tái hiện được cache của Supabase, nên sau khi triển khai, chủ dự án tạo một lệnh thử để xác nhận trạng thái và số dư đổi trong vài giây.

## 9. Rủi ro còn lại, ngoài phạm vi

- **Khóa ePay cũ đã lộ** thì vẫn lộ. Chủ dự án cần tự đổi khóa sau khi bản mới chạy.
- **Trang không có đăng nhập.** Ai có link cũng tạo được lệnh rút, giới hạn bởi số dư demo.
- **Hai người tạo lệnh cùng lúc có thể mất một lệnh**, vì ghi đè cả file. Cách 3 ở mục 4 giải quyết việc này.
- **Lệnh rút crypto sẽ không tự hoàn tất, do lỗi ở `epay-api`.** `updateWithdrawalOrderByCrypto` (`src/modules/resources/withdrawals/withdrawals.service.ts:143`) thiếu `{ new: true }`, nên callback gửi trạng thái cũ `PENDING` thay vì `SUCCEED`. Cần sửa ở repo đó.
- **ePay chỉ lưu địa chỉ callback của ví ở lần xin ví đầu tiên.** Đổi tên miền của demo thì callback nạp crypto vẫn về tên miền cũ.
- **Nạp crypto dùng chung một ví** (`customerId` cố định là `1`), nên nếu hai người cùng chờ, cả hai sẽ được chuyển tới lệnh đầu tiên về.

## 10. Để người làm tự quyết

Cách chia file và component, cách báo cho đầu trang tải lại số dư, tên các route mới, câu chữ tiếng Anh, khung chờ tải, và cách giả lập ePay cùng Supabase khi chạy thử.

## 11. Chờ chủ dự án trả lời

Trang chạy với tiền thật hay môi trường thử? Nếu là môi trường thử, thêm dòng "Môi trường thử, không dùng tiền thật" ở khung trang. Nếu là tiền thật, cần cảnh báo trước khi tạo lệnh và chặn việc rút tiền tự do trước khi đưa bản mới lên.

## Những chỗ làm khác bản thiết kế

- **Rút tiền gặp lỗi không rõ kết quả** (ePay không trả lời, mất mạng, lỗi máy chủ): trang báo lệnh có thể đã được nhận và mời kiểm tra bên ePay trước khi tạo lại, thay vì báo "ePay chưa nhận lệnh, thử lại". Thử lại ngay có thể rút hai lần.
- **Trang lệnh tải lần đầu cả khi tab bị ẩn.** Tab thanh toán luôn mở đè lên trang lệnh, nên nếu chờ tab hiện lại mới tải thì người dùng quay về chỉ thấy khung trống. Các lần hỏi sau vẫn ngừng khi tab ẩn.
- **Đang đối soát** thì khung số tiền chỉ hiện số VND thực nhận, không hiện số USD, vì số USD chưa chốt.
- **Bảng lịch sử năm cột** bắt đầu từ 1024px. Từ 768 đến 1023px dùng kiểu hàng như điện thoại vì thanh bên trái đã chiếm chỗ.
- **Lịch sử trống** dùng nút "Tạo lệnh nạp", không phải "Tạo lệnh nạp khác".
- **Mọi lần ghi lệnh và số dư xếp hàng** (`lib/exclusive.ts`), và lệnh rút trừ số dư trước khi gọi ePay, hoàn lại nếu ePay lỗi. Trước đó năm lệnh rút gửi cùng lúc đều qua dù số dư chỉ đủ một. Hàng đợi chỉ có tác dụng trong một tiến trình: nếu máy chủ chạy nhiều bản cùng lúc (Vercel có thể làm vậy) thì cần cách 3, chuyển sang bảng Supabase.
- **Trang của lệnh đã hủy vẫn hỏi lại, 15 giây một lần,** vì tiền có thể về muộn và ePay gửi `SUCCEED` sau `CANCELED`. Lệnh thành công thì ngừng hẳn.

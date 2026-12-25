# Đưa Lossify lên mạng miễn phí

English: [ONLINE.md](ONLINE.md)

Hướng dẫn này dành cho người chưa từng đưa trang web nào lên mạng. Đọc hết một bước rồi mới bắt đầu làm bước đó. Để ra khoảng hai tiếng, và đừng làm sát ngày diễn.

Nội dung được viết theo tài liệu công khai của bốn công ty vào tháng 12/2026. **Chưa có người nào làm thử với tài khoản thật.** Nút có thể mang tên khác hoặc nằm ở chỗ khác. Chỗ nào tài liệu không nói trang trông thế nào thì hướng dẫn cũng ghi rõ: khi đó tìm đúng việc cần làm, đừng tìm đúng từng chữ. Trang có mục nào mà hướng dẫn không nhắc tới thì để nguyên.

## Bạn sẽ có gì

| Phần | Công ty | Làm gì | Gói |
| --- | --- | --- | --- |
| Trang | Vercel | gửi Lossify đến điện thoại, máy tính và chuyển mọi thứ tới máy chủ | Hobby, 0 đồng |
| Máy chủ | Render | xử lý mọi việc | Workspace Hobby, loại máy Free, 0 đồng |
| Dữ liệu | Turso | giữ bài hát, thành viên, lịch tập và ảnh hậu trường | Free, 0 đồng |
| Đăng nhập | Google | cho mọi người đăng nhập bằng Google | 0 đồng |

Miễn phí nên có vài giới hạn:

- Máy chủ ngủ sau 15 phút không có người dùng. Người mở tiếp theo chờ khoảng một phút. Lossify báo điều đó rồi tự chạy tiếp.
- Render cho gửi đi 5 GB mỗi tháng. Lossify tự đếm mọi thứ máy chủ gửi đi. Từ 3,5 GB, ảnh hậu trường chỉ còn cỡ nhỏ. Từ 4,2 GB, Lossify không hiện và không nhận ảnh hậu trường nữa cho đến tháng sau. Các phần khác vẫn chạy.
- Nếu vẫn chạm giới hạn, công ty đó tạm dừng dịch vụ đến tháng sau. Bạn không mất tiền, miễn là chưa nhập thẻ.

## Bốn điều phải nhớ

1. **Không nhập thẻ ở bất cứ đâu.** Không bước nào cần thẻ. Trang nào đòi thẻ, phương thức thanh toán hoặc tài khoản thanh toán thì đóng lại: bạn vào nhầm chỗ, hoặc công ty đó đã đổi quy định. Không có thẻ thì không công ty nào trừ tiền của bạn được.
2. **Không bấm “Upgrade”, “Pro”, “Start trial”, “Add payment method” hay “Enable overages”.** Kể cả khi nút đó ghi “miễn phí 14 ngày”.
3. **Không gửi hai mã bí mật cho người khác.** Đó là token của cơ sở dữ liệu và `ORIGIN_SECRET`. Bạn bè, nhân viên hỗ trợ, trợ lý AI hay nhóm chat đều không cần đến chúng. Mỗi mã chỉ đi từ trang này sang một ô ở trang khác. Không ghi chúng vào tệp nào trong kho mã này, vì kho mã đang để công khai.
4. **Để Lossify AI tắt.** Khóa của phần này, `ANTHROPIC_API_KEY`, thuộc một dịch vụ tính tiền từng câu hỏi. Không nhập khóa đó ở Render. Có khóa thì máy chủ không khởi động.

## Cần chuẩn bị

- Máy tính có sẵn kho mã này, Node 24 và yarn 1.22, đã chạy `cd backend && yarn install` một lần. Các lệnh bên dưới dùng cho Linux và macOS. Trên Windows thì dùng Git Bash hoặc WSL.
- Tài khoản Google, và tài khoản GitHub đang giữ kho mã.
- Một phần mềm quản lý mật khẩu. Tạo một ghi chú “Lossify online” rồi điền dần:

| Tên | Trông như thế nào | Lấy ở | Điền vào | Bí mật |
| --- | --- | --- | --- | --- |
| Địa chỉ thử | `https://<project>-git-next-<tên>.vercel.app` | bước 1 | Google, Render | không |
| Địa chỉ chính | `https://<project>.vercel.app` | bước 1 | Google, Render | không |
| `DATABASE_URL` | `libsql://<database>-<tên>.turso.io` | bước 2 | Render | không |
| `DATABASE_TOKEN` | một dòng rất dài | bước 2 | Render | **có** |
| `GOOGLE_CLIENT_ID` | kết thúc bằng `.apps.googleusercontent.com` | bước 3 | Render | không |
| `ORIGIN_SECRET` | 64 chữ và số | bước 4 | Render, Vercel | **có** |
| Địa chỉ máy chủ | `https://<service>.onrender.com` | bước 4 | `frontend/vercel.json` | không |

Mọi thứ được thử trước trên nhánh `next`, ở địa chỉ thử. Trang chính không thay đổi gì cho đến bước 7. Nếu địa chỉ chính chưa có người dùng thì có cách ngắn hơn:

## Làm thẳng trên địa chỉ chính

Bỏ địa chỉ thử thì phần lớn bước 7 cũng không cần nữa. Bản mới phải có sẵn trên nhánh `main`: danh sách tệp ở đó có `render.yaml`. Cho đến khi xong bước 5, trang chính chỉ báo là Lossify đang khởi động. Làm lần lượt từng bước, với những thay đổi sau:

| Bước | Làm khác đi |
| --- | --- |
| 1 | Bỏ mục 3 |
| 3 | “Authorized JavaScript origins”: chỉ thêm địa chỉ chính |
| 4 | Chọn nhánh `main`, và `APP_ORIGIN` là địa chỉ chính |
| 5 | Cả hai giá trị chỉ dành cho **Production**. Sửa `frontend/vercel.json` trên nhánh `main`. Bỏ mục 4 |
| 6 | Dùng `git switch main`, và địa chỉ chính thay cho địa chỉ thử |
| 7 | Chỉ làm mục 8 |

## Bước 1. Vercel: xem hai địa chỉ

Project trên Vercel đã có sẵn và đã nối với GitHub.

1. Mở vercel.com, đăng nhập rồi mở project.
2. **Kiểm tra gói miễn phí.** Mở phần cài đặt của tài khoản hoặc team, vào “Billing”. Ở đó phải ghi **Hobby** và không có thẻ nào. Nếu ghi Pro hoặc Pro Trial thì dừng lại, chuyển về Hobby trước.
3. Trong project, mở danh sách deployment. Mở bản mới nhất của nhánh `next`. Trong các địa chỉ của bản đó có một địa chỉ chứa `-git-next-`. Đó là địa chỉ thử, giữ nguyên qua mọi bản mới của nhánh. Các địa chỉ có chữ ngẫu nhiên thì mỗi lần một khác, đừng dùng.
4. Địa chỉ chính là địa chỉ mà project ghi ở phần “Production”.
5. Ghi lại cả hai, bắt đầu bằng `https://` và **không** có dấu gạch chéo ở cuối.

Không bấm: “Upgrade to Pro”, “Password Protection” (mất tiền), “Buy domain”.

## Bước 2. Turso: cơ sở dữ liệu

1. Mở app.turso.tech/signup rồi đăng ký. Turso ghi rõ là không cần thẻ. Nếu trang đòi thẻ thì dừng ở đây.
2. **Kiểm tra gói miễn phí.** Tìm mục “Billing” hoặc “Plan”. Ở đó phải ghi **Free**. Nếu có công tắc “overages” thì công tắc đó phải **tắt**: khi bật, Turso tính tiền phần vượt giới hạn miễn phí. Không được có phương thức thanh toán nào.
3. Tạo cơ sở dữ liệu. Tài liệu chỉ mô tả cách làm bằng dòng lệnh, không nói gì về trang web. Nếu trang web có nút tạo database mới thì dùng nút đó. Nếu không, cài công cụ dòng lệnh của Turso theo tài liệu của họ (docs.turso.tech, phần “CLI”), đăng nhập trong đó rồi chạy `turso db create lossify`.
   - Tên: `lossify`
   - Nơi đặt: **Tokyo** (`aws-ap-northeast-1`), gần máy chủ nhất. Lựa chọn thứ hai: Mumbai (`aws-ap-south-1`). Ghi lại bạn đã chọn nơi nào, vì bước 5 cần đến.
4. Chép địa chỉ của cơ sở dữ liệu vào ghi chú, dòng `DATABASE_URL`. Địa chỉ này bắt đầu bằng `libsql://`.
5. Tạo token cho cơ sở dữ liệu này: ngay trên trang của nó, hoặc bằng `turso db tokens create lossify`. Token phải có quyền đọc **và ghi**. Chọn không có ngày hết hạn, nếu không Lossify sẽ ngừng chạy vào ngày đó. Cất ngay vào phần mềm quản lý mật khẩu với tên `DATABASE_TOKEN`, vì có thể trang chỉ hiện token một lần.
6. Thử cơ sở dữ liệu từ máy của bạn khi trong đó chưa có gì. Lệnh `read -rs` chờ bạn dán token rồi bấm Enter. Token không hiện ra và cũng không nằm lại trong lịch sử lệnh:

   ```bash
   cd backend
   export DATABASE_URL='libsql://…'        # dán địa chỉ của bạn vào giữa hai dấu nháy
   read -rs DATABASE_TOKEN && export DATABASE_TOKEN
   yarn db:try
   ```

   Dòng nào cũng phải bắt đầu bằng `OK`, và dòng cuối là “This database does what Lossify needs.” Nếu có dòng `WRONG` thì dừng lại, giữ kết quả đó (trong đó không có token) và chưa dùng cơ sở dữ liệu này.

   Để nguyên cửa sổ dòng lệnh này, bước 6 còn cần. Khi bạn đóng cửa sổ, cả hai giá trị sẽ mất.

## Bước 3. Google: đăng nhập

1. Mở console.cloud.google.com rồi đăng nhập. Tạo project mới tên `Lossify`, hoặc dùng project đã có cho việc này. Nếu Google mời dùng thử miễn phí hoặc tặng tiền dùng thử thì **đừng** bắt đầu, vì phần đó đòi thẻ. Bạn không cần đến nó.
2. **Kiểm tra gói miễn phí.** Mở “Billing” trong menu. Ở đó nên ghi là project này chưa có billing account. Để nguyên như vậy.
3. Tìm “Google Auth Platform” (ô tìm kiếm ở trên cùng). Điền phần “Branding”:
   - App name: `Lossify`. Support email: email của bạn.
   - Homepage: địa chỉ chính. Privacy policy: địa chỉ chính thêm `/privacy` ở cuối.
   - Để trống logo. Có logo thì Google muốn duyệt ứng dụng trước.
4. Ở “Audience”, nếu được hỏi thì chọn External. Bấm **Publish app** để trạng thái là “In production”. Nếu không, chỉ người có tên trong danh sách mới đăng nhập được.
5. Ở “Clients”, tạo client mới. Loại: **Web application**. Tên: `Lossify online`.
   - “Authorized JavaScript origins”: thêm địa chỉ thử, rồi thêm địa chỉ chính. Cả hai có `https://`, không có dấu gạch chéo ở cuối.
   - “Authorized redirect URIs”: để trống.
6. Bấm tạo. Chép **client ID** vào ghi chú, dòng `GOOGLE_CLIENT_ID`. Lossify không dùng “client secret”, đừng chép mã đó đi đâu.

Không cần khóa Google Drive. Khi không có khóa, thư mục ảnh hiện theo giao diện của Google. Sau này thêm cũng được (`backend/README.md`, phần “Pictures from Google Drive”).

## Bước 4. Render: máy chủ

Tạo mã bí mật thứ hai trước. Chạy `openssl rand -hex 32` trong cửa sổ dòng lệnh rồi cất dòng nhận được vào phần mềm quản lý mật khẩu với tên `ORIGIN_SECRET`.

1. Mở render.com rồi đăng ký, tốt nhất là bằng tài khoản GitHub đang giữ kho mã. Không trang nào của Render nói việc này cần thẻ. Nếu trang đòi thẻ thì dừng lại.
2. Nếu được hỏi gói cho workspace, chọn **Hobby**, $0. Không chọn Pro, Scale hay Enterprise.
3. **Kiểm tra gói miễn phí.** Mở “Billing”. Ở đó phải ghi Hobby và không có phương thức thanh toán nào. Chỉ khi có thẻ, Render mới trừ tiền được cho phần vượt 5 GB hoặc vượt số phút build.
4. Chọn **New**, rồi **Blueprint**. Blueprint là danh sách những gì Render cần tạo, nằm trong tệp `render.yaml` của kho mã này.

   Nếu Render chỉ đòi thẻ khi tạo blueprint thì không nhập. Quay lại, chọn **New**, rồi **Web Service**, với cùng kho mã và nhánh `next`. Tự chép mọi thứ từ `render.yaml`: khu vực, thư mục gốc (`backend`), hai lệnh, đường dẫn health check và từng tên trong `envVars` kèm giá trị. Loại máy phải là **Free**. Sau đó làm tiếp từ mục 8.
5. Nối kho mã. Chỉ cho Render vào đúng kho mã này, không cho vào tất cả.
6. Chọn nhánh **`next`**. Đặt tên cho blueprint, ví dụ `lossify`.
7. Render hiện những gì sắp tạo. **Xem kỹ rồi mới đi tiếp.** Phải có đúng **một** web service và bên cạnh ghi **Free**. Nếu thấy “Starter”, “Standard”, một mức giá, một cơ sở dữ liệu hoặc một ổ đĩa thì quay lại, không tạo gì cả. Blueprint đã ghi `plan: free`, nên khi đó có gì đó không đúng.
8. Render hỏi các giá trị sau:

   | Ô | Điền gì |
   | --- | --- |
   | `DATABASE_URL` | lấy trong ghi chú |
   | `DATABASE_TOKEN` | lấy trong phần mềm quản lý mật khẩu |
   | `ORIGIN_SECRET` | lấy trong phần mềm quản lý mật khẩu |
   | `APP_ORIGIN` | **địa chỉ thử**, có `https://`, không có dấu gạch chéo ở cuối |
   | `GOOGLE_CLIENT_ID` | lấy trong ghi chú |
   | `FIRST_CLUB_NAME` | tên câu lạc bộ của bạn |
   | `FIRST_ADMIN_EMAIL` | email Google mà bạn sẽ dùng để đăng nhập |
   | `PRIVACY_CONTACT` | người trả lời câu hỏi về dữ liệu cá nhân: email hoặc tên. Ai cũng thấy ở trang `/privacy` |
   | `GOOGLE_DRIVE_API_KEY` | để trống |

   Render chỉ hỏi lần này. Sau này bạn sửa trong service, mục “Environment”.
9. Bấm tạo. Lần build đầu mất vài phút. Log của service cho biết đang làm gì. Khi service ghi “Live” là xong.
10. Chép địa chỉ của service vào ghi chú, dòng địa chỉ máy chủ: `https://<service>.onrender.com`. Nếu tên đã có người dùng, Render thêm vài ký tự vào sau. Chép lại, đừng tự gõ.
11. Trong phần cài đặt của **blueprint**, tắt **Auto Sync** (“No”). Nếu không, mọi thay đổi của `render.yaml` trên GitHub được thực hiện ngay, kể cả thay đổi tạo ra dịch vụ mất tiền.
12. Trong phần cài đặt của **service**, kiểm tra: Instance type là **Free**. Auto-Deploy **tắt**: mỗi lần build đều tốn phút, và bạn là người quyết định khi nào có bản mới.

Mở địa chỉ máy chủ, thêm `/api/health` ở cuối. Chậm nhất sau một phút bạn thấy `{"status":"ok","db":"ok"}`. Mọi trang khác ở địa chỉ này đều trống, kèm lỗi 403. Như vậy là đúng.

Không bấm: “Upgrade” cạnh loại máy, “Add disk”, “Scale”, “New PostgreSQL”, “New Key Value”, “Add payment method”.

## Bước 5. Vercel: nối trang với máy chủ

Nhập giá trị trước rồi mới sửa trên GitHub: giá trị chỉ có tác dụng với những bản được build sau đó.

1. Trong project, mở “Settings”, rồi “Environment Variables”. Thêm:

   | Key | Value | Environment |
   | --- | --- | --- |
   | `ORIGIN_SECRET` | lấy trong phần mềm quản lý mật khẩu, giống hệt ở Render | **Preview**, chỉ cho nhánh `next` |
   | `VITE_DATA_REGION` | nơi đặt cơ sở dữ liệu: `aws-ap-northeast-1` là Tokyo, `aws-ap-south-1` là Mumbai | Preview và Production |

   `VITE_DATA_REGION` không bí mật. Nhờ nó, trang `/privacy` cho mọi người biết dữ liệu của họ nằm ở nước nào. Nếu máy chủ không đặt ở Singapore, thêm cả `VITE_SERVER_REGION` với tên khu vực theo cách gọi của Render (`oregon`, `ohio`, `virginia` hoặc `frankfurt`).

   Cũng ở trang đó, bật **Automatically expose System Environment Variables**. Nếu tắt, link gửi trong tin nhắn không có ảnh.

   Vì sao chỉ nhánh `next`: nếu không, bản xem trước của nhánh khác cũng vào được dữ liệu của câu lạc bộ.
2. Cho trang biết máy chủ ở đâu. Trước hết, kiểm tra địa chỉ có đúng là máy chủ của bạn không:

   ```bash
   node deploy/check-online.mjs --server https://<service>.onrender.com
   ```

   Nếu có dòng `WRONG` thì dừng lại. Nếu không, trên github.com, mở kho mã, chọn nhánh **`next`**, mở `frontend/vercel.json`. Bấm biểu tượng cây bút. Tìm dòng duy nhất có `not-set.invalid`:

   ```
   "dest": "https://not-set.invalid/api/$1",
   ```

   Chỉ thay `not-set.invalid` bằng địa chỉ máy chủ, bỏ `https://`:

   ```
   "dest": "https://<service>.onrender.com/api/$1",
   ```

   Commit vào nhánh `next`. Địa chỉ này không bí mật. Kiểm tra từng chữ: ai sở hữu địa chỉ ở dòng này sẽ nhận mọi thứ mọi người gửi cho Lossify.
3. Vercel tự build nhánh đó. Chờ đến khi deployment mới ghi “Ready”.
4. Ở gói miễn phí, Vercel có thể bắt người mở địa chỉ thử phải đăng nhập Vercel. Nếu lần kiểm tra ở bước 6 báo như vậy, mở “Settings”, rồi “Deployment Protection”, và tắt **Vercel Authentication** cho đến khi thử xong. Không đụng đến “Password Protection”, vì phần đó mất tiền.

## Bước 6. Chạy thử

Trên máy của bạn, với bản mới nhất của nhánh:

```bash
git switch next && git pull
node deploy/check-online.mjs https://<địa chỉ thử>
```

Lệnh này hỏi trang từ bên ngoài như một người truy cập, không thay đổi gì và không cần mã nào. Nếu có dòng `WRONG`:

| Số | Làm gì |
| --- | --- |
| 1 | Có đúng là địa chỉ chứa `-git-next-` không? Nếu Vercel đòi đăng nhập: bước 5, mục 4 |
| 2, 3, 4 | Địa chỉ này đang hiện bản khác. Deployment mới nhất của `next` đã “Ready” chưa? |
| 5 | Mở service ở Render và xem log. Lần deploy cuối đã “Live” chưa? Dòng có chữ “Invalid environment” hoặc “is wrong” nêu tên giá trị bị sai: sửa trong “Environment” |
| 6 | `ORIGIN_SECRET` ở hai nơi không giống nhau, hoặc Vercel chưa build lại từ lúc nhập. Chép lại vào cả hai nơi rồi bấm “Redeploy” ở Vercel |
| 7 | `GOOGLE_CLIENT_ID` ở Render |
| 8 | `APP_ORIGIN` ở Render phải giống hệt địa chỉ bạn đang kiểm tra |
| 9, 10, 11 | Chưa làm tiếp. Giữ lại kết quả và hỏi người hiểu mã nguồn |
| 12 | Địa chỉ máy chủ có đúng không? Nếu báo là máy chủ trả lời tất cả mọi người thì ở Render đang thiếu `ORIGIN_SECRET` |

Sau khi bạn sửa “Environment”, Render khởi động lại máy chủ hoặc hỏi bạn có muốn không: chọn deploy.

Sau đó thử bằng tay:

1. Mở địa chỉ thử trên điện thoại. Đăng nhập bằng email Google đã điền ở `FIRST_ADMIN_EMAIL`. Lossify hỏi bạn có muốn vào câu lạc bộ không: chọn tham gia. Nếu Google báo `origin_mismatch` thì địa chỉ này còn thiếu trong “Authorized JavaScript origins”. Địa chỉ mới thêm có thể phải chờ một lúc.
2. Tạo một chương trình và thêm một bài.
3. Mở Lossify trên thiết bị thứ hai, cả hai cùng mở một chương trình. Thêm một bài trên máy này. Máy kia hiện bài đó sau một, hai giây. Nếu lần nào cũng mất đến nửa phút thì Vercel đang giữ lại phần cập nhật trực tiếp. Khi đó Lossify tự hỏi lại mỗi 30 giây. Vẫn dùng được, nhưng ghi lại điều này.
4. Chụp một ảnh trong Hậu trường rồi xem trên thiết bị thứ hai.
5. Đóng Lossify trên mọi thiết bị trong 20 phút. Mở lại: trang phải báo đang khởi động rồi tự mở sau khoảng một phút. Nếu lâu hơn nhiều hoặc hiện thứ khác thì ghi lại bạn thấy gì.
6. Mở `/privacy`. Phần “Công ty khác” phải nêu Vercel, Render, Turso với đúng nơi đặt.
7. Tạo bản sao lưu đầu tiên trong cửa sổ dòng lệnh của bước 2: `yarn db:backup`. Tệp nằm trong `backend/backups/`, chứa mọi dữ liệu kể cả ảnh, nên cất cẩn thận như chính dữ liệu đó.
8. Sau đó chạy `unset DATABASE_URL DATABASE_TOKEN` hoặc đóng cửa sổ dòng lệnh này. Khi hai giá trị còn đó, mọi lệnh trong cửa sổ đều làm việc với dữ liệu thật của câu lạc bộ.

## Bước 7. Trang chính

Từ đây, ai mở địa chỉ chính cũng thấy Lossify mới thay cho bản cũ. Dữ liệu là cùng một nơi với địa chỉ thử: những gì bạn đã thử vẫn còn đó. Không muốn giữ thì xóa trong ứng dụng trước.

1. Tạo `ORIGIN_SECRET` **mới** bằng `openssl rand -hex 32` rồi cất vào phần mềm quản lý mật khẩu, thay cho mã cũ. Vercel giữ lại mọi bản từng build, mỗi bản có địa chỉ riêng và vẫn dùng mã cũ. Đổi mã thì các bản đó không vào được máy chủ nữa.
2. Vercel, “Environment Variables”: xóa `ORIGIN_SECRET` của Preview. Thêm mã mới, chỉ cho **Production**.
3. Render, “Environment”: đổi `ORIGIN_SECRET` thành mã mới và `APP_ORIGIN` thành **địa chỉ chính**, cùng một lần. Từ lúc này địa chỉ thử không vào được máy chủ nữa. Như vậy là đúng, vì máy chủ chỉ tin một trang.
4. GitHub: mở pull request từ `next` vào `main` rồi merge. Vercel tự build trang chính.
5. Render: trong cài đặt của service, nếu có ô chọn nhánh thì đổi sang `main`, trong cài đặt của blueprint cũng vậy. Sau đó chọn “Manual Deploy” một lần.
6. Chạy `node deploy/check-online.mjs https://<địa chỉ chính>`, rồi thử lại bằng tay từ mục 1 đến mục 3 ở trên.
7. Nếu đã tắt **Vercel Authentication** ở bước 5 thì bật lại.
8. Trong Lossify, vào Câu lạc bộ, tạo link mời rồi gửi cho thành viên.

## Khi có bản mới

1. Push hoặc merge vào `main`. Vercel tự build trang trong vài phút.
2. Sang Render ngay và chọn “Manual Deploy”. Máy chủ không tự làm việc này.
3. Chạy `check-online.mjs`.

Trước bản mới có thay đổi cơ sở dữ liệu thì sao lưu.

## Mỗi tháng

- Chạy `yarn db:backup`, và cả sau mỗi chương trình. Nhập hai giá trị trước như ở bước 2. Xong thì chạy `unset DATABASE_URL DATABASE_TOKEN`.
- Xem “Billing” ở Vercel, Render, Turso và Google: không có thẻ, vẫn là gói miễn phí, “overages” vẫn tắt. Ở Render không có `ANTHROPIC_API_KEY`.
- Xem mức đã dùng ở Render (outbound bandwidth, 5 GB) và ở Turso.

Các công ty có thể đổi gói miễn phí. Nếu một ngày nào đó họ đòi tiền, bản sao lưu của bạn chạy được trên máy chủ khác: xem “Chuyển về máy chủ riêng”.

## Khi có gì đó báo đỏ

| Bạn thấy | Nghĩa là | Làm gì |
| --- | --- | --- |
| “Lossify vẫn chưa khởi động xong” (hiện sau ba phút) | Máy chủ không khởi động được | Render: mở log của service. Dòng có chữ “Invalid environment” hoặc “is wrong” nêu tên giá trị bị sai |
| Như trên, và Render ghi “Suspended” | Đã hết số giờ hoặc số gigabyte của tháng | Chờ đến ngày 1. **Không nhập thẻ.** Dữ liệu vẫn an toàn ở Turso |
| “… đã hết hạn mức miễn phí của cơ sở dữ liệu” | Chạm giới hạn của Turso | Vẫn xem được. Xem mức đã dùng ở Turso. Sang tháng sẽ hết. Để “overages” tắt |
| “Lossify đã gửi hết lượng ảnh của tháng này” | Lossify tự giữ để không vượt giới hạn của Render | Không cần làm gì. Đến ngày ghi trong câu đó sẽ hết |
| Trang của Vercel báo đang tạm dừng | Chạm giới hạn của Vercel. Có thể kéo dài đến 30 ngày và không tự hết | Xem “Usage” ở Vercel. Không nâng gói |
| “Yêu cầu này đã bị chặn” khi lưu hoặc đăng nhập | `APP_ORIGIN` không phải địa chỉ mọi người đang dùng | Render, “Environment” |
| Google báo `origin_mismatch` | Google chưa có địa chỉ này | Bước 3, mục 5 |
| Một bản build ở Vercel báo đỏ | Trang vẫn như cũ | Mở deployment đó, đọc những dòng cuối của log |
| Một lần deploy ở Render báo đỏ | Máy chủ của bản trước vẫn chạy | Như trên. Nếu bản mới đã kịp đổi cơ sở dữ liệu, máy chủ cũ tự khởi động lại sau khoảng một phút. Nếu sau năm phút trang vẫn báo đang khởi động: chọn “Manual Deploy”, rồi “Restart service” |
| “Tài khoản này chưa tham gia câu lạc bộ nào”, trong khi bạn là quản trị viên đầu tiên | `FIRST_ADMIN_EMAIL` không phải email bạn vừa đăng nhập | Sửa ở Render rồi deploy. Cách này dùng được đến khi có người tham gia câu lạc bộ |
| Email về thanh toán hoặc hóa đơn | Có thể là email giả, loại này rất nhiều | Không mở link trong email. Tự gõ địa chỉ của công ty rồi xem “Billing” |

Nếu mã bí mật lọt ra ngoài:

- `ORIGIN_SECRET`: tạo mã mới, nhập ở Render và Vercel rồi build lại cả hai. Trong vài phút ở giữa, Lossify không chạy.
- `DATABASE_TOKEN`: tạo token mới ở Turso rồi nhập ở Render. Tài liệu chúng tôi đọc không nói cách hủy token cũ. Tìm trên trang của cơ sở dữ liệu. Nếu không có cách nào, sao lưu, chép sang cơ sở dữ liệu mới bằng `yarn db:move` rồi xóa cơ sở dữ liệu cũ.

## Gỡ bỏ tất cả

Lúc nào cũng làm được, và không việc nào mất tiền:

1. **Trang chính như trước:** trên GitHub, mở pull request đã merge rồi bấm “Revert”. Vercel build lại bản cũ. Nếu danh sách deployment ở Vercel có nút quay về bản trước thì cách đó nhanh hơn.
2. **Giữ dữ liệu:** chạy `yarn db:backup` trước.
3. **Render:** xóa blueprint trước, rồi xóa service. Làm ngược lại thì blueprint có thể tạo lại service.
4. **Turso:** xóa cơ sở dữ liệu. Sau đó chỉ còn bản sao lưu của bạn mới lấy lại được dữ liệu.
5. **Vercel:** xóa `ORIGIN_SECRET` và `VITE_DATA_REGION`. Project có thể để lại.
6. **Google:** xóa client `Lossify online`.
7. **GitHub:** trong phần cài đặt của bạn, mục “Applications”, gỡ quyền của Render.
8. Không cần tài khoản nào nữa thì xóa tài khoản đó.

## Chuyển về máy chủ riêng

Bản sao lưu là cơ sở dữ liệu bình thường của Lossify. `backend/README.md` mô tả một máy chủ như vậy.

1. Ở Render, tạm dừng service để không có người nào lưu thêm.
2. Trên máy chủ mới: `yarn db:move --from libsql://… --to file:./prod.db`, với `DATABASE_TOKEN` đã nhập như ở bước 2. Lệnh này chép cả ảnh, so sánh mọi thứ và không xóa gì.
3. Làm theo “Production checklist” trong `backend/README.md`. Thêm địa chỉ mới ở Google.
4. Khi mọi thứ đã đủ mới làm “Gỡ bỏ tất cả” từ mục 3.

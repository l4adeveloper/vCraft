# vCraft

Nền tảng triển lãm số và đặt hàng của làng nghề gốm Bát Tràng. Người xem khám phá sản phẩm, xưởng và hành trình sản xuất; nghệ nhân quản lý sản phẩm và đơn hàng; Ban quản lý làng nghề (BQL) duyệt hộ, điều phối đơn sỉ và theo dõi hoạt động chung.

README này hướng dẫn các tính năng đang có trong source, gồm giỏ hàng, bộ/phiên bản, mua lẻ, báo giá, chia đơn cho nhiều xưởng, truy xuất nguồn gốc, bản đồ và quản trị.

## Mục lục

- [Bắt đầu nhanh](#bắt-đầu-nhanh)
- [Đường dẫn và quyền truy cập](#đường-dẫn-và-quyền-truy-cập)
- [Khám phá làng nghề](#khám-phá-làng-nghề)
- [Đăng ký, đăng nhập và tài khoản](#đăng-ký-đăng-nhập-và-tài-khoản)
- [Mua lẻ và giỏ hàng](#mua-lẻ-và-giỏ-hàng)
- [Đặt sỉ và yêu cầu báo giá](#đặt-sỉ-và-yêu-cầu-báo-giá)
- [Hướng dẫn cho nghệ nhân](#hướng-dẫn-cho-nghệ-nhân)
- [Hướng dẫn cho Ban quản lý](#hướng-dẫn-cho-ban-quản-lý)
- [Thông báo, tìm kiếm và xuất báo cáo](#thông-báo-tìm-kiếm-và-xuất-báo-cáo)
- [Trạng thái đơn hàng](#trạng-thái-đơn-hàng)
- [Cách tính tồn kho và doanh thu](#cách-tính-tồn-kho-và-doanh-thu)
- [Giới hạn và xử lý tình huống thường gặp](#giới-hạn-và-xử-lý-tình-huống-thường-gặp)
- [Kịch bản dùng thử đầy đủ](#kịch-bản-dùng-thử-đầy-đủ)
- [Cài đặt và vận hành](#cài-đặt-và-vận-hành)
- [Cấu trúc source](#cấu-trúc-source)

## Bắt đầu nhanh

Máy phát triển cần Node.js 24 trở lên và Docker Desktop đang chạy ở chế độ Linux containers. Nếu đã có PostgreSQL riêng, xem phần [cài đặt và vận hành](#cài-đặt-và-vận-hành).

Tại thư mục dự án:

```sh
npm ci
npm run dev:local
```

Lệnh trên khởi động PostgreSQL 18, đợi database sẵn sàng, chạy các migration còn thiếu và mở máy chủ phát triển. Truy cập [http://localhost:3000/home](http://localhost:3000/home).

Nếu chưa có `.env`, lệnh khởi động database tạo file từ `.env.example` với mật khẩu database được sinh tự động. `.env` đã tồn tại được giữ nguyên.

Database mới chưa có tài khoản quản trị hoặc dữ liệu làng nghề. Tạo quản trị viên theo phần [tạo quản trị viên đầu tiên](#tạo-quản-trị-viên-đầu-tiên), hoặc nạp dữ liệu minh họa theo phần [dữ liệu dùng thử](#dữ-liệu-dùng-thử).

## Đường dẫn và quyền truy cập

Các đường dẫn dưới đây tính từ địa chỉ website, mặc định là `http://localhost:3000`.

| Khu vực                                  | Đường dẫn                        | Ai sử dụng                                                      |
| ---------------------------------------- | -------------------------------- | --------------------------------------------------------------- |
| Trang chủ, triển lãm, câu chuyện, bản đồ | `/home`                          | Mọi người                                                       |
| Danh mục sản phẩm                        | `/products`                      | Mọi người                                                       |
| Danh mục của một xưởng                   | `/products?workshop=<id-xưởng>`  | Mọi người                                                       |
| Lọc sản phẩm theo loại                   | `/products?type=<tên-phân-loại>` | Mọi người                                                       |
| Chi tiết sản phẩm                        | `/products/<id-sản-phẩm>`        | Mọi người                                                       |
| Danh bạ các hộ làm nghề                  | `/workshops`                     | Mọi người                                                       |
| Trang riêng của một hộ                   | `/workshops/<id-xưởng>`          | Mọi người                                                       |
| Truy xuất lô sản xuất                    | `/batches/<mã-lô>`               | Mọi người, với lô của xưởng được duyệt và còn hiển thị          |
| Tin cộng đồng công khai                  | `/community-news`                | Mọi người                                                       |
| Đăng ký / đăng nhập                      | `/signup`, `/login`              | Người chưa đăng nhập                                            |
| Giỏ hàng                                 | `/cart`                          | Mọi người được tạo giỏ; cần đăng nhập để đặt hàng               |
| Đơn mua của tôi                          | `/account?tab=orders`            | Mọi tài khoản đã đăng nhập                                      |
| Cài đặt tài khoản mua hàng               | `/account?tab=account`           | Khách hàng và nghệ nhân; quản trị viên được dẫn về khu quản trị |
| Khu làm việc của nghệ nhân               | `/artisan`                       | Tài khoản nghệ nhân; bán hàng cần được duyệt                    |
| Khu quản trị                             | `/admin`                         | Quản trị viên                                                   |

Các đường dẫn `/san-pham`, `/san-pham/<id>`, `/xuong`, `/xuong/<id>` và `/tin-cong-dong` là đường dẫn thay thế của các trang tương ứng.

| Vai trò                             | Mua hàng, gửi báo giá, xem đơn mua riêng | Quản lý bán hàng của xưởng                             | Quản trị làng nghề |
| ----------------------------------- | ---------------------------------------- | ------------------------------------------------------ | ------------------ |
| Chưa đăng nhập                      | Chỉ xem và tạo giỏ hàng                  | Không                                                  | Không              |
| Khách hàng                          | Có                                       | Không                                                  | Không              |
| Nghệ nhân chờ duyệt hoặc bị từ chối | Có                                       | Chưa có quyền bán hàng                                 | Không              |
| Nghệ nhân đã duyệt                  | Có                                       | Có, trong xưởng của mình                               | Không              |
| Quản trị viên                       | Có                                       | Không có quyền thao tác thay nghệ nhân chỉ vì là admin | Có                 |

Tài khoản bị khóa không đăng nhập hoặc đặt hàng được. **Đơn mua của tôi** luôn chỉ hiển thị giao dịch thuộc tài khoản đang đăng nhập, kể cả khi người mua là nghệ nhân hoặc quản trị viên.

## Khám phá làng nghề

### Trang chủ và triển lãm

1. Mở `/home`, dùng menu để đến **Triển lãm**, **Nghệ nhân**, **Bản đồ làng** hoặc phần cách mua.
2. Ở ảnh mở đầu, chọn từng cảnh để xem ảnh khác; dùng nút tạm dừng để dừng tự chuyển cảnh.
3. Đọc các phần câu chuyện về đất, bàn tay, lửa và men; mở từng công đoạn để xem nội dung.
4. Trong triển lãm, chọn phân loại sản phẩm rồi bấm tên sản phẩm để mở chi tiết.
5. Dùng **Xem tất cả sản phẩm** để đến danh mục đầy đủ. Trang chủ chỉ trưng bày tối đa 12 sản phẩm mới nhất.
6. Trong danh sách nghệ nhân/xưởng, bấm vào thẻ để mở trang riêng của hộ, chọn **Ghé thăm xưởng** để định vị trên bản đồ nếu xưởng đã khai vị trí, hoặc **Xem tất cả các hộ** để mở danh bạ.

Số lượng xưởng, sản phẩm, lô và nội dung trưng bày được lấy từ dữ liệu hiện có. Ảnh/câu chuyện có ghi minh họa là nội dung minh họa.

Chuyển động mặc định được bật. Để tắt trên lần mở trang đó, dùng `/home?motion=off`; `/home?motion=on` bật lại.

### Danh mục và chi tiết sản phẩm

- Mở `/products`, lọc theo phân loại hoặc mở danh mục của một xưởng. Có thể kết hợp bộ lọc xưởng và loại sản phẩm.
- Trang chi tiết hiển thị bộ ảnh (ảnh bìa và tối đa 5 ảnh phụ; dùng mũi tên, ảnh nhỏ hoặc phím trái/phải để chuyển), tên, mô tả, giá, xưởng sản xuất, phân loại, số lượng đặt sỉ tối thiểu, thời gian làm nếu có và tình trạng hàng.
- Với sản phẩm có **Bộ / phiên bản**, chọn phiên bản trước khi mua. Giá và số hàng có thể khác nhau giữa các lựa chọn.
- Xem hồ sơ xưởng, ảnh xưởng, lịch sử làm nghề và thông tin chứng nhận ở trang sản phẩm.
- Xem nhật ký lô hoặc mở trang truy xuất để biết các mốc sản xuất và sản phẩm cùng lô.

Thông tin chứng nhận và nhật ký do xưởng nhập; việc duyệt tài khoản xưởng không đồng nghĩa từng nội dung chứng nhận đã được xác minh độc lập.

### Trang riêng của từng hộ

- Mở `/workshops` để xem mọi hộ đang hiển thị công khai, lọc theo loại sản phẩm hộ nhận làm. Mỗi thẻ cho biết người làm nghề, loại sản phẩm, số sản phẩm, số lô và giờ đón khách.
- Bấm một hộ để mở trang riêng: ảnh xưởng (chọn ảnh nhỏ để xem ảnh khác), câu chuyện làm nghề, chứng nhận chất lượng, địa chỉ, giờ đón khách, hoạt động trải nghiệm, các sản phẩm đang bán và nhật ký các lô sản xuất.
- Từ trang sản phẩm, trang lô, danh mục của một xưởng, thẻ nghệ nhân trên trang chủ và popup trên bản đồ đều có đường dẫn tới trang riêng của hộ.
- Hộ bị BQL ẩn, tài khoản bị khóa hoặc chưa được duyệt không có trang công khai.

### Bản đồ xưởng và trải nghiệm

1. Đến phần **Bản đồ làng** trên trang chủ.
2. Nhập tên xưởng vào ô tìm kiếm hoặc chọn bộ lọc **Đang đón khách**, **Có trải nghiệm làm gốm**.
3. Bấm ghim trên bản đồ hoặc một xưởng trong danh sách để mở thông tin.
4. Xem địa chỉ, giờ đón khách, trạng thái mở cửa, hoạt động trải nghiệm và loại sản phẩm xưởng nhận làm.
5. Chọn xem sản phẩm hoặc mở chỉ đường trong OpenStreetMap.

Giờ mở cửa được tính theo giờ Việt Nam. Xưởng khai **Chỉ đón khách theo hẹn** có trạng thái riêng. Đặt lịch trải nghiệm không có quy trình thanh toán/đặt chỗ riêng trên website; người xem sử dụng thông tin xưởng để sắp xếp chuyến thăm.

### Tin cộng đồng

Mở `/community-news` để đọc tin đã công bố cho mọi người: giá nguyên vật liệu, lịch cúp điện và chính sách hỗ trợ. Tin chỉ gửi cho các hộ làm nghề xuất hiện trong khu làm việc của nghệ nhân thuộc đối tượng nhận tin.

## Đăng ký, đăng nhập và tài khoản

### Đăng ký

1. Mở `/signup`, chọn **Khách hàng** hoặc **Nghệ nhân**.
2. Nhập họ tên, email, mật khẩu và nhập lại mật khẩu.
3. Bấm **Đăng ký tài khoản**. Mật khẩu cần ít nhất 4 ký tự và tối đa 128 byte UTF-8; hai lần nhập phải khớp.
4. Đăng ký thành công sẽ tự đăng nhập và mở khu vực của vai trò đã chọn.

Nghệ nhân mới có trạng thái **Chờ duyệt**. BQL duyệt hoặc từ chối trước khi tài khoản được quản lý hoạt động bán hàng của xưởng. Không tự đăng ký vai trò quản trị từ trang đăng ký.

### Đăng nhập và chuyển khu vực

1. Mở `/login`, nhập email và mật khẩu, bấm **Đăng nhập**.
2. Đăng nhập thông thường trở về trang chủ. Nếu bắt đầu đăng nhập từ giỏ hàng, website đưa trở lại giỏ.
3. Dùng liên kết tài khoản trên menu để mở khu vực tương ứng: khách hàng vào **Tài khoản**, nghệ nhân vào **Xưởng của tôi**, quản trị viên vào **Quản trị**.
4. Dùng **Đơn mua của tôi** để xem giao dịch cá nhân; dùng **Đăng xuất** khi kết thúc phiên.

Trên màn hình nhỏ, các liên kết có thể nằm trong nút **Menu**. Nếu tài khoản bị khóa hoặc thử đăng nhập quá nhiều lần, xem thông báo của biểu mẫu và liên hệ BQL khi cần.

### Đổi thông tin và mật khẩu

Khách hàng mở `/account?tab=account`; nghệ nhân mở `/artisan?tab=account`.

- Đổi họ tên/email tại phần thông tin tài khoản rồi bấm **Lưu thông tin**. Đổi email cần mật khẩu hiện tại; đơn hàng và báo giá vẫn gắn với tài khoản sau khi đổi.
- Đổi mật khẩu bằng cách nhập mật khẩu hiện tại, mật khẩu mới, nhập lại rồi bấm **Lưu mật khẩu**.
- Đổi email hoặc mật khẩu làm các phiên đăng nhập khác hết hiệu lực; phiên đang thao tác được giữ lại khi cập nhật thành công.

Quản trị viên đổi mật khẩu của mình tại **Quản trị → Tài khoản**. Website chưa có luồng quên mật khẩu qua email; khi không đăng nhập được vì quên mật khẩu, liên hệ BQL để được đặt lại.

## Mua lẻ và giỏ hàng

Khách hàng, nghệ nhân và quản trị viên đều có thể mua. Nghệ nhân chưa được duyệt vẫn được mua với tư cách người mua.

### Mua ngay một sản phẩm

1. Mở trang sản phẩm, chọn **Bộ / phiên bản** nếu sản phẩm có nhiều lựa chọn.
2. Chọn số lượng. Một dòng đặt lẻ tối đa 50 sản phẩm/bộ và không vượt quá số hàng sẵn có đã khai.
3. Bấm **Mua ngay**. Nếu chưa đăng nhập, thực hiện đăng nhập theo hướng dẫn trên màn hình.
4. Nhập tên người nhận, số điện thoại, địa chỉ giao hàng và ghi chú nếu có.
5. Kiểm tra số lượng, đơn giá, thành tiền rồi gửi đơn.
6. Mở **Đơn mua của tôi → Đơn mua lẻ** để theo dõi xưởng xác nhận, chuẩn bị và giao hàng.

Một số cửa sổ xem sản phẩm dùng nhãn **Đặt mua** cho cùng luồng mua lẻ. Số điện thoại nhận dạng Việt Nam, bắt đầu bằng `0` hoặc `+84`.

### Gom nhiều sản phẩm và đặt một lượt

1. Tại mỗi trang sản phẩm, chọn phiên bản và số lượng rồi bấm **Thêm vào giỏ hàng**.
2. Bấm biểu tượng giỏ hoặc mở `/cart`.
3. Xem sản phẩm được nhóm theo xưởng; tăng/giảm số lượng hoặc xóa lựa chọn không cần mua.
4. Kiểm tra tổng tạm tính và thông tin nhận hàng. Nếu chưa đăng nhập, chọn đăng nhập để tiếp tục.
5. Bấm **Đặt hàng**. Một lần đặt có thể gồm sản phẩm từ nhiều xưởng.
6. Xem biên nhận, mã giỏ hàng và các mã đơn; theo dõi từng đơn trong **Đơn mua của tôi**.

Giỏ hàng lưu trên trình duyệt hiện tại và vẫn còn khi đăng nhập. Giỏ không được đồng bộ tự động giữa nhiều thiết bị. Tối đa 30 lựa chọn sản phẩm/phiên bản trong một giỏ; thêm lại cùng lựa chọn sẽ gộp số lượng.

Website kiểm tra lại giá và tồn kho trước khi đặt. Nếu có giá thay đổi, xem và chấp nhận mức giá mới bằng cách kiểm tra giỏ rồi đặt lại. Nếu có dòng hết hàng hoặc không còn bán, sửa/xóa dòng đó trước khi gửi. Khi kiểm tra thất bại, hệ thống không tạo một phần đơn rồi bỏ lại phần còn lại.

Nếu mất kết nối sau khi bấm đặt hàng, dùng **Kiểm tra lại đơn** khi giỏ hiển thị nút này, hoặc kiểm tra **Đơn mua của tôi**. Cùng lần đặt đang chờ xác nhận được kiểm tra lại để hạn chế tạo đơn trùng.

### Thanh toán, giao nhận và hủy

- Thanh toán hiện tại là **khi nhận hàng (COD)**. Chưa có bước thanh toán trực tuyến qua thẻ hoặc ví điện tử.
- Tổng tạm tính chưa gồm phí vận chuyển; xưởng xác nhận lịch giao và phí vận chuyển nếu có trước khi giao.
- Mỗi dòng sản phẩm/phiên bản trong giỏ tạo một đơn riêng, kể cả khi cùng xưởng; mỗi xưởng xác nhận và giao các đơn của mình.
- Người mua chỉ hủy được đơn lẻ khi còn **Chờ xưởng xác nhận**. Mở đơn trong **Đơn mua lẻ** và chọn hủy.
- Sau khi xưởng xác nhận, giao diện không cho người mua tự hủy. Sử dụng thông tin liên hệ để trao đổi với xưởng.
- Khi hủy trước xác nhận hoặc xưởng từ chối, số hàng đã giữ chỗ được hoàn lại.

## Đặt sỉ và yêu cầu báo giá

Dùng luồng này khi cần số lượng lớn, in logo, chọn men, đóng hộp hoặc sản xuất theo yêu cầu. Gửi báo giá cần đăng nhập; mọi vai trò đã đăng nhập đều có thể đứng tên yêu cầu của mình.

### Soạn, lưu nháp và gửi

1. Chọn **Đặt hàng theo yêu cầu** trên trang chủ, nút đặt sỉ trên sản phẩm, hoặc **Soạn yêu cầu báo giá** trong **Đơn mua của tôi**.
2. Điền loại sản phẩm, số lượng, hạn giao, ngân sách, đơn giá đề xuất, yêu cầu riêng và thông tin liên hệ.
3. Số lượng phải là số nguyên từ 1 đến 1.000.000; hạn giao phải sau ngày hôm nay. Điền số điện thoại và email hợp lệ.
4. Nếu chưa muốn gửi, chọn **Lưu bản nháp**. Bản nháp được lưu trong tài khoản, có thể còn thiếu thông tin.
5. Mở **Bản nháp chưa gửi → Tiếp tục soạn** để hoàn thiện; có thể xóa nháp nếu không dùng.
6. Khi đủ thông tin, chọn **Gửi yêu cầu báo giá** và ghi lại mã `YC-…` cùng số xưởng nhận yêu cầu.

Bản nháp chỉ chủ tài khoản thấy, chưa được gửi cho nghệ nhân và chưa tính vào danh sách/thống kê yêu cầu đã gửi.

Yêu cầu được gửi đến các nghệ nhân đã duyệt có loại sản phẩm nhận làm phù hợp, có sản phẩm công khai cùng loại hoặc sở hữu sản phẩm đang được hỏi. Nếu không tìm được xưởng khớp, hệ thống hiện gửi đến toàn bộ nghệ nhân đã duyệt và thông báo trường hợp này khi gửi thành công.

### So sánh và chọn một xưởng

1. Mở **Đơn mua của tôi → Yêu cầu báo giá của tôi**.
2. Xem các chào giá: nghệ nhân/xưởng, đơn giá, tổng giá theo số lượng và ngày hoàn thành.
3. Chọn **Chấp nhận chào giá** của xưởng phù hợp. Chào giá hết hiệu lực không được chọn.
4. Xưởng được chọn bắt đầu sản xuất, cập nhật tiến độ và đánh dấu đã giao hàng.
5. Mở dòng thời gian để xem công đoạn, phần trăm, ghi chú và ảnh xưởng gửi.

Có thể xóa yêu cầu khi còn bản nháp, đã gửi hoặc đang nhận chào giá. Sau khi chốt đơn, giao diện không cho xóa hoặc chọn lại xưởng. Nếu tất cả xưởng từ chối, yêu cầu thể hiện trạng thái bị từ chối.

### Nhận phương án chia đơn từ BQL

Với đơn lớn, BQL có thể đề xuất chia số lượng cho nhiều xưởng theo các chào giá đã nhận.

1. Mở yêu cầu trong **Đơn mua của tôi** khi nhận thông báo BQL có phương án mới.
2. Kiểm tra từng xưởng: số lượng, đơn giá, thành tiền và ngày hoàn thành; kiểm tra tổng giá trị phương án.
3. Chọn **Chấp nhận phương án phân bổ** để chốt toàn bộ phương án.
4. Nếu muốn giao toàn bộ cho một xưởng thay vì chia đơn, chọn **Chọn riêng xưởng này** trong các chào giá còn hiệu lực.
5. Sau khi chấp nhận, theo dõi trạng thái và mở tiến độ của từng xưởng. Đơn chung chỉ thành **Đã giao hàng** khi mọi phần việc đã giao.

Phương án chưa được khách chấp nhận chưa cho các xưởng bắt đầu sản xuất. Nếu chào giá thay đổi/hết hạn hoặc xưởng không còn đủ điều kiện nhận đơn, BQL phải cập nhật phương án trước khi khách chấp nhận.

## Hướng dẫn cho nghệ nhân

### Chuẩn bị xưởng để bán hàng

Đăng ký **Nghệ nhân**, chờ BQL duyệt, sau đó làm theo thứ tự: **Hồ sơ xưởng → Lô sản xuất → Sản phẩm**. Tài khoản chờ duyệt hoặc bị từ chối chưa được thao tác bán hàng; liên hệ BQL để xác minh lại nếu cần.

| Màn hình        | Đường dẫn               | Chức năng                                                        |
| --------------- | ----------------------- | ---------------------------------------------------------------- |
| Tổng quan       | `/artisan`              | Chỉ số, việc cần làm, đơn sắp đến hạn, tin dành cho hộ           |
| Tài khoản       | `/artisan?tab=account`  | Đổi tên, email, mật khẩu                                         |
| Yêu cầu báo giá | `/artisan?tab=quotes`   | Nhận yêu cầu, chào giá, từ chối, ẩn/khôi phục                    |
| Đơn hàng        | `/artisan?tab=orders`   | Đơn lẻ, đơn sỉ, phần được phân bổ, tiến độ và giao hàng          |
| Sản phẩm        | `/artisan?tab=products` | Đăng/sửa sản phẩm, tồn kho và bộ/phiên bản                       |
| Lô sản xuất     | `/artisan?tab=batches`  | Nhật ký lô và mã QR                                              |
| Hồ sơ xưởng     | `/artisan?tab=profile`  | Lịch sử, ảnh, chứng nhận, loại sản phẩm, vị trí và giờ đón khách |

### Hồ sơ xưởng, địa chỉ và giờ đón khách

1. Mở **Hồ sơ xưởng**, nhập tên xưởng/hộ và lịch sử gia đình, nghề truyền thống.
2. Chọn **Loại sản phẩm xưởng nhận làm** để hệ thống biết loại yêu cầu phù hợp.
3. Thêm ảnh xưởng; điền thông tin chứng nhận như tên, đơn vị cấp, số hiệu, ngày cấp nếu có.
4. Tìm địa chỉ trong phần vị trí và chọn gợi ý, hoặc chọn trực tiếp một điểm trên bản đồ.
5. Chọn ngày đón khách, giờ mở/đóng cửa; nếu không có lịch cố định, chọn **Chỉ đón khách theo hẹn**.
6. Nhập **Trải nghiệm cho khách** nếu có hoạt động làm gốm, tham quan xưởng.
7. Chọn **Lưu hồ sơ xưởng** rồi kiểm tra xưởng trên bản đồ/trang sản phẩm.

Vị trí và giờ đón khách chỉ công khai khi xưởng đủ điều kiện hiển thị. Chứng nhận hiện được nhập dưới dạng thông tin văn bản.

Để bỏ vị trí đã khai, chọn **Bỏ ghim** rồi lưu hồ sơ xưởng.

### Lô sản xuất, nhật ký và QR

1. Mở **Lô sản xuất**, mở biểu mẫu tạo lô và nhập tên lô.
2. Thêm các mốc nhật ký: công đoạn, ngày thực hiện, ghi chú, ảnh minh chứng.
3. Sắp xếp ngày theo thứ tự không lùi; không nhập ngày tương lai cho mốc đã thực hiện. Một lô có từ 1 đến 12 mốc.
4. Chọn **Tạo lô và mã QR**. Hệ thống cấp mã lô dạng `LO-…` và tạo trang truy xuất.
5. Dùng **Mở trang truy xuất**, **Sao chép đường dẫn** hoặc **Tải mã QR (SVG)** để kiểm tra, chia sẻ và in nhãn.
6. Khi có thêm công đoạn, mở lô, sửa nhật ký rồi chọn **Lưu lô sản xuất**.

Mỗi sản phẩm thuộc một lô; các sản phẩm cùng lô dùng chung nhật ký và QR. Trang truy xuất hiển thị hành trình, ảnh minh chứng, hồ sơ xưởng và các sản phẩm cùng lô.

Muốn quét QR bằng điện thoại, đường dẫn trong QR phải truy cập được từ điện thoại. Quản trị hệ thống cần cấu hình `VCRAFT_ORIGIN` bằng địa chỉ website thực tế; QR trỏ đến `localhost` trên máy phát triển không mở được website của máy tính từ điện thoại khác.

### Đăng và sửa sản phẩm

1. Mở **Sản phẩm** sau khi đã có hồ sơ và ít nhất một lô.
2. Điền tên, giá bán, phân loại, lô sản xuất, mô tả và ảnh sản phẩm. Tải được tối đa 6 ảnh; ảnh đầu tiên là ảnh bìa dùng trong danh mục, giỏ hàng và đơn, các ảnh sau hiện trong bộ ảnh của trang sản phẩm. Chạy `npm run db:migrate` để thêm cột ảnh phụ (migration `025-product-gallery.sql`).
3. Nhập **Đặt tối thiểu (sản phẩm)** cho nhu cầu đặt sỉ và **Thời gian làm (ngày)** nếu có.
4. Chọn tình trạng hàng và nhập **Số lượng sẵn có để bán** khi chọn còn hàng.
5. Thêm **Bộ / phiên bản** nếu sản phẩm có các lựa chọn giá/tồn riêng.
6. Chọn **Đăng sản phẩm**; mở **Xem trang sản phẩm** để kiểm tra nội dung công khai.
7. Mở lại sản phẩm, chỉnh thông tin rồi chọn **Lưu thay đổi** để cập nhật.

Dùng **Tạm ẩn khỏi cửa hàng** để ngừng chào bán mà vẫn giữ sản phẩm trong khu làm việc. Sản phẩm bị BQL ẩn sẽ hiển thị lý do; sửa thông tin và lưu để gửi lại cho BQL xem xét. Việc nghệ nhân lưu bản sửa không tự bỏ quyết định ẩn của BQL.

### Bộ/phiên bản và tồn kho

- Chọn **+ Thêm bộ / phiên bản**, nhập tên lựa chọn, giá bán, tình trạng hàng và số lượng sẵn có.
- Ví dụ: bộ 22 món và bộ 36 món là hai lựa chọn, mỗi lựa chọn có giá và tồn kho riêng. Số lượng tồn tính theo **bộ/lựa chọn bán ra**, không phải cộng số món bên trong.
- Tối đa 20 lựa chọn cho một sản phẩm. Người mua phải chọn lựa chọn còn bán trước khi đặt.
- Khi có phiên bản, giá tổng quát ở danh mục dựa trên giá thấp nhất; lượng hàng sẵn có được tổng hợp từ các lựa chọn có hàng.
- Xóa lựa chọn sẽ ngừng bán lựa chọn đó nhưng giữ thông tin cần thiết cho đơn cũ và hoàn tồn khi hủy.
- Khi chuyển sản phẩm một lựa chọn sang nhiều phiên bản, cần hoàn tất hoặc hủy/từ chối các đơn cũ còn giữ tồn gốc trước.

Bộ/phiên bản là lựa chọn bán độc lập của một sản phẩm. Hệ thống chưa tự ghép combo từ nhiều sản phẩm thành phần rồi trừ tồn từng thành phần.

### Nhận và phản hồi báo giá

1. Mở **Yêu cầu báo giá** để xem số lượng, hạn giao, đơn giá đề xuất và yêu cầu riêng.
2. Nhập đơn giá xưởng chào và ngày hoàn thành; chọn **Chấp nhận và gửi chào giá**.
3. Khi chưa chốt, có thể chỉnh và chọn **Cập nhật chào giá**.
4. Nếu không nhận được, chọn **Từ chối**. Có thể ẩn yêu cầu đã từ chối.
5. Mở **Yêu cầu đã ẩn** và chọn **Khôi phục và xem lại** hoặc **Bỏ từ chối** khi yêu cầu vẫn đang nhận chào giá.
6. Khi khách chọn xưởng hoặc chấp nhận phương án BQL có xưởng tham gia, theo dõi đơn trong **Đơn hàng**.

Với yêu cầu phân bổ theo luồng cũ, mở yêu cầu để xem số lượng được giao và gửi nội dung phản hồi, kèm đơn giá nếu có; dùng **Gửi phản hồi** hoặc **Cập nhật phản hồi**. Đây là phần xử lý dữ liệu cũ, khác với chào giá và chốt đơn của luồng mới.

### Tổ chức mã nguồn

- `src/routes/`: định tuyến và tải dữ liệu cho từng trang; giao diện chi tiết nằm trong `src/components/`.
- `src/components/`: giao diện theo khu vực (`admin/`, `artisan/`, `catalog/`, `home/`, `orders/`, `quotation/`, `ui/`…). Form khu làm việc mỗi form một file; `WorkspaceForms.tsx` chỉ gom lại để import.
- `src/server/`: nghiệp vụ và truy vấn phía máy chủ; `repositories/` là tầng kho dữ liệu (xem mục Truy cập dữ liệu); `public-sql.ts` giữ các điều kiện "được hiện công khai" dùng chung; `security-headers.ts` gắn header bảo mật cho mọi phản hồi.
- `src/lib/`: kiểu dữ liệu, quy tắc và hàm thuần dùng chung cho cả trình duyệt và máy chủ. `api.ts` là lớp gọi API duy nhất phía trình duyệt; `validation.ts` chứa quy tắc kiểm tra email và số điện thoại cho cả form và API.
- `tests/`: kiểm thử đơn vị chạy bằng trình chạy test có sẵn của Node (`npm test`).
- Migration mới phải dùng số thứ tự chưa có; `npm run db:migrate` dừng lại nếu trùng số (hai file `023` cũ được giữ nguyên vì đã chạy trên các database hiện có).

### Truy cập dữ liệu

Có hai tầng:

1. **Kết nối** (`src/server/db/contract.ts`): interface `Database`, `DatabaseSession`, `DatabaseTransaction` cho truy vấn có tham số, giao dịch và khóa trong giao dịch. Lớp `PostgresDatabase` (`src/server/db/postgres.ts`) giữ pool `pg`, vòng đời giao dịch và đổi lỗi trùng khóa thành `UniqueConstraintError`.
2. **Kho dữ liệu theo mô hình Repository** (`src/server/repositories/`): nghiệp vụ gọi interface trong `contract.ts` (`NotificationRepository`, `SettingRepository`, `WorkshopRepository`) qua `repositories()`, không viết SQL và không biết dữ liệu nằm ở đâu.
   - `postgres/`: các lớp `Postgres…Repository` cài đặt bằng SQL. Truyền một giao dịch vào `repositories(tx)` để thao tác qua kho cùng được xác nhận hoặc hủy với giao dịch đó (ví dụ thông báo chỉ được lưu khi đơn hàng lưu thành công).
   - `memory/`: các lớp `Memory…Repository` giữ dữ liệu trong bộ nhớ; quy tắc "được hiện công khai" viết bằng TypeScript ở `visibility.ts`, tương ứng với `public-sql.ts`.
   - `tests/repositories.test.ts` chạy cùng một bộ kiểm thử trên cả hai bản. `npm test` chạy bản trong bộ nhớ; `npm run test:db` chạy thêm bản PostgreSQL trong một giao dịch được hủy sau mỗi ca, nên không để lại dữ liệu.
   - `setRepositoryFactory()` đổi nguồn kho mà không sửa nghiệp vụ; kiểm thử dùng nó để chạy chuông thông báo trên kho trong bộ nhớ.

Đổi sang hệ quản trị CSDL khác: viết thêm một bộ lớp cài đặt các interface trong `contract.ts` và cho `repositories()` dùng bộ đó; bộ kiểm thử chung cho biết bản mới có hành xử giống bản cũ không. Thông báo, cấu hình hệ thống và danh bạ, trang riêng của các hộ đã đi qua kho dữ liệu; các phần còn lại (báo giá, đơn hàng, thống kê) vẫn truy vấn trực tiếp qua `DatabaseSession` và dùng JSONB, mảng, khóa dòng của PostgreSQL. Khi chuyển các phần đó sang kho dữ liệu thì làm theo cùng mẫu.

### Header bảo mật

`src/start.ts` gắn middleware `securityHeaders` cho mọi phản hồi (trang, API, ảnh):

- `Content-Security-Policy`: chỉ tải script, style, font và kết nối từ chính site; ảnh cho phép thêm HTTPS (ô nền bản đồ, ảnh ngoài); cấm nhúng trang vào khung của site khác (`frame-ancestors 'none'`) và cấm gửi form ra ngoài.
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` tắt camera, micro, vị trí và thanh toán, `Cross-Origin-Opener-Policy: same-origin`.
- `Strict-Transport-Security` chỉ gửi khi trang chạy qua HTTPS (trực tiếp hoặc sau proxy có `X-Forwarded-Proto: https`).

Khi thêm thư viện tải tài nguyên từ máy chủ khác (font, script, API gọi từ trình duyệt), cập nhật CSP trong `src/server/security-headers.ts`.

## Sign-in and registration

### Xử lý đơn lẻ

1. Mở **Đơn hàng → Đơn mua lẻ**, tìm đơn đang chờ xác nhận.
2. Kiểm tra thông tin nhận hàng và số lượng; xác nhận kèm ngày dự kiến giao, hoặc từ chối kèm lý do.
3. Chọn **Bắt đầu chuẩn bị** hoặc gửi mốc tiến độ để khách theo dõi.
4. Khi đã giao, chọn **Đánh dấu đã giao hàng**. Có thể đánh dấu giao từ đơn đã xác nhận hoặc đang chuẩn bị.

Đơn bị từ chối được hoàn tồn đã giữ chỗ. Trạng thái đơn đã giao không có thao tác quay ngược trên giao diện.

### Sản xuất đơn sỉ và phần được phân bổ

1. Mở **Đơn hàng → Đơn sỉ**, xem đơn đã chốt và giá/ngày hoàn thành.
2. Với đơn BQL chia nhiều xưởng, đọc rõ **Xưởng nhận X / Y sản phẩm của đơn chung**. Xưởng chỉ làm và cập nhật phần `X` được giao.
3. Chọn **Bắt đầu sản xuất** hoặc mở **Cập nhật tiến độ cho khách**.
4. Nhập công đoạn, phần trăm hoàn thành nếu có, ghi chú và tối đa 4 ảnh minh chứng rồi gửi cập nhật. Mốc đầu tiên cũng chuyển phần việc sang đang sản xuất.
5. Khi giao xong phần của mình, chọn **Đánh dấu đã giao hàng**.

Một xưởng giao xong không làm phần của xưởng khác thành đã giao. Giá và số lượng đã được chấp nhận được giữ cố định; BQL không chỉnh lại phương án sau khi chốt.

### Tổng quan xưởng và xuất CSV

Chọn kỳ **30 ngày**, **90 ngày** hoặc **12 tháng** trên **Tổng quan** để xem doanh thu đã giao, yêu cầu nhận được, tỉ lệ phản hồi/được chọn, so sánh đơn giá chào với giá đề xuất, nhu cầu theo loại sản phẩm, lượt xem sản phẩm và lượt quét QR.

Mỗi trang sản phẩm/lô ghi tối đa một lượt xem mỗi trình duyệt trong một ngày khi trình duyệt lưu được dấu đã xem. Lượt mở từ QR mới có tham số nhận diện để thống kê quét; mở đường dẫn thông thường được tính là xem trang, không tự coi là quét QR.

Các khối việc cần làm dẫn đến yêu cầu chưa phản hồi, đơn cần bắt đầu, đơn gần đến hạn, đơn lâu chưa cập nhật, sản phẩm thiếu thông tin/tạm hết hàng/bị kiểm duyệt và hồ sơ xưởng chưa hoàn chỉnh. Bên dưới có biểu đồ, danh sách đơn sắp đến hạn và tin gửi cho hộ.

Trong **Đơn hàng**, chọn **Tải CSV đơn hàng** để tải yêu cầu và đơn của xưởng, gồm số lượng, giá, trạng thái, tiến độ, doanh thu đã giao và ngày giao nếu có. Với đơn được chia, CSV dùng số lượng của xưởng.

## Hướng dẫn cho Ban quản lý

| Màn hình        | Đường dẫn                | Mục đích                                               |
| --------------- | ------------------------ | ------------------------------------------------------ |
| Tổng quan       | `/admin`                 | Theo dõi yêu cầu, doanh thu, cộng đồng và việc cần làm |
| Yêu cầu báo giá | `/admin?tab=quotes`      | Xem yêu cầu, đề xuất chia đơn, xử lý phân bổ cũ        |
| Hộ gia đình     | `/admin?tab=artisans`    | Duyệt hoặc từ chối tài khoản nghệ nhân                 |
| Kiểm duyệt      | `/admin?tab=moderation`  | Ẩn/bỏ ẩn sản phẩm, xưởng và xem bản sửa                |
| Hiệu suất xưởng | `/admin?tab=performance` | So sánh phản hồi, trúng đơn, doanh thu, lượt xem       |
| Tin cộng đồng   | `/admin?tab=notices`     | Soạn, sửa và công bố tin                               |
| Tài khoản       | `/admin?tab=accounts`    | Quản lý người dùng, quyền quản trị, phiên và nhật ký   |
| Cài đặt         | `/admin?tab=settings`    | Quản lý loại sản phẩm và mức ngân sách                 |

### Duyệt hộ gia đình/nghệ nhân

1. Mở **Hộ gia đình**, xem các tài khoản chờ duyệt.
2. Xác minh người đăng ký là hộ/nghệ nhân phù hợp với làng nghề.
3. Duyệt hoặc từ chối tài khoản. Nghệ nhân nhận thông báo về kết quả.
4. Sau khi được duyệt, nghệ nhân có thể hoàn thiện hồ sơ, tạo lô, đăng sản phẩm và nhận yêu cầu.

Với hộ đã được duyệt, **Thu hồi quyền** dừng quyền bán hàng của nghệ nhân; BQL có thể duyệt lại sau khi xác minh. Tài khoản vẫn có thể mua hàng nếu không bị khóa.

Duyệt tài khoản, khóa tài khoản và ẩn nội dung là ba việc khác nhau: duyệt cấp quyền bán hàng; khóa chặn đăng nhập; kiểm duyệt quyết định nội dung công khai.

### Điều phối một đơn sỉ cho nhiều xưởng

1. Mở **Yêu cầu báo giá**, dùng ô tìm kiếm trên thanh đầu trang để tìm đơn bằng mã `YC-…`, tên khách, email, điện thoại, đơn vị hoặc loại sản phẩm.
2. Mở chi tiết yêu cầu còn đang nhận chào giá.
3. Trong **Chia đơn cho nhiều xưởng**, nhập số lượng cho ít nhất 2 xưởng có hồ sơ và chào giá còn hiệu lực. Để trống/nhập 0 với xưởng không chọn.
4. Kiểm tra **Đã phân bổ X / Y**, số lượng còn thiếu/vượt và **Tổng dự kiến**. Tổng số lượng phải bằng đúng yêu cầu; giá và ngày hoàn thành lấy từ chào giá của từng xưởng.
5. Chọn **Gửi phương án cho khách**. Khách nhận thông báo để xem và chấp nhận.
6. Khi khách chưa chấp nhận, có thể thay số lượng rồi gửi lại, hoặc chọn **Gỡ phương án**.
7. Sau khi khách chấp nhận, xem số lượng/trạng thái và tiến độ của từng xưởng. Đơn chung hoàn tất khi mọi phần được giao.

Ví dụ: đơn 5.000 cốc được giao xưởng A 2.000 cốc, xưởng B 3.000 cốc. Giá trị phương án là `2.000 × đơn giá A + 3.000 × đơn giá B`; không lấy đơn giá của một xưởng nhân toàn bộ 5.000.

Nếu có người vừa sửa đơn/chào giá, website tải lại dữ liệu và báo cần kiểm tra phương án mới. Không gửi lại từ dữ liệu cũ khi chưa xem giá/ngày hoàn thành hiện tại.

Với các yêu cầu thuộc luồng phân bổ cũ, màn hình vẫn có biểu mẫu phân bổ số lượng và cập nhật trạng thái cũ. Các yêu cầu đó được giữ để tra cứu/xử lý tiếp; luồng mới sử dụng chào giá và sự chấp nhận của khách như trên.

### Kiểm duyệt nội dung

1. Mở **Kiểm duyệt**, tìm sản phẩm hoặc xưởng.
2. Chọn ẩn nội dung vi phạm, nhập lý do rồi bấm **Ẩn và gửi lý do**.
3. Nghệ nhân nhận lý do và sửa hồ sơ/sản phẩm trong khu làm việc.
4. Bản sửa có trạng thái **Chờ xem lại**; BQL mở và chọn **Duyệt bản sửa, bỏ ẩn** khi đạt yêu cầu.

Ẩn xưởng làm xưởng và các sản phẩm của xưởng rời khu công khai. Ẩn một sản phẩm chỉ tác động sản phẩm đó. Dữ liệu vẫn còn để xử lý bản sửa và đơn đã tồn tại.

### Quản lý tin cộng đồng

1. Mở **Tin cộng đồng**, tạo tin mới hoặc mở tin đã có để sửa.
2. Điền tiêu đề, nội dung và nhóm tin: **Giá nguyên vật liệu**, **Lịch cúp điện**, **Chính sách hỗ trợ**.
3. Chọn đối tượng: **Mọi người** để hiện ở trang tin công khai, hoặc **Chỉ các hộ làm nghề**.
4. Với tin cho hộ, có thể chọn loại sản phẩm để gửi đúng nhóm; không chọn loại nào nghĩa là gửi cho các hộ đủ điều kiện nhận tin.
5. Lưu nháp để soạn tiếp hoặc công bố để người nhận xem. Tin gửi riêng khi công bố lần đầu tạo thông báo cho các nghệ nhân phù hợp.
6. Dùng **Xem trang tin** để kiểm tra phần công khai.

### Tài khoản, quyền và nhật ký

Trong **Tài khoản**, tìm/lọc theo tên, email, xưởng, vai trò hoặc trạng thái. Danh sách cho biết vai trò, trạng thái nghệ nhân, ngày tạo/khóa, lần đăng nhập gần nhất, phiên và hoạt động liên quan.

Các thao tác được hỗ trợ:

- **Khóa / Mở khóa** tài khoản khác. Khóa làm phiên đăng nhập hết hiệu lực; tài khoản không đăng nhập được đến khi mở khóa.
- **Đăng xuất mọi phiên** để chấm dứt các phiên hiện tại của tài khoản.
- **Đặt lại mật khẩu**: mật khẩu tạm do hệ thống sinh và chỉ hiển thị một lần; sao chép để bàn giao cho chủ tài khoản.
- Cấp quyền quản trị cho tài khoản khách hàng, hoặc thu quyền quản trị để trở về khách hàng.
- **Tạo tài khoản quản trị** bằng email, họ tên; hệ thống sinh mật khẩu ban đầu.
- Đổi mật khẩu của chính mình bằng phần dành cho tài khoản hiện tại.
- Xem **Nhật ký quản trị**: người thao tác, hành động, đối tượng, chi tiết và thời điểm, gồm cả đề xuất phân bổ.

Hệ thống giữ lại ít nhất một quản trị viên đang hoạt động, không cho khóa hoặc thu quyền quản trị viên cuối cùng.

### Cài đặt danh mục

1. Mở **Cài đặt**.
2. Thêm, đổi tên, xóa hoặc sắp xếp thứ tự các loại sản phẩm và mức ngân sách.
3. Chọn **Lưu danh mục**.

Loại sản phẩm dùng chung trong hồ sơ xưởng, sản phẩm, bộ lọc và báo giá. Đổi tên loại sản phẩm đồng thời cập nhật sản phẩm/hồ sơ đang dùng tên cũ. Tên không được trùng, cần còn ít nhất một loại sản phẩm; mức ngân sách **Chưa xác định** được giữ cố định.

### Tổng quan và hiệu suất

**Tổng quan** hiển thị doanh thu đã giao, tổng doanh thu, yêu cầu và số lượng sản phẩm được hỏi, tỉ lệ chốt, hộ đã duyệt, trạng thái yêu cầu, biểu đồ theo tháng, nhu cầu theo loại/ngân sách, phản hồi của nghệ nhân và xưởng nổi bật. Các phần **Việc cần làm**, **Sắp đến hạn giao** giúp mở nhanh hồ sơ cần duyệt, yêu cầu cần điều phối, tin nháp và đơn sắp đến hạn.

**Hiệu suất xưởng** so sánh các hộ đã duyệt theo kỳ: số lời mời, phản hồi, thời gian phản hồi, chào giá/được chọn, doanh thu đã giao, lượt xem và tình trạng hoạt động. Bấm tiêu đề cột để sắp xếp; xem danh sách xưởng có yêu cầu quá lâu chưa trả lời.

Chọn **Tải báo cáo** ở tổng quan để xuất CSV số liệu. Bộ lọc kỳ có **30 ngày**, **90 ngày**, **12 tháng**; biểu đồ theo tháng trình bày 12 tháng gần nhất.

## Thông báo, tìm kiếm và xuất báo cáo

### Chuông thông báo

Chuông trong `/account`, `/artisan` và `/admin` báo các sự kiện phù hợp với người nhận: yêu cầu mới, chào giá, phương án phân bổ, khách chốt đơn, tiến độ/giao hàng, duyệt nghệ nhân, kiểm duyệt, tin dành cho hộ và đăng ký nghệ nhân mới.

- Bấm chuông để mở danh sách và đánh dấu các thông báo chưa đọc là đã đọc.
- Bấm thông báo có liên kết để mở khu vực xử lý liên quan.
- Danh sách được tải khi mở trang và kiểm tra lại khoảng mỗi phút khi trang đang hiển thị.
- Bấm ra ngoài hoặc nhấn `Esc` để đóng.

Đây là thông báo trong website; không phải email hoặc SMS tự động.

### Tìm đơn và phân trang

- Trong **Đơn mua của tôi** và **Đơn hàng** của xưởng, đơn lẻ và đơn sỉ có ô tìm kiếm, bộ lọc trạng thái riêng. Danh sách đơn hiển thị 5 mục mỗi trang.
- Dùng mã đơn/mã yêu cầu, tên sản phẩm hoặc thông tin gợi ý trong ô tìm kiếm để tìm; tìm kiếm hỗ trợ tên có/không dấu.
- Dùng **Trang trước / Trang sau** để xem thêm kết quả. Nếu không thấy đơn hoàn tất, đổi bộ lọc sang **Đã giao hàng** hoặc **Tất cả trạng thái**.
- Danh sách yêu cầu của BQL và danh sách tài khoản có tìm kiếm/phân trang riêng; bộ lọc xưởng/phân loại ở danh mục sản phẩm là bộ lọc khác với tìm đơn.

### CSV

| Nơi tải                                 | Nội dung                                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------------------------- |
| BQL → Tổng quan → Tải báo cáo           | Chỉ số và số liệu báo cáo của kỳ đang xem                                                |
| Nghệ nhân → Đơn hàng → Tải CSV đơn hàng | Yêu cầu, đơn lẻ/đơn sỉ, phần được giao, giá trị, doanh thu, tiến độ, ngày giao của xưởng |

Tệp dùng UTF-8 có BOM để mở bằng Excel; nếu phần mềm hiển thị sai cột, nhập tệp với dấu phân cách là dấu phẩy. Đơn cũ thiếu ngày giao được ghi rõ **Chưa có ngày giao**.

## Trạng thái đơn hàng

### Mua lẻ

| Trạng thái         | Ý nghĩa và thao tác tiếp theo                                        |
| ------------------ | -------------------------------------------------------------------- |
| Chờ xưởng xác nhận | Đơn đã gửi; xưởng xác nhận hoặc từ chối. Người mua còn có thể hủy    |
| Xưởng đã xác nhận  | Đã nhận đơn và hẹn ngày giao; xưởng chuẩn bị hoặc ghi nhận giao hàng |
| Đang chuẩn bị      | Xưởng đang làm/chuẩn bị; khách xem tiến độ                           |
| Đã giao hàng       | Xưởng đã đánh dấu giao; doanh thu được ghi nhận                      |
| Xưởng từ chối      | Không nhận đơn, có lý do; hoàn tồn giữ chỗ                           |
| Đã hủy             | Người mua hủy trước xác nhận; hoàn tồn giữ chỗ                       |

### Báo giá và đơn sỉ

| Trạng thái         | Ý nghĩa                                                                |
| ------------------ | ---------------------------------------------------------------------- |
| Bản nháp           | Chỉ người mua thấy, chưa gửi cho xưởng                                 |
| Đã gửi đến xưởng   | Đang chờ các xưởng phản hồi                                            |
| Đang nhận chào giá | Có xưởng chào giá; có thể chọn một xưởng hoặc nhận phương án BQL       |
| Khách đã chấp nhận | Đã chốt một chào giá hoặc toàn bộ phương án phân bổ                    |
| Đang sản xuất      | Xưởng/phần việc đã bắt đầu; đơn chung vẫn ở đây khi còn phần chưa giao |
| Đã giao hàng       | Xưởng được chọn đã giao, hoặc tất cả các phần phân bổ đã giao          |

**Chờ khách chấp nhận** là nhãn của phương án BQL đang đề xuất, không phải xác nhận đã chốt đơn. Trạng thái phần việc của từng xưởng có thể khác trạng thái đơn chung.

## Cách tính tồn kho và doanh thu

### Tồn kho sẵn có để bán

- **Còn hàng** và có số lượng: đây là số hàng còn có thể bán ngay, không phải tổng đã sản xuất.
- Đặt mua giữ chỗ và trừ tồn ngay; hủy/từ chối hợp lệ trả lại tồn một lần.
- **Nhận làm theo đơn** không có cam kết hàng sẵn để giao ngay; xưởng xác nhận lịch thực hiện.
- **Tạm hết hàng** không cho tạo đơn mua mới.
- Sản phẩm cũ chưa khai số lượng có thể hiển thị **Chưa cập nhật**; giới hạn mua lẻ vẫn áp dụng.
- Tồn mỗi bộ/phiên bản được theo dõi riêng. Đổi giá niêm yết không đổi đơn giá đã lưu trong đơn cũ.
- Nếu có đơn mới làm thay đổi tồn trong lúc mở biểu mẫu sửa sản phẩm, hệ thống yêu cầu tải dữ liệu mới trước khi lưu để tránh ghi đè tồn.

### Doanh thu

```text
Đơn lẻ đã giao = đơn giá lưu khi đặt × số lượng đã đặt
Đơn sỉ một xưởng đã giao = đơn giá chào được chấp nhận × số lượng
Phần phân bổ đã giao = đơn giá được chấp nhận của xưởng × số lượng được giao cho xưởng
Doanh thu làng nghề = tổng các đơn/phần đã giao đủ điều kiện ghi nhận
```

- Đơn đang chờ, đã xác nhận/chốt, đang chuẩn bị/sản xuất, bị hủy hoặc từ chối chưa tạo doanh thu.
- Với đơn chia nhiều xưởng, phần nào đã giao mới cộng doanh thu phần đó; không đợi các xưởng còn lại và không cộng lại toàn bộ khi đơn chung hoàn tất.
- Một đơn sỉ chung được đếm một lần trong số đơn của cùng cửa sổ báo cáo, kể cả các phần giao ở nhiều tháng. Doanh thu tháng nào nhận đúng các phần giao trong tháng đó.
- Thời điểm ghi nhận là ngày giao thực tế được lưu khi đánh dấu giao, tính ngày/tháng theo giờ Việt Nam; không lấy ngày khách tạo yêu cầu làm ngày doanh thu.
- Đơn đã giao từ trước nhưng không có ngày giao vẫn ở tổng doanh thu toàn thời gian và có thông báo riêng; không tự xếp vào kỳ hoặc biểu đồ tháng.
- Giá trị đơn đã chốt là số liệu riêng về đơn đã nhận, không phải doanh thu đã giao.
- Yêu cầu phân bổ cũ không có đơn giá đã chốt không được tự ước tính thành doanh thu.

## Giới hạn và xử lý tình huống thường gặp

| Nội dung                          | Giới hạn hiện tại                                  |
| --------------------------------- | -------------------------------------------------- |
| Mua lẻ                            | 1–50 sản phẩm/bộ mỗi dòng; còn phụ thuộc tồn       |
| Giỏ hàng                          | Tối đa 30 lựa chọn sản phẩm/phiên bản              |
| Bộ/phiên bản                      | Tối đa 20 lựa chọn mỗi sản phẩm                    |
| Số lượng báo giá                  | 1–1.000.000, số nguyên                             |
| Phương án chia đơn                | 2–100 xưởng; số lượng nguyên, tổng bằng đủ yêu cầu |
| Hạn giao yêu cầu báo giá          | Sau ngày hôm nay                                   |
| Mốc nhật ký lô                    | 1–12 mốc, ngày không lùi và không ở tương lai      |
| Ảnh xưởng                         | Tối đa 4 ảnh                                       |
| Ảnh một sản phẩm                  | 1 ảnh                                              |
| Ảnh mỗi mốc nhật ký / tiến độ đơn | Tối đa 4 ảnh                                       |
| Tệp ảnh tải lên                   | JPG, PNG, WebP, AVIF hoặc GIF; tối đa 10 MB/tệp    |
| Tần suất tải ảnh                  | 120 ảnh/tài khoản/giờ                              |

**Không thấy xưởng/sản phẩm công khai:** kiểm tra tài khoản nghệ nhân đã được duyệt và không bị khóa, sản phẩm không tạm ẩn, xưởng/sản phẩm không bị BQL ẩn. Xưởng chưa khai tọa độ không xuất hiện thành ghim bản đồ.

**Không đặt được hàng:** kiểm tra đã đăng nhập, lựa chọn còn bán, số lượng không vượt tồn/giới hạn và thông tin nhận hàng hợp lệ. Nếu giá đổi, xem lại giá mới trước khi gửi.

**Không chia đơn được:** cần ít nhất 2 xưởng có hồ sơ và chào giá còn hiệu lực; tổng phân bổ phải bằng yêu cầu. Đơn đã chốt không được phân bổ lại.

**Không chấp nhận được phương án:** có thể giá/ngày hoàn thành đã thay đổi, chào giá hết hạn hoặc xưởng bị khóa/chưa đủ điều kiện. BQL cần xem lại và gửi phương án mới.

**Không thấy doanh thu tăng:** kiểm tra đơn/phần việc đã được đánh dấu giao, đang xem đúng xưởng/kỳ và xem thêm tổng toàn thời gian nếu đơn cũ chưa có ngày giao.

**Không lưu được sản phẩm/phương án do dữ liệu thay đổi:** tải thông tin mới, đối chiếu tồn/chào giá, rồi lưu lại từ dữ liệu mới.

**Không tải được ảnh:** kiểm tra định dạng, dung lượng và hạn mức giờ. Có thể dùng đường dẫn ảnh HTTPS có sẵn; không dùng đường dẫn file chỉ có trên máy mình.

**QR điện thoại không mở được:** kiểm tra QR đang trỏ đến địa chỉ website truy cập được từ điện thoại, không phải `localhost` của máy phát triển.

**Bản đồ/địa chỉ gợi ý không tải được:** kiểm tra Internet và cấu hình dịch vụ bản đồ/địa chỉ. Website có máy chủ bản đồ dự phòng; gợi ý địa chỉ có thể không hoạt động khi dịch vụ ngoài gián đoạn.

## Kịch bản dùng thử đầy đủ

Cần một quản trị viên, một người mua và ít nhất hai tài khoản nghệ nhân đã duyệt. Có thể dùng các cửa sổ riêng hoặc đăng xuất/đăng nhập khi đổi vai trò.

1. **Hồ sơ và truy xuất:** hai nghệ nhân tạo hồ sơ, vị trí/giờ đón khách, lô có nhật ký và sản phẩm; người xem mở sản phẩm, bản đồ và trang QR.
2. **Giỏ hàng:** người mua thêm sản phẩm/phiên bản từ hai xưởng, đặt một lượt, xem các đơn lẻ riêng. Thử hủy một đơn khi chưa xác nhận để kiểm tra hoàn tồn.
3. **Đơn lẻ:** xưởng xác nhận đơn còn lại, gửi tiến độ, đánh dấu giao; kiểm tra người mua thấy đã giao và doanh thu xưởng được cộng.
4. **Báo giá:** người mua lưu nháp, mở lại rồi gửi yêu cầu 5.000 cốc với hạn giao tương lai; hai nghệ nhân gửi đơn giá và ngày hoàn thành còn hiệu lực.
5. **Điều phối:** BQL chia 2.000/3.000 sản phẩm, gửi phương án; người mua xem tổng giá và chấp nhận.
6. **Giao từng phần:** xưởng A cập nhật/giao 2.000 sản phẩm; kiểm tra doanh thu A tăng nhưng đơn chung chưa hoàn tất. Xưởng B giao xong để hoàn tất đơn chung.
7. **Quản trị:** thử tin nháp/công bố cho nhóm hộ, ẩn một sản phẩm kèm lý do, sửa/gửi lại và BQL bỏ ẩn; xem thông báo, hiệu suất, CSV và nhật ký quản trị.

Dùng dữ liệu riêng cho thử nghiệm. Khi dùng bộ demo, thông tin hộ, câu chuyện và sản phẩm là dữ liệu minh họa.

## Cài đặt và vận hành

### Lệnh thường dùng

| Lệnh                       | Chức năng                                                                                                                                           |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                   | Cài dependency đúng lockfile                                                                                                                        |
| `npm run dev:local`        | Khởi động PostgreSQL, migrate rồi chạy source                                                                                                       |
| `npm run dev`              | Chỉ chạy source, database phải sẵn sàng                                                                                                             |
| `npm run db:up`            | Bật PostgreSQL Docker và đợi sẵn sàng                                                                                                               |
| `npm run db:migrate`       | Áp dụng các migration chưa chạy; có thể chạy lại                                                                                                    |
| `npm run db:logs`          | Xem log database; Ctrl+C để thoát theo dõi                                                                                                          |
| `npm run db:down`          | Dừng/xóa container, giữ volume dữ liệu                                                                                                              |
| `npm run build`            | Build frontend và server                                                                                                                            |
| `npm run preview`          | Chạy xem thử bản build                                                                                                                              |
| `npm run typecheck`        | Kiểm tra TypeScript                                                                                                                                 |
| `npm run lint`             | Kiểm tra ESLint                                                                                                                                     |
| `npm run check`            | Kiểm tra định dạng toàn repo                                                                                                                        |
| `npm test`                 | Kiểm thử đơn vị (kiểm tra dữ liệu, máy trạng thái, tồn, ảnh, giờ mở cửa, lớp gọi API, header bảo mật, kho dữ liệu trong bộ nhớ), không cần database |
| `npm run test:db`          | Chạy bộ kiểm thử kho dữ liệu trên PostgreSQL thật (cần database đang chạy), không để lại dữ liệu                                                    |
| `npm run test:revenue`     | Kiểm thử mua hàng, tồn, vai trò và doanh thu                                                                                                        |
| `npm run test:allocations` | Kiểm thử chia đơn, đồng thời, giao từng phần và báo cáo                                                                                             |

Ctrl+C dừng source trong terminal, không tự dừng PostgreSQL. Database Docker mặc định lưu trong volume `vcraft_postgres_data` và chỉ mở cổng trên `127.0.0.1`; không xóa volume nếu cần giữ dữ liệu.

### Dùng PostgreSQL có sẵn

Tạo database và tài khoản bằng kết nối quản trị PostgreSQL:

```sql
CREATE ROLE vcraft LOGIN PASSWORD 'replace-with-your-password';
CREATE DATABASE vcraft OWNER vcraft;
```

Sao chép `.env.example` thành `.env`, sửa `DATABASE_URL`, sau đó chạy:

```sh
npm ci
npm run db:migrate
npm run dev
```

`DATABASE_URL` là cấu hình kết nối database dùng chung. Bộ lệnh Docker cục bộ chỉ chấp nhận host `localhost` hoặc `127.0.0.1`; nếu dùng PostgreSQL ngoài Docker, chạy migrate/source trực tiếp. Đổi URL/mật khẩu trong `.env` không tự đổi mật khẩu của một database Docker đã khởi tạo.

### Tạo quản trị viên đầu tiên

Chạy từ thư mục dự án sau khi migrate. Script nhận mật khẩu qua stdin, không nhập trực tiếp mật khẩu vào đối số lệnh.

PowerShell:

```powershell
$bootstrapSecret = Read-Host 'Mat khau admin' -AsSecureString
[System.Net.NetworkCredential]::new('', $bootstrapSecret).Password | npm run admin:create -- admin@example.com
Remove-Variable bootstrapSecret
```

Bash:

```bash
read -rs -p 'Admin password: ' VCRAFT_SETUP_PASSWORD
printf '\n'
printf '%s' "$VCRAFT_SETUP_PASSWORD" | npm run admin:create -- admin@example.com
unset VCRAFT_SETUP_PASSWORD
```

Thay `admin@example.com` bằng email muốn dùng. Script yêu cầu mật khẩu ít nhất 4 ký tự, tối đa 128 byte. Chạy lại với email quản trị viên đã tồn tại sẽ đặt lại mật khẩu và chấm dứt các phiên của tài khoản đó; không dùng email đang thuộc vai trò khách/nghệ nhân.

### Dữ liệu dùng thử

```sh
npm run db:seed
```

Tạo bộ làng nghề minh họa gồm 8 xưởng, hồ sơ/vị trí/giờ đón khách, lô có nhật ký, 15 sản phẩm, người mua, báo giá ở các trạng thái và tin cộng đồng. Tài khoản dùng miền `@demo.vcraft.test`; thông tin đăng nhập được ghi ở `storage/demo-accounts.txt`. Không đưa file này vào Git.

Có thể đặt `VCRAFT_SEED_PASSWORD` trước khi seed để chọn mật khẩu demo; nếu không, script sinh mật khẩu. Chạy lại bình thường bỏ qua dữ liệu đã tạo. `npm run db:seed -- --reset` xóa bộ dữ liệu demo và ảnh demo cũ rồi tạo lại, nên chỉ dùng khi chấp nhận mất các dữ liệu thử đó.

Để thử phân trang đơn:

```sh
npm run db:seed -- --orders
```

Lệnh thêm 18 đơn lẻ và 18 yêu cầu báo giá giữa `khach1@demo.vcraft.test` và `menlam@demo.vcraft.test`. Đăng nhập bằng thông tin trong file demo, mở đơn và lọc **Đã giao hàng** để thử trang trước/sau. Dữ liệu tạo sẵn có thể có chào giá đã quá hạn theo ngày đang thử; tạo yêu cầu/chào giá mới nếu muốn thử chốt hoặc chia đơn.

Script seed mặc định từ chối database không cục bộ. Tùy chọn `--allow-remote` chỉ dùng khi chủ động muốn nạp dữ liệu minh họa vào database ngoài máy.

### Migration, ảnh và sao lưu

- Chạy `npm run db:migrate` khi nâng cấp source, trước khi chạy ứng dụng mới. Tính năng chia đơn dùng migration `023-multi-workshop-allocations.sql`; giỏ/phiên bản và chống ghi đè tồn dùng `021`, `022`.
- Giữ và sao lưu cả PostgreSQL lẫn kho ảnh. Chỉ sao lưu source hoặc database không đủ để giữ các ảnh tải lên.
- Mặc định `UPLOAD_STORAGE=local`, ảnh ở `storage/uploads`; đặt `UPLOAD_DIR` để dùng thư mục/volume khác.
- Để lưu ảnh trên S3, đặt `UPLOAD_STORAGE=s3`, `AWS_REGION` và `AWS_BUCKET_NAME` trong môi trường máy chủ. SDK dùng IAM role của EC2 hoặc `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (và `AWS_SESSION_TOKEN` nếu dùng khóa tạm). Không dùng tiền tố `VITE_` cho thông tin AWS.
- Bucket giữ riêng tư, không cần ACL public hay CORS: máy chủ đọc/ghi `uploads/<id>/large.webp` và `thumb.webp`, vẫn phục vụ qua `/images/<id>/<variant>.webp`. Quyền cần có: `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` cho prefix `uploads/` (và quyền KMS tương ứng nếu bucket dùng SSE-KMS).
- Chuyển ảnh cũ: sau khi đặt cấu hình S3, chạy `npm run images:migrate-s3` trước khi khởi động lại ứng dụng. Lệnh sao chép và so sánh từng tệp, không ghi đè object đã có, không xóa ảnh cục bộ; có thể chạy lại. Khi S3 trả `NoSuchKey`, ứng dụng vẫn đọc ảnh cũ trên đĩa; lỗi quyền truy cập/kết nối được báo lỗi, không âm thầm đổi nơi lưu.
- Backend kiểm tra ảnh, xoay theo EXIF, bỏ metadata như vị trí GPS và nén thành WebP: bản lớn tối đa 1600 px, bản thu nhỏ tối đa 480 px.
- `.env`, dữ liệu upload và thông tin đăng nhập demo không được đưa vào Git.

### Nhập dữ liệu SQLite cũ

Dừng ứng dụng SQLite cũ để tránh thiếu các thay đổi đang ghi, migrate PostgreSQL rồi chạy:

```sh
npm run db:import-sqlite -- var/vcraft.sqlite
```

Script giữ hash mật khẩu quản trị, mã yêu cầu, trạng thái và phân bổ cũ; chạy lại bỏ qua email/mã đã tồn tại. Cần đăng nhập lại sau khi chuyển. Dữ liệu chỉ lưu trên trình duyệt cũ không tự chuyển sang database.

### Cấu hình địa chỉ website và môi trường triển khai

| Biến                   | Ý nghĩa                                                         |
| ---------------------- | --------------------------------------------------------------- |
| `DATABASE_URL`         | Kết nối PostgreSQL                                              |
| `VCRAFT_ORIGIN`        | Origin website công khai, dùng cho QR và xử lý origin sau proxy |
| `UPLOAD_DIR`           | Thư mục ảnh cần được lưu bền vững                               |
| `VCRAFT_GEOCODER_URL`  | Endpoint Photon `/api/` thay cho dịch vụ gợi ý địa chỉ mặc định |
| `VCRAFT_SEED_PASSWORD` | Mật khẩu demo khi nạp dữ liệu minh họa                          |

Ví dụ origin: `https://vcraft.example.com`, không có dấu `/` ở cuối. Môi trường production cần HTTPS để cookie phiên hoạt động đúng. Tài khoản chạy migration cần quyền tạo/cập nhật schema.

`vite.config.ts` hiện bind source/preview tại `127.0.0.1:3000` và có danh sách host được phép. Khi đổi tên miền triển khai, cập nhật cấu hình tên miền/proxy tương ứng. `npm run preview` phục vụ xem thử bản build; cấu hình triển khai thực tế cần phù hợp môi trường hosting.

Bản đồ dùng OpenStreetMap, có máy chủ tile dự phòng; gợi ý địa chỉ dùng Photon. Có thể cấu hình endpoint Photon riêng khi triển khai với lượng truy cập lớn hơn.

### Kiểm thử

Để chạy hai bộ kiểm thử tích hợp, bật database, migrate và chạy source trên cổng 3000 trước. Các bộ kiểm thử dùng dữ liệu cục bộ tạm và tự dọn sau khi chạy.

- `test:revenue`: quyền mua của các vai trò, giỏ nhiều xưởng, giữ/hoàn tồn, phiên bản, giá đã chốt, retry/đồng thời, doanh thu theo ngày giao và tính nhất quán dashboard/CSV.
- `test:allocations`: quyền BQL/người mua/xưởng, số lượng phân bổ, chào giá thay đổi, xưởng bị khóa, cập nhật đồng thời, tiến độ riêng, giao từng phần, doanh thu và đếm một đơn giao qua nhiều tháng.

## Cấu trúc source

| Thư mục/file           | Vai trò                                                                |
| ---------------------- | ---------------------------------------------------------------------- |
| `src/routes/`          | Trang, route và API                                                    |
| `src/components/`      | Giao diện trang chủ, giỏ, đơn, xưởng và quản trị                       |
| `src/server/`          | Xác thực, database, sản phẩm, báo giá, phân bổ, đơn và thống kê        |
| `src/lib/`             | Kiểu dữ liệu, quy tắc, định dạng và tiện ích dùng chung                |
| `src/state/`           | Trạng thái giao diện, phiên và giỏ                                     |
| `db/`                  | Migration PostgreSQL                                                   |
| `scripts/`             | Khởi động database, migrate, tạo admin, seed, nhập dữ liệu và kiểm thử |
| `assets/photos/`       | Ảnh minh họa đi kèm source                                             |
| `storage/uploads/`     | Ảnh người dùng tải lên, không nằm trong Git                            |
| `src/routeTree.gen.ts` | Cây route được sinh tự động                                            |

Stack hiện có: React, TypeScript, TanStack Start/Router, Vite, PostgreSQL, Leaflet, sharp và qrcode. `src/data/` giữ nội dung minh họa và một số dữ liệu phục vụ luồng phân bổ cũ; danh sách sản phẩm/xưởng công khai hiện tại lấy từ database.

Quy trình chỉnh sửa source được ghi trong `AGENTS.md`. Công cụ Intent cục bộ hiện chưa được cài; không tự tải một công cụ thay thế khi thực hiện bước kiểm tra skill.

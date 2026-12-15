# Sổ tay văn phòng

Ứng dụng một trang để theo dõi nhiệm vụ, lịch báo cáo và việc tham mưu của Văn phòng Đảng ủy phường.

## Chức năng

- **Tổng quan:** số nhiệm vụ đang theo dõi, quá hạn, đến hạn trong 7 ngày; việc cần đôn đốc; báo cáo sắp đến hạn; nhịp làm việc hằng ngày, thứ Sáu, cuối tháng.
- **Lịch công tác:** lịch tháng và lịch tuần (trình bày như lịch công tác tuần), hiện kèm hạn nhiệm vụ và hạn nộp báo cáo, xuất lịch tuần ra Excel hoặc PDF; đồng bộ hai chiều với Google Calendar.
- **Sổ nhiệm vụ:** ghi đủ 5 yếu tố (chủ trì, nội dung, phối hợp, thời hạn, sản phẩm), lọc, xuất Excel dạng sổ theo bộ lọc đang chọn.
- **Lịch báo cáo:** 12 tháng tới; bấm "Đã nộp" để chuyển sang kỳ sau.
- **Thống kê:** biểu đồ nhiệm vụ theo tình trạng, theo tháng, theo cơ quan chủ trì, theo lĩnh vực; lịch báo cáo; thiết bị. Bấm vào biểu đồ để xem danh sách chi tiết và xuất ra Excel.
- **Thiết bị:** sổ theo dõi trang thiết bị (máy tính, máy in, máy scan, màn hình, bàn ghế, tủ, thiết bị hội nghị trực tuyến, loa, micro, âm ly, bục, tượng, tivi, máy chiếu, màn chiếu…) với vị trí, người dùng, số lượng, tình trạng, bảo hành.
- **Tham mưu:** quy trình 5 bước, danh mục 9 lĩnh vực.
- **Danh bạ:** số điện thoại, thư điện tử của lãnh đạo, cơ quan, chi bộ theo nhóm; bấm số để gọi; xuất Excel. Danh bạ chỉ lưu trên trình duyệt, không hiện công khai.
- **Văn bản:** sổ theo dõi văn bản đến, đi, nội bộ (số hiệu, ngày, trích yếu, cơ quan ban hành, đơn vị chủ trì, hạn, tình trạng); gắn tệp, xem trước tệp ngay trên trang; nhập danh sách từ Excel/CSV; tạo nhiệm vụ từ văn bản; xuất Excel, PDF. Không ghi văn bản mật.
- **Mẫu văn bản:** báo cáo tháng tự lập từ sổ, dàn ý tờ trình, công văn đôn đốc, kế hoạch.
- **Dữ liệu:** xuất Excel dạng sổ (nhiệm vụ, lịch báo cáo, thiết bị, bảng tổng hợp); tải bản sao lưu (JSON) và khôi phục. Mỗi nút xuất Excel có nút PDF bên cạnh: mở hộp in cùng bảng đó, chọn "Lưu dưới dạng PDF".

## Cách dùng

Mở tệp `index.html` bằng trình duyệt. Khi chạy ngoài Claude, sổ được lưu trên trình duyệt của máy đang dùng (localStorage), không đồng bộ giữa các máy. Nên tải bản sao lưu định kỳ.

Muốn có đường dẫn web qua GitHub Pages, kho phải ở chế độ công khai (hoặc tài khoản có gói trả phí), rồi bật Pages trong Settings > Pages, chọn nhánh `main`.

## Đăng nhập

Lần đầu mở trên một máy, ứng dụng yêu cầu tạo tên đăng nhập và mật khẩu, rồi hiện một mã khôi phục để chép lại. Mật khẩu chỉ lưu trên trình duyệt của máy đó, dưới dạng đã mã hóa một chiều, không nằm trong mã nguồn. Quên mật khẩu thì dùng mã khôi phục để đặt lại. Đổi mật khẩu ở mục Dữ liệu.

## Lưu ý bảo mật

Sổ chỉ ghi trích yếu, số hiệu, hạn và tình trạng. Không ghi nội dung tài liệu mật, tài liệu nhân sự chưa công bố, mật khẩu hay khóa bí mật.

## Nhập lịch công tác tuần từ tệp

Mục Lịch công tác có nút "Nhập lịch từ tệp": đọc lịch tuần dạng Excel (.xlsx), Word (.docx) hoặc PDF có chữ (không đọc được bản chụp ảnh), hoặc nội dung dán vào. Phần mềm nhận bảng có cột Thứ/ngày, Buổi/Thời gian, Nội dung, Chủ trì, Thành phần, Địa điểm, hoặc lịch viết theo dòng ("Thứ Hai (14/12)", "Sáng: 7h30 …"); dòng chỉ ghi buổi được để giờ mặc định; lịch trùng với lịch đã có được bỏ chọn sẵn. Tệp chỉ đọc trong trình duyệt. Thư viện đọc PDF là PDF.js (giấy phép Apache 2.0) đặt trong thư mục vendor/pdfjs.

Lịch tuần hiển thị và xuất Excel theo mẫu lịch làm việc: phần đầu (cơ quan cấp trên, cơ quan ban hành, địa danh, ngày tháng), tên lịch, các cột Thứ, Ngày | Thời gian (8h, 13h30) | Nội dung công việc | Địa điểm | Thành phần | Lãnh đạo VP, và phần "Trực Văn phòng" ở cuối. Khi nhập từ tệp Word theo mẫu, phần mềm lấy phần đầu, tên lịch và các dòng trực Thứ 7, Chủ nhật; có thể sửa ở nút "Mẫu lịch".

## Nhập danh bạ từ tệp

Mục Danh bạ có nút "Tải tệp mẫu" (Excel cùng cột với bản xuất danh bạ) và "Nhập từ tệp": nhận Excel (.xlsx), bảng trong Word (.docx), CSV hoặc bảng dán vào, có cột Họ và tên và ít nhất một trong các cột Chức vụ, Cơ quan đơn vị, Điện thoại. Số điện thoại bị Excel mất số 0 đầu được thêm lại; dòng tiêu đề nhóm (ví dụ "I. LÃNH ĐẠO ĐẢNG ỦY") được dùng làm nhóm khi tệp không có cột Nhóm; người đã có (cùng họ tên và số điện thoại) được cập nhật, không thêm trùng.

## Nhập thiết bị từ Excel

Mục Thiết bị có nút "Nhập từ Excel": chọn tệp .xlsx hoặc .csv có dòng tiêu đề, hoặc chép bảng từ Excel rồi dán vào. Phần mềm nhận các cột như Loại (hoặc Mã thiết bị ghi loại), Tên thiết bị, Đơn vị, Vị trí đặt, Người sử dụng, Số lượng, Tình trạng, Ngày kiểm tra, Ghi chú; tự đổi lại ngày bị Excel đảo ngày và tháng khi có căn cứ; hiện bảng để kiểm tra trước khi thêm. Dòng có cột ID trùng với thiết bị đã có thì được cập nhật, không thêm trùng. Tệp chỉ đọc trong trình duyệt, không gửi đi đâu.

## Danh mục tham mưu cá nhân

Mục Tham mưu cho mỗi người tự nhập vị trí công tác và các nội dung được giao theo quy chế làm việc, văn bản phân công: lĩnh vực, nội dung, căn cứ, sản phẩm, vai trò. Danh mục lưu trong sổ của người dùng (có trong bản sao lưu và đồng bộ Drive), nên ai dùng phần mềm cũng có danh mục riêng. Khi danh mục trống có thể nạp danh mục gợi ý để sửa lại. Từ mỗi việc có thể bấm "Tạo nhiệm vụ" để ghi vào sổ nhiệm vụ, và xuất danh mục ra Excel.

Nút "Dán danh sách nhiệm vụ" nhận nguyên đoạn nhiệm vụ chép từ quyết định phân công hoặc quy chế: phần mềm tách từng việc theo dòng hoặc dấu gạch đầu dòng, gợi ý lĩnh vực và vai trò, người dùng kiểm tra rồi bấm thêm. Có thể gửi danh sách qua đường dẫn dạng `#tm-nhap=...`; mở đường dẫn sẽ hiện bảng kiểm tra trước khi thêm, không tự ghi vào sổ.

## Tệp đính kèm nhiệm vụ và văn bản

Mỗi nhiệm vụ, mỗi văn bản có thể gắn tệp (tối đa 20 MB một tệp). Khi chưa bật đồng bộ, tệp chỉ lưu trong trình duyệt của máy đang dùng; khi đã đồng bộ Drive, tệp lên luôn thư mục của sổ trên Google Drive. Mỗi tệp có nút **Xem** (xem trước PDF, ảnh, văn bản; tệp trên Drive xem bằng trình xem của Google), **Tải về**, **Chép link** và **Công khai link**. Tệp chỉ công khai khi bấm nút cho đúng tệp đó; bấm lại để thôi công khai. Không gắn, không công khai văn bản mật hay tài liệu nội bộ.

## Đồng bộ Google Calendar

Ở mục Lịch công tác, bấm **Đồng bộ Google Calendar**. Lần đầu sổ tạo một lịch riêng tên "Lịch công tác" trong Google Calendar của Gmail đăng nhập, rồi đồng bộ hai chiều: lịch thêm, sửa, xóa trong sổ được đưa lên; lịch thêm, sửa, xóa trên Google Calendar (trong lịch "Lịch công tác") được lấy về. Sổ chỉ có quyền với lịch do nó tạo, không đọc các lịch khác. Có thể bật tự đồng bộ ở mục Dữ liệu. Cần bật Google Calendar API trong dự án Google Cloud của ứng dụng (một lần).

## Đăng nhập bằng Gmail

Màn hình đăng nhập có nút "Đăng nhập bằng Gmail". Bấm nút, chọn Gmail là vào sổ ngay, không cần mật khẩu; sổ tự nối Google Drive của Gmail đó và đồng bộ, nên máy tính và điện thoại dùng chung một sổ. Đăng nhập bằng Gmail khác thì sổ hỏi trước khi chuyển; dữ liệu của Gmail cũ vẫn giữ trên máy và trong Drive của Gmail đó. Có thể đặt mật khẩu dự phòng ở mục Dữ liệu. Khi ứng dụng Google còn ở chế độ thử nghiệm, chỉ các Gmail có trong danh sách người dùng thử đăng nhập được.

## Số điện thoại cá nhân và Ghi chú

Mục "Số điện thoại cá nhân" là danh bạ riêng (khác Danh bạ cơ quan): thêm, sửa, xóa từng số; nhập cả danh bạ từ tệp vCard (.vcf), Google CSV (xuất ở contacts.google.com) hoặc Excel; số trùng được cập nhật; có nút gọi, nhắn tin, Zalo; ngày sinh sắp tới hiện ở Tổng quan. Mục "Ghi chú" ghi nhanh việc cần nhớ, có nhãn, màu, ghim, ngày cần nhớ, ô đánh dấu việc ([ ]), và chuyển ghi chú thành nhiệm vụ. Cả hai mục nằm trong bản sao lưu và đồng bộ Drive.

Nút "Đồng bộ từ Gmail" đọc danh bạ của Gmail đang đăng nhập (quyền chỉ đọc), hiện danh sách để chọn rồi thêm vào; số đã có được bổ sung số phụ, không ghi đè. Có thể bật "tự lấy thêm số mới" mỗi lần đăng nhập bằng Gmail; số đã xóa trong sổ không bị thêm lại. Cần bật People API trong dự án Google Cloud của ứng dụng (một lần).

## Đồng bộ Google Drive

Bấm nút **Đồng bộ Drive** trên thanh trên cùng và cho phép truy cập. Dữ liệu và tệp đính kèm được lưu vào thư mục "Sổ tay văn phòng - Dữ liệu đồng bộ" trong Google Drive của tài khoản đăng nhập; máy khác đăng nhập cùng tài khoản sẽ thấy cùng dữ liệu. Ứng dụng chỉ có quyền với tệp do chính nó tạo, không đọc được tệp khác trong Drive. Chỉ tài khoản đã được thêm vào danh sách người dùng thử của dự án Google Cloud mới đăng nhập được.

## Bản quyền

Phần mềm thuộc bản quyền của Đảng ủy phường Hạc Thành. Liên hệ: đồng chí Hoàng Khắc Định, điện thoại 0912020565, 0523293666, thư điện tử hoangdinhcytha@gmail.com.

## Ghi âm biên bản (thư mục `ghi-am`)

Ứng dụng riêng tại `/ghi-am/`: ghi âm cuộc họp trên điện thoại hoặc máy tính, chuyển lời nói tiếng Việt thành chữ ngay trên máy (bộ nhận dạng PhoWhisper của VinAI, chạy bằng Transformers.js) và xuất biên bản họp ra Word hoặc PDF. Âm thanh, bản chữ, biên bản chỉ lưu trong trình duyệt của máy đang dùng.

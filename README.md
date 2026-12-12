# Sổ tay văn phòng

Ứng dụng một trang để theo dõi nhiệm vụ, lịch báo cáo và việc tham mưu của Văn phòng Đảng ủy phường.

## Chức năng

- **Tổng quan:** số nhiệm vụ đang theo dõi, quá hạn, đến hạn trong 7 ngày; việc cần đôn đốc; báo cáo sắp đến hạn; nhịp làm việc hằng ngày, thứ Sáu, cuối tháng.
- **Sổ nhiệm vụ:** ghi đủ 5 yếu tố (chủ trì, nội dung, phối hợp, thời hạn, sản phẩm), lọc, xuất CSV mở bằng Excel.
- **Lịch báo cáo:** 12 tháng tới; bấm "Đã nộp" để chuyển sang kỳ sau.
- **Tham mưu:** quy trình 5 bước, danh mục 9 lĩnh vực.
- **Mẫu văn bản:** báo cáo tháng tự lập từ sổ, dàn ý tờ trình, công văn đôn đốc, kế hoạch.
- **Dữ liệu:** tải bản sao lưu (JSON) và khôi phục.

## Cách dùng

Mở tệp `index.html` bằng trình duyệt. Khi chạy ngoài Claude, sổ được lưu trên trình duyệt của máy đang dùng (localStorage), không đồng bộ giữa các máy. Nên tải bản sao lưu định kỳ.

Muốn có đường dẫn web qua GitHub Pages, kho phải ở chế độ công khai (hoặc tài khoản có gói trả phí), rồi bật Pages trong Settings > Pages, chọn nhánh `main`.

## Đăng nhập

Lần đầu mở trên một máy, ứng dụng yêu cầu tạo tên đăng nhập và mật khẩu, rồi hiện một mã khôi phục để chép lại. Mật khẩu chỉ lưu trên trình duyệt của máy đó, dưới dạng đã mã hóa một chiều, không nằm trong mã nguồn. Quên mật khẩu thì dùng mã khôi phục để đặt lại. Đổi mật khẩu ở mục Dữ liệu.

## Lưu ý bảo mật

Sổ chỉ ghi trích yếu, số hiệu, hạn và tình trạng. Không ghi nội dung tài liệu mật, tài liệu nhân sự chưa công bố, mật khẩu hay khóa bí mật.

# Nội dung công khai dự kiến cho Google Sign-In

Trạng thái: bản để chủ ứng dụng duyệt, chưa công bố. Ngày soạn: 09/11/2026.

## Thông báo quyền riêng tư

Adaptive Math C3 là ứng dụng học Toán THPT. Khi bạn chọn đăng nhập bằng Google,
ứng dụng yêu cầu quyền xem tên, địa chỉ email và thông tin hồ sơ cơ bản. Backend
xác minh thông tin do Google trả về để nhận diện tài khoản. Ứng dụng lưu mã định
danh Google cùng tài khoản đã liên kết; với tài khoản mới, ứng dụng dùng tên và
email để tạo hồ sơ. Ứng dụng không lưu access token hoặc refresh token Google,
không xin quyền đọc Gmail, Drive hay danh bạ và không lưu ảnh hồ sơ Google.

Nếu email đã có tài khoản, đăng nhập Google không tự động gộp tài khoản. Bạn cần
đăng nhập tài khoản hiện có, rồi chủ động chọn liên kết Google trong quản lý phiên.

Ứng dụng lưu thông tin tài khoản, lớp học, bài làm, kết quả và hoạt động cần thiết
để cung cấp chức năng học tập. Hệ thống lưu cookie phiên đăng nhập, thông tin thiết
bị, địa chỉ IP và nhật ký bảo mật để quản lý phiên, quyền truy cập và chống lạm dụng.
Giáo viên chỉ được truy cập dữ liệu thuộc phạm vi quyền của mình.

Cloudflare cung cấp nền tảng ứng dụng và bảo vệ truy cập; Supabase lưu cơ sở dữ
liệu PostgreSQL; Google xác thực đăng nhập. Khi bạn sử dụng tính năng AI, nội dung
yêu cầu và ngữ cảnh cần thiết được gửi tới dịch vụ AI đang được cấu hình qua MWAPI.
Không sử dụng nội dung AI để gửi mật khẩu hoặc thông tin nhạy cảm không cần thiết.

Bạn có thể đăng xuất hoặc thu hồi phiên trong ứng dụng và quản lý kết nối Google
tại trang Tài khoản Google. Ngắt kết nối Google không tự xóa tài khoản hoặc dữ liệu
học tập đã lưu. Để yêu cầu xem, sửa hoặc xóa dữ liệu của mình, liên hệ
buigiahuy092007@gmail.com; chủ ứng dụng cần xác minh quyền sở hữu trước khi xử lý.

## Điều kiện sử dụng

Adaptive Math C3 hỗ trợ học và ôn tập Toán THPT. Người dùng bảo vệ thông tin đăng
nhập, sử dụng đúng quyền được cấp và không truy cập tài khoản hoặc dữ liệu của
người khác. Không dùng công cụ tự động để gây gián đoạn dịch vụ hoặc vượt cơ chế
bảo vệ truy cập.

Nội dung và câu trả lời AI có thể có sai sót. Học sinh cần kiểm tra lại lời giải;
giáo viên cần rà soát câu hỏi, đáp án và kết quả chấm trước khi sử dụng cho quyết
định đánh giá quan trọng. Khi cần hỗ trợ hoặc báo lỗi, liên hệ
buigiahuy092007@gmail.com.

Chủ ứng dụng cần xác nhận nội dung, thông tin liên hệ và cách xử lý yêu cầu dữ
liệu trước khi công bố các trang này làm chính sách chính thức.

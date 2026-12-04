import Link from "next/link";
import { notFound } from "next/navigation";

const pages: Record<string, { title: string; body: string[]; link?: { text: string; href: string } }> = {
  "shopping-guide": { title: "Hướng dẫn mua hàng", body: ["Tìm sản phẩm theo danh mục hoặc từ khóa, kiểm tra thông tin chi tiết rồi thêm vào giỏ hàng để đặt đơn.", "Nếu cần hỗ trợ thêm trước khi đặt hàng, bạn có thể gửi yêu cầu qua trang Hỗ trợ."], link: { text: "Xem sản phẩm", href: "/products" } },
  orders: { title: "Tra cứu đơn hàng", body: ["Đăng nhập tài khoản để xem trạng thái và lịch sử đơn hàng của bạn."], link: { text: "Đăng nhập / xem đơn", href: "/login?next=%2Faccount%2Fhistory" } },
  payment: { title: "Phương thức thanh toán", body: ["Thanh toán khi nhận hàng (COD): trạng thái thanh toán chờ cửa hàng xác nhận sau khi thu hộ.", "Chuyển khoản ngân hàng qua VietQR (VietinBank · STK 109887437999 · Chủ tài khoản: HUYNH CAO MAN DUY · Nội dung chuyển khoản là mã đơn hàng · Số tiền đúng tổng thanh toán). Giao dịch được đối soát thủ công độc lập với trạng thái đơn hàng."] },
  delivery: { title: "Vận chuyển và giao nhận", body: ["Phí giao hàng tiêu chuẩn là 30.000₫. Đơn từ 999.000₫ được miễn phí giao hàng."] },
  faq: { title: "Câu hỏi thường gặp", body: ["Bạn có thể xem lịch sử đơn hàng sau khi đăng nhập tài khoản khách hàng.", "Mọi thắc mắc về sản phẩm hoặc đơn hàng có thể gửi trực tiếp tới toyversepage@gmail.com hoặc hotline 19001919."], link: { text: "Gửi yêu cầu hỗ trợ", href: "/support#contact" } },
  warranty: { title: "Chính sách bảo hành", body: ["Thông tin bảo hành áp dụng theo từng dòng sản phẩm và nhà sản xuất.", "Vui lòng liên hệ bộ phận hỗ trợ kèm mã đơn hàng nếu sản phẩm phát sinh lỗi kỹ thuật."], link: { text: "Liên hệ hỗ trợ", href: "/support" } },
  "shipping-policy": { title: "Phí giao hàng", body: ["Phí giao hàng tiêu chuẩn: 30.000₫.", "Miễn phí giao hàng từ 999.000₫."] },
  returns: { title: "Đổi trả và hoàn tiền", body: ["Yêu cầu đổi trả được tiếp nhận và kiểm tra theo từng sản phẩm trong đơn.", "Vui lòng liên hệ cửa hàng trước khi gửi hàng để được hướng dẫn chi tiết."], link: { text: "Liên hệ hỗ trợ", href: "/support" } },
  privacy: { title: "Bảo mật thông tin", body: ["Hệ thống lưu thông tin tài khoản và địa chỉ phục vụ đăng nhập, đơn hàng và giao nhận."] },
  terms: { title: "Điều khoản sử dụng", body: ["Giá bán và tình trạng còn hàng được cập nhật trực tiếp tại cửa hàng TOYVERSE."] },
  location: { title: "Địa chỉ cửa hàng", body: ["Hàn Thuyên, khu phố 6 P, Linh Xuân, Hồ Chí Minh, Vietnam"], link: { text: "Mở vị trí trên bản đồ", href: "https://www.google.com/maps/search/?api=1&query=H%C3%A0n+Thuy%C3%AAn%2C+khu+ph%E1%BB%91+6+P%2C+Linh+Xu%C3%A2n%2C+H%E1%BB%93+Ch%C3%AD+Minh%2C+Vietnam" } },
  contact: { title: "Thông tin liên hệ", body: ["Email: toyversepage@gmail.com", "Hotline: 19001919"] },
};

export default async function StoreInfoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = pages[slug];
  if (!page) notFound();
  return <main><article className="content-page content-page--text"><nav className="commerce-breadcrumb"><Link href="/">Trang chủ</Link><span>/</span><span>{page.title}</span></nav><span className="eyebrow">TOYVERSE</span><h1>{page.title}</h1>{page.body.map((line) => <p key={line}>{line}</p>)}{slug === "location"&&<p><Link href="/store-info/contact">Email và hotline liên hệ</Link></p>}{slug === "contact"&&<p><a href="mailto:toyversepage@gmail.com">Gửi email</a> · <a href="tel:19001919">Gọi hotline</a></p>}{page.link&&(/^https?:\/\//.test(page.link.href) ? <a className="button button--secondary" href={page.link.href} target="_blank" rel="noopener noreferrer">{page.link.text}</a> : <Link className="button button--secondary" href={page.link.href}>{page.link.text}</Link>)}</article></main>;
}

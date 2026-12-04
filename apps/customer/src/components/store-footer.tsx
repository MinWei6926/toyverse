import Image from "next/image";
import Link from "next/link";
import { Icon } from "./icon";

const location = "Hàn Thuyên, khu phố 6 P, Linh Xuân, Hồ Chí Minh, Vietnam";
const mapHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;

export function StoreFooter() {
  return <footer className="site-footer">
    <section className="site-footer__column"><h2>Hỗ trợ khách hàng</h2>
      <ul><li><Link href="/store-info/shopping-guide">Hướng dẫn mua hàng</Link></li><li><Link href="/store-info/payment">Phương thức thanh toán</Link></li><li><Link href="/store-info/delivery">Vận chuyển và giao nhận</Link></li><li><Link href="/store-info/faq">Câu hỏi thường gặp</Link></li></ul>
    </section>
    <section className="site-footer__column"><h2>Chính sách</h2>
      <ul><li><Link href="/store-info/warranty">Chính sách bảo hành</Link></li><li><Link href="/store-info/returns">Đổi trả và hoàn tiền</Link></li><li><Link href="/store-info/privacy">Bảo mật thông tin</Link></li><li><Link href="/store-info/terms">Điều khoản sử dụng</Link></li></ul>
    </section>
    <section className="site-footer__column site-footer__identity"><h2>Thông tin cửa hàng</h2>
      <Link className="brand-lockup brand-lockup--footer" href="/" aria-label="TOYVERSE, về trang chủ"><Image alt="" height={40} src="/local-media/brand/toyverse-emblem.png" width={40} /><span><strong>TOYVERSE</strong><small>COLLECT · BUILD · PLAY</small></span></Link>
      <ul className="site-footer__contacts">
        <li><Icon name="location" /><a href={mapHref} target="_blank" rel="noopener noreferrer">{location}<span className="sr-only"> (mở bản đồ trong tab mới)</span></a></li>
        <li><Icon name="phone" /><a href="tel:19001919">19001919</a></li>
        <li><Icon name="mail" /><a href="mailto:toyversepage@gmail.com">toyversepage@gmail.com</a></li>
      </ul>
    </section>
    <div className="site-footer__copyright">© TOYVERSE · Địa giới: <a href="https://diachiviet.com/du-lieu-mo/" target="_blank" rel="noopener noreferrer">Địa Chỉ Việt, CC BY 4.0</a></div>
  </footer>;
}

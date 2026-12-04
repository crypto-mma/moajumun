import 'pretendard/dist/web/variable/pretendardvariable.css';
import './style.css';

export const metadata = { title: '모아주문 · 최소 수량 공동주문', description: '최소 수량이 모여야 만드는 물건의 선주문을 USDC로 모으고, 미달 환불과 단가 차액을 구매자가 직접 찾는 공동주문 도구' };
export const viewport = { themeColor: '#f3f0e7', colorScheme: 'light' };
export default function Layout({ children }) {
  return <html lang="ko"><body>{children}</body></html>;
}

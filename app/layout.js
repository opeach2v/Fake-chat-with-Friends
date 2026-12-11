import './globals.css';

export const metadata = {
  title: '우리끼리 | 친구들과 만드는 대화',
  description: '등록한 친구의 이름으로 메시지를 보내고 같은 대화방을 공유하세요.',
  referrer: 'no-referrer',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}

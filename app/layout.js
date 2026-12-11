import "./globals.css";

export const metadata = {
  title: "누가 누구게",
  description: "채팅방을 만들거나 목록에서 방을 골라 대화하세요.",
  referrer: "no-referrer",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}

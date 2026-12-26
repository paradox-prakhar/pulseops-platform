import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./style.css";
export const metadata = {
  title: "CampusFlow · Campus dining",
  description: "Order ahead and pick up from your campus canteen.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={GeistSans.variable + " " + GeistMono.variable}>
      <body>{children}</body>
    </html>
  );
}

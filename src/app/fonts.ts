import localFont from "next/font/local";

export const inter = localFont({
  src: "../../public/fonts/inter-latin-400.woff2",
  display: "swap",
  style: "normal",
  weight: "400",
  variable: "--font-inter",
  preload: true,
});

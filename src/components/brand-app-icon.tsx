import type { SVGProps } from "react";

export type BrandAppIconName =
  | "snapchat"
  | "instagram"
  | "facebook"
  | "messenger"
  | "tiktok"
  | "x"
  | "linkedin"
  | "discord"
  | "reddit"
  | "pinterest"
  | "signal"
  | "viber"
  | "netflix"
  | "twitch"
  | "soundcloud"
  | "waze"
  | "uber"
  | "zoom"
  | "teams"
  | "slack"
  | "notion"
  | "amazon"
  | "steam"
  | "whatsapp"
  | "telegram"
  | "spotify"
  | "youtube"
  | "google-play"
  | "app-store"
  | "chrome"
  | "google-maps"
  | "apple-maps";

type Props = SVGProps<SVGSVGElement> & {
  name: BrandAppIconName;
  size?: number;
};

export function BrandAppIcon({ name, size = 28, ...props }: Props) {
  const common = {
    viewBox: "0 0 32 32",
    width: size,
    height: size,
    focusable: false,
    "aria-hidden": true as const,
    ...props,
  };

  switch (name) {
    case "snapchat":
      return <svg {...common}><rect x="1" y="1" width="30" height="30" rx="9" fill="#FFFC00" /><path fill="#111" d="M16 5.1c-3.5 0-5.6 2.5-5.6 6.1v4.1c-.8.8-1.7 1.2-2.8 1.6-.7.2-.9.8-.5 1.4.4.6 1.4.8 2.3.9.3 1.2 1.1 2.1 2.4 2.7-.1.8-.8 1.3-2.1 1.7-.8.2-1.1.7-.8 1.2.4.7 1.7.6 2.8.3 1.5-.4 2.6.2 4.3.2s2.8-.6 4.3-.2c1.1.3 2.4.4 2.8-.3.3-.5 0-1-.8-1.2-1.3-.4-2-.9-2.1-1.7 1.3-.6 2.1-1.5 2.4-2.7.9-.1 1.9-.3 2.3-.9.4-.6.2-1.2-.5-1.4-1.1-.4-2-.8-2.8-1.6v-4.1c0-3.6-2.1-6.1-5.6-6.1Z" /></svg>;
    case "instagram":
      return <svg {...common}><rect x="1" y="1" width="30" height="30" rx="9" fill="#C13584"/><rect x="7" y="7" width="18" height="18" rx="5" fill="none" stroke="#fff" strokeWidth="2.2"/><circle cx="16" cy="16" r="4.3" fill="none" stroke="#fff" strokeWidth="2.2"/><circle cx="22" cy="10.5" r="1.4" fill="#fff"/></svg>;
    case "facebook":
      return <svg {...common}><circle cx="16" cy="16" r="15" fill="#0866FF"/><path fill="#fff" d="M18.3 27V17.4h3.2l.5-3.8h-3.7v-2.4c0-1.1.3-1.9 1.9-1.9h2V5.9c-.4-.1-1.6-.2-3-.2-3 0-5.1 1.8-5.1 5.3v2.6h-3.4v3.8h3.4V27z"/></svg>;
    case "messenger":
      return <svg {...common}><rect x="1" y="2" width="30" height="28" rx="12" fill="#0866FF"/><path fill="#fff" d="m6.5 17.1 7.1-7.5 4.5 4.2 7.3-4.2-7.1 7.5-4.5-4.2z"/><path fill="#fff" d="m13.6 20.2 4.5-4.2 3.5 3.1-3.5-1.8z" opacity=".85"/></svg>;
    case "tiktok":
      return <svg {...common}><path fill="#25F4EE" d="M18.4 4h4.1c.2 2.4 1.5 4.3 4.2 5.1v4.2c-1.8-.1-3.6-.7-5.1-1.8v8.2c0 5.2-3.5 8.3-8 8.3-4 0-7.2-2.8-7.2-6.8 0-4.5 3.5-7.4 8-7.4.5 0 1 .1 1.5.2v4.4a5.5 5.5 0 0 0-1.5-.2c-2 0-3.6 1.1-3.6 3 0 1.5 1.2 2.6 2.8 2.6 1.8 0 3-1.2 3-3.4V4Z" transform="translate(-1 0)"/><path fill="#FE2C55" d="M17.1 4h4.1c.2 2.4 1.5 4.3 4.2 5.1v4.2c-1.8-.1-3.6-.7-5.1-1.8v8.2c0 5.2-3.5 8.3-8 8.3-1.4 0-2.7-.4-3.8-1.1 4.1.4 7.1-2.5 7.1-7.1V4Z" opacity=".8"/><path fill="#111" d="M18 4h4.1c.2 2.4 1.5 4.3 4.2 5.1v4.2c-1.8-.1-3.6-.7-5.1-1.8v8.2c0 5.2-3.5 8.3-8 8.3-4 0-7.2-2.8-7.2-6.8 0-4.5 3.5-7.4 8-7.4.5 0 1 .1 1.5.2v4.4a5.5 5.5 0 0 0-1.5-.2c-2 0-3.6 1.1-3.6 3 0 1.5 1.2 2.6 2.8 2.6 1.8 0 3-1.2 3-3.4V4Z"/></svg>;
    case "x":
      return <svg {...common}><path fill="currentColor" d="M5 4h5.8l6.1 8.2L24 4h2.8l-8.6 10.1L27 28h-5.8l-6.8-9.1L6.7 28H4l9.2-10.9L5 4Zm4.5 2.2 12.8 19.6h1.6L11.1 6.2H9.5Z"/></svg>;
    case "linkedin":
      return <svg {...common}><rect x="1" y="1" width="30" height="30" rx="5" fill="#0A66C2"/><path fill="#fff" d="M7 12h4v13H7zM9 6.5a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6ZM14 12h3.8v1.8h.1c.5-1 1.8-2.2 3.8-2.2 4.1 0 4.9 2.7 4.9 6.2V25h-4v-6.4c0-1.5 0-3.4-2.1-3.4s-2.4 1.6-2.4 3.3V25H14z"/></svg>;
    case "discord":
      return <svg {...common}><rect x="1" y="1" width="30" height="30" rx="9" fill="#5865F2"/><path fill="#fff" d="M22.8 8.2a19 19 0 0 0-4.4-1.4l-.5 1a17 17 0 0 0-3.8 0l-.5-1a19 19 0 0 0-4.4 1.4C6.4 12.3 5.6 16.3 6 20.3a18 18 0 0 0 5.4 2.7l1.1-1.8-1.7-.8.4-.3c3.3 1.5 6.8 1.5 10.1 0l.4.3-1.7.8 1.1 1.8a18 18 0 0 0 5.4-2.7c.5-4.7-.8-8.6-3.7-12.1ZM12.7 17.8c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg>;
    case "reddit":
      return <svg {...common}><circle cx="16" cy="16" r="15" fill="#FF4500"/><path fill="#fff" d="M24.8 16.2a2.6 2.6 0 0 0-4.4-1.8 13 13 0 0 0-3.6-.9l.8-3.7 2.6.6a2 2 0 1 0 .3-1.4l-3.4-.8a.8.8 0 0 0-1 .6l-1 4.7a13 13 0 0 0-3.5.9 2.6 2.6 0 1 0-3.1 4.2c0 .2-.1.4-.1.6 0 3 3.7 5.4 8.2 5.4s8.2-2.4 8.2-5.4c0-.2 0-.4-.1-.6a2.6 2.6 0 0 0 .1-2.4ZM12 18.3a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4Zm8 2.6a6.4 6.4 0 0 1-4 1.2 6.4 6.4 0 0 1-4-1.2.6.6 0 1 1 .8-.9 5.3 5.3 0 0 0 3.2.9 5.3 5.3 0 0 0 3.2-.9.6.6 0 1 1 .8.9Zm-.1-2.6a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4Z"/></svg>;
    case "pinterest":
      return <svg {...common}><circle cx="16" cy="16" r="15" fill="#BD081C"/><path fill="#fff" d="M16.8 6.3c-5.6 0-8.5 4-8.5 7.4 0 2.1.8 4 2.6 4.7.3.1.6 0 .7-.4l.3-1.2c.1-.4.1-.5-.2-.8-.5-.6-.8-1.3-.8-2.4 0-3.1 2.3-5.8 6-5.8 3.3 0 5.1 2 5.1 4.7 0 3.5-1.5 6.5-3.8 6.5-1.3 0-2.2-1.1-1.9-2.4.4-1.6 1.1-3.3 1.1-4.5 0-1-.5-1.8-1.6-1.8-1.3 0-2.3 1.3-2.3 3.1 0 1.1.4 1.9.4 1.9l-1.6 6.7c-.5 2-.1 4.4 0 4.6.1.1.2.1.3 0 .1-.1 1.5-1.8 2-3.8l.8-3.1c.4.8 1.6 1.5 2.8 1.5 3.7 0 6.2-3.4 6.2-8 0-3.5-3-6.9-7.6-6.9Z"/></svg>;
    case "signal":
      return <svg {...common}><circle cx="16" cy="16" r="15" fill="#3A76F0"/><path fill="#fff" d="M8 13.5a8 8 0 0 1 15.7-2.1l1.2-.3-1.6 3.6-2.8-2.6 1.4-.3a6.2 6.2 0 0 0-12.1 1.7c0 1 .2 1.8.7 2.6l-1.4 1A8 8 0 0 1 8 13.5Zm16 5a8 8 0 0 1-15.7 2.1l-1.2.3 1.6-3.6 2.8 2.6-1.4.3a6.2 6.2 0 0 0 12.1-1.7c0-1-.2-1.8-.7-2.6l1.4-1a8 8 0 0 1 1.1 3.6Z"/><path fill="#fff" d="M10.5 14.8h11v6.4h-6.3l-3.2 2v-2h-1.5z"/></svg>;
    case "viber":
      return <svg {...common}><path fill="#7360F2" d="M6 3h20a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3h-7l-6.5 5v-5H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z"/><path fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" d="M11 10c1.1 4.2 3.8 6.9 8 8l1.5-2.2-3-1.5-1.2 1.2c-1.6-.8-2.5-1.7-3.3-3.3l1.2-1.2-1.5-3z"/></svg>;
    case "netflix":
      return <svg {...common}><rect x="3" y="2" width="26" height="28" rx="3" fill="#111"/><path fill="#E50914" d="M8 5h4l8 22h-4L8 5Zm12 0h4v22h-4zM8 27V5h4v22z"/></svg>;
    case "twitch":
      return <svg {...common}><path fill="#9146FF" d="M5 3h24v18l-6 6h-5l-4 4v-4H8l-3-4V3Z"/><path fill="#fff" d="M10 7h3v9h-3zm8 0h3v9h-3z"/><path fill="#9146FF" d="M12 24h4v3l-4 4z"/></svg>;
    case "soundcloud":
      return <svg {...common}><path fill="#FF5500" d="M4 18a4 4 0 0 1 4-4c.4-3.2 3.1-5.7 6.4-5.7 2.6 0 4.8 1.5 5.8 3.7.5-.2 1-.3 1.6-.3a5 5 0 0 1 0 10H8a4 4 0 0 1-4-3.7Z"/><path stroke="#fff" strokeWidth="1.5" strokeLinecap="round" d="M9 16v4m3-7v7m3-9v9m3-7v7"/></svg>;
    case "waze":
      return <svg {...common}><path fill="#33CCFF" d="M16 3C8.8 3 4 7.7 4 14c0 3.4 1.7 6 4.3 7.6L7 27l6-3.2c1 .2 2 .3 3 .3 7.2 0 12-4.7 12-10.1C28 7.7 23.2 3 16 3Z"/><path fill="#fff" d="M9 14a2 2 0 1 1 4 0 2 2 0 0 1-4 0Zm10 0a2 2 0 1 1 4 0 2 2 0 0 1-4 0ZM10 19c3.5 2 8.5 2 12 0l1 1.5c-4.2 2.6-9.8 2.6-14 0z"/></svg>;
    case "uber":
      return <svg {...common}><path fill="currentColor" d="M7 4h4v14a5 5 0 0 0 10 0V4h4v14a9 9 0 0 1-18 0V4Z"/></svg>;
    case "zoom":
      return <svg {...common}><rect x="1" y="1" width="30" height="30" rx="8" fill="#2D8CFF"/><path fill="#fff" d="M6 10h12a3 3 0 0 1 3 3v1l5-3v10l-5-3v1a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z"/></svg>;
    case "teams":
      return <svg {...common}><rect x="14" y="4" width="16" height="20" rx="4" fill="#6264A7"/><circle cx="22" cy="7" r="4" fill="#8B8CC7"/><circle cx="9" cy="11" r="5" fill="#8B8CC7"/><path fill="#4B53BC" d="M1 25v-5a7 7 0 0 1 14 0v5z"/><path fill="#fff" d="M17 11h10v2h-4v10h-2V13h-4z"/></svg>;
    case "slack":
      return <svg {...common}><path fill="#36C5F0" d="M12 2h4v10h-4zM12 16h4v10h-4z"/><path fill="#2EB67D" d="M20 12h10v4H20zM2 12h10v4H2z"/><path fill="#E01E5A" d="M16 2h4v10h-4zM16 16h4v10h-4z"/><path fill="#ECB22E" d="M2 16h10v4H2zM20 12h10v4H20z"/><path fill="#ECB22E" d="M12 2h4v10h-4z"/><path fill="#36C5F0" d="M16 20h10v4H16z"/></svg>;
    case "notion":
      return <svg {...common}><rect x="2" y="2" width="28" height="28" rx="3" fill="#fff" stroke="#111" strokeWidth="1.7"/><path fill="#111" d="M9 8h3l8 11V8h3v16h-3l-8-11v11H9z"/></svg>;
    case "amazon":
      return <svg {...common}><path fill="currentColor" d="M8 10.2c0-2.7 2.1-4.3 5.3-4.3 2.5 0 4.1.8 4.8 2.3v-2h3v11.2c0 1 .1 1.8.5 2.6h-3.2l-.3-1.4c-.9 1.2-2.4 1.8-4.4 1.8-3.2 0-5.2-1.7-5.2-4.2 0-2.9 2.4-4.3 6.3-4.3h2.9v-.5c0-1.3-1-2.1-2.7-2.1-1.5 0-2.4.5-2.7 1.5zm9.7 6v-2.1h-2.7c-2 0-3 .6-3 1.8 0 1.1.8 1.7 2.2 1.7 1.9 0 3.5-.6 3.5-1.4Z"/><path fill="none" stroke="#FF9900" strokeWidth="2" strokeLinecap="round" d="M5 23c6 4 15 4 22 0"/><path fill="none" stroke="#FF9900" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="m23 21 4 2-3 3"/></svg>;
    case "steam":
      return <svg {...common}><circle cx="16" cy="16" r="15" fill="#171A21"/><circle cx="21.5" cy="10.5" r="4.1" fill="none" stroke="#fff" strokeWidth="2.4"/><circle cx="21.5" cy="10.5" r="1.6" fill="#fff"/><circle cx="10" cy="21" r="4.2" fill="none" stroke="#fff" strokeWidth="2.2"/><path stroke="#fff" strokeWidth="3" strokeLinecap="round" d="m13 18 5-5"/></svg>;
    case "whatsapp":
      return <svg {...common}><circle cx="16" cy="16" r="15" fill="#25D366"/><path fill="#fff" d="M16 6.2a9.4 9.4 0 0 0-8 14.3l-1.2 5.3 5.4-1.4A9.4 9.4 0 1 0 16 6.2Zm0 16.9c-1.4 0-2.7-.4-3.9-1.1l-.3-.2-3.2.8.9-3.1-.2-.3a7.7 7.7 0 1 1 6.7 3.9Zm4.2-5.7c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.5.1-.2.2-.6.8-.8.9-.1.2-.3.2-.5.1-1.4-.7-2.3-1.3-3.2-2.9-.2-.3.2-.4.6-1 .1-.2.1-.4 0-.6l-.8-1.9c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.8.8-1 1.8-.7 2.8.4 1.1 1.1 2.2 2.1 3.1 1.2 1.1 2.5 1.9 4 2.3.8.2 1.6.1 2.2-.3.5-.4.8-1 .9-1.6 0-.2-.1-.3-.3-.4Z"/></svg>;
    case "telegram":
      return <svg {...common}><circle cx="16" cy="16" r="15" fill="#229ED9"/><path fill="#fff" d="m6.2 15.4 18.1-7c.8-.3 1.5.2 1.2 1.4l-3.1 14.6c-.2 1-.8 1.2-1.6.7l-4.7-3.5-2.3 2.2c-.3.3-.6.6-1.1.6l.4-4.8 8.8-8c.4-.4-.1-.6-.6-.3l-10.9 6.8-4.7-1.5c-1-.3-1-1 .5-1.2Z"/></svg>;
    case "spotify":
      return <svg {...common}><circle cx="16" cy="16" r="15" fill="#1DB954"/><path fill="none" stroke="#111" strokeWidth="2.2" strokeLinecap="round" d="M7.5 12c5.9-1.7 11.8-.8 16.8 2M9 16c4.8-1.3 9.4-.5 13.4 1.7M10.5 20c3.6-.9 7-.3 10 1.3"/></svg>;
    case "youtube":
      return <svg {...common}><rect x="2" y="6" width="28" height="20" rx="6" fill="#FF0033"/><path fill="#fff" d="m13 11 8 5-8 5z"/></svg>;
    case "google-play":
      return <svg {...common}><path fill="#34A853" d="M5 3v26l13-13z"/><path fill="#4285F4" d="m18 16 8-5-4-3-9 8 9 8 4-3z"/><path fill="#FBBC04" d="m5 3 13 13 4-8z"/><path fill="#EA4335" d="m5 29 13-13 4 8z"/></svg>;
    case "app-store":
      return <svg {...common}><rect x="1" y="1" width="30" height="30" rx="7" fill="#087CFA"/><path fill="none" stroke="#fff" strokeWidth="2.7" strokeLinecap="round" d="m9 23 10-17m-5 0 10 17M7 18h18"/></svg>;
    case "chrome":
      return <svg {...common}><circle cx="16" cy="16" r="15" fill="#F1F3F4"/><path fill="#EA4335" d="M16 16 8.2 29.2A15 15 0 0 1 3 8.5h15.2z"/><path fill="#34A853" d="M16 16h15a15 15 0 0 1-22.8 13.2L16 16Z"/><path fill="#FBBC04" d="M18.2 8.5H3A15 15 0 0 1 29 7.2l-7.5 13A8 8 0 0 0 18.2 8.5Z"/><circle cx="16" cy="16" r="6.2" fill="#4285F4" stroke="#fff" strokeWidth="1.6"/></svg>;
    case "google-maps":
      return <svg {...common}><path fill="#34A853" d="M16 30S4 18.4 4 12.4a12 12 0 1 1 24 0C28 18.4 16 30 16 30Z"/><path fill="#4285F4" d="M16 3.5a8.9 8.9 0 0 1 8.9 8.9c0 4.8-8.9 14.7-8.9 14.7S7.1 17.2 7.1 12.4A8.9 8.9 0 0 1 16 3.5Z"/><path fill="#FBBC04" d="M7.3 12.4A8.7 8.7 0 0 1 16 3.7v8.7z"/><path fill="#EA4335" d="M16 3.7a8.7 8.7 0 0 1 8.7 8.7H16z"/><circle cx="16" cy="12.4" r="3.2" fill="#fff"/></svg>;
    case "apple-maps":
      return <svg {...common}><rect x="2" y="2" width="28" height="28" rx="7" fill="#EAF3F8"/><path d="M4 21 12 15l5 3 11-8" fill="none" stroke="#7CC5A5" strokeWidth="4"/><path d="M4 10 12 16l6-3 10 8" fill="none" stroke="#F3C85B" strokeWidth="3"/><path d="M8 27 15 19l5-5 5-9" fill="none" stroke="#fff" strokeWidth="3.5"/><path d="M8 27 15 19l5-5 5-9" fill="none" stroke="#3288D6" strokeWidth="2.1"/><circle cx="20" cy="14" r="3" fill="#fff" stroke="#3288D6" strokeWidth="1.5"/></svg>;
  }
}

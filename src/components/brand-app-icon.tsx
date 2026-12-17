import { useId, type SVGProps } from "react";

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
  const iconId = useId().replace(/:/g, "");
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
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="8" fill="#FFFC00" />
          <g
            fill="none"
            stroke="#F2D400"
            strokeWidth="1.15"
            strokeLinecap="round"
            opacity="0.9"
          >
            <path d="M7 3v3M5.5 4.5h3M5.9 3.4l2.2 2.2M8.1 3.4 5.9 5.6" />
            <path d="M25 4v3M23.5 5.5h3M23.9 4.4l2.2 2.2M26.1 4.4l-2.2 2.2" />
            <path d="M3.5 12v2M2.5 13h2M3.5 20v2M2.5 21h2" />
            <path d="M28 15v2M27 16h2M27.5 24v2M26.5 25h2" />
            <path d="M23 27v2M22 28h2M11 2v1.5M10.25 2.75h1.5" />
          </g>
          <path
            d="M16 5.1c-3.5 0-5.6 2.5-5.6 6.1v4.1c-.8.8-1.7 1.2-2.8 1.6-.7.2-.9.8-.5 1.4.4.6 1.4.8 2.3.9.3 1.2 1.1 2.1 2.4 2.7-.1.8-.8 1.3-2.1 1.7-.8.2-1.1.7-.8 1.2.4.7 1.7.6 2.8.3 1.5-.4 2.6.2 4.3.2s2.8-.6 4.3-.2c1.1.3 2.4.4 2.8-.3.3-.5 0-1-.8-1.2-1.3-.4-2-.9-2.1-1.7 1.3-.6 2.1-1.5 2.4-2.7.9-.1 1.9-.3 2.3-.9.4-.6.2-1.2-.5-1.4-1.1-.4-2-.8-2.8-1.6v-4.1c0-3.6-2.1-6.1-5.6-6.1Z"
            fill="#FFFFFF"
            stroke="#111111"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "instagram":
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={`${iconId}-instagram`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#6A00F5" />
              <stop offset="0.34" stopColor="#C900C8" />
              <stop offset="0.66" stopColor="#F00067" />
              <stop offset="1" stopColor="#FF4A24" />
            </linearGradient>
            <radialGradient
              id={`${iconId}-instagram-sunrise`}
              cx="28%"
              cy="96%"
              r="78%"
            >
              <stop offset="0" stopColor="#FFD500" stopOpacity="1" />
              <stop offset="0.42" stopColor="#FF8A00" stopOpacity="0.92" />
              <stop offset="1" stopColor="#FF8A00" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect
            x="1"
            y="1"
            width="30"
            height="30"
            rx="8"
            fill={`url(#${iconId}-instagram)`}
          />
          <rect
            x="1"
            y="1"
            width="30"
            height="30"
            rx="8"
            fill={`url(#${iconId}-instagram-sunrise)`}
          />
          <rect
            x="6.2"
            y="6.2"
            width="19.6"
            height="19.6"
            rx="6"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          <circle
            cx="16"
            cy="16"
            r="5.1"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          <circle cx="22.4" cy="9.6" r="1.55" fill="#FFFFFF" />
        </svg>
      );
    case "facebook":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#0866FF" />
          <path
            fill="#FFFFFF"
            d="M18.3 27V17.4h3.2l.5-3.8h-3.7v-2.4c0-1.1.3-1.9 1.9-1.9h2V5.9c-.4-.1-1.6-.2-3-.2-3 0-5.1 1.8-5.1 5.3v2.6h-3.4v3.8h3.4V27z"
          />
        </svg>
      );
    case "messenger":
      return (
        <svg {...common}>
          <path
            d="M16 2.5C8.5 2.5 2.5 8.2 2.5 15.4c0 4 1.9 7.5 5 9.9v4.2l4.6-2.5c1.2.3 2.5.5 3.9.5 7.5 0 13.5-5.7 13.5-12.1S23.5 2.5 16 2.5Z"
            fill="#0866FF"
          />
          <path
            d="m7.4 18.7 6.1-7.8c.5-.6 1.3-.6 1.8-.1l2.7 2.8 6.6-3.8-6.1 7.8c-.5.6-1.3.6-1.8.1L14 14.9z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case "tiktok":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#000000" />
          <path
            d="M18.4 4h4.1c.2 2.4 1.5 4.3 4.2 5.1v4.2c-1.8-.1-3.6-.7-5.1-1.8v8.2c0 5.2-3.5 8.3-8 8.3-4 0-7.2-2.8-7.2-6.8 0-4.5 3.5-7.4 8-7.4.5 0 1 .1 1.5.2v4.4a5.5 5.5 0 0 0-1.5-.2c-2 0-3.6 1.1-3.6 3 0 1.5 1.2 2.6 2.8 2.6 1.8 0 3-1.2 3-3.4V4Z"
            fill="#25F4EE"
            transform="translate(-1 0)"
          />
          <path
            d="M18.4 4h4.1c.2 2.4 1.5 4.3 4.2 5.1v4.2c-1.8-.1-3.6-.7-5.1-1.8v8.2c0 5.2-3.5 8.3-8 8.3-4 0-7.2-2.8-7.2-6.8 0-4.5 3.5-7.4 8-7.4.5 0 1 .1 1.5.2v4.4a5.5 5.5 0 0 0-1.5-.2c-2 0-3.6 1.1-3.6 3 0 1.5 1.2 2.6 2.8 2.6 1.8 0 3-1.2 3-3.4V4Z"
            fill="#FE2C55"
            transform="translate(1 0)"
          />
          <path
            d="M18.4 4h4.1c.2 2.4 1.5 4.3 4.2 5.1v4.2c-1.8-.1-3.6-.7-5.1-1.8v8.2c0 5.2-3.5 8.3-8 8.3-4 0-7.2-2.8-7.2-6.8 0-4.5 3.5-7.4 8-7.4.5 0 1 .1 1.5.2v4.4a5.5 5.5 0 0 0-1.5-.2c-2 0-3.6 1.1-3.6 3 0 1.5 1.2 2.6 2.8 2.6 1.8 0 3-1.2 3-3.4V4Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case "x":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#000000" />
          <path
            fill="#FFFFFF"
            d="M5 4h5.8l6.1 8.2L24 4h2.8l-8.6 10.1L27 28h-5.8l-6.8-9.1L6.7 28H4l9.2-10.9L5 4Zm4.5 2.2 12.8 19.6h1.6L11.1 6.2H9.5Z"
          />
        </svg>
      );
    case "linkedin":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="5" fill="#0A66C2" />
          <path
            fill="#fff"
            d="M7 12h4v13H7zM9 6.5a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6ZM14 12h3.8v1.8h.1c.5-1 1.8-2.2 3.8-2.2 4.1 0 4.9 2.7 4.9 6.2V25h-4v-6.4c0-1.5 0-3.4-2.1-3.4s-2.4 1.6-2.4 3.3V25H14z"
          />
        </svg>
      );
    case "discord":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="9" fill="#5865F2" />
          <path
            fill="#fff"
            d="M22.8 8.2a19 19 0 0 0-4.4-1.4l-.5 1a17 17 0 0 0-3.8 0l-.5-1a19 19 0 0 0-4.4 1.4C6.4 12.3 5.6 16.3 6 20.3a18 18 0 0 0 5.4 2.7l1.1-1.8-1.7-.8.4-.3c3.3 1.5 6.8 1.5 10.1 0l.4.3-1.7.8 1.1 1.8a18 18 0 0 0 5.4-2.7c.5-4.7-.8-8.6-3.7-12.1ZM12.7 17.8c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"
          />
        </svg>
      );
    case "reddit":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#FF4500" />
          <path
            d="M16 7.2c-6.1 0-10.4 3.9-10.4 9.3 0 5 4.6 8.7 10.4 8.7s10.4-3.7 10.4-8.7c0-5.4-4.3-9.3-10.4-9.3Z"
            fill="#FFFFFF"
          />
          <circle cx="7.2" cy="15.8" r="3.3" fill="#FFFFFF" />
          <circle cx="24.8" cy="15.8" r="3.3" fill="#FFFFFF" />
          <path
            d="M20.5 7.5c.1-2.2 1.4-3.7 3.8-4"
            fill="none"
            stroke="#111111"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <circle cx="25.1" cy="3.6" r="2" fill="#FFFFFF" />
          <circle cx="12.2" cy="15.4" r="1.7" fill="#FF4500" />
          <circle cx="19.8" cy="15.4" r="1.7" fill="#FF4500" />
          <ellipse cx="16" cy="20.2" rx="3.6" ry="2.3" fill="#111111" />
          <circle cx="12.3" cy="15.1" r="0.75" fill="#111111" />
          <circle cx="19.7" cy="15.1" r="0.75" fill="#111111" />
        </svg>
      );
    case "pinterest":
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="15" fill="#BD081C" />
          <path
            fill="#fff"
            d="M16.8 6.3c-5.6 0-8.5 4-8.5 7.4 0 2.1.8 4 2.6 4.7.3.1.6 0 .7-.4l.3-1.2c.1-.4.1-.5-.2-.8-.5-.6-.8-1.3-.8-2.4 0-3.1 2.3-5.8 6-5.8 3.3 0 5.1 2 5.1 4.7 0 3.5-1.5 6.5-3.8 6.5-1.3 0-2.2-1.1-1.9-2.4.4-1.6 1.1-3.3 1.1-4.5 0-1-.5-1.8-1.6-1.8-1.3 0-2.3 1.3-2.3 3.1 0 1.1.4 1.9.4 1.9l-1.6 6.7c-.5 2-.1 4.4 0 4.6.1.1.2.1.3 0 .1-.1 1.5-1.8 2-3.8l.8-3.1c.4.8 1.6 1.5 2.8 1.5 3.7 0 6.2-3.4 6.2-8 0-3.5-3-6.9-7.6-6.9Z"
          />
        </svg>
      );
    case "signal":
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={`${iconId}-signal`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#3E50F5" />
              <stop offset="1" stopColor="#2722E8" />
            </linearGradient>
          </defs>
          <rect
            x="1"
            y="1"
            width="30"
            height="30"
            rx="7"
            fill={`url(#${iconId}-signal)`}
          />
          <path
            d="M16 5.1c-6.2 0-10.6 4.4-10.6 10.1 0 5.7 4.4 10.1 10.6 10.1h.4l3.7 1.8v-3.2c3.2-1.8 5.1-4.8 5.1-8.7C25.2 9.5 21.2 5.1 16 5.1Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M16 2.7C8 2.7 2.7 8.1 2.7 15.5c0 7.1 5.3 12.7 13.3 12.7h.2l4.9 2.1v-4.2c3.7-2.3 5.9-6.1 5.9-10.6C27 8.1 22.3 2.7 16 2.7Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeDasharray="2.2 2.1"
            strokeLinecap="round"
          />
        </svg>
      );
    case "viber":
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={`${iconId}-viber`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#9B70FF" />
              <stop offset="1" stopColor="#6B3FE5" />
            </linearGradient>
          </defs>
          <rect
            x="1"
            y="1"
            width="30"
            height="30"
            rx="7"
            fill={`url(#${iconId}-viber)`}
          />
          <path
            d="M16 5.1c-6.5 0-10.5 3.9-10.5 9.5 0 4.1 2.1 7.2 5.8 8.7v4.1l4.2-3.2h.5c6.5 0 10.5-3.9 10.5-9.5S22.5 5.1 16 5.1Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M11.1 10.3c-.4-.5-.9-.5-1.3-.1-.7.7-.8 1.6-.5 2.5.7 2.4 3.2 4.9 5.7 5.9.9.4 1.8.4 2.5-.1.4-.3.8-.9.8-1.4l-2.1-1.2-.9.9c-1.1-.5-2-1.3-2.6-2.5l.9-.9z"
            fill="#FFFFFF"
          />
          <path
            d="M18.5 9.3c2 .6 3.3 2 3.8 4"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M19.2 7.2c3.1.9 5.2 3.1 5.9 6.2"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
      );
    case "netflix":
      return (
        <svg {...common}>
          <rect x="3" y="2" width="26" height="28" rx="3" fill="#0B0B0B" />
          <path d="M8 5h4l8 22h-4L8 5Z" fill="#B20710" />
          <path d="M20 5h4v22h-4z" fill="#E50914" />
          <path d="M8 27V5h4v22z" fill="#E50914" />
        </svg>
      );
    case "twitch":
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={`${iconId}-twitch`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#32C5FF" />
              <stop offset="0.48" stopColor="#9146FF" />
              <stop offset="1" stopColor="#FF35B5" />
            </linearGradient>
          </defs>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#050505" />
          <path
            d="M6 5h22v16l-5.2 5.2h-5.1L14 30v-3.8H9.2L6 22.8Z"
            fill={`url(#${iconId}-twitch)`}
          />
          <path d="M9 8h16v11l-4 4h-5l-2.7 2.7V23H9z" fill="#FFFFFF" />
          <rect x="13" y="11" width="2.4" height="7" fill="#9146FF" />
          <rect x="19" y="11" width="2.4" height="7" fill="#9146FF" />
        </svg>
      );
    case "soundcloud":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#FF5500" />
          <g fill="#121212">
            <rect x="3.2" y="17.5" width="1.9" height="5.5" rx="0.95" />
            <rect x="5.8" y="15" width="1.9" height="8" rx="0.95" />
            <rect x="8.4" y="12.5" width="1.9" height="10.5" rx="0.95" />
            <rect x="11" y="10" width="1.9" height="13" rx="0.95" />
            <rect x="13.6" y="8" width="1.9" height="15" rx="0.95" />
            <rect x="16.2" y="7" width="1.9" height="16" rx="0.95" />
            <rect x="18.8" y="6.5" width="1.9" height="16.5" rx="0.95" />
            <path d="M21 11.3a6.7 6.7 0 0 1 6.2 4.2 4.1 4.1 0 0 1-1.4 8h-6a4.2 4.2 0 0 1-1.3-8.2 6.6 6.6 0 0 1 2.5-4Z" />
          </g>
        </svg>
      );
    case "waze":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#33CCFF" />
          <path
            d="M16 4.2c-6.5 0-10.5 4.2-10.5 10.2 0 4.4 2.4 7.4 6.4 8.5l-.5 3.4 4.4-2.8c.6.1 1.2.1 1.8.1 6.5 0 10.5-4.2 10.5-9.7S22.5 4.2 16 4.2Z"
            fill="#FFFFFF"
            stroke="#111111"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="13.2" r="1.35" fill="#111111" />
          <circle cx="20" cy="13.2" r="1.35" fill="#111111" />
          <path
            d="M12.3 17c2.2 2.2 5.2 2.2 7.4 0"
            fill="none"
            stroke="#111111"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
          <circle cx="10.3" cy="25.1" r="2.7" fill="#111111" />
          <circle cx="21.7" cy="25.1" r="2.7" fill="#111111" />
        </svg>
      );
    case "uber":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#000000" />
          <text
            x="16"
            y="16.8"
            textAnchor="middle"
            dominantBaseline="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize="10.5"
            fontWeight="600"
            letterSpacing="-0.45"
            fill="#FFFFFF"
          >
            Uber
          </text>
        </svg>
      );
    case "zoom":
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={`${iconId}-zoom`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#2D8CFF" />
              <stop offset="1" stopColor="#0866D9" />
            </linearGradient>
          </defs>
          <rect
            x="1"
            y="1"
            width="30"
            height="30"
            rx="7"
            fill={`url(#${iconId}-zoom)`}
          />
          <text
            x="16"
            y="17"
            textAnchor="middle"
            dominantBaseline="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize="9.4"
            fontWeight="600"
            letterSpacing="-0.45"
            fill="#FFFFFF"
          >
            zoom
          </text>
        </svg>
      );
    case "teams":
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={`${iconId}-teams-front`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#8FC5FF" />
              <stop offset="1" stopColor="#6158E8" />
            </linearGradient>
            <linearGradient id={`${iconId}-teams-back`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#A7A7FF" />
              <stop offset="1" stopColor="#6846D8" />
            </linearGradient>
          </defs>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#FFFFFF" />
          <circle cx="12.3" cy="9" r="5.2" fill={`url(#${iconId}-teams-front)`} />
          <circle cx="22.2" cy="9.6" r="4.6" fill={`url(#${iconId}-teams-back)`} />
          <path
            d="M2.8 25.8v-5.1c0-3.2 2.6-5.8 5.8-5.8h7.3c3.2 0 5.8 2.6 5.8 5.8v5.1c0 2.1-1.7 3.8-3.8 3.8H6.6c-2.1 0-3.8-1.7-3.8-3.8Z"
            fill={`url(#${iconId}-teams-front)`}
          />
          <path
            d="M16.8 18.4c.9-2.1 2.7-3.5 5-3.5h1.1c3.4 0 6.1 2.7 6.1 6.1v4.5c0 2.2-1.8 4-4 4h-5.4c1-.9 1.6-2.2 1.6-3.7v-5.1c0-.8-.1-1.6-.4-2.3Z"
            fill={`url(#${iconId}-teams-back)`}
          />
        </svg>
      );
    case "slack":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#FFFFFF" />
          <rect x="11" y="2" width="5" height="14" rx="2.5" fill="#36C5F0" />
          <rect x="2" y="11" width="14" height="5" rx="2.5" fill="#36C5F0" />
          <rect x="17" y="2" width="5" height="14" rx="2.5" fill="#2EB67D" />
          <rect x="17" y="11" width="13" height="5" rx="2.5" fill="#2EB67D" />
          <rect x="11" y="17" width="5" height="13" rx="2.5" fill="#E01E5A" />
          <rect x="2" y="17" width="14" height="5" rx="2.5" fill="#E01E5A" />
          <rect x="17" y="17" width="5" height="13" rx="2.5" fill="#ECB22E" />
          <rect x="17" y="17" width="13" height="5" rx="2.5" fill="#ECB22E" />
        </svg>
      );
    case "notion":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="6" fill="#FFFFFF" />
          <path d="M5 7.2 21.2 4.5 28 9v16.2L10.2 28 5 22.5Z" fill="#111111" />
          <path d="M7.5 8.7 20.7 6.5l4.8 3.2v13.8l-14.7 2.2-3.3-3.4Z" fill="#FFFFFF" />
          <text
            x="16.2"
            y="21.8"
            textAnchor="middle"
            fontFamily="Georgia, Times New Roman, serif"
            fontSize="17"
            fontWeight="700"
            fill="#111111"
          >
            N
          </text>
        </svg>
      );
    case "amazon":
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={`${iconId}-amazon-box`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#E4C58D" />
              <stop offset="1" stopColor="#CDA66B" />
            </linearGradient>
          </defs>
          <rect
            x="1"
            y="1"
            width="30"
            height="30"
            rx="6"
            fill={`url(#${iconId}-amazon-box)`}
          />
          <path d="M10 1h12v5h-4v4h-4V6h-4z" fill="#12A8E0" />
          <path
            d="M6 16.5c6.2 5.1 14.8 6.1 21.1 1.2"
            fill="none"
            stroke="#111111"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="m23.7 16.8 4.1.6-2.4 3.4z" fill="#111111" />
        </svg>
      );
    case "steam":
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={`${iconId}-steam`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#0B1A3A" />
              <stop offset="0.58" stopColor="#123B68" />
              <stop offset="1" stopColor="#1D6C91" />
            </linearGradient>
          </defs>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#0B1A3A" />
          <circle cx="16" cy="16" r="14.2" fill={`url(#${iconId}-steam)`} />
          <circle
            cx="21.5"
            cy="10.5"
            r="4.1"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
          />
          <circle cx="21.5" cy="10.5" r="1.6" fill="#FFFFFF" />
          <circle
            cx="10"
            cy="21"
            r="4.2"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.2"
          />
          <path stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" d="m13 18 5-5" />
        </svg>
      );
    case "whatsapp":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#25D366" />
          <path
            d="M16 5.8a9.3 9.3 0 0 0-8 14.1L6.7 25l5.2-1.4A9.3 9.3 0 1 0 16 5.8Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M11.2 10.4c-.4-.6-1.1-.6-1.5-.2-.8.8-.9 1.8-.6 2.9.7 2.5 3.6 5.6 6.7 7 1.1.5 2.2.7 3.2.4.8-.2 1.4-.9 1.5-1.6.1-.4-.1-.7-.5-.9l-2.2-1.1c-.3-.2-.6-.1-.8.2l-.8 1c-1.4-.6-2.5-1.6-3.1-2.9l.9-.9c.2-.2.3-.5.1-.8z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case "telegram":
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="15" fill="#229ED9" />
          <path
            fill="#fff"
            d="m6.2 15.4 18.1-7c.8-.3 1.5.2 1.2 1.4l-3.1 14.6c-.2 1-.8 1.2-1.6.7l-4.7-3.5-2.3 2.2c-.3.3-.6.6-1.1.6l.4-4.8 8.8-8c.4-.4-.1-.6-.6-.3l-10.9 6.8-4.7-1.5c-1-.3-1-1 .5-1.2Z"
          />
        </svg>
      );
    case "spotify":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#111111" />
          <circle cx="16" cy="16" r="11.5" fill="#1ED760" />
          <path
            fill="none"
            stroke="#111111"
            strokeWidth="2.05"
            strokeLinecap="round"
            d="M8.5 12.4c5.2-1.6 10.6-.8 15 1.6M9.8 16.2c4.2-1.2 8.8-.5 12.4 1.4M11 19.8c3.1-.8 6.5-.3 9.3 1.1"
          />
        </svg>
      );
    case "youtube":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#FFFFFF" />
          <rect x="4.1" y="8" width="23.8" height="16" rx="5.2" fill="#FF0033" />
          <path d="m13.2 11.4 7.5 4.6-7.5 4.6z" fill="#FFFFFF" />
        </svg>
      );
    case "google-play":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#FFFFFF" />
          <path fill="#34A853" d="M5 5v22l11-11z" />
          <path fill="#4285F4" d="m16 16 10-6-4-3-10 9 10 9 4-3z" />
          <path fill="#FBBC04" d="m5 5 11 11 6-9z" />
          <path fill="#EA4335" d="m5 27 11-11 6 9z" />
        </svg>
      );
    case "app-store":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#087CFA" />
          <path
            fill="none"
            stroke="#fff"
            strokeWidth="2.7"
            strokeLinecap="round"
            d="m9 23 10-17m-5 0 10 17M7 18h18"
          />
        </svg>
      );
    case "chrome":
      return (
        <svg {...common}>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#FFFFFF" />
          <circle cx="16" cy="16" r="13.4" fill="#F1F3F4" />
          <path fill="#EA4335" d="M16 16 8.9 28.2A13.4 13.4 0 0 1 3 9.2h13.6z" />
          <path fill="#34A853" d="M16 16h13.4a13.4 13.4 0 0 1-20.5 12.2L16 16Z" />
          <path
            fill="#FBBC04"
            d="M17.9 9.2H3A13.4 13.4 0 0 1 27.6 8l-6.8 11.8a7.2 7.2 0 0 0-2.9-10.6Z"
          />
          <circle
            cx="16"
            cy="16"
            r="5.7"
            fill="#4285F4"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
        </svg>
      );
    case "google-maps":
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={`${iconId}-maps`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#EA4335" />
              <stop offset="0.28" stopColor="#4285F4" />
              <stop offset="0.58" stopColor="#34A853" />
              <stop offset="0.82" stopColor="#FBBC04" />
              <stop offset="1" stopColor="#EA4335" />
            </linearGradient>
          </defs>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#FFFFFF" />
          <path
            d="M16 2.8c-5.8 0-10.4 4.7-10.4 10.4 0 6.9 10.4 16 10.4 16s10.4-9.1 10.4-16C26.4 7.5 21.8 2.8 16 2.8Z"
            fill={`url(#${iconId}-maps)`}
          />
          <circle cx="16" cy="13.2" r="5.2" fill="#FFFFFF" />
        </svg>
      );
    case "apple-maps":
      return (
        <svg {...common}>
          <defs>
            <linearGradient
              id={`${iconId}-apple-maps-arrow`}
              x1="0"
              y1="0"
              x2="1"
              y2="1"
            >
              <stop offset="0" stopColor="#78C8FF" />
              <stop offset="0.55" stopColor="#2589E8" />
              <stop offset="1" stopColor="#0756B8" />
            </linearGradient>
          </defs>
          <rect x="1" y="1" width="30" height="30" rx="7" fill="#F7F8FA" />
          <path d="M2 7 10 3h8l-4 9H5z" fill="#E8F0E7" />
          <path d="M18 2h12v8l-8 4-7-2z" fill="#F2B9C4" />
          <path d="M2 18 10 13l7 3-3 14H2z" fill="#83C99D" />
          <path d="M17 16 30 11v19H15z" fill="#F5D66A" />
          <path
            d="M5 4 27 27M3 22 25 4"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            opacity="0.9"
          />
          <path
            d="m16 5 7.8 15.7-6.2-2.1-4.1 5.1L16 5Z"
            fill={`url(#${iconId}-apple-maps-arrow)`}
            stroke="#FFFFFF"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path d="m16 5 1.2 12.2 6.6 3.5z" fill="#B9E4FF" opacity="0.8" />
        </svg>
      );
  }
}

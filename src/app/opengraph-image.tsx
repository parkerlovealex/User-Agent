import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Smartlink — User-Agent checker and URL shortener";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "96px",
        background: "#f2f5f3",
        color: "#17251f",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "24px",
          fontSize: 36,
          fontWeight: 600,
          color: "#2f4f4f",
        }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: "#2f4f4f",
          }}
        />
        Smartlink
      </div>
      <div
        style={{
          marginTop: 48,
          fontSize: 60,
          fontWeight: 600,
          lineHeight: 1.2,
        }}
      >
        User-Agent and IP checker
      </div>
      <div
        style={{
          marginTop: 24,
          fontSize: 36,
          color: "#46554d",
        }}
      >
        Create short URLs without an account
      </div>
    </div>,
    size,
  );
}

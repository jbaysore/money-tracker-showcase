import { ImageResponse } from "next/og";

// Apple touch icon (Next metadata-file convention injects the <link> tag).
// Same design as /icon-512.png; served with a .png extension so it stays
// public via the proxy.ts dot-bypass.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#171b26",
          color: "#f1f4f8",
          fontSize: 98,
          fontWeight: 700,
        }}
      >
        $
      </div>
    ),
    size,
  );
}

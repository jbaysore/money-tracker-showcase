import { ImageResponse } from "next/og";

// PWA icon, generated at request time (no committed asset needed). The dotted
// path segment keeps this public via the proxy.ts dot-bypass. The "$" glyph is
// sized to stay within the maskable safe zone, so one design serves both
// "any" and "maskable" purposes.
export function GET() {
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
          fontSize: 280,
          fontWeight: 700,
        }}
      >
        $
      </div>
    ),
    { width: 512, height: 512 },
  );
}

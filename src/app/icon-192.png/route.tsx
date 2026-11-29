import { ImageResponse } from "next/og";

// 192px variant of /icon-512.png — see that route for design notes.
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
          fontSize: 105,
          fontWeight: 700,
        }}
      >
        $
      </div>
    ),
    { width: 192, height: 192 },
  );
}

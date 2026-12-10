import { ImageResponse } from "next/og";

// iOS reads the home-screen icon from a PNG, not an SVG. Next serves this at /apple-icon
// and adds the <link rel="apple-touch-icon"> tag to every page by itself.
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
          background: "#ffffff",
          color: "#000000",
          fontSize: 120,
          fontWeight: 800,
          fontFamily: "system-ui, sans-serif",
        }}
      >
        K
      </div>
    ),
    { ...size },
  );
}

import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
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
          borderRadius: "40px",
          background: "linear-gradient(135deg, #2B4EFF 0%, #1E38CC 100%)",
        }}
      >
        <svg
          width="118"
          height="118"
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path d="M32 14L8 26l24 12 24-12L32 14Z" fill="#FFFFFF" />
          <path
            d="M18 32v10c0 3.5 6.3 7.5 14 7.5s14-4 14-7.5V32L32 39 18 32Z"
            fill="#FFFFFF"
          />
          <path d="M51 28v13" stroke="#FBBF24" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="51" cy="44" r="3.5" fill="#FBBF24" />
        </svg>
      </div>
    ),
    {
      ...size,
    }
  );
}

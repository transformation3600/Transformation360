import { ImageResponse } from "next/og";

export const alt = "TRANSFORMATION 360 — Planifier, Optimiser, Réussir";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          overflow: "hidden",
          alignItems: "center",
          background: "#071a45",
          color: "#ffffff",
          padding: "72px",
          fontFamily: "Arial, sans-serif",
        }}
      >
        <div
          style={{
            position: "absolute",
            right: "-125px",
            top: "-225px",
            width: "650px",
            height: "650px",
            borderRadius: "50%",
            border: "2px solid rgba(255,255,255,0.12)",
          }}
        />
        <div
          style={{
            position: "absolute",
            right: "-35px",
            top: "-135px",
            width: "470px",
            height: "470px",
            borderRadius: "50%",
            border: "2px solid rgba(255,255,255,0.12)",
          }}
        />
        <div style={{ display: "flex", flexDirection: "column", position: "relative", maxWidth: "900px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "18px", marginBottom: "52px" }}>
            <svg width="62" height="62" viewBox="0 0 48 48">
              <path d="M31.5 8.2A17.5 17.5 0 1 0 41 28.6" fill="none" stroke="#ffffff" strokeWidth="4.6" strokeLinecap="round" />
              <path d="M40.4 7.6 46.8 19H34z" fill="#ff914d" />
              <rect x="14.2" y="25.5" width="4.6" height="8" rx="1.4" fill="#ffffff" />
              <rect x="21" y="21.5" width="4.6" height="12" rx="1.4" fill="#ffffff" />
              <rect x="27.8" y="16.5" width="4.6" height="17" rx="1.4" fill="#ff914d" />
            </svg>
            <span style={{ fontSize: "27px", fontWeight: 700, letterSpacing: "1.5px" }}>
              TRANSFORMATION <span style={{ color: "#ff914d" }}>360</span>
            </span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: "68px", fontWeight: 700, lineHeight: 1.12, letterSpacing: "-2px" }}>
            <span>Planifier.</span>
            <span>Optimiser.</span>
            <span style={{ color: "#ff914d" }}>Réussir.</span>
          </div>
          <div style={{ marginTop: "34px", color: "#dbe6f7", fontSize: "25px" }}>
            Tes objectifs, tes progrès, ton épargne — chaque jour.
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            right: "96px",
            bottom: "70px",
            width: "130px",
            height: "8px",
            borderRadius: "8px",
            background: "#ff914d",
          }}
        />
      </div>
    ),
    { ...size },
  );
}

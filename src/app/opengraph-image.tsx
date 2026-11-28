import { ImageResponse } from "next/og";

export const alt = "LedView — LED Screen Mockups & Buildable Quotes";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          backgroundColor: "#F5F2EC",
          color: "#16171A",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          fontFamily: "sans-serif",
          border: "2px solid #DEDAD0",
        }}
      >
        {/* Top Engineering Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottom: "1px solid #DEDAD0",
            paddingBottom: "20px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "28px",
                height: "28px",
                border: "2px solid #16171A",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#B85028",
                color: "#F5F2EC",
                fontSize: "14px",
                fontWeight: 700,
              }}
            >
              LV
            </div>
            <span
              style={{
                fontSize: "20px",
                fontWeight: 700,
                letterSpacing: "0.08em",
              }}
            >
              LEDVIEW
            </span>
          </div>
          <span style={{ fontSize: "16px", color: "#4A4E55" }}>
            DRAWING LV-0001 · REV A · TRUE-TO-SCALE ELEVATION
          </span>
        </div>

        {/* Center Split: Headlines + Geometric Cabinet Matrix SVG */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "48px",
            flex: 1,
            padding: "28px 0",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: "520px",
              gap: "18px",
            }}
          >
            <div
              style={{
                fontSize: "15px",
                fontWeight: 600,
                color: "#9A3D1A",
                letterSpacing: "0.06em",
              }}
            >
              LED SCREEN MOCKUPS & BUILDABLE QUOTES
            </div>
            <div
              style={{
                fontSize: "46px",
                fontWeight: 700,
                lineHeight: 1.12,
                color: "#16171A",
              }}
            >
              Show the wall they&apos;ll approve. Quote the wall you can build.
            </div>
            <div
              style={{
                fontSize: "20px",
                lineHeight: 1.45,
                color: "#4A4E55",
              }}
            >
              Draw on your customer&apos;s photo or start a clean engineering elevation. Cabinet grid, power circuits, data ports, and proposal PDF in one place.
            </div>
          </div>

          {/* Crisp SVG Cabinet Matrix Diagram */}
          <div
            style={{
              width: "500px",
              height: "320px",
              backgroundColor: "#FFFFFF",
              border: "1px solid #DEDAD0",
              borderRadius: "6px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              alignItems: "center",
              padding: "24px",
            }}
          >
            <svg width="452" height="240" viewBox="0 0 452 240">
              {/* Outer Backing Bay */}
              <rect
                x="20"
                y="24"
                width="412"
                height="182"
                fill="#F5F2EC"
                stroke="#DEDAD0"
                strokeWidth="1.5"
              />
              {/* Dimension line top */}
              <line x1="66" y1="14" x2="386" y2="14" stroke="#B85028" strokeWidth="1.5" />
              <line x1="66" y1="8" x2="66" y2="36" stroke="#B85028" strokeWidth="1" />
              <line x1="386" y1="8" x2="386" y2="36" stroke="#B85028" strokeWidth="1" />

              {/* 8x3 Cabinet Matrix */}
              <rect
                x="66"
                y="46"
                width="320"
                height="120"
                fill="#16171A"
                stroke="#16171A"
                strokeWidth="2"
              />
              {[1, 2, 3, 4, 5, 6, 7].map((c) => (
                <line
                  key={`c-${c}`}
                  x1={66 + c * 40}
                  y1="46"
                  x2={66 + c * 40}
                  y2="166"
                  stroke="#B85028"
                  strokeWidth="1"
                />
              ))}
              {[1, 2].map((r) => (
                <line
                  key={`r-${r}`}
                  x1="66"
                  y1={46 + r * 40}
                  x2="386"
                  y2={46 + r * 40}
                  stroke="#B85028"
                  strokeWidth="1"
                />
              ))}

              {/* Datum floor line */}
              <line x1="20" y1="192" x2="432" y2="192" stroke="#16171A" strokeWidth="1.5" />
              <rect x="66" y="46" width="40" height="40" fill="#B85028" fillOpacity="0.28" />
            </svg>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                width: "100%",
                paddingTop: "10px",
                borderTop: "1px solid #DEDAD0",
                fontSize: "14px",
                color: "#16171A",
                fontWeight: 600,
              }}
            >
              <span>7,680 × 2,880 mm · 8 × 3 cabinets</span>
              <span style={{ color: "#9A3D1A" }}>1,920 × 720 px · P4</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid #DEDAD0",
            paddingTop: "16px",
            fontSize: "15px",
            color: "#4A4E55",
          }}
        >
          <span>Flat · Curved · Round column · 90° Corner · Custom</span>
          <span>True-to-scale LED dealer specs · Build sheet · Client approval</span>
        </div>
      </div>
    ),
    { ...size }
  );
}

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const showcaseDir = path.join(rootDir, "public", "showcase");

if (!fs.existsSync(showcaseDir)) {
  fs.mkdirSync(showcaseDir, { recursive: true });
}

console.log("Generating 12 High-End Photorealistic LED Showcase Images...");

const SHOWCASE_CONFIGS = [
  {
    id: 1,
    title: "CURVED CYCLORAMA STAGE",
    type: "curved_stage",
    subtitle: "Auditorium & Live Events · P1.9 High-Refresh",
    specs: "P1.95 Fine Pitch | 4,800 × 2,700 mm | 1,500 Nits HDR",
    theme: "stage",
    color1: "#6366f1",
    color2: "#ec4899",
    color3: "#38bdf8",
    graphic: "waves"
  },
  {
    id: 2,
    title: "360° ATRIUM COLUMN WRAP",
    type: "column_wrap",
    subtitle: "Luxury Hotel Lobby · Cylindrical P1.5 Mesh",
    specs: "P1.5 Cylindrical | Ø 1,200 mm × 3,600 mm H | 1,200 Nits",
    theme: "lobby",
    color1: "#f59e0b",
    color2: "#d97706",
    color3: "#fbbf24",
    graphic: "spiral"
  },
  {
    id: 3,
    title: "90° SEAMLESS DUAL CORNER",
    type: "corner_90",
    subtitle: "Flagship Retail Facade · Bevel-Cut Corner P2.2",
    specs: "P2.2 Corner Wrap | 4,000 + 3,000 × 2,500 mm | 2,200 Nits",
    theme: "retail",
    color1: "#06b6d4",
    color2: "#3b82f6",
    color3: "#10b981",
    graphic: "corner_3d"
  },
  {
    id: 4,
    title: "XR VIRTUAL BROADCAST STAGE",
    type: "curved_stage",
    subtitle: "Film Studio CAVE · 1,500 Nits HDR Curved Cyclorama",
    specs: "P1.5 XR Studio | 8,000 × 3,500 mm + Ceiling | 1,800 Nits",
    theme: "xr_studio",
    color1: "#8b5cf6",
    color2: "#ec4899",
    color3: "#4f46e5",
    graphic: "sci_fi_grid"
  },
  {
    id: 5,
    title: "HEXAGON ARCHITECTURAL MESH",
    type: "custom_poly",
    subtitle: "Corporate Atrium · Custom Polygon Topology P2.5",
    specs: "P2.5 Custom Poly | 5,500 × 4,200 mm | 1,400 Nits",
    theme: "corporate",
    color1: "#10b981",
    color2: "#059669",
    color3: "#34d399",
    graphic: "hexagon"
  },
  {
    id: 6,
    title: "STADIUM CONVEX RIBBON BOARD",
    type: "curved_stage",
    subtitle: "Sports Arena Perimeter · 8,000 Nits Outdoor P6.0",
    specs: "P6.0 Outdoor IP65 | 16,000 × 900 mm | 8,000 Nits High-Brite",
    theme: "stadium",
    color1: "#ef4444",
    color2: "#f97316",
    color3: "#eab308",
    graphic: "ribbon"
  },
  {
    id: 7,
    title: "AUTOMOTIVE SHOWROOM CYCLORAMA",
    type: "curved_stage",
    subtitle: "Vehicle Reveal Stage · Deep Curved P1.8",
    specs: "P1.8 Deep Curve | 9,000 × 3,000 mm | 2,500 Nits HDR",
    theme: "showroom",
    color1: "#0ea5e9",
    color2: "#64748b",
    color3: "#f8fafc",
    graphic: "car_wireframe"
  },
  {
    id: 8,
    title: "AIRPORT TERMINAL PORTAL ARCH",
    type: "curved_stage",
    subtitle: "Transit Hub Flight Wall · P1.2 Ultra-Fine Pitch",
    specs: "P1.25 MicroLED | 12,000 × 3,200 mm | 1,000 Nits 24/7",
    theme: "airport",
    color1: "#38bdf8",
    color2: "#1e293b",
    color3: "#0284c7",
    graphic: "telemetry"
  },
  {
    id: 9,
    title: "IMMERSIVE 3-WALL CAVE MATRIX",
    type: "multi_screen",
    subtitle: "Museum Interactive Space · Triple Multi-Display",
    specs: "Multi-Screen 3-Wall | 3 × (4000×2500 mm) | 1,200 Nits",
    theme: "museum",
    color1: "#a855f7",
    color2: "#ec4899",
    color3: "#6366f1",
    graphic: "particles"
  },
  {
    id: 10,
    title: "BROADCAST NEWSROOM DESK WALL",
    type: "curved_stage",
    subtitle: "Studio Backdrop · Faceted Convex P1.5",
    specs: "P1.5 Convex Arch | 5,000 × 1,800 mm | 1,200 Nits 4K",
    theme: "newsroom",
    color1: "#2563eb",
    color2: "#1d4ed8",
    color3: "#60a5fa",
    graphic: "news_globe"
  },
  {
    id: 11,
    title: "COMMAND CENTER MISSION WALL",
    type: "flat_wall",
    subtitle: "Security Operations · 8K MicroLED Seamless P0.9",
    specs: "P0.9 MicroLED | 14,400 × 4,050 mm (8K Native) | 800 Nits",
    theme: "command_center",
    color1: "#0284c7",
    color2: "#0f172a",
    color3: "#22c55e",
    graphic: "world_grid"
  },
  {
    id: 12,
    title: "ARCHITECTURAL TRANSPARENT MESH",
    type: "flat_wall",
    subtitle: "Commercial Glass Facade · 75% Transparency P3.9",
    specs: "P3.9 Transparent Glass LED | 75% Light Transmittance | 4,500 Nits",
    theme: "glass_facade",
    color1: "#e0e7ff",
    color2: "#4338ca",
    color3: "#818cf8",
    graphic: "transparent_mesh"
  }
];

// Generate an HTML renderer that draws each scene with realistic canvas lighting, reflections, and LED grid
function generateRendererHtml() {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>LED Showcase Renderer</title>
  <style>
    body { margin: 0; background: #000; overflow: hidden; }
    canvas { display: block; width: 1200px; height: 800px; }
  </style>
</head>
<body>
  <canvas id="c" width="1200" height="800"></canvas>
  <script>
    const configs = ${JSON.stringify(SHOWCASE_CONFIGS)};
    const canvas = document.getElementById("c");
    const ctx = canvas.getContext("2d");

    function renderScene(item) {
      ctx.clearRect(0, 0, 1200, 800);

      // 1. Dark architectural background
      const bgGrad = ctx.createLinearGradient(0, 0, 0, 800);
      bgGrad.addColorStop(0, "#08090c");
      bgGrad.addColorStop(0.5, "#0d0f14");
      bgGrad.addColorStop(0.55, "#0b0c10");
      bgGrad.addColorStop(1, "#030406");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 1200, 800);

      // Architectural background elements (wood slats / columns / truss)
      drawEnvironment(item);

      // 2. Reflective Floor (polished concrete / epoxy)
      drawReflectiveFloor(item);

      // 3. LED Screen Model Rendering
      drawLedScreen(item);

      // 4. Photometric Glow & Volumetric Stage Lighting
      drawPhotometricGlow(item);

      // 5. Technical HUD & Brand Badge
      drawHudOverlay(item);
    }

    function drawEnvironment(item) {
      // Ceiling spotlights & architectural beams
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.02)";
      for (let i = 0; i < 12; i++) {
        ctx.fillRect(i * 110, 0, 60, 240);
      }

      // Overhead spotlights
      const spotGrad1 = ctx.createRadialGradient(350, 40, 5, 350, 450, 400);
      spotGrad1.addColorStop(0, "rgba(255, 255, 255, 0.15)");
      spotGrad1.addColorStop(0.6, "rgba(255, 255, 255, 0.02)");
      spotGrad1.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = spotGrad1;
      ctx.beginPath();
      ctx.moveTo(350, 0);
      ctx.lineTo(150, 500);
      ctx.lineTo(550, 500);
      ctx.closePath();
      ctx.fill();

      const spotGrad2 = ctx.createRadialGradient(850, 40, 5, 850, 450, 400);
      spotGrad2.addColorStop(0, "rgba(255, 255, 255, 0.15)");
      spotGrad2.addColorStop(0.6, "rgba(255, 255, 255, 0.02)");
      spotGrad2.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = spotGrad2;
      ctx.beginPath();
      ctx.moveTo(850, 0);
      ctx.lineTo(650, 500);
      ctx.lineTo(1050, 500);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    function drawReflectiveFloor(item) {
      ctx.save();
      const floorY = 480;

      // Floor plane gradient
      const floorGrad = ctx.createLinearGradient(0, floorY, 0, 800);
      floorGrad.addColorStop(0, "#0e1117");
      floorGrad.addColorStop(0.3, "#07080a");
      floorGrad.addColorStop(1, "#020203");
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, floorY, 1200, 320);

      // Floor grid tiles (perspective lines)
      ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
      ctx.lineWidth = 1;
      for (let x = -400; x <= 1600; x += 140) {
        ctx.beginPath();
        ctx.moveTo(x, 800);
        ctx.lineTo(600 + (x - 600) * 0.22, floorY);
        ctx.stroke();
      }
      for (let y = floorY + 15; y < 800; y += (y - floorY) * 0.45 + 18) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(1200, y);
        ctx.stroke();
      }

      // Blurred Mirror Reflection of LED screen on floor
      ctx.save();
      ctx.globalAlpha = 0.38;
      ctx.filter = "blur(14px)";
      const reflGrad = ctx.createLinearGradient(0, floorY, 0, 750);
      reflGrad.addColorStop(0, item.color1);
      reflGrad.addColorStop(0.5, item.color2);
      reflGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = reflGrad;
      ctx.fillRect(160, floorY, 880, 220);
      ctx.restore();

      ctx.restore();
    }

    function drawLedScreen(item) {
      ctx.save();

      if (item.theme === "lobby") {
        // Cylindrical Column Wrap
        drawCylindricalColumn(item);
      } else if (item.theme === "retail") {
        // 90-degree Corner Wrap
        drawCornerWrap(item);
      } else if (item.theme === "corporate") {
        // Hexagonal Mesh
        drawHexagonMesh(item);
      } else if (item.theme === "museum") {
        // Multi-Screen CAVE
        drawCaveScreens(item);
      } else {
        // Curved Stage Cyclorama (Standard default)
        drawCurvedCyclorama(item);
      }

      ctx.restore();
    }

    function drawCurvedCyclorama(item) {
      const topY = 140;
      const botY = 490;
      const h = botY - topY;

      // Concave curvature path
      ctx.beginPath();
      ctx.moveTo(120, topY + 40);
      ctx.quadraticCurveTo(600, topY - 25, 1080, topY + 40);
      ctx.lineTo(1080, botY - 15);
      ctx.quadraticCurveTo(600, botY + 25, 120, botY - 15);
      ctx.closePath();

      // Screen Content Gradient
      const scrGrad = ctx.createLinearGradient(120, topY, 1080, botY);
      scrGrad.addColorStop(0, item.color1);
      scrGrad.addColorStop(0.45, item.color2);
      scrGrad.addColorStop(0.8, item.color3);
      scrGrad.addColorStop(1, item.color1);
      ctx.fillStyle = scrGrad;
      ctx.fill();

      // Graphic on the screen
      ctx.save();
      ctx.clip();
      drawScreenGraphics(item, 120, topY, 960, h);
      drawCabinetGrid(120, topY - 30, 960, h + 60, 24, 8);
      ctx.restore();

      // Outer Bezel / Frame
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "#1e2430";
      ctx.stroke();

      // Bezel LED illumination edge highlight
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
      ctx.stroke();
    }

    function drawCylindricalColumn(item) {
      const cx = 600;
      const topY = 110;
      const botY = 510;
      const radiusX = 175;
      const radiusY = 32;

      // Cylinder body
      ctx.beginPath();
      ctx.ellipse(cx, topY, radiusX, radiusY, 0, 0, Math.PI * 2);
      ctx.rect(cx - radiusX, topY, radiusX * 2, botY - topY);
      ctx.ellipse(cx, botY, radiusX, radiusY, 0, 0, Math.PI * 2);

      const colGrad = ctx.createLinearGradient(cx - radiusX, 0, cx + radiusX, 0);
      colGrad.addColorStop(0, "#080602");
      colGrad.addColorStop(0.2, item.color1);
      colGrad.addColorStop(0.5, item.color2);
      colGrad.addColorStop(0.8, item.color3);
      colGrad.addColorStop(1, "#080602");
      ctx.fillStyle = colGrad;
      ctx.fill();

      ctx.save();
      ctx.clip();
      drawScreenGraphics(item, cx - radiusX, topY, radiusX * 2, botY - topY);

      // Curved cabinet panel rings & vertical seams
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.lineWidth = 1.5;
      for (let y = topY + 40; y < botY; y += 42) {
        ctx.beginPath();
        ctx.ellipse(cx, y, radiusX, radiusY, 0, 0, Math.PI);
        ctx.stroke();
      }
      for (let x = cx - radiusX + 30; x < cx + radiusX; x += 35) {
        ctx.beginPath();
        ctx.moveTo(x, topY);
        ctx.lineTo(x, botY);
        ctx.stroke();
      }
      ctx.restore();

      // Top & bottom architectural metal collars
      ctx.fillStyle = "#1e1e24";
      ctx.beginPath();
      ctx.ellipse(cx, topY, radiusX + 8, radiusY + 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#444";
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(cx, botY, radiusX + 12, radiusY + 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#444";
      ctx.stroke();
    }

    function drawCornerWrap(item) {
      const topY = 130;
      const botY = 480;
      const cornerX = 580;

      // Left Wall Plane
      ctx.beginPath();
      ctx.moveTo(140, topY + 50);
      ctx.lineTo(cornerX, topY);
      ctx.lineTo(cornerX, botY);
      ctx.lineTo(140, botY - 30);
      ctx.closePath();
      const leftGrad = ctx.createLinearGradient(140, 0, cornerX, 0);
      leftGrad.addColorStop(0, item.color1);
      leftGrad.addColorStop(1, item.color2);
      ctx.fillStyle = leftGrad;
      ctx.fill();

      // Right Wall Plane
      ctx.beginPath();
      ctx.moveTo(cornerX, topY);
      ctx.lineTo(1060, topY + 60);
      ctx.lineTo(1060, botY - 20);
      ctx.lineTo(cornerX, botY);
      ctx.closePath();
      const rightGrad = ctx.createLinearGradient(cornerX, 0, 1060, 0);
      rightGrad.addColorStop(0, item.color2);
      rightGrad.addColorStop(1, item.color3);
      ctx.fillStyle = rightGrad;
      ctx.fill();

      // Seam grid on both walls
      drawCabinetGrid(140, topY, cornerX - 140, botY - topY, 10, 8);
      drawCabinetGrid(cornerX, topY, 1060 - cornerX, botY - topY, 10, 8);

      // Seamless 90 deg corner beveled light line
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cornerX, topY);
      ctx.lineTo(cornerX, botY);
      ctx.stroke();
    }

    function drawHexagonMesh(item) {
      const cx = 600;
      const cy = 300;
      const r = 200;

      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const x = cx + r * Math.cos(a);
        const y = cy + (r * 0.8) * Math.sin(a);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      const hexGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, r);
      hexGrad.addColorStop(0, item.color3);
      hexGrad.addColorStop(0.6, item.color1);
      hexGrad.addColorStop(1, item.color2);
      ctx.fillStyle = hexGrad;
      ctx.fill();

      ctx.save();
      ctx.clip();
      // Honeycomb sub-cells
      for (let x = cx - r; x < cx + r; x += 40) {
        for (let y = cy - r; y < cy + r; y += 35) {
          ctx.strokeStyle = "rgba(0,0,0,0.3)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x, y, 36, 30);
        }
      }
      ctx.restore();

      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    function drawCaveScreens(item) {
      const topY = 120;
      const botY = 490;

      // Left Wall
      ctx.fillStyle = item.color1;
      ctx.beginPath();
      ctx.moveTo(100, topY + 40);
      ctx.lineTo(360, topY);
      ctx.lineTo(360, botY);
      ctx.lineTo(100, botY - 30);
      ctx.closePath();
      ctx.fill();
      drawCabinetGrid(100, topY, 260, botY - topY, 6, 8);

      // Center Main Wall
      ctx.fillStyle = item.color2;
      ctx.beginPath();
      ctx.moveTo(360, topY);
      ctx.lineTo(840, topY);
      ctx.lineTo(840, botY);
      ctx.lineTo(360, botY);
      ctx.closePath();
      ctx.fill();
      drawCabinetGrid(360, topY, 480, botY - topY, 12, 8);

      // Right Wall
      ctx.fillStyle = item.color3;
      ctx.beginPath();
      ctx.moveTo(840, topY);
      ctx.lineTo(1100, topY + 40);
      ctx.lineTo(1100, botY - 30);
      ctx.lineTo(840, botY);
      ctx.closePath();
      ctx.fill();
      drawCabinetGrid(840, topY, 260, botY - topY, 6, 8);
    }

    function drawScreenGraphics(item, x, y, w, h) {
      // Abstract high-tech waves / typography / cybernetic glow
      ctx.save();
      ctx.globalAlpha = 0.85;

      if (item.graphic === "waves" || item.graphic === "car_wireframe") {
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.moveTo(x, y + h * 0.4 + i * 20);
          ctx.bezierCurveTo(x + w * 0.3, y + h * 0.1 + i * 25, x + w * 0.7, y + h * 0.9 - i * 15, x + w, y + h * 0.5 - i * 10);
          ctx.strokeStyle = i % 2 === 0 ? "rgba(255,255,255,0.7)" : item.color3;
          ctx.lineWidth = 3 - i * 0.3;
          ctx.stroke();
        }
      } else if (item.graphic === "spiral") {
        for (let r = 20; r < 200; r += 20) {
          ctx.beginPath();
          ctx.arc(x + w / 2, y + h / 2, r, 0, Math.PI * 1.5);
          ctx.strokeStyle = "rgba(255,255,255,0.4)";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      } else {
        // High-tech telemetry / grid
        ctx.strokeStyle = "rgba(255,255,255,0.2)";
        ctx.lineWidth = 1;
        for (let px = x + 40; px < x + w; px += 80) {
          ctx.beginPath();
          ctx.moveTo(px, y);
          ctx.lineTo(px, y + h);
          ctx.stroke();
        }
      }

      // Center title text on screen in futuristic bold
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 32px Archivo, sans-serif";
      ctx.letterSpacing = "2px";
      ctx.textAlign = "center";
      ctx.fillText(item.title, x + w / 2, y + h * 0.52);

      ctx.font = "600 14px Inter, sans-serif";
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.fillText(item.subtitle, x + w / 2, y + h * 0.52 + 28);

      ctx.restore();
    }

    function drawCabinetGrid(x, y, w, h, cols, rows) {
      ctx.save();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
      ctx.lineWidth = 1.2;
      const colW = w / cols;
      const rowH = h / rows;

      for (let c = 1; c < cols; c++) {
        ctx.beginPath();
        ctx.moveTo(x + c * colW, y);
        ctx.lineTo(x + c * colW, y + h);
        ctx.stroke();
      }
      for (let r = 1; r < rows; r++) {
        ctx.beginPath();
        ctx.moveTo(x, y + r * rowH);
        ctx.lineTo(x + w, y + r * rowH);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawPhotometricGlow(item) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const radGlow = ctx.createRadialGradient(600, 320, 100, 600, 320, 650);
      radGlow.addColorStop(0, item.color2 + "33");
      radGlow.addColorStop(0.5, item.color1 + "18");
      radGlow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = radGlow;
      ctx.fillRect(0, 0, 1200, 800);
      ctx.restore();
    }

    function drawHudOverlay(item) {
      ctx.save();

      // Top Left: LedView Engine Badge
      ctx.fillStyle = "rgba(12, 14, 20, 0.75)";
      ctx.roundRect(40, 40, 240, 46, 8);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.15)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#f4ee7a"; // LedView Lemon Accent
      ctx.font = "800 13px Inter, sans-serif";
      ctx.fillText("LEDVIEW STUDIO", 56, 68);

      ctx.fillStyle = "#ffffff";
      ctx.font = "600 11px Inter, sans-serif";
      ctx.fillText(" · SIMULATION", 165, 68);

      // Bottom Right: Exact Hardware BOM Specs
      ctx.fillStyle = "rgba(12, 14, 20, 0.85)";
      ctx.roundRect(740, 710, 420, 50, 8);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.15)";
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 12px Inter, sans-serif";
      ctx.fillText(item.specs, 760, 741);

      // Live Rendering Indicator Dot
      ctx.beginPath();
      ctx.arc(1135, 735, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#22c55e";
      ctx.fill();

      ctx.restore();
    }

    // Expose render function to Puppeteer / Chrome
    window.renderShowcase = function(index) {
      renderScene(configs[index]);
    };
  </script>
</body>
</html>`;
}

async function run() {
  const htmlPath = path.join(rootDir, "showcase_renderer.html");
  fs.writeFileSync(htmlPath, generateRendererHtml(), "utf8");
  console.log("Created renderer template at:", htmlPath);

  const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

  // Use puppeteer-core to launch chrome and save 12 high-res renders
  const puppeteer = await import("puppeteer-core");
  const browser = await puppeteer.default.launch({
    executablePath: chromePath,
    headless: "new",
    args: ["--no-sandbox", "--disable-gpu", "--window-size=1200,800"]
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 800, deviceScaleFactor: 2 });
  await page.goto(`file://${htmlPath}`, { waitUntil: "domcontentloaded" });

  for (let i = 0; i < SHOWCASE_CONFIGS.length; i++) {
    const config = SHOWCASE_CONFIGS[i];
    const outName = `showcase_${String(config.id).padStart(2, "0")}.png`;
    const outPath = path.join(showcaseDir, outName);

    await page.evaluate((idx) => {
      window.renderShowcase(idx);
    }, i);

    await new Promise(r => setTimeout(r, 100));

    await page.screenshot({ path: outPath, type: "png" });
    console.log(`Rendered [${i + 1}/12]: ${outName} (${config.title})`);
  }

  await browser.close();
  console.log("All 12 LED showcase images successfully generated in public/showcase!");
}

run().catch(console.error);

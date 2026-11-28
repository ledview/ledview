import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

export async function GET(req: NextRequest) {
  const name = req.nextUrl.searchParams.get("name") || "";
  const safeName = path.basename(name);
  if (!safeName || !/\.(jpe?g|png|webp)$/i.test(safeName)) {
    return NextResponse.json({ error: "Invalid photo name" }, { status: 400 });
  }
  const filePath = path.join(process.cwd(), "fixtures", "photos", safeName);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const buf = fs.readFileSync(filePath);
  const ext = path.extname(safeName).toLowerCase();
  const contentType =
    ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
    },
  });
}

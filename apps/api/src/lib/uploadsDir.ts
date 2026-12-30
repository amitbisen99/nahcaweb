import fs from "fs";
import path from "path";

// Where uploaded files are stored and served from. By default that is
// apps/api/uploads. Hosts that deploy each release into a fresh folder
// (Hostinger) must set UPLOADS_DIR to an absolute path outside the app,
// otherwise a redeploy leaves every uploaded file behind.
const configured = process.env.UPLOADS_DIR?.trim();

export const customUploadsDir = Boolean(configured);

export const uploadsDir = configured
  ? path.resolve(configured)
  : path.join(__dirname, "..", "..", "uploads");

fs.mkdirSync(uploadsDir, { recursive: true });

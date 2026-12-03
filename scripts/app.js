// Lets a host that only knows how to run `npm install / build / start` at the
// repository root deploy either app. Which one is chosen by the APP_TARGET
// environment variable on that deployment: "api" (apps/api) or "web" (apps/web).
//
//   npm install  -> installs the chosen app's packages (including build tools)
//   npm run build -> builds the chosen app
//   npm start     -> starts the chosen app (the API applies pending database
//                    migrations first)
const { spawnSync, spawn } = require("child_process");
const path = require("path");
const fs = require("fs");

const step = process.argv[2];
// The app can be named on the command line ("node scripts/app.js build api") or,
// failing that, by the APP_TARGET environment variable. A host that only passes
// secrets to the running app (not to the build) can use the command-line form
// through the build:api / build:web / start:api / start:web npm scripts.
const target = (process.argv[3] || process.env.APP_TARGET || "").trim().toLowerCase();

if (!["api", "web"].includes(target)) {
  // A plain `npm install` at the root with no target (a developer's machine)
  // should not fail; the other steps need to know what to run.
  if (step === "install") {
    console.log('APP_TARGET is not set ("api" or "web"); skipping app install.');
    process.exit(0);
  }
  console.error('Could not tell which app to run. Set APP_TARGET to "api" or "web", or use the build:api / build:web scripts.');
  // Names only, never values: what does this step actually see?
  const raw = process.env.APP_TARGET;
  console.error(`APP_TARGET: ${raw === undefined ? "not present" : `present, ${raw.length} characters`}`);
  for (const name of ["DATABASE_URL", "JWT_SECRET", "WEB_ORIGIN", "NEXT_PUBLIC_API_URL", "AUTH_SECRET", "NODE_ENV"]) {
    console.error(`  ${name}: ${process.env[name] === undefined ? "not present" : "present"}`);
  }
  console.error("  other variables containing APP or TARGET:", Object.keys(process.env).filter((k) => /APP|TARGET/i.test(k)).join(", ") || "none");
  process.exit(1);
}

const cwd = path.join(__dirname, "..", "apps", target);

function run(command) {
  console.log(`[${target}] ${command}`);
  const result = spawnSync(command, { cwd, stdio: "inherit", shell: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (step === "install") {
  // --include=dev: TypeScript, Prisma and Tailwind are build-time packages and
  // would be skipped when the host sets NODE_ENV=production.
  run("npm install --include=dev");
} else if (step === "build") {
  // The install step may not have known the target (see above); make sure the
  // app's packages are there before building.
  if (!fs.existsSync(path.join(cwd, "node_modules"))) run("npm install --include=dev");
  if (target === "api") run("npx prisma generate && npm run build");
  else run("npm run build");
} else if (step === "start") {
  if (target === "api") run("npx prisma migrate deploy");
  console.log(`[${target}] starting`);
  const child = spawn(target === "api" ? "node dist/index.js" : "npx next start", {
    cwd,
    stdio: "inherit",
    shell: true,
  });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
  child.on("exit", (code) => process.exit(code ?? 0));
} else {
  console.error(`Unknown step "${step}" (use install, build or start).`);
  process.exit(1);
}

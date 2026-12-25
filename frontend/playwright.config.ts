import { defineConfig } from "@playwright/test";
export default defineConfig({
  expect: { timeout: 12000 },
  webServer: {
    command:
      process.platform === "win32"
        ? "..\\.venv\\Scripts\\python.exe -m uvicorn backend.app.main:app --app-dir .. --port 8000"
        : "../.venv/bin/python -m uvicorn backend.app.main:app --app-dir .. --port 8000",
    url: "http://127.0.0.1:8000/api/meta",
    reuseExistingServer: true,
  },
});

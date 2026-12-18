import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import express from "express";
import { config } from "dotenv";
import { resolve } from "node:path";
import { execFile } from "node:child_process";
import { AppModule } from "./app";

async function bootstrap() {
  config({ path: resolve(__dirname, "../../../.env"), quiet: true });
  const app = await NestFactory.create(AppModule);
  if (process.env.NODE_ENV !== "production") {
    const update = () =>
      execFile(
        process.platform === "win32" ? "python" : "python3",
        [resolve(__dirname, "../../collector/collect.py")],
        { timeout: 30000, windowsHide: true },
        (error, output, stderr) => {
          if (error) console.warn(stderr || error.message);
          else console.log(output.trim());
        },
      );
    update();
    setInterval(update, 15 * 60_000).unref();
  }
  if (process.env.NODE_ENV === "production")
    app.use(express.static(resolve(__dirname, "../../web/dist")));
  await app.listen(
    Number(process.env.PORT || 3000),
    process.env.HOST || "127.0.0.1",
  );
}
void bootstrap();

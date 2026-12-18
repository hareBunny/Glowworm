import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Module,
  Post,
  Query,
  ServiceUnavailableException,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { FileInterceptor } from "@nestjs/platform-express";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import type { Platform, Boards, Message } from "@glow/shared";
import { convert } from "./convert";
import {officeFile} from "./office"

const sources = {
  toutiao: "今日头条",
  jin10: "金十数据",
  weibo: "微博",
  zhihu: "知乎",
};
const ids = Object.keys(sources) as Platform[];
const board = z.object({
  provider: z.enum(["NewsNow", "toutiao", "jin10", "custom"]),
  updatedAt: z.iso.datetime({ offset: true }),
  items: z
    .array(
      z.object({
        title: z.string().max(300),
        heat: z.string().max(60).optional(),
        url: z.url({ protocol: /^https$/ }).optional(),
      }),
    )
    .min(1)
    .max(10),
});
const beijing = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" });
const dataRoot = () =>
  process.env.GLOW_DATA_DIR || resolve(__dirname, "../../../data");
async function historyDates(today: string) {
  const entries = await readdir(resolve(dataRoot(), "history"), {
    withFileTypes: true,
  }).catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  return entries
    .filter(
      (e) =>
        e.isDirectory() &&
        e.name < today &&
        z.iso.date().safeParse(e.name).success,
    )
    .map((e) => e.name)
    .sort()
    .reverse();
}
async function boards(date?: string): Promise<Boards> {
  const root = date ? resolve(dataRoot(), "history", date) : dataRoot();
  const entries = await Promise.all(
    ids.map(async (id) => {
      try {
        const raw = await readFile(resolve(root, id + ".json"), "utf8");
        const snapshot = board.parse(JSON.parse(raw));
        if (date && beijing.format(new Date(snapshot.updatedAt)) !== date)
          throw Error("Mismatched archive date");
        return [id, snapshot];
      } catch {
        return [id, { items: [], provider: null, updatedAt: null }];
      }
    }),
  );
  return Object.fromEntries(entries);
}
const request = z.object({
  mode: z.enum(["ai", "local"]),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(4000),
      }),
    )
    .min(1)
    .max(12),
});
const aiAvailable = () =>
  !!(process.env.CHAT_URL && process.env.CHAT_MODEL && process.env.CHAT_KEY);

async function localReply(query: string) {
  if (!/热评|热搜|热榜|热点/.test(query) && /word|文档/i.test(query))
    return "在工具栏打开「Word 转换」，选择 .docx 可转为 PDF、纯文本或 Markdown，选择文字版 PDF 可转为可编辑的 Word 文档。";
  const feed = await boards();
  const selected = ids.filter(
    (id) =>
      query.includes(sources[id].slice(0, 2)) ||
      (query.includes("头条") && id === "toutiao"),
  );
  if (selected.length || /热评|热点|热榜|热搜/.test(query)) {
    for (const id of selected) {
      const match = feed[id].items.findIndex((row) =>
        query.includes(row.title),
      );
      if (match >= 0) {
        const row = feed[id].items[match];
        return (
          sources[id] +
          "第 " +
          (match + 1) +
          " 名 · " +
          row.title +
          (row.heat ? "\n" + row.heat : "")
        );
      }
    }
    return (selected.length ? selected : ids)
      .map((id) => {
        const b = feed[id];
        return (
          sources[id] +
          (b.items.length ? "" : " 暂无数据") +
          "\n" +
          b.items
            .slice(0, selected.length === 1 ? 3 : 1)
            .map(
              (v, i) => i + 1 + ". " + v.title + (v.heat ? " · " + v.heat : ""),
            )
            .join("\n\n")
        );
      })
      .join("\n\n");
  }
  return "你好，我是小萤。当前是本地模式，试试问我「微博热搜」或「怎么转换 Word」。";
}

async function aiReply(messages: Message[]) {
  if (!aiAvailable()) throw new ServiceUnavailableException("尚未配置模型");
  try {
    const response = await fetch(process.env.CHAT_URL!, {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + process.env.CHAT_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.CHAT_MODEL,
        messages,
        max_tokens: 1024,
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw Error();
    return z
      .string()
      .trim()
      .min(1)
      .max(4000)
      .parse((await response.json()).choices[0].message.content);
  } catch {
    throw new ServiceUnavailableException("模型暂时不可用，请稍后重试");
  }
}

@Controller("api")
class ApiController {
  @Get("home")
  async home(@Query("date") date?: string) {
    const today = beijing.format(new Date());
    if (
      date !== undefined &&
      (!z.iso.date().safeParse(date).success || date > today)
    )
      throw new BadRequestException("请选择有效日期，不能晚于今天");
    const [feed, dates] = await Promise.all([
      boards(date === today ? undefined : date),
      historyDates(today),
    ]);
    return { boards: feed, aiAvailable: aiAvailable(), today, dates };
  }

  @Post("chat")
  async chat(@Body() body: unknown) {
    const result = request.safeParse(body);
    if (!result.success) throw new BadRequestException("消息无效");
    const { mode, messages } = result.data;
    const last = messages.at(-1)!;
    if (last.role !== "user") throw new BadRequestException("缺少用户消息");
    return {
      content:
        mode === "ai"
          ? await aiReply(messages)
          : await localReply(last.content),
    };
  }

  @Post("tools/word")
  @Header("Cache-Control","no-store")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1 },
    }),
  )
  async word(
    @UploadedFile() file: Express.Multer.File,
    @Body("format") format: string,
  ) {
    if(format==="pdf"||format==="docx")return officeFile(file,format)
    if (
      !file?.originalname.toLowerCase().endsWith(".docx") ||
      !["txt", "md"].includes(format)
    )
      throw new BadRequestException("需要 .docx 文档和 md 或 txt 格式");
    return {
      text: await convert(file.buffer, format === "txt" ? "txt" : "md"),
    };
  }
}
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 50 }])],
  controllers: [ApiController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}

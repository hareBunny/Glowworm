import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Module,
  Post,
  ServiceUnavailableException,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { FileInterceptor } from "@nestjs/platform-express";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import type { Platform, Boards, Message } from "@glow/shared";
import { example } from "./sample";
import { convert } from "./convert";

const sources = {
  toutiao: "今日头条",
  jin10: "金十数据",
  weibo: "微博",
  zhihu: "知乎",
};
const ids = Object.keys(sources) as Platform[];
const board = z.object({
  sample: z.literal(false),
  updatedAt: z.iso.datetime({ offset: true }),
  items: z
    .array(
      z.object({
        title: z.string().max(300),
        comment: z.string().max(2000),
        likes: z.number().int().nonnegative(),
        url: z.url({ protocol: /^https$/ }).optional(),
      }),
    )
    .min(1)
    .max(10),
});
async function boards(): Promise<Boards> {
  const entries = await Promise.all(
    ids.map(async (id) => {
      try {
        const raw = await readFile(
          resolve(__dirname, "../../../data", id + ".json"),
          "utf8",
        );
        return [id, board.parse(JSON.parse(raw))];
      } catch {
        return [id, example(id)];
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
  if (!query.includes("热评") && /word|文档/i.test(query))
    return "在工具栏打开「Word 转换」，选择 .docx 后可以下载纯文本或 Markdown。标题样式会转换成对应级别的 Markdown 标题。";
  const feed = await boards();
  const selected = ids.filter(
    (id) =>
      query.includes(sources[id].slice(0, 2)) ||
      (query.includes("头条") && id === "toutiao"),
  );
  if (selected.length || /热评|热点|热榜/.test(query)) {
    for (const id of selected) {
      const match = feed[id].items.findIndex((row) =>
        query.includes(row.title),
      );
      if (match >= 0) {
        const row = feed[id].items[match];
        return (
          sources[id] +
          (feed[id].sample ? "（示例）" : "") +
          "第 " +
          (match + 1) +
          " 名，收到 " +
          row.likes +
          " 个赞。\n“" +
          row.comment +
          "”\n\n本地模式仅提供榜单查询。"
        );
      }
    }
    return (selected.length ? selected : ids)
      .map((id) => {
        const b = feed[id];
        return (
          sources[id] +
          (b.sample ? "（示例）" : "") +
          "\n" +
          b.items
            .slice(0, selected.length === 1 ? 3 : 1)
            .map((v) => v.title + "\n“" + v.comment + "”")
            .join("\n\n")
        );
      })
      .join("\n\n");
  }
  return "你好，我是小萤。当前是本地模式，可以查询本站的热评和 Word 工具。试试问我「微博热评」或「怎么转换 Word」。";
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
  async home() {
    return { boards: await boards(), aiAvailable: aiAvailable() };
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
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1 },
    }),
  )
  async word(
    @UploadedFile() file: Express.Multer.File,
    @Body("format") format: string,
  ) {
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

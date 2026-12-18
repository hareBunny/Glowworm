export type Platform = "toutiao" | "jin10" | "weibo" | "zhihu";
export interface Topic {
  title: string;
  heat?: string;
  url?: string;
}
export interface Board {
  items: Topic[];
  updatedAt: string | null;
  provider: "NewsNow" | "toutiao" | "jin10" | "custom" | null;
}
export type Boards = Record<Platform, Board>;
export type Message = { role: "user" | "assistant"; content: string };
export type ChatMode = "local" | "ai";
export type Conversion = "md" | "txt" | "pdf" | "docx";

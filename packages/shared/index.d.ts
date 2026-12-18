export type Platform = "toutiao" | "jin10" | "weibo" | "zhihu";
export interface CommentItem {
  title: string;
  comment: string;
  likes: number;
  url?: string;
}
export interface Board {
  items: CommentItem[];
  updatedAt: string | null;
  sample: boolean;
}
export type Boards = Record<Platform, Board>;
export type Message = { role: "user" | "assistant"; content: string };
export type ChatMode = "local" | "ai";
export type Conversion = "md" | "txt";

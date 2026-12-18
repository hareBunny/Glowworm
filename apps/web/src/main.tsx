import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { motion, MotionConfig } from "motion/react";
import {
  ArrowUp,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  Flame,
  History,
  Moon,
  Sun,
  MessageSquarePlus,
  Paperclip,
  RefreshCw,
  Sparkles,
  Trash2,
  ThumbsUp,
  ChevronRight,
  MessageCircle,
} from "lucide-react";
import type {
  Boards,
  CommentItem,
  Platform,
  Message,
  ChatMode,
} from "@glow/shared";
import { Scene } from "./Scene";
import { tools, request, Utility, Modal } from "./Tools";
import "./style.css";

const sources = {
  toutiao: "今日头条",
  jin10: "金十数据",
  weibo: "微博",
  zhihu: "知乎",
};
const ids = Object.keys(sources) as Platform[];
type Thread = { id: number; messages: Message[]; mode: ChatMode };
type Panel = number | "history" | "mode" | { id: Platform; index?: number };
function saved(): Thread[] {
  try {
    return JSON.parse(localStorage.threads || "[]");
  } catch {
    return [];
  }
}
function App() {
  const [dark, theme] = useState(localStorage.theme === "dark");
  const [boards, setBoards] = useState<Boards>();
  const [ai, enable] = useState(false);
  const [panel, open] = useState<Panel>();
  const [busy, refreshing] = useState(false);
  const [failed, offline] = useState(false);
  const [pending, wait] = useState(false);
  const [input, edit] = useState("");
  const [history, save] = useState(saved);
  const [thread, set] = useState<Thread>({
    id: 0,
    messages: [],
    mode: "local",
  });
  const [issue, report] = useState("");
  const active = thread.messages.length > 0;
  const box = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const attachment = useRef<HTMLInputElement>(null);
  const [date, tick] = useState(new Date());
  async function refresh() {
    refreshing(true);
    try {
      const data = await request("home");
      setBoards(data.boards);
      enable(data.aiAvailable);
      offline(false);
    } catch {
      offline(true);
    } finally {
      refreshing(false);
    }
  }
  useEffect(() => {
    refresh();
    const timer = setInterval(() => tick(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [thread, pending]);
  function focus() {
    open(undefined);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => box.current?.focus({ preventScroll: true }));
  }
  function start(t?: Thread) {
    if (pending) return;
    set(t ?? { id: 0, messages: [], mode: thread.mode });
    edit("");
    report("");
    focus();
  }
  function persist(next: Thread[]) {
    save(next);
    try {
      localStorage.threads = JSON.stringify(next);
    } catch {
      report("浏览器存储已满，部分记录未保存");
    }
  }
  async function send() {
    const content = input.trim();
    if (!content || pending) return;
    const messages: Message[] = [...thread.messages, { role: "user", content }];
    const current = { ...thread, id: thread.id || Date.now(), messages };
    set(current);
    wait(true);
    edit("");
    report("");
    try {
      const reply = await request("chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: thread.mode,
          messages: messages.slice(-12),
        }),
      });
      const result: Thread = {
        ...current,
        messages: [...messages, { role: "assistant", content: reply.content }],
      };
      set(result);
      persist(
        [result, ...history.filter((h) => h.id !== current.id)].slice(0, 30),
      );
    } catch (e) {
      report((e as Error).message);
      set(thread);
      edit(content);
    } finally {
      wait(false);
    }
  }
  const close = () => open(undefined);
  const detail = typeof panel === "object" ? panel : undefined;
  const entry =
    detail && detail.index !== undefined
      ? boards?.[detail.id].items[detail.index]
      : undefined;
  function discuss(id: Platform, item: CommentItem) {
    if (pending) return;
    edit(
      sources[id] +
        "热评「" +
        item.title +
        "」：" +
        item.comment +
        "\n你怎么看？",
    );
    focus();
  }
  function rows(id: Platform) {
    return boards?.[id].items.map((v, i) => (
      <button key={i} className="row" onClick={() => open({ id, index: i })}>
        <b>{i + 1}</b>
        <span>
          <strong>{v.title}</strong>
          <small>{v.comment}</small>
        </span>
      </button>
    ));
  }
  const shortcuts = tools.map(({ title, Icon, color }, i) => (
    <button key={title} onClick={() => open(i)}>
      <Icon color={color} />
      {title}
    </button>
  ));
  return (
    <>
      <header className="top">
        <div className="wrap nav">
          <button className="brand" onClick={() => start()}>
            <img alt="" src="/logo.png" />
            萤火小站
          </button>
          <nav>
            <a className="active" href="#home">
              首页
            </a>
            <button onClick={() => open(4)}>工具箱</button>
            <a href="#hot">热评榜</a>
          </nav>
          <div className="actions">
            <button onClick={() => open("history")} aria-label="聊天记录">
              <History />
              <span>聊天记录</span>
            </button>
            <button
              title={dark ? "浅色模式" : "深色模式"}
              onClick={() => theme(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <a
              className="avatar"
              href="https://github.com/hareBunny/Glowworm"
              target="_blank"
              rel="noreferrer"
              title="Glowworm · GitHub"
            >
              <img src="/cat.png" alt="项目仓库" />
            </a>
          </div>
        </div>
      </header>
      <Scene>
        <div className={"workspace" + (active ? " chatting" : "")}>
          {!active ? (
            <h1>
              <img src="/star.png" alt="" />
              嗨，今天聊点什么？
              <img src="/star.png" alt="" />
            </h1>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="messages"
              role="log"
              ref={log}
            >
              {thread.messages.map((m, i) => (
                <p key={i} className={m.role}>
                  {m.content}
                </p>
              ))}
              {pending && <p className="assistant">正在回复…</p>}
            </motion.div>
          )}
          <motion.div
            layout="position"
            transition={{ type: "spring", stiffness: 240, damping: 26 }}
            className="composer"
          >
            <textarea
              ref={box}
              aria-label="聊天输入"
              maxLength={4000}
              placeholder="输入你的问题，和小萤聊聊天…"
              value={input}
              onChange={(e) => edit(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <div className="controls">
              <button
                className="mode"
                disabled={pending}
                onClick={() => open("mode")}
              >
                <Sparkles />
                {thread.mode === "local" ? "小萤 · 本地" : "小萤 · AI"}
                <ChevronDown />
              </button>
              {issue && <small role="alert">{issue}</small>}
              <div className="right">
                {active && (
                  <button
                    title="新对话"
                    disabled={pending}
                    onClick={() => start()}
                  >
                    <MessageSquarePlus />
                  </button>
                )}
                <input
                  hidden
                  type="file"
                  ref={attachment}
                  accept=".txt,.md"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    if (f.size > 16000) return report("文件过大");
                    const text = await f.text();
                    if ((input + text).length > 4000)
                      return report("最多 4000 字符");
                    edit(input + text);
                    report("");
                    box.current?.focus();
                  }}
                />
                <button
                  title="插入文本文件 (.txt / .md)"
                  onClick={() => attachment.current?.click()}
                >
                  <Paperclip />
                </button>
                <button
                  className="send"
                  aria-label="发送"
                  disabled={pending || !input.trim()}
                  onClick={send}
                >
                  <ArrowUp />
                </button>
              </div>
            </div>
          </motion.div>
          <div className="shortcuts">{shortcuts}</div>
        </div>
      </Scene>
      <main className="wrap" id="hot">
        <div className="sectionTitle">
          <h2>
            <Flame />
            今日热评
          </h2>
          {boards && ids.some((id) => boards[id].sample) && (
            <small>
              {ids.every((id) => boards[id].sample) ? "示例数据" : "部分示例"}
            </small>
          )}
          <span>
            <CalendarDays />
            {date.toLocaleDateString("zh-CN", {
              month: "long",
              day: "numeric",
              weekday: "long",
            })}
          </span>
          <button aria-label="刷新" disabled={busy} onClick={refresh}>
            <RefreshCw className={busy ? "spin" : ""} />
            刷新
          </button>
        </div>
        {failed && <p role="alert">暂时无法更新热评，请稍后刷新。</p>}
        <div className="boards">
          {ids.map((id, i) => (
            <article key={id}>
              <button className="boardHead" onClick={() => open({ id })}>
                <i className={id}>{["头条", "金", "◉", "知"][i]}</i>
                {sources[id]}
                <ChevronRight />
              </button>
              {boards ? rows(id) : <p>{busy ? "加载中…" : "暂无数据"}</p>}
            </article>
          ))}
        </div>
      </main>
      {typeof panel === "number" && (
        <Modal title={tools[panel].title} close={close}>
          {panel === 4 ? shortcuts.slice(0, 4) : <Utility index={panel} />}
        </Modal>
      )}
      {panel === "history" && (
        <Modal title="聊天记录" close={close}>
          <button disabled={pending} onClick={() => start()}>
            <MessageSquarePlus />
            新对话
          </button>
          {!history.length && <p>还没有聊天记录</p>}
          {history.map((t) => (
            <div className="record" key={t.id}>
              <button disabled={pending} onClick={() => start(t)}>
                {t.messages[0].content}
              </button>
              <button
                title="删除记录"
                disabled={pending}
                onClick={() => persist(history.filter((h) => h.id !== t.id))}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </Modal>
      )}
      {panel === "mode" && (
        <Modal title="选择助手" close={close}>
          {(["local", "ai"] as const).map((mode) => (
            <button
              disabled={mode === "ai" && !ai}
              key={mode}
              onClick={() => {
                if (mode !== thread.mode) set({ id: 0, messages: [], mode });
                close();
              }}
            >
              <Sparkles />
              {mode === "local"
                ? "小萤 · 本地热评与工具"
                : ai
                  ? "小萤 · AI 对话"
                  : "AI 对话 · 未配置模型"}
            </button>
          ))}
        </Modal>
      )}
      {detail && boards && (
        <Modal title={sources[detail.id] + "热评"} close={close}>
          <small>
            {boards[detail.id].sample
              ? "示例数据"
              : new Date(boards[detail.id].updatedAt!).toLocaleString()}
          </small>
          {entry ? (
            <>
              <h3>{entry.title}</h3>
              <p>{entry.comment}</p>
              <span>
                <ThumbsUp />
                {entry.likes.toLocaleString()}
              </span>
              {entry.url && (
                <a href={entry.url} target="_blank" rel="noreferrer">
                  查看原文
                  <ArrowUpRight />
                </a>
              )}
              <button
                className="primary"
                disabled={pending}
                onClick={() => discuss(detail.id, entry)}
              >
                <MessageCircle />
                聊聊这个话题
              </button>
            </>
          ) : (
            <div>{rows(detail.id)}</div>
          )}
        </Modal>
      )}
    </>
  );
}
document.body.id = "home";
createRoot(document.getElementById("root")!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
);

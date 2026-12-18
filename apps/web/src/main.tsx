import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { motion, MotionConfig } from "motion/react";
import {
  ArrowUp,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  Flame,
  History,
  Moon,
  Sun,
  MessageSquarePlus,
  Paperclip,
  RefreshCw,
  Sparkles,
  Trash2,
  ChevronRight,
  MessageCircle,
} from "lucide-react";
import type {
  Boards,
  Topic,
  Board,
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
function sourceNote(board: Board, today: string) {
  if (!board.updatedAt) return "";
  const time = new Date(board.updatedAt);
  const label =
    board.provider === "NewsNow"
      ? "NewsNow"
      : board.provider === "custom"
        ? "自定义源"
        : "平台直连";
  return (
    label +
    " · " +
    (beijing.format(time) === today ? "" : beijing.format(time) + " ") +
    time.toLocaleTimeString("zh-CN", {
      timeZone: "Asia/Shanghai",
      hour: "2-digit",
      minute: "2-digit",
    })
  );
}
function destination(id: Platform, item: Topic) {
  const q = encodeURIComponent(item.title);
  return (
    item.url ||
    {
      toutiao: "https://so.toutiao.com/search?keyword=" + q,
      weibo: "https://s.weibo.com/weibo?q=" + q,
      zhihu: "https://www.zhihu.com/search?type=content&q=" + q,
      jin10: "https://www.bing.com/search?q=site%3Ajin10.com%20" + q,
    }[id]
  );
}
const beijing = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" });
function shiftDay(day: string, offset: number) {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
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
  const [today, setToday] = useState(() => beijing.format(new Date()));
  const [dates, setDates] = useState<string[]>([]);
  const [selected, choose] = useState("");
  const [archive, showArchive] = useState(false);
  const [revision, reload] = useState(0);
  const day = selected || today;
  useEffect(() => {
    let current = true;
    async function refresh() {
      refreshing(true);
      offline(false);
      try {
        const data = await request(
          selected ? "home?date=" + encodeURIComponent(selected) : "home",
        );
        if (!current) return;
        setToday(data.today);
        setDates(data.dates);
        setBoards(data.boards);
        enable(data.aiAvailable);
        offline(false);
      } catch {
        if (current) offline(true);
      } finally {
        if (current) refreshing(false);
      }
    }
    refresh();
    return () => {
      current = false;
    };
  }, [selected, revision]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (
        beijing.format(new Date()) !== today ||
        (!selected && !document.hidden && !panel)
      )
        reload((n) => n + 1);
    }, 60000);
    return () => {
      clearInterval(timer);
    };
  }, [selected, today, panel]);
  function selectDay(value: string) {
    if (!value || value > today || value === day) return;
    setBoards(undefined);
    choose(value === today ? "" : value);
  }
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
  function discuss(id: Platform, item: Topic) {
    if (pending) return;
    edit(
      sources[id] +
        "热点「" +
        item.title +
        "」" +
        (item.heat ?? "") +
        "\n你怎么看？",
    );
    focus();
  }
  function rows(id: Platform) {
    return boards?.[id].items.map((v, i) => (
      <div key={i} className="row">
        <a
          href={destination(id, v)}
          target="_blank"
          rel="noopener noreferrer"
          title={v.url ? "查看原文" : "搜索相关话题"}
        >
          <b>{i + 1}</b>
          <span>
            <strong>{v.title}</strong>
            {v.heat && <small>{v.heat}</small>}
          </span>
        </a>
        <button
          className="more"
          title="查看热点详情"
          aria-label={"查看热点详情：" + v.title}
          onClick={() => open({ id, index: i })}
        >
          <MessageCircle />
        </button>
      </div>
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
            <a href="#hot">热搜榜</a>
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
            {selected ? "历史热榜" : "今日热榜"}
          </h2>
          <small>北京时间</small>
          <button
            className="archiveToggle"
            aria-expanded={archive}
            onClick={() => {
              showArchive(!archive);
              if (archive) selectDay(today);
            }}
          >
            <CalendarDays />
            {archive ? "返回今日" : "历史查询"}
          </button>
          <button
            aria-label="刷新"
            disabled={busy}
            onClick={() => reload((n) => n + 1)}
          >
            <RefreshCw className={busy ? "spin" : ""} />
            刷新
          </button>
        </div>
        {archive && (
          <div className="dateBar">
            <button title="前一天" onClick={() => selectDay(shiftDay(day, -1))}>
              <ChevronLeft />
            </button>
            <input
              type="date"
              aria-label="热榜日期"
              max={today}
              value={day}
              onChange={(e) => selectDay(e.target.value)}
            />
            <button
              title="后一天"
              disabled={!selected}
              onClick={() => selectDay(shiftDay(day, 1))}
            >
              <ChevronRight />
            </button>
            {dates.length > 0 && (
              <select
                aria-label="已归档日期"
                value={dates.includes(day) ? day : ""}
                onChange={(e) => selectDay(e.target.value)}
              >
                <option disabled value="">
                  已归档日期
                </option>
                {dates.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            )}
          </div>
        )}
        {failed && <p role="alert">暂时无法更新热榜，请稍后刷新。</p>}
        {selected && boards && ids.every((id) => !boards[id].items.length) ? (
          <p className="empty" role="status">
            {day} 暂无热榜记录
          </p>
        ) : (
          <div className="boards">
            {ids.map((id, i) => (
              <article key={id}>
                <button
                  className="boardHead"
                  disabled={!boards?.[id].items.length}
                  onClick={() => open({ id })}
                >
                  <i className={id}>{["头条", "金", "◉", "知"][i]}</i>
                  <span>
                    {["头条热榜", "金十文章日榜", "微博热搜", "知乎热榜"][i]}
                    {boards && <small>{sourceNote(boards[id], today)}</small>}
                  </span>
                  <ChevronRight />
                </button>
                {boards?.[id].items.length ? (
                  rows(id)
                ) : (
                  <p>{busy ? "加载中…" : "暂无数据"}</p>
                )}
              </article>
            ))}
          </div>
        )}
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
                ? "小萤 · 本地热榜与工具"
                : ai
                  ? "小萤 · AI 对话"
                  : "AI 对话 · 未配置模型"}
            </button>
          ))}
        </Modal>
      )}
      {detail && boards && (
        <Modal title={sources[detail.id] + "热点"} close={close}>
          <small>{sourceNote(boards[detail.id], today)} 北京时间</small>
          {entry ? (
            <>
              <h3>{entry.title}</h3>
              {entry.heat && <p>{entry.heat}</p>}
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

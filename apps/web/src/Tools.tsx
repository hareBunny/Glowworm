import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Braces,
  Clock3,
  Download,
  FileText,
  LayoutGrid,
  LetterText,
  Upload,
  X,
} from "lucide-react";
import type { Conversion } from "@glow/shared";

export const tools = [
  { title: "Word 转换", Icon: FileText, color: "#2566ec" },
  { title: "字数统计", Icon: LetterText, color: "#0da579" },
  { title: "JSON 格式化", Icon: Braces, color: "#ef811d" },
  { title: "时间戳转换", Icon: Clock3, color: "#8055df" },
  { title: "全部工具", Icon: LayoutGrid, color: "#52657c" },
];

export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal">
        <header>
          <h2>{title}</h2>
          <button aria-label="关闭" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export async function request(path: string, init?: RequestInit) {
  const response = await fetch("/api/" + path, {
    signal: AbortSignal.timeout(35000),
    ...init,
  });
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw Error(
      response.status === 429
        ? "请求过于频繁，请稍后再试"
        : response.status === 413
          ? "文档不能超过 5 MB"
          : err?.message || "站点连接失败",
    );
  }
  return response.json();
}

function Word() {
  const [file, choose] = useState<File>();
  const [format, setFormat] = useState<Conversion>("md");
  const [status, setStatus] = useState("");
  const [busy, working] = useState(false);
  async function download() {
    if (!file) return;
    working(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("format", format);
      const { text } = await request("tools/word", { method: "POST", body });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([text], { type: "text/plain;charset=utf-8" }),
      );
      a.download = file.name.replace(/\.docx$/i, "") + "." + format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setStatus("转换成功");
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      working(false);
    }
  }
  return (
    <>
      <label className="upload">
        <Upload />
        {file?.name || "选择 Word 文档"}
        <small>.docx · 最大 5 MB</small>
        <input
          aria-label="选择 Word 文档"
          type="file"
          accept=".docx"
          disabled={busy}
          onChange={(e) => {
            choose(e.target.files?.[0]);
            setStatus("");
          }}
        />
      </label>
      <select
        aria-label="输出格式"
        value={format}
        onChange={(e) => setFormat(e.target.value as Conversion)}
        disabled={busy}
      >
        <option value="md">Markdown (.md)</option>
        <option value="txt">纯文本 (.txt)</option>
      </select>
      <span role="status">{status}</span>
      <button className="primary" onClick={download} disabled={!file || busy}>
        <Download />
        {busy ? "转换中" : "转换并下载"}
      </button>
    </>
  );
}

export function Utility({ index }: { index: number }) {
  const [value, edit] = useState(index === 3 ? String(Date.now()) : "");
  const [error, warn] = useState("");
  const date = new Date(
    /^\d{10}$/.test(value)
      ? Number(value) * 1000
      : /^\d{13}$/.test(value)
        ? Number(value)
        : Date.parse(value),
  );
  if (index === 0) return <Word />;
  if (index === 3)
    return (
      <>
        <input
          aria-label="时间或时间戳"
          value={value}
          onChange={(e) => edit(e.target.value.trim())}
        />
        {isNaN(+date) ? (
          "请输入 10 位或 13 位时间戳，或日期时间"
        ) : (
          <p>
            {date.toLocaleString()}
            <br />
            {+date} 毫秒
          </p>
        )}
        <button className="primary" onClick={() => edit(String(Date.now()))}>
          当前时间
        </button>
      </>
    );
  return (
    <>
      <textarea
        aria-label="文本内容"
        placeholder="粘贴文本…"
        value={value}
        onChange={(e) => {
          edit(e.target.value);
          warn("");
        }}
      />
      {index === 1 ? (
        <p>
          {[...value].length} 字符 · {[...value.replace(/\s/g, "")].length}{" "}
          非空字符 · {value ? value.split("\n").length : 0} 行
        </p>
      ) : (
        <>
          {error}
          <button
            className="primary"
            onClick={() => {
              try {
                edit(JSON.stringify(JSON.parse(value), null, 2));
                warn("");
              } catch {
                warn("JSON 格式有误");
              }
            }}
          >
            格式化
          </button>
        </>
      )}
    </>
  );
}

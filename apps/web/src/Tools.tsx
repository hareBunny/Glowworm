import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Braces,
  Clock3,
  Download,
  LoaderCircle,
  ArrowRight,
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

async function fetchResponse(path: string, init?: RequestInit) {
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
  return response;
}
export async function request(path:string,init?:RequestInit){
  return (await fetchResponse(path,init)).json()
}

function Word() {
  const [file, choose] = useState<File>();
  const [format, setFormat] = useState<Conversion>("pdf");
  const [status, setStatus] = useState("");
  const [busy, working] = useState(false);
  const pdf=format==="docx"
  function selectFile(next?:File){
    if(!next)return
    choose(undefined)
    if(!/\.(docx|pdf)$/i.test(next.name))return setStatus("请选择 .docx 或 .pdf 文件")
    if(next.size>5242880)return setStatus("文档不能超过 5 MB")
    choose(next)
    setFormat(/\.pdf$/i.test(next.name)?"docx":pdf?"pdf":format)
    setStatus("")
  }
  function switchTo(next:Conversion){
    if(pdf!==(next==="docx"))choose(undefined)
    setStatus("")
    setFormat(next)
  }
  async function download() {
    if (!file) return;
    working(true);
    setStatus("")
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("format", format);
      const response=await fetchResponse("tools/word",{method:"POST",body,signal:AbortSignal.timeout(100000)})
      const blob=format==="docx"||format==="pdf"?await response.blob():new Blob([(await response.json()).text],{type:"text/plain;charset=utf-8"})
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = file.name.replace(/\.(docx|pdf)$/i, "") + "." + format;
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
      <div className="formats">
        <button aria-pressed={!pdf} disabled={busy} onClick={()=>switchTo("pdf")}>Word <ArrowRight/> PDF</button>
        <button aria-pressed={pdf} disabled={busy} onClick={()=>switchTo("docx")}>PDF <ArrowRight/> Word</button>
      </div>
      <label className="upload wordDrop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)selectFile(e.dataTransfer.files[0])}}>
        {file?<FileText/>:<Upload />}
        {file?.name || "点击选择或拖入文档"}
        <small>{file?(file.size/1024).toFixed(1)+" KB":pdf?"文字版 PDF · 最多 100 页 · 5 MB":"Word (.docx) · 最大 5 MB"}</small>
        <input
          aria-label="选择文档"
          type="file"
          accept=".docx,.pdf"
          disabled={busy}
          onChange={(e) => {
            selectFile(e.target.files?.[0]);
            e.target.value=""
          }}
        />
      </label>
      <select
        aria-label="输出格式"
        value={format}
        onChange={(e) => switchTo(e.target.value as Conversion)}
        disabled={busy||pdf}
      >
        {pdf?<option value="docx">Word (.docx)</option>:<>
          <option value="pdf">PDF (.pdf)</option>
          <option value="md">Markdown (.md)</option>
          <option value="txt">纯文本 (.txt)</option>
        </>}
      </select>
      {status&&<span role="status">{status}</span>}
      <button className="primary" onClick={download} disabled={!file || busy}>
        {busy?<LoaderCircle className="spin"/>:<Download />}
        {busy ? "转换中…" : "转换并下载"}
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

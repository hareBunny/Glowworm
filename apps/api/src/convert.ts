import { BadRequestException } from "@nestjs/common";
import { SaxesParser } from "saxes";
import { fromBuffer } from "yauzl";
import type { Conversion } from "@glow/shared";

function documentXml(buffer: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    fromBuffer(buffer, { lazyEntries: true }, (error, zip) => {
      if (error || !zip || zip.entryCount > 2000)
        return reject(new Error("invalid archive"));
      zip.on("error", reject);
      zip.on("end", () => reject(new Error("missing document")));
      zip.on("entry", (entry) => {
        if (entry.fileName !== "word/document.xml") return zip.readEntry();
        if (entry.uncompressedSize > 8 * 1024 * 1024)
          return reject(new Error("large document"));
        zip.openReadStream(entry, (error, stream) => {
          if (error || !stream) return reject(error);
          const parts: Buffer[] = [];
          stream.on("error", reject);
          stream.on("data", (chunk) => parts.push(chunk));
          stream.on("end", () =>
            resolve(Buffer.concat(parts).toString("utf8")),
          );
        });
      });
      zip.readEntry();
    });
  });
}

export async function convert(buffer: Buffer, format: Extract<Conversion,"txt"|"md">) {
  try {
    const parser = new SaxesParser({ xmlns: true });
    const lines: string[] = [];
    let content = "",
      level = "",
      reading = false;
    parser.on("doctype", () => {
      throw Error("invalid doctype");
    });
    parser.on("opentag", (node) => {
      switch (node.local) {
        case "t":
          reading = true;
          break;
        case "pStyle":
          level =
            Object.values(node.attributes)
              .find((a) => a.local === "val")
              ?.value.match(/^(?:heading|标题)\s*([1-6])$/i)?.[1] ?? "";
          break;
        case "tab":
          content += "\t";
          break;
        case "br":
          content += "\n";
          break;
      }
    });
    parser.on("text", (s) => {
      if (reading) content += s;
    });
    parser.on("closetag", (node) => {
      if (node.local === "t") reading = false;
      if (node.local === "p") {
        lines.push(
          (level && format === "md" ? "#".repeat(Number(level)) + " " : "") +
            content,
        );
        content = level = "";
      }
    });
    parser.write(await documentXml(buffer)).close();
    const text = lines.join(format === "md" ? "\n\n" : "\n").trim();
    if (!text) throw Error("empty");
    return text;
  } catch {
    throw new BadRequestException(
      "没有可提取的文字，或文档损坏、加密、解压后过大",
    );
  }
}

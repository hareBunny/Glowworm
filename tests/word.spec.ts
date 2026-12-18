import { test,expect } from "@playwright/test"
import {execFileSync} from "node:child_process"
import {resolve} from "node:path"

const python=process.env.CONVERTER_PYTHON||resolve(process.platform==="win32"?".venv/Scripts/python.exe":".venv/bin/python")
test("convert Chinese DOCX to PDF and back",async({page},info)=>{
 test.setTimeout(120000)
 const source=info.outputPath("项目报告.docx")
 execFileSync(python,["-c",`
from docx import Document
import sys
doc=Document()
doc.add_heading('项目报告',0)
doc.add_paragraph('中文段落 ABC 123')
table=doc.add_table(rows=2,cols=2)
table.style='Table Grid'
for i,value in enumerate(('城市','数量','上海','42')):
    table.cell(i//2,i%2).text=value
doc.add_page_break()
doc.add_paragraph('第二页内容')
doc.save(sys.argv[1])`,source])
 await page.goto("/")
 await page.getByText("Word 转换",{exact:true}).click()
 const dialog=page.getByRole("dialog")
 async function convert(input:string,ext:string,out:string){
   await dialog.getByLabel("选择文档").setInputFiles(input)
   await expect(dialog.getByLabel("输出格式")).toHaveValue(ext)
   const response=page.waitForResponse(r=>r.url().endsWith("/tools/word"),{timeout:100000})
   const download=page.waitForEvent("download",{timeout:100000}).catch(()=>null)
   await dialog.getByText("转换并下载").click()
   const res=await response
   if(!res.ok())throw Error(await res.text())
   const file=await download
   if(!file)throw Error("missing download")
   expect(file.suggestedFilename()).toBe("项目报告."+ext)
   await file.saveAs(out)
 }
 await dialog.screenshot({path:info.outputPath("desktop.png")})
 const pdf=info.outputPath("项目报告.pdf")
 const final=info.outputPath("result.docx")
 await convert(source,"pdf",pdf)
 await page.setViewportSize({width:375,height:740})
 await dialog.locator(".formats button").last().click()
 await dialog.screenshot({path:info.outputPath("mobile.png")})
 await convert(pdf,"docx",final)
 execFileSync(python,["-c",`
import sys,pymupdf
from docx import Document
pdf=pymupdf.open(sys.argv[1])
assert len(pdf)==2
assert "第二页内容" in pdf[1].get_text()
doc=Document(sys.argv[2])
text="".join(p.text for p in doc.paragraphs)
assert "中文段落" in text and "第二页内容" in text,text
assert any("上海" in c.text for t in doc.tables for r in t.rows for c in r.cells)`,pdf,final])
})

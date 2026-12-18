import {BadRequestException, ServiceUnavailableException, StreamableFile} from "@nestjs/common";
import {execFile} from "node:child_process";
import {mkdtemp, readFile, rm, stat, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {resolve,join} from "node:path";
import {promisify} from "node:util";

const root=resolve(__dirname,"../../..");
const python=resolve(root,process.platform==="win32"?".venv/Scripts/python.exe":".venv/bin/python");
const run=promisify(execFile);
let active=0;

async function convertIn(directory:string, format:"pdf"|"docx"){
 try{
   await run(process.env.CONVERTER_PYTHON || python,[resolve(root,"apps/converter/convert.py"),format],{
    cwd:directory,timeout:90000,windowsHide:true,
    env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,WINDIR:process.env.WINDIR,
      SystemDrive:process.env.SystemDrive,USERPROFILE:process.env.USERPROFILE,
      APPDATA:process.env.APPDATA,LOCALAPPDATA:process.env.LOCALAPPDATA,
      PROGRAMDATA:process.env.PROGRAMDATA,PROGRAMFILES:process.env.PROGRAMFILES,
      HOME:directory,TMP:directory,TEMP:directory,TMPDIR:directory,SOFFICE_PATH:process.env.SOFFICE_PATH,PYTHONUTF8:"1"},
   })
 }catch(error){
   const {code,killed}=error as {code:number|string;killed?:boolean};
   if(code==="ENOENT"||code===3)throw new ServiceUnavailableException("服务器未安装文档转换引擎");
   if(code===4)throw new BadRequestException("PDF 页数不能超过 100 页");
   if(code===5)throw new BadRequestException("未检测到文字，扫描件需要先进行 OCR 识别");
   if(code===6||killed)throw new BadRequestException("文档转换超时，请拆分文件后重试");
   throw new BadRequestException("转换失败，请确认文档格式正确、未加密且未损坏");
 }
}

export async function officeFile(file:Express.Multer.File,format:"pdf"|"docx"){
 const input=format==="pdf"?"docx":"pdf";
 const signature=format==="pdf"?"PK":"%PDF-";
 if(!file?.originalname.toLowerCase().endsWith("."+input)||!file.buffer.subarray(0,signature.length).equals(Buffer.from(signature)))
   throw new BadRequestException("请选择有效的 ."+input+" 文件");
 if(active>=2)throw new ServiceUnavailableException("文档转换繁忙，请稍后再试");
 active++;
 let dir:string|undefined;
 try{
   dir=await mkdtemp(join(tmpdir(),"glowworm-"));
   await writeFile(join(dir,"upload."+input),file.buffer,{mode:0o600});
   await convertIn(dir,format);
   const output=join(dir,"upload."+format);
   if((await stat(output)).size>50*1024*1024)throw new BadRequestException("转换结果超过 50 MB，请拆分后重试");
   return new StreamableFile(await readFile(output),{
    type:format==="pdf"?"application/pdf":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    disposition:'attachment; filename="converted.'+format+'"',
   })
 }finally{
   active--;
   if(dir)await rm(dir,{recursive:true,force:true,maxRetries:3});
 }
}

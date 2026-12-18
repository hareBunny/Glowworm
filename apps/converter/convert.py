"""Convert a single upload inside a private, short-lived working directory."""
import os
import shutil
import subprocess
import sys
from pathlib import Path
from zipfile import ZipFile, is_zipfile

ROOT = Path(__file__).resolve().parents[2]


def to_pdf():
    source = Path("upload.docx")
    with ZipFile(source) as archive:
        entries = archive.infolist()
        if (len(entries) > 2000 or sum(e.file_size for e in entries) > 64 * 1024 * 1024
                or any(e.filename.lower().endswith("vbaproject.bin") for e in entries)
                or "word/document.xml" not in archive.namelist()):
            return 2
    local = ROOT / ".venv/office/program/soffice.com"
    office = os.getenv("SOFFICE_PATH") or (str(local) if local.exists() else shutil.which("soffice"))
    if not office or not Path(office).is_file():
        return 3
    profile = Path("profile").absolute().as_uri()
    subprocess.run([office, f"-env:UserInstallation={profile}", "--headless",
                    "--norestore", "--convert-to", "pdf:writer_pdf_Export",
                    "--outdir", str(Path.cwd()), str(source.absolute())],
                   check=True, timeout=65)
    with open("upload.pdf", "rb") as output:
        return 0 if output.read(5) == b"%PDF-" else 2


def to_docx():
    import pymupdf
    from pdf2docx import Converter

    with pymupdf.open("upload.pdf") as pdf:
        if not pdf.is_pdf or pdf.needs_pass or not pdf.page_count:
            return 2
        if pdf.page_count > 100:
            return 4
        if not any(page.get_text().strip() for page in pdf):
            return 5
    converter = Converter("upload.pdf")
    try:
        converter.convert("upload.docx", multi_processing=False, ignore_page_error=False)
    finally:
        converter.close()
    return 0 if is_zipfile("upload.docx") else 2


if __name__ == "__main__":
    try:
        sys.exit(to_pdf() if sys.argv[1] == "pdf" else to_docx())
    except ImportError:
        sys.exit(3)
    except subprocess.TimeoutExpired:
        sys.exit(6)
    except Exception:
        sys.exit(2)


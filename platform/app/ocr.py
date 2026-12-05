"""Rasmdan matn (bepul, mahalliy tesseract). Docker image'da tesseract-ocr o'rnatilgan; bo'lmasa xato qaytadi."""
from __future__ import annotations

import shutil
import subprocess


class OcrError(RuntimeError):
    pass


def image_text(data: bytes, timeout: float = 40) -> str:
    exe = shutil.which("tesseract")
    if not exe:
        raise OcrError("serverda tesseract o'rnatilmagan")
    try:
        r = subprocess.run([exe, "stdin", "stdout"], input=data, capture_output=True, timeout=timeout, check=False)
    except subprocess.TimeoutExpired:
        raise OcrError("rasm o'qish juda uzoq davom etdi") from None
    if r.returncode != 0:
        raise OcrError("rasm o'qilmadi")
    return r.stdout.decode("utf-8", "ignore")

"""Build paytida Brotli bilan siqilgan fayllarni (x.js.br) beradi: telefonga kamroq bayt boradi va server har so'rovda qayta siqmaydi."""
from __future__ import annotations

import mimetypes

from starlette.datastructures import Headers
from starlette.responses import Response
from starlette.staticfiles import StaticFiles
from starlette.types import Scope


class PrecompressedFiles(StaticFiles):
    async def get_response(self, path: str, scope: Scope) -> Response:
        if "br" in _accepted(Headers(scope=scope).get("accept-encoding", "")) and not path.endswith(".br"):
            full, stat = self.lookup_path(path + ".br")
            if stat is not None:
                resp = self.file_response(full, stat, scope)
                kind = mimetypes.guess_type(path)[0] or "application/octet-stream"
                resp.headers["content-type"] = f"{kind}; charset=utf-8" if kind.startswith("text/") else kind
                resp.headers["content-encoding"] = "br"
                resp.headers["vary"] = "Accept-Encoding"
                return resp
        return await super().get_response(path, scope)


def _accepted(value: str) -> set[str]:
    """«gzip, br;q=0» kabi rad etilgan turlar hisobga olinmaydi."""
    out = set()
    for part in value.lower().split(","):
        name, _, q = part.strip().partition(";q=")
        if name and q.strip() not in ("0", "0.0", "0.00", "0.000"):
            out.add(name.strip())
    return out

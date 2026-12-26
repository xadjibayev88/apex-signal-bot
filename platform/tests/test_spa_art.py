"""3D fon fayllari serverda to'g'ri turda berilishi kerak: aks holda brauzer animatsiyani chizmaydi."""
import mimetypes
import re
from pathlib import Path

import app.main

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"


def test_media_types_are_registered_for_every_public_file():
    """Docker'dagi yengil Python .webp ni bilmaydi: ro'yxat main.py da, papkadagi har bir tur unda bo'lsin yoki standart bo'lsin."""
    known = {".svg", ".png", ".jpg", ".js", ".json", ".css", ".html", ".mp3", ".mp4", ".txt", ".ico", ".bin"}
    found = {f.suffix for d in (WEB / "public", ROOT / "app" / "static") for f in d.rglob("*") if f.is_file()} - {""}
    assert found <= known | set(app.main.MIME), found - known - set(app.main.MIME)
    assert mimetypes.guess_type("a.webp")[0] == "image/webp" and mimetypes.guess_type("a.avif")[0] == "image/avif"


def test_every_art_kind_exists_for_both_skins():
    def union(path: str, name: str) -> list[str]:
        return re.findall(r"'(\w+)'", re.search(rf"type {name} = (.+);", (WEB / path).read_text(encoding="utf-8")).group(1))

    still = union("src/nx/Art3D.tsx", "StillKind")
    live = union("src/ui/beastPaint.ts", "LiveKind") + union("src/ui/beastRig.ts", "BeastKind") + union("src/ui/beastRig.ts", "ThingKind")
    assert len(still) >= 2 and len(live) >= 19
    for k in live:
        assert 5_000 < (WEB / "public/ui/3d" / f"{k}.bin").stat().st_size < 200_000, k   # jonli shaklning modeli, telefonga og'ir bo'lmasin
    for k in still + live:
        names = ["tomchi.webp"] if k == "drop" else [f"art/{k}-{m}.webp" for m in ("kun", "tun")]
        for name in names:
            assert (WEB / "public/ui" / name).stat().st_size > 1000, name


def test_pin_stones_exist_for_both_skins():
    for name in ("tosh-kun", "tosh-tun", "yiqil-kun", "yiqil-tun"):
        size = (WEB / "public/ui/pin" / f"{name}.webp").stat().st_size
        assert 1000 < size < 200_000, name   # qulf ekrani sekin internetda ham tez ochilsin


def test_every_interface_sound_exists_and_has_audio_type():
    src = (WEB / "src/engine/uisound.ts").read_text(encoding="utf-8")
    names = re.findall(r"\w+: '([a-z]+)'", re.search(r"const FILES = \{(.+?)\} as const", src, re.S).group(1))
    assert len(names) == 12
    for n in names:
        assert (WEB / "public/sfx/ui" / f"{n}.wav").stat().st_size > 500, n
    assert mimetypes.guess_type("a.wav")[0].startswith("audio/")


def test_server_pages_share_the_app_material():
    """Server chizadigan sahifalar (admin, /welcome, /legal) ilova bilan bir xil rang va rasmlarda: ranglar ajralib ketmasin."""
    static = ROOT / "app" / "static"
    css = (static / "shisha.css").read_text(encoding="utf-8")
    app = (WEB / "src/ui/tokens.css").read_text(encoding="utf-8")
    pick = lambda text, key: [v.strip().lower().replace("#ffffff", "#fff") for v in re.findall(rf"--{key}: ([^;]+);", text)]  # noqa: E731
    for key in ("bg", "t1", "t2", "pos", "neg", "gold", "lilac", "well"):
        dark, light = pick(app, key)[:2]
        assert pick(css, key) == [dark, light, light], key
    for url in re.findall(r"url\(([^)]+)\)", css):
        f = WEB / "public" / url[1:] if url.startswith("/ui/") else static / url
        assert f.is_file(), url
    for page in ("admin", "admin_dashboard", "welcome", "legal"):
        assert "/static/shisha.css" in (ROOT / "app" / "templates" / f"{page}.html").read_text(encoding="utf-8"), page

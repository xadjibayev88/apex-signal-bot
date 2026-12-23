"""3D fon fayllari serverda to'g'ri turda berilishi kerak: aks holda brauzer animatsiyani chizmaydi."""
import mimetypes
import re
from pathlib import Path

import app.main  # noqa: F401  (avif turini ro'yxatga oladi)

WEB = Path(__file__).resolve().parents[1] / "web"


def test_avif_media_type_registered():
    assert mimetypes.guess_type("gem-light.avif")[0] == "image/avif"


def test_every_art_kind_has_loop_and_still_for_both_skins():
    src = (WEB / "src/nx/Art3D.tsx").read_text(encoding="utf-8")
    kinds = re.findall(r"'(\w+)'", re.search(r"type ArtKind = (.+);", src).group(1))
    assert len(kinds) == 9
    for k in kinds:
        for skin in ("light", "dark"):
            for name in (f"{k}-{skin}.avif", f"{k}-{skin}-still.webp"):
                assert (WEB / "public/3d" / name).stat().st_size > 1000, name


def test_every_interface_sound_exists_and_has_audio_type():
    src = (WEB / "src/engine/uisound.ts").read_text(encoding="utf-8")
    names = re.findall(r"'([\w-]+\.(?:wav|mp3))'", src)
    assert len(names) >= 8
    for n in names:
        assert (WEB / "public/sfx/ui" / n).stat().st_size > 500, n
        assert mimetypes.guess_type(n)[0].startswith("audio/"), n

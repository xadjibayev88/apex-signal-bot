"""Admin paneli: bitta toza mavzu (ilova ko'rinishiga ergashadi), begona skript va shriftsiz ochiladi."""
import re
from pathlib import Path

HTML = (Path(__file__).resolve().parents[1] / "app" / "templates" / "admin_dashboard.html").read_text(encoding="utf-8")


def test_both_skins_define_the_same_text_and_surface_tokens():
    light = re.search(r":root \{(.*?)\n  \}", HTML, re.S)[1]
    dark = re.search(r"\[data-skin='dark'\] \{(.*?)\n  \}", HTML, re.S)[1]
    for t in ("--bg", "--card", "--well", "--text", "--muted", "--hair", "--on", "--good", "--warn"):
        assert t + ":" in light and t + ":" in dark, t
    assert "!important" not in HTML and "apex.skin" in HTML


def test_page_does_not_wait_for_third_parties():
    assert "fonts.googleapis.com" not in HTML
    assert '<script src="https://telegram.org' not in HTML and "js.async = true" in HTML

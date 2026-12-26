"""Admin paneli: bitta toza mavzu (ilova ko'rinishiga ergashadi), begona skript va shriftsiz ochiladi."""
import re
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / "app"
STATIC = APP / "static"
HTML = (APP / "templates" / "admin_dashboard.html").read_text(encoding="utf-8")


def test_both_skins_define_the_same_text_and_surface_tokens():
    css = (STATIC / "shisha.css").read_text(encoding="utf-8")
    dark = re.search(r"\n:root \{(.*?)\n\}", css, re.S)[1]
    light = re.search(r"\n:root\[data-skin='light'\] \{(.*?)\n\}", css, re.S)[1]
    for t in ("--bg", "--card", "--well", "--t1", "--t2", "--line", "--drop", "--pos", "--gold", "--qirra", "--fon"):
        assert t + ":" in light and t + ":" in dark, t
    assert "/static/shisha.css" in HTML and "/static/panel.css" in HTML and "apex.skin" in HTML


def test_page_does_not_wait_for_third_parties():
    assert "fonts.googleapis.com" not in HTML
    assert '<script src="https://telegram.org' not in HTML and "js.async = true" in HTML


def test_page_follows_the_language_chosen_in_the_app():
    """Egasi 2026-12-26: «ilova tili doim default bo'lsin har bir joyida» — panel ham ilova tilida (sukut ingliz)."""
    assert '<html lang="en"' in HTML and "voila.lang" in HTML and "apex.lang.own" in HTML
    table = HTML[HTML.index("const EN = {"):HTML.index("const tr = ")]
    keys = {a or b for a, b in re.findall(r"""\btr\((?:'((?:[^'\\]|\\.)*)'|"([^"]*)")""", HTML)}
    assert len(keys) > 60
    for k in keys:
        assert f"'{k}': " in table or f'"{k}": ' in table, k
    for uz, en in re.findall(r"""['"]([^'"]*\{\d\}[^'"]*)['"]: '([^']*)'""", table):
        assert set(re.findall(r"\{\d\}", uz)) == set(re.findall(r"\{\d\}", en)), uz

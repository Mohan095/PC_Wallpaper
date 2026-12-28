import base64
from pathlib import Path

root = Path(__file__).resolve().parent
html = (root / "templates" / "portfolio-desk.html").read_text(encoding="utf-8")
js = (root / "templates" / "portfolio-desk.js").read_text(encoding="utf-8")

av_b64 = "data:image/jpeg;base64," + base64.b64encode(
    (root / "assets" / "portfolio" / "avatar-default.jpg").read_bytes()
).decode("ascii")
bg_b64 = "data:image/jpeg;base64," + base64.b64encode(
    (root / "assets" / "portfolio" / "badge-default.jpg").read_bytes()
).decode("ascii")

js = js.replace("../assets/portfolio/avatar-default.jpg", av_b64)
js = js.replace("../assets/portfolio/badge-default.jpg", bg_b64)

single = html.replace('<script src="portfolio-desk.js"></script>', f"<script>\n{js}\n</script>")
out = root / "Plush3D_SingleFile.html"
out.write_text(single, encoding="utf-8")
print(f"Created {out} ({out.stat().st_size / 1024:.1f} KB)")

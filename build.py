"""Собирает source/ в один самодостаточный HTML-файл и zip для передачи."""
import pathlib, zipfile

root = pathlib.Path(__file__).parent
src = root / 'source'
html = (src / 'index.html').read_text(encoding='utf-8')
for tag, path, wrap in [
    ('<link rel="stylesheet" href="assets/styles.css" />', 'assets/styles.css', 'style'),
    ('<script src="assets/data.js"></script>', 'assets/data.js', 'script'),
    ('<script src="assets/editor.js"></script>', 'assets/editor.js', 'script'),
]:
    assert tag in html, tag
    html = html.replace(tag, f'<{wrap}>\n{(src / path).read_text(encoding="utf-8")}\n</{wrap}>')
assert 'assets/' not in html
# index.html — для GitHub Pages; копия с понятным именем — чтобы отправить файлом
(root / 'index.html').write_text(html, encoding='utf-8')
out = root / 'Конструктор-шаблона.html'
out.write_text(html, encoding='utf-8')
with zipfile.ZipFile(root / 'document-template-prototype.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.write(out, out.name)
    for f in sorted(src.rglob('*')):
        if f.is_file():
            z.write(f, f.relative_to(root))
print('built', out.name)

from pathlib import Path
root = Path(__file__).resolve().parent
def read(name):
    return (root / name).read_text()
html = read('template.html').replace('<!-- sdk -->', '<script>\n'+read('supabase.js')+'\n</script>')
html = html.replace('// sync-client',read('sync.js')).replace('/* sync-ui */',read('ui.css'))
(root.parent/'site/index.html').write_text(html)

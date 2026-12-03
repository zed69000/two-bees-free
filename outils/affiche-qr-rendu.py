import sys
from playwright.sync_api import sync_playwright
names=sys.argv[1:]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for n in names:
        svg=open(f"/home/claude/qr/{n}.svg").read()
        html=f'<!DOCTYPE html><html><head><style>@page{{size:148mm 210mm;margin:0}}html,body{{margin:0}}svg{{width:148mm;height:210mm;display:block}}</style></head><body>{svg}</body></html>'
        open(f"/home/claude/qr/{n}.html","w").write(html)
        pg=b.new_page(viewport={"width":1480,"height":2100})
        pg.set_content(svg.replace('width="1480" height="2100"','width="1480" height="2100" style="display:block"'))
        pg.wait_for_timeout(300); pg.screenshot(path=f"/home/claude/qr/{n}.png",full_page=True)
        pg2=b.new_page(); pg2.set_content(html); pg2.wait_for_timeout(300)
        pg2.pdf(path=f"/home/claude/qr/{n}.pdf",width="148mm",height="210mm",print_background=True)
    b.close()

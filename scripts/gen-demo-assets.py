#!/usr/bin/env python3
"""Generate the demo product SVG illustrations into public/assets/.

Usage: python scripts/gen-demo-assets.py
"""
import os

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'assets')


def wrap(body, bg1='#f6f3ee', bg2='#eae4da'):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="{bg1}"/><stop offset="1" stop-color="{bg2}"/></linearGradient>
  <linearGradient id="shade" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#ffffff" stop-opacity=".25"/><stop offset="1" stop-color="#000000" stop-opacity=".12"/></linearGradient>
  <filter id="s" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="16" stdDeviation="16" flood-color="#2c241b" flood-opacity=".15"/></filter>
</defs>
<rect width="600" height="600" fill="url(#bg)"/>
<circle cx="300" cy="290" r="210" fill="#ffffff" opacity=".35"/>
<g filter="url(#s)">{body}</g>
</svg>'''


def plate(bg1, bg2, c1, c2):
    rings = ''.join(
        f'<circle cx="300" cy="300" r="{r}" fill="none" stroke="{c2}" stroke-width="6" opacity=".7"/>'
        for r in (150, 118, 88)
    )
    return wrap(f'<circle cx="300" cy="300" r="165" fill="{c1}"/><circle cx="300" cy="300" r="165" fill="url(#shade)"/>{rings}<circle cx="300" cy="300" r="60" fill="{c2}" opacity=".45"/>', bg1, bg2)


def candle(bg1, bg2, c1, c2):
    return wrap(f'''<rect x="225" y="250" width="150" height="180" rx="18" fill="{c1}"/>
<rect x="225" y="250" width="150" height="180" rx="18" fill="url(#shade)"/>
<ellipse cx="300" cy="252" rx="72" ry="16" fill="{c2}"/>
<rect x="296" y="222" width="8" height="26" rx="4" fill="#8f684c"/>
<ellipse cx="300" cy="210" rx="14" ry="24" fill="#f6d06b" opacity=".9"/>
<ellipse cx="300" cy="214" rx="7" ry="14" fill="#fbe49b"/>''', bg1, bg2)


def basket(bg1, bg2, c1, c2):
    weave = ''.join(f'<path d="M{165 + i * 27} 240v150" stroke="{c2}" stroke-width="7" opacity=".6"/>' for i in range(10))
    return wrap(f'''<path d="M160 240h280l-24 160H184z" fill="{c1}"/>
<path d="M160 240h280l-24 160H184z" fill="url(#shade)"/>
{weave}
<path d="M232 240c0-52 136-52 136 0" fill="none" stroke="{c2}" stroke-width="14"/>''', bg1, bg2)


def cushion(bg1, bg2, c1, c2):
    return wrap(f'''<rect x="165" y="185" width="270" height="270" rx="42" fill="{c1}"/>
<rect x="165" y="185" width="270" height="270" rx="42" fill="url(#shade)"/>
<rect x="205" y="225" width="190" height="190" rx="28" fill="none" stroke="{c2}" stroke-width="8" opacity=".75"/>
<circle cx="300" cy="320" r="42" fill="{c2}" opacity=".5"/>''', bg1, bg2)


def board(bg1, bg2, c1, c2):
    return wrap(f'''<rect x="190" y="150" width="180" height="300" rx="90" fill="{c1}"/>
<rect x="190" y="150" width="180" height="300" rx="90" fill="url(#shade)"/>
<circle cx="280" cy="215" r="18" fill="{bg2}"/>
<path d="M225 320h110M225 355h110M225 390h110" stroke="{c2}" stroke-width="9" opacity=".7"/>''', bg1, bg2)


def teapot(bg1, bg2, c1, c2):
    return wrap(f'''<ellipse cx="300" cy="410" rx="120" ry="20" fill="{c2}" opacity=".5"/>
<path d="M220 240h160c18 0 30 14 30 32v90c0 42-36 76-84 76h-52c-48 0-84-34-84-76v-90c0-18 12-32 30-32z" fill="{c1}"/>
<path d="M220 240h160c18 0 30 14 30 32v90c0 42-36 76-84 76h-52c-48 0-84-34-84-76v-90c0-18 12-32 30-32z" fill="url(#shade)"/>
<path d="M410 275c40 6 46 66 4 86" fill="none" stroke="{c1}" stroke-width="24" stroke-linecap="round"/>
<path d="M220 265c-36 8-40 60-2 78" fill="none" stroke="{c1}" stroke-width="22" stroke-linecap="round"/>
<ellipse cx="300" cy="242" rx="78" ry="16" fill="{c2}"/>
<circle cx="300" cy="228" r="14" fill="{c2}"/>''', bg1, bg2)


def earbuds(bg1, bg2, c1, c2):
    return wrap(f'''<rect x="205" y="220" width="190" height="160" rx="40" fill="{c1}"/>
<rect x="205" y="220" width="190" height="160" rx="40" fill="url(#shade)"/>
<circle cx="255" cy="380" r="26" fill="{c2}"/>
<circle cx="345" cy="380" r="26" fill="{c2}"/>
<circle cx="255" cy="380" r="10" fill="{bg1}"/>
<circle cx="345" cy="380" r="10" fill="{bg1}"/>
<path d="M240 180c0-24 120-24 120 0" fill="none" stroke="{c2}" stroke-width="10" opacity=".7"/>''', bg1, bg2)


def powerbank(bg1, bg2, c1, c2):
    cells = ''.join(
        f'<rect x="{228 + i * 32}" y="255" width="20" height="36" rx="6" fill="{c2}" opacity=".85"/>'
        for i in range(4)
    )
    return wrap(f'''<rect x="210" y="180" width="180" height="250" rx="34" fill="{c1}"/>
<rect x="210" y="180" width="180" height="250" rx="34" fill="url(#shade)"/>
{cells}
<rect x="248" y="320" width="104" height="18" rx="9" fill="none" stroke="{c2}" stroke-width="6"/>
<rect x="248" y="320" width="70" height="18" rx="9" fill="{c2}"/>
<rect x="268" y="408" width="64" height="14" rx="7" fill="{c2}" opacity=".6"/>''', bg1, bg2)


def speaker(bg1, bg2, c1, c2):
    dots = ''.join(
        f'<circle cx="{232 + (i % 5) * 34}" cy="{270 + (i // 5) * 34}" r="9" fill="{c2}" opacity=".8"/>'
        for i in range(15)
    )
    return wrap(f'''<rect x="205" y="200" width="190" height="220" rx="44" fill="{c1}"/>
<rect x="205" y="200" width="190" height="220" rx="44" fill="url(#shade)"/>
{dots}
<rect x="262" y="392" width="76" height="12" rx="6" fill="{c2}" opacity=".7"/>''', bg1, bg2)


def laptopstand(bg1, bg2, c1, c2):
    return wrap(f'''<path d="M190 400h220" stroke="{c2}" stroke-width="18" stroke-linecap="round"/>
<path d="M235 400l60-150 70 150z" fill="{c1}"/>
<path d="M235 400l60-150 70 150z" fill="url(#shade)"/>
<rect x="252" y="288" width="130" height="88" rx="10" fill="{c2}" opacity=".35" transform="rotate(-24 317 332)"/>''', bg1, bg2)


def keyboard(bg1, bg2, c1, c2):
    keys = ''.join(
        f'<rect x="{215 + (i % 6) * 30}" y="{265 + (i // 6) * 30}" width="22" height="22" rx="6" fill="{c2}" opacity=".85"/>'
        for i in range(24)
    )
    return wrap(f'''<rect x="180" y="235" width="240" height="135" rx="22" fill="{c1}"/>
<rect x="180" y="235" width="240" height="135" rx="22" fill="url(#shade)"/>
{keys}
<path d="M180 400h240" stroke="{c2}" stroke-width="10" opacity=".55"/>''', bg1, bg2)


def watchband(bg1, bg2, c1, c2):
    return wrap(f'''<rect x="265" y="130" width="70" height="130" rx="26" fill="{c1}"/>
<rect x="265" y="340" width="70" height="130" rx="26" fill="{c1}"/>
<rect x="240" y="245" width="120" height="110" rx="30" fill="{c2}"/>
<rect x="240" y="245" width="120" height="110" rx="30" fill="url(#shade)"/>
<rect x="262" y="272" width="76" height="56" rx="14" fill="{bg1}" opacity=".9"/>
<path d="M286 300l12 12-20 18" fill="none" stroke="{c2}" stroke-width="8" stroke-linecap="round"/>''', bg1, bg2)


def lantern(bg1, bg2, c1, c2):
    return wrap(f'''<path d="M255 150h90" stroke="{c2}" stroke-width="14" stroke-linecap="round"/>
<rect x="270" y="160" width="60" height="26" rx="8" fill="{c1}"/>
<path d="M240 186h120l18 190H222z" fill="{c1}"/>
<path d="M240 186h120l18 190H222z" fill="url(#shade)"/>
<ellipse cx="300" cy="300" rx="44" ry="52" fill="#f6d06b" opacity=".85"/>
<ellipse cx="300" cy="300" rx="24" ry="30" fill="#fbe49b"/>
<path d="M300 262v-20" stroke="{c2}" stroke-width="8"/>''', bg1, bg2)


def poles(bg1, bg2, c1, c2):
    return wrap(f'''<path d="M225 430L305 150" stroke="{c1}" stroke-width="16" stroke-linecap="round"/>
<path d="M265 445L345 165" stroke="{c2}" stroke-width="16" stroke-linecap="round"/>
<path d="M296 172l22-30M336 187l22-30" stroke="{c2}" stroke-width="12" stroke-linecap="round"/>
<circle cx="226" cy="432" r="14" fill="{c1}"/>
<circle cx="266" cy="447" r="14" fill="{c2}"/>''', bg1, bg2)


def drybag(bg1, bg2, c1, c2):
    return wrap(f'''<path d="M255 210c0-30 90-30 90 0" fill="none" stroke="{c2}" stroke-width="14"/>
<rect x="235" y="215" width="130" height="30" rx="12" fill="{c2}"/>
<path d="M225 245h150c16 0 28 14 28 32v130c0 24-18 42-40 42H237c-22 0-40-18-40-42V277c0-18 12-32 28-32z" fill="{c1}"/>
<path d="M225 245h150c16 0 28 14 28 32v130c0 24-18 42-40 42H237c-22 0-40-18-40-42V277c0-18 12-32 28-32z" fill="url(#shade)"/>
<path d="M225 300h150" stroke="{c2}" stroke-width="8" opacity=".7"/>''', bg1, bg2)


def campchair(bg1, bg2, c1, c2):
    return wrap(f'''<path d="M215 180l40 210M385 180l-40 210" stroke="{c2}" stroke-width="14" stroke-linecap="round"/>
<path d="M205 265h190" stroke="{c1}" stroke-width="26" stroke-linecap="round"/>
<path d="M215 180l-30 40M385 180l30 40" stroke="{c2}" stroke-width="12" stroke-linecap="round"/>
<path d="M255 392h90" stroke="{c1}" stroke-width="20" stroke-linecap="round"/>''', bg1, bg2)


def solarcharger(bg1, bg2, c1, c2):
    cells = ''.join(
        f'<rect x="{220 + (i % 3) * 56}" y="{245 + (i // 3) * 56}" width="46" height="46" rx="6" fill="{c2}" opacity=".85"/>'
        for i in range(9)
    )
    return wrap(f'''<rect x="205" y="230" width="190" height="130" rx="16" fill="{c1}" transform="rotate(-18 300 295)"/>
<g transform="rotate(-18 300 295)">{cells}</g>
<rect x="205" y="230" width="190" height="130" rx="16" fill="url(#shade)" transform="rotate(-18 300 295)"/>
<circle cx="415" cy="185" r="26" fill="#f6d06b" opacity=".85"/>''', bg1, bg2)


def cooler(bg1, bg2, c1, c2):
    return wrap(f'''<path d="M250 235c0-36 100-36 100 0" fill="none" stroke="{c2}" stroke-width="13"/>
<rect x="195" y="235" width="210" height="175" rx="26" fill="{c1}"/>
<rect x="195" y="235" width="210" height="175" rx="26" fill="url(#shade)"/>
<rect x="195" y="285" width="210" height="18" fill="{c2}" opacity=".8"/>
<circle cx="300" cy="330" r="24" fill="{c2}" opacity=".55"/>''', bg1, bg2)


def hoodie(bg1, bg2, c1, c2):
    return wrap(f'''<path d="M265 165c10 22 55 22 70 0" fill="none" stroke="{c2}" stroke-width="12"/>
<path d="M230 175l-75 48 30 62 36-20v165h200V265l36 20 30-62-75-48c-16 20-40 30-66 30s-50-10-66-30z" fill="{c1}"/>
<path d="M230 175l-75 48 30 62 36-20v165h200V265l36 20 30-62-75-48c-16 20-40 30-66 30s-50-10-66-30z" fill="url(#shade)"/>
<path d="M280 200c8 14 28 14 40 0" fill="none" stroke="{c2}" stroke-width="10"/>
<path d="M292 210v90M308 210v90" stroke="{c2}" stroke-width="7"/>''', bg1, bg2)


def rainjacket(bg1, bg2, c1, c2):
    return wrap(f'''<path d="M268 168c8 20 52 20 64 0" fill="none" stroke="{c2}" stroke-width="11"/>
<path d="M232 178l-72 46 28 60 34-18v170h180V266l34 18 28-60-72-46c-15 19-37 28-60 28s-45-9-60-28z" fill="{c1}"/>
<path d="M232 178l-72 46 28 60 34-18v170h180V266l34 18 28-60-72-46c-15 19-37 28-60 28s-45-9-60-28z" fill="url(#shade)"/>
<path d="M300 200v225" stroke="{c2}" stroke-width="8" opacity=".8"/>
<path d="M370 320h34M370 355h34" stroke="{c2}" stroke-width="9"/>''', bg1, bg2)


def tote(bg1, bg2, c1, c2):
    return wrap(f'''<path d="M245 235c0-52 110-52 110 0" fill="none" stroke="{c2}" stroke-width="13"/>
<rect x="195" y="235" width="210" height="180" rx="14" fill="{c1}"/>
<rect x="195" y="235" width="210" height="180" rx="14" fill="url(#shade)"/>
<circle cx="300" cy="325" r="40" fill="none" stroke="{c2}" stroke-width="9" opacity=".8"/>''', bg1, bg2)


def beanie(bg1, bg2, c1, c2):
    return wrap(f'''<path d="M205 345c0-85 190-85 190 0v45H205z" fill="{c1}"/>
<path d="M205 345c0-85 190-85 190 0v45H205z" fill="url(#shade)"/>
<rect x="192" y="360" width="216" height="42" rx="20" fill="{c2}"/>
<circle cx="300" cy="235" r="26" fill="{c2}"/>
<path d="M240 330c0-60 30-90 60-90s60 30 60 90" fill="none" stroke="{c2}" stroke-width="8" opacity=".6"/>''', bg1, bg2)


def cap(bg1, bg2, c1, c2):
    return wrap(f'''<path d="M210 330c0-80 180-80 180 0v10H210z" fill="{c1}"/>
<path d="M210 330c0-80 180-80 180 0v10H210z" fill="url(#shade)"/>
<path d="M195 340h230c26 0 40 14 40 30H195z" fill="{c2}"/>
<circle cx="300" cy="248" r="14" fill="{c2}"/>
<path d="M300 262v-8" stroke="{c2}" stroke-width="6"/>''', bg1, bg2)


def quarterzip(bg1, bg2, c1, c2):
    return wrap(f'''<path d="M267 170c9 20 53 20 66 0" fill="none" stroke="{c2}" stroke-width="11"/>
<path d="M232 180l-70 46 28 58 33-17v172h184V267l33 17 28-58-70-46c-15 19-36 28-58 28s-43-9-58-28z" fill="{c1}"/>
<path d="M232 180l-70 46 28 58 33-17v172h184V267l33 17 28-58-70-46c-15 19-36 28-58 28s-43-9-58-28z" fill="url(#shade)"/>
<path d="M285 196h30v40h-30z" fill="{c2}"/>
<path d="M300 236v-10" stroke="{c2}" stroke-width="8"/>''', bg1, bg2)


ASSETS = [
    ('dinner-plates.svg', plate('#f3e9dc', '#e2d3c0', '#d9c6ae', '#b08d5b')),
    ('candle.svg', candle('#f5efe6', '#e7dccb', '#e8dcc9', '#cbb497')),
    ('basket.svg', basket('#f4f0ea', '#e4ddd2', '#c9a86a', '#a3814a')),
    ('cushion.svg', cushion('#f2f0ea', '#e2ded3', '#b58c6a', '#8f684c')),
    ('serving-board.svg', board('#f6f0e8', '#e7dac9', '#8c5a34', '#5e3c22')),
    ('teapot.svg', teapot('#f2f0ea', '#e2ded3', '#5c6b73', '#3f4c54')),
    ('earbuds.svg', earbuds('#edf0f3', '#dce2e8', '#4c5460', '#2a3138')),
    ('powerbank.svg', powerbank('#edf2ee', '#dbe5dc', '#4a6b61', '#2f4a41')),
    ('speaker.svg', speaker('#eef0f2', '#dde2e6', '#3d454d', '#5c6b73')),
    ('laptop-stand.svg', laptopstand('#edf0f3', '#dce2e8', '#6f7782', '#454e58')),
    ('keyboard.svg', keyboard('#eef1f4', '#dde3ea', '#4c5460', '#6f7782')),
    ('watch-band.svg', watchband('#edf0f3', '#dce2e8', '#4c5460', '#2a3138')),
    ('lantern.svg', lantern('#f7f2e9', '#e8dfd0', '#4a535e', '#2f3d3a')),
    ('trekking-poles.svg', poles('#f4f0ea', '#e4ddd2', '#b0532f', '#6f7782')),
    ('dry-bag.svg', drybag('#edf2ee', '#dbe5dc', '#4a6b61', '#2f4a41')),
    ('camp-chair.svg', campchair('#f2f0ea', '#e2ded3', '#b58c6a', '#6f7782')),
    ('solar-charger.svg', solarcharger('#f7f2e9', '#e8dfd0', '#3d454d', '#f6d06b')),
    ('cooler.svg', cooler('#edf0f3', '#dce2e8', '#6f7782', '#454e58')),
    ('fleece-hoodie.svg', hoodie('#f5f3ee', '#e6e2d8', '#c98a5b', '#9c6a42')),
    ('rain-jacket.svg', rainjacket('#eef1f4', '#dde3ea', '#4a6b61', '#2f4a41')),
    ('canvas-tote.svg', tote('#f5efe6', '#e7dccb', '#d9c6ae', '#b08d5b')),
    ('wool-beanie.svg', beanie('#f2f0ea', '#e2ded3', '#8c5a34', '#5e3c22')),
    ('baseball-cap.svg', cap('#edf2ee', '#dbe5dc', '#4a6b61', '#2f4a41')),
    ('quarter-zip.svg', quarterzip('#eef0f2', '#dde2e6', '#5c6b73', '#3f4c54')),
]

os.makedirs(OUT, exist_ok=True)
for name, svg in ASSETS:
    with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f:
        f.write(svg)
print(f'generated {len(ASSETS)} demo assets into {OUT}')

"""Build the card faces the game uses (src/cards.json) from Adrian Kennard's public-domain (CC0) deck.

  1. npm pack @letele/playing-cards  (CC0 1.0: https://www.me.uk/cards/)
  2. node art/extract_cards.js <package>/dist/index.esm.js /tmp/cards   (parses, never runs, the package)
  3. python3 art/cards.py /tmp/cards

What this changes: printed-ink colours instead of pure screen red/blue, jumbo corner indices (the
artwork shrinks a little to make room), the designer's QR code and web address removed from the ace
of spades, and index/pip colours driven by a CSS variable so the four-colour deck option still works.
"""
import json, pathlib, re, sys

SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/cards')
OUT = pathlib.Path(__file__).resolve().parents[1] / 'src' / 'cards.json'
RED, BLUE, GOLD, BLACK = '#c8102e', '#2b4aa0', '#efbd45', '#161616'
RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'j', 'q', 'k', 'a']  # engine rank order 23456789TJQKA
SUITS = ['S', 'H', 'D', 'C']                                                # engine suit order s h d c


def process(svg, red):
    ink = RED if red else BLACK
    svg = svg.replace('"red"', f'"{RED}"').replace('"#44F"', f'"{BLUE}"').replace('"#FC4"', f'"{GOLD}"').replace('stroke="#000"', f'stroke="{BLACK}"')
    svg = re.sub(r'<text[^>]*>.*?</text>', '', svg)  # the designer's web address
    svg = re.sub(r'<path fill="#fff" d="m0-34\.098[^"]*"></path>', '', svg)  # the QR code on the ace of spades
    rank = re.search(r'<use xlink:href="#([^"]+)" height="32" width="32" x="-114\.4" y="-156"></use>', svg).group(1)
    suit = re.search(r'<use xlink:href="#([^"]+)" height="26\.769" width="26\.769" x="-111\.784" y="-119"></use>', svg).group(1)
    svg = re.sub(r'<use xlink:href="#[^"]+" height="(?:32|26\.769)" width="(?:32|26\.769)" x="-11[14]\.(?:4|784)" y="-(?:156|119)"></use>', '', svg)
    # index and pips take their colour from --ink (set per suit for the four-colour deck)
    def inked(m):
        sym = m.group(0)
        sym = re.sub(r'stroke="(#[0-9a-fA-F]+)"', lambda _: f'style="stroke:var(--ink,{ink})"', sym, count=1) if sym.count('stroke="#') and 'fill="none"' in sym else sym
        sym = sym.replace('stroke-width="80"', 'stroke-width="96"')  # a bolder index for reading across the table
        sym = re.sub(r'<path (?![^>]*fill="none")', f'<path style="fill:var(--ink,{ink})" ', sym)
        sym = re.sub(r' fill="#[0-9a-fA-F]+"(?=[^>]*style="fill:var)', '', sym)
        return sym
    svg = re.sub(r'<symbol id="(?:%s|%s)".*?</symbol>' % (re.escape(rank), re.escape(suit)), inked, svg, flags=re.S)
    head, rest = svg.split('</defs>', 1)
    border = re.match(r'\s*(<rect[^>]*></rect>)', rest)
    body = rest[border.end():].rsplit('</svg>', 1)[0]
    frame = '<rect width="239" height="335" x="-119.5" y="-167.5" rx="12" ry="12" fill="#fdfcf7" stroke="#cfc9bb"></rect>'
    idx = f'<use xlink:href="#{rank}" height="48" width="48" x="-117" y="-162"></use><use xlink:href="#{suit}" height="37" width="37" x="-113.5" y="-111"></use>'
    head = re.sub(r' height="336"| width="240"| class="[^"]*"', '', head).replace('<svg ', '<svg class="cardart" ', 1)
    return f'{head}</defs>{frame}<g transform="scale(.86)">{body}</g>{idx}<g transform="rotate(180)">{idx}</g></svg>'


cards = {}
for s, S in enumerate(SUITS):
    for r, R in enumerate(RANKS):
        cards[r + 13 * s] = process((SRC / f'{S}{R}.svg').read_text(), S in 'HD')
OUT.write_text(json.dumps(cards, separators=(',', ':')))
print('wrote', len(cards), 'cards,', OUT.stat().st_size // 1024, 'KB ->', OUT)

#!/usr/bin/env python3
"""Re-extract the existing card artwork from its printed sheet, without frames.

Requires Pillow. The checked-in card catalogue determines which titles have art;
transcribed card positions determine their exact source, including duplicate art.
No upscaling or generated imagery is used. The safe rectangles exclude the cost
badge and borders, which otherwise remain visible even under the CSS fade.
"""
import glob
import json
import re
import subprocess
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
code = """const fs=require('fs'),vm=require('vm'); let c=vm.createContext({});
for(const f of ['js/eu/EUData.js','js/eu/EUCardArt.js']) vm.runInContext(fs.readFileSync(f,'utf8'),c);
console.log(vm.runInContext('JSON.stringify({data:EU_DATA, art:EU_CARD_ART})',c));"""
data = json.loads(subprocess.check_output(['node', '-e', code], cwd=ROOT, text=True))
art, game = data['art'], data['data']
positions = {}
for path in (ROOT / 'EU4/transcription/cards').glob('events-age-[1-4]-row*.md'):
    age = int(re.search(r'age-(\d)', path.name)[1])
    for row, col, event_id in re.findall(r'^## r(\d+)c(\d+)\s+—\s+(\S+)', path.read_text(), re.M):
        positions[age, event_id] = (int(row), int(col))

sheets = {}
def sheet(name):
    if name not in sheets:
        sheets[name] = Image.open(ROOT / 'EU4' / name).convert('RGB')
    return sheets[name]

def crop_cell(im, row, col, bounds):
    x, y = (col - 1) * im.width / 10, (row - 1) * im.height / 7
    left, top, right, bottom = bounds
    return im.crop((round(x + left), round(y + top), round(x + right), round(y + bottom)))

ages = {1: 'первой', 2: 'второй', 3: 'третьей', 4: 'четвёртой'}
action_sources = {
    'ADM': '*Action-Administrative.png',
    'DIP': '*Diplomatic_Deck-front*.png',
    'MIL': '*Military_Deck-front*.png',
}
count = 0
for title, target in art.items():
    name = Path(target).name
    event = re.fullmatch(r'event-(\d+)\.jpg', name)
    if event:
        number = int(event[1])
        age = 1 if number <= 56 else 4 if number <= 105 else 2 if number <= 150 else 3
        cards = [c for c in game['events']['cards'] if c.get('title') == title and c.get('age') == age and (age, c['id']) in positions]
        if len(cards) != 1:
            raise ValueError(f'Cannot identify event sheet position: {title} / age {age}')
        row, col = positions[age, cards[0]['id']]
        im = sheet(f'События {ages[age]} эпохи.png')
        # The marker at the top left protrudes to x=65; the frame begins at
        # x=345 and y=230. Keep the maximum uninterrupted rectangle of art.
        image = crop_cell(im, row, col, (67, 90, 343, 226))
    else:
        cards = [c for c in game['cards']['cards'] if c.get('title') == title and c.get('position') and c.get('deck') in action_sources]
        if not cards:
            raise ValueError(f'Cannot identify action sheet position: {title}')
        card = cards[0]
        match = re.fullmatch(r'r(\d+)c(\d+)', card['position'])
        if not match:
            raise ValueError(f'Invalid action position: {card["position"]}')
        source = next((ROOT / 'EU4').glob(action_sources[card['deck']]))
        image = crop_cell(sheet(source.name), int(match[1]), int(match[2]), (104, 113, 300, 207))
    image.save(ROOT / target, quality=95, subsampling=0, optimize=True)
    count += 1
print(f'Extracted {count} card illustrations from their original sheets.')

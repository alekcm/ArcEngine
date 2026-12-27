# Regenerate browser-sized textures and card/token art from the supplied Witcher sources.
# Requires Pillow; run from the repository root.
import math
from PIL import Image, ImageDraw, ImageFilter, ImageStat
from pathlib import Path
root=Path('Witcher'); dst=Path('witcher/client/assets/models');dst.mkdir(parents=True,exist_ok=True)
models={'w-wolf':'Волк','w-cat':'Кот','w-bear':'Медведь','w-viper':'Змея','w-griffin':'Школа гриффона','w-ciri':'Цири','w-manticore':'Школа Мантикоры','w-alzur':'Альзур','w-ardea':'Ардея','w-gehira':'Гехира','w-otar':'Отар','w-philippa':'Филиппа',
'MON-01':'Арахас','MON-02':'Гарпия','MON-03':'Гнездо гулей','MON-04':'Туманник','MON-05':'Накеры','MON-06':'Архиспора','MON-07':'Баргест','MON-08':'Бес','MON-09':'Гриффон','MON-10':'Виверна','MON-11':'Полуденница','MON-12':'Волколак','MON-13':'Стига','MON-14':'Bruxa','MON-15':'Леший','MON-16':'Гнездо Утопленников','MON-17':'Экимма','MON-18':'Гнилец','MON-19':'Panitent','MON-20':'Водная баба','MON-21':'Мантикора','MON-22':'Полуночница','MON-23':'Ткачиха','MON-24':'Шептуха','MON-25':'Могильная баба','MON-26':'Brewess','MON-27':'Glustyworp','MON-28':'Yghern','MON-29':'Кощей','MON-30':'Тролль',
'LEG-GOLEM':'Голем','LEG-CYCLOPS':'Циклоп','LEG-TOAD':'Жаба','LEG-FIEND':'Frightener','LEG-UNSEEN':'Unseen Elder','LEG-ICEGIANT':'Ледяной великан','LEG-GAUNTER':'Гюнтер','LEG-KAYRAN':'Кейран','DAGON':'Дагон'}
def convert(src,out,maxsize=2048,quality=88):
 im=Image.open(src).convert('RGB'); im.thumbnail((maxsize,maxsize),Image.Resampling.LANCZOS); im.save(out,'JPEG',quality=quality,optimize=True)
for k,v in models.items():convert(root/'Материалы'/(v+'.jpg'),dst/(k+'.jpg'))
convert(root/'Прочее/Материал корабля.png',dst/'SHIP.jpg')
print('model materials',len(models)+1)
out=Path('witcher/client/art');out.mkdir(exist_ok=True)
for prefix,source in [('M-PORTAL','Портал'),('M-ULMA-AVALANCHE','Ulma Avalanch'),('M-ALZUR-LIGHTNING','Alzur Lightning'),('M-CHAOS-CONTROL','Контроль Хаоса'),('M-COUNTER-ATTACK','Контратака')]:
 convert(root/'Маги'/(source+'.jpg'),out/(prefix+'.jpg'),800)
for i,name in enumerate(['Даждьбог','Девана','Зоря','Марена','Стрибог'],1):convert(next((root/'Маги/Руны').glob('Руна '+name+'*')),out/f'MAGE-RUNE-{i:02}.jpg',800)
for i,p in enumerate(sorted((root/'Маги/Зелья магов').glob('*.jpg')),1):convert(p,out/f'MAGE-POTION-{i:02}.jpg',800)
print('mage potion art mapping:', [(i,p.name) for i,p in enumerate(sorted((root/'Маги/Зелья магов').glob('*.jpg')),1)])
tokens=Path('witcher/client/assets/tokens');tokens.mkdir(exist_ok=True)
for kind,name in {'wolf':'Жетон волка','cat':'Жетон кошки','bear':'Жетон медведя','viper':'Жетон змеи','griffin':'Жетон Грифона','ciri':'Жетон ласточки','manticore':'Метон мантикоры'}.items():convert(root/'Ведьмаки'/(name+'.jpg'),tokens/(kind+'.jpg'),512)
for kind,name in {'alzur':'Альзур','ardea':'Ардея','gehira':'Гехиро','otar':'Отар','philippa':'Филиппа'}.items():convert(root/'Маги'/(name+' иконка.jpg'),tokens/(kind+'.jpg'),512)
for kind,name in {'forest':'Loc-Forest','mountain':'Loc-Mountain','water':'Loc-Water','vuln-forest':'Weakness_Forest','vuln-mountain':'Weakness_Mountain','vuln-water':'Weakness_Water'}.items():convert(next((root/'Жетоны').glob('*'+name+'.jpg')),tokens/(kind+'.jpg'),512)
for kind,name in {'dagon':'Жетон Дагона','quest':'Квест иконка','ruin-city':'Жетон разрушенного города','ruin-tavern':'Жетон разрушенной таверны'}.items():convert(root/'Прочее'/(name+'.jpg'),tokens/(kind+'.jpg'),512)

# Round cardboard tokens use transparency outside their printed circular face. The quest
# token gets the same circular alpha as the others: it is a round chip on the board too, and
# a square sprite on a cylinder showed its black corners around the printed circle.
for f in tokens.glob('*.jpg'):
 im = Image.open(f).convert('RGBA')
 w, h = im.size
 mask = Image.new('L', (w * 4, h * 4))
 ImageDraw.Draw(mask).ellipse((1, 1, w * 4 - 2, h * 4 - 2), fill=255)
 im.putalpha(mask.resize((w, h), Image.Resampling.LANCZOS))
 im.save(f.with_suffix('.png'), optimize=True)
 f.unlink()

# Hunt tokens: the hunted monster's FACE on a round chip, with the gold coin as a small badge in
# a corner (the plain coin token neither named the monster nor read as a token). The face is cut
# from the printed small-card illustration (client/art/<ID>.webp, cut by tools/art.mjs); the coin
# badge is the gold coin face of the plain tracking token (tokens/hunt.png, no Witcher/ source).
hunt_coin = tokens / 'hunt.png'
if hunt_coin.exists():
    coin = Image.open(hunt_coin).convert('RGBA')
    bbox = coin.getbbox()
    if bbox:
        coin = coin.crop(bbox)
    art_dir = Path('witcher/client/art')
    S = 256
    made = 0
    for key in [k for k in models if k.startswith('MON-')]:
        art = Image.open(art_dir / (key + '.webp')).convert('RGB')
        w, h = art.size
        # The head of the creature sits in the upper half of the printed illustration.
        side = int(min(w, h) * 0.68)
        left = int(w * 0.5 - side * 0.5)
        top = int(h * 0.14)
        face = art.crop((left, top, left + side, top + side)).resize((S, S), Image.Resampling.LANCZOS)
        alpha = Image.new('L', (S * 4, S * 4), 0)
        ImageDraw.Draw(alpha).ellipse((2, 2, S * 4 - 3, S * 4 - 3), fill=255)
        alpha = alpha.resize((S, S), Image.Resampling.LANCZOS)
        token = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        token.paste(face, (0, 0), alpha)
        draw = ImageDraw.Draw(token)
        draw.ellipse((1, 1, S - 2, S - 2), outline=(58, 44, 28, 235), width=max(2, S // 48))
        draw.ellipse((S // 24, S // 24, S - S // 24, S - S // 24), outline=(196, 158, 92, 120), width=max(1, S // 90))
        # The coin badge: a dark felt ring under a small gold coin, clear of the face.
        cs = int(S * 0.34)
        pad = max(2, int(cs * 0.10))
        back = Image.new('RGBA', (cs + pad * 2, cs + pad * 2), (0, 0, 0, 0))
        ImageDraw.Draw(back).ellipse((0, 0, back.size[0] - 1, back.size[1] - 1), fill=(30, 24, 16, 225), outline=(214, 176, 106, 220), width=max(1, cs // 22))
        back.alpha_composite(coin.resize((cs, cs), Image.Resampling.LANCZOS), (pad, pad))
        token.alpha_composite(back, (S - back.size[0] - S // 40, S - back.size[1] - S // 40))
        token.save(tokens / ('hunt-' + key + '.png'), optimize=True)
        made += 1
    print('hunt tokens', made)
else:
    print('hunt tokens skipped: no', hunt_coin)

# The first five event cards depict the discoverable Skellige islands. The token is a round chip, so
# the painting is framed for it: only the painting is cut out (the card's parchment frame, its name
# band and the school emblem stay off), the sea around the island is carried out to the disc's edge
# as a blurred copy, and the painting itself sits a little inside — the islands used to be sliced by
# the round border when the whole card was squeezed into the disc.
def cut_painting(atlas, i):
    art = atlas.crop((579 * i + 12, 10, 579 * i + 486, 470))
    w, h = art.size
    px = art.load()
    sx = sy = n = 0
    for y in range(360, h):                     # the school emblem: a bright blue disc, bottom right
        for x in range(320, w):
            r, g, b = px[x, y]
            if b > r + 28 and 0.3 * r + 0.59 * g + 0.11 * b > 100:
                sx += x; sy += y; n += 1
    if n > 200:                                 # diffuse the emblem away: the sea is what the disc shows
        cx, cy, r = sx / n, sy / n, 88
        disc = [(x, y) for y in range(max(0, int(cy - r)), min(h, int(cy + r) + 1))
                for x in range(max(0, int(cx - r)), min(w, int(cx + r) + 1))
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r]
        for _ in range(90):
            for x, y in disc:
                near = [px[x + dx, y + dy] for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1))
                        if 0 <= x + dx < w and 0 <= y + dy < h]
                px[x, y] = tuple(sum(c[k] for c in near) // len(near) for k in range(3))
    return art

def island_face(art, S=512, fit=0.70):
    """The whole painting inside the round chip: the island is never cut by the border. 0.70 is the
    largest square that fits a disc, so not a single islet is lost. The picture sits in deep water of
    its own — one calm sea tone for every island chip, no frame, no painted ring around the artwork."""
    art = art.resize((S, S), Image.Resampling.LANCZOS)
    side = round(S * fit)
    near, deep = (46, 56, 60), (20, 27, 31)   # open water at the island's feet, darker at the rim
    n = 192
    c = (n - 1) / 2
    small = Image.new('RGB', (n, n))
    small.putdata([tuple(int(near[k] + (deep[k] - near[k]) * min(1.0, (math.hypot(x - c, y - c) / c / 0.98) ** 1.2))
                        for k in range(3)) for y in range(n) for x in range(n)])
    sea = small.resize((S, S), Image.Resampling.BICUBIC)
    land = art.resize((side, side), Image.Resampling.LANCZOS)
    mask = Image.new('L', (side * 4, side * 4), 0)
    ImageDraw.Draw(mask).ellipse((side * 4 * 0.02, side * 4 * 0.02, side * 4 * 0.98, side * 4 * 0.98), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(side * 4 * 0.13)).resize((side, side), Image.Resampling.LANCZOS)
    sea.paste(land, ((S - side) // 2, (S - side) // 2), mask)
    return sea

islands=Path('witcher/client/assets/islands'); islands.mkdir(exist_ok=True)
atlas=Image.open(root/'Скелиге/Скелиге events.jpg').convert('RGB')
for i in range(5):
 island_face(cut_painting(atlas,i)).save(islands/f'{31+i}.jpg',quality=90,optimize=True)

# The islands are joker locations (any terrain card sails there), and their chips stand on the board
# next to the printed joker symbol cut from the same card: water, a fir and mountains in one round
# sign — exactly what the card prints. It is a normal round token: 350 px, transparent outside the
# printed circle, like the forest/mountain/water chips.
joker_src=atlas.crop((945,428,1141,624)).resize((350,350),Image.Resampling.LANCZOS)
joker=Image.new('RGBA',(350,350),(0,0,0,0))
mask=Image.new('L',(350*4,350*4))
ImageDraw.Draw(mask).ellipse((2,2,350*4-3,350*4-3),fill=255)
joker.paste(joker_src.convert('RGB'),(0,0),mask.resize((350,350),Image.Resampling.LANCZOS))
# Only the printed circle's own dark rim: no gold ring painted around it.
ImageDraw.Draw(joker).ellipse((1,1,348,348),outline=(58,44,28,235),width=7)
joker.save(tokens/'joker.png',optimize=True)

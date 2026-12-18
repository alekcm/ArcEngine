# Regenerate browser-sized textures and card/token art from the supplied Witcher sources.
# Requires Pillow; run from the repository root.
from PIL import Image, ImageDraw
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

# Round cardboard tokens use transparency outside their printed circular face.
for f in tokens.glob('*.jpg'):
 im = Image.open(f).convert('RGBA')
 w, h = im.size
 if f.stem != 'quest':
  mask = Image.new('L', (w * 4, h * 4))
  ImageDraw.Draw(mask).ellipse((1, 1, w * 4 - 2, h * 4 - 2), fill=255)
  im.putalpha(mask.resize((w, h), Image.Resampling.LANCZOS))
 im.save(f.with_suffix('.png'), optimize=True)
 f.unlink()

# The first five event cards depict the discoverable Skellige islands.
islands=Path('witcher/client/assets/islands'); islands.mkdir(exist_ok=True)
atlas=Image.open(root/'Скелиге/Скелиге events.jpg').convert('RGB')
for i in range(5):
 atlas.crop((579*i,0,579*(i+1),500)).resize((512,442),Image.Resampling.LANCZOS).save(islands/f'{31+i}.jpg',quality=90,optimize=True)

"""Assemble verified live snapshots into a filterable workbook (requires XlsxWriter).
Usage: territory-report.py INPUT_DIR OUTPUT.xlsx  (include extra setups as Sx-yy-suffix.json)
"""

from pathlib import Path
import csv, json, subprocess, sys, tempfile
from collections import Counter
import xlsxwriter

src = Path(sys.argv[1])
files = sorted(src.glob("S*.json"))
data = [(f.stem, json.loads(f.read_text())) for f in files]
book = json.loads(Path("EU4/transcription/data/scenarios.json").read_text())
sc = {s["id"]: s for s in book["scenarios"]}
assert {id for id, _ in data if id in sc} == set(sc), "not all 32 base scenarios"
with tempfile.TemporaryDirectory() as tmp:
    tables = []
    for prog in ["territory-book", "territory-dnpr"]:
        out = Path(tmp) / (prog + ".csv")
        subprocess.run(
            [
                sys.executable,
                str(Path(__file__).with_name(prog + ".py")),
                str(src),
                str(out),
            ],
            check=True,
        )
        tables.append(list(csv.reader(out.open(encoding="utf-8-sig"))))
pr, dnpr = tables
info = []
all_rows = []
for run, t in data:
    sid = t["scenario"]
    room = t["room"]
    rows = {r["name"]: r for r in t["rows"]}
    assert len(rows) == len(t["rows"]), (run, "двойной владелец")
    assert set(rows) <= set(t["cities"]), (
        run,
        "место без инспектора",
        set(rows) - set(t["cities"]),
    )
    dn = t["dnpr"]
    ss = sc[sid]
    people = [r for r in t["mats"] if not t["mats"][r]["bot"]]
    bots = [r for r in t["mats"] if t["mats"][r]["bot"]]
    prcount = sum(r[1] == room for r in pr[1:])
    dncount = sum(r[1] == room for r in dnpr[1:])
    info.append(
        [
            run,
            room,
            t["year"],
            ", ".join(people),
            ", ".join(bots),
            ", ".join(d["realm"] for d in dn["printed"]),
            len(t["cities"]),
            prcount,
            dncount,
            ss["source"],
        ]
    )
    for n, c in sorted(t["cities"].items()):
        r = rows.get(n, {})
        political = (
            r.get("vassalRealm") if r.get("vassal") else r.get("npr") or r.get("owner")
        )
        assert political == c["owner"], (run, n, political, c["owner"])
        closed = (
            n in ss["rules"].get("closedProvinces", [])
            or c["area"] in ss["offLimitsAreas"]
        )
        assert not (closed and r), (run, "закрытое владение", n)
        all_rows.append(
            [
                run,
                room,
                n,
                c["area"],
                "вне игры" if closed else "в игре",
                "колониальная территория" if c.get("territory") else "провинция",
                r.get("owner", ""),
                r.get("npr", ""),
                r.get("vassalRealm", ""),
                (t["land"] or {}).get(n, ""),
                c["owner"] or "—",
            ]
        )
w = xlsxwriter.Workbook(sys.argv[2])
head = w.add_format(
    {
        "bold": True,
        "font_color": "white",
        "bg_color": "#24485B",
        "text_wrap": True,
        "valign": "vcenter",
    }
)
title = w.add_format(
    {
        "bold": True,
        "font_size": 18,
        "font_color": "white",
        "bg_color": "#24485B",
        "valign": "vcenter",
    }
)
body = w.add_format({"text_wrap": True, "valign": "vcenter", "font_size": 11})
green = w.add_format({"font_color": "#1B6447"})
a = w.add_worksheet("Как читать")
a.set_column(0, 0, 112)
a.set_row(0, 47)
a.write("A1", "EU4 · Стартовые территории", title)
notes = [
    "Проверены 32 базовых сценария четырёх книг. Для каждого создан отдельный сетевой стол. Дополнительные комнаты с суффиксом проверяют взаимоисключающие расстановки, а не новые сценарии.",
    "«Сценарии» — код реальной комнаты, состав игроков и обязательных ботов. Для DNPR включён рекомендованный состав. Если книжная раскладка предлагает выбор, базовая комната использует первую пару Нидерландов или Данию; альтернативы вынесены отдельно.",
    "«Державы и боты» — каждая стартовая провинция и колония по строке Provinces соответствующей страницы. Сверены название, тип владения, планшет и политический владелец в окне игры. Для вассала колонка «Держава» — сюзерен; в инспекторе показана вассальная держава. Два жетона на большой провинции не являются двумя городами.",
    "«DNPR» — сверка открытых провинций по гербам на соответствующей стороне карты и специальным указаниям сценария. Жетон под городом PR записан отдельно: он не передаёт город DNPR. Карточка державы с другим именем на столе не может второй раз присвоить город. Внекартовый главный флаг — не провинция.",
    "«Все места» — фактические строки инспектора; здесь есть и обычные NPR, и закрытые места. Сам по себе этот лист не является независимой сверкой непечатных механик. Пустой держатель не означает, что проверка пропущена. Для поселения на колониальной территории открывалось окно области.",
    "Метод: Chromium, настоящий клиент и сервер. Обход программно открывает игровой инспектор и читает его DOM. Эталон PR — транскрипции страниц, для повторных строк используется ссылка «same setup as in…». Эталон гербов — EU4/review/holdings-{1444,1618}.txt. Набор расстановок, сравнение и сборка отчёта — tools/audit/.",
    "Разночтения: Казань в S3-03 напечатана одновременно у России и PolandBot; оставлена России по стороне 1618 и уже принятой в проекте поправке. Для османской строки S2-01 использована карта 006-1: нумерованные области — влияние, не вассальные провинции. В S3-01 «Vlaanderen» означает Brugge согласно карте 011-1.",
    "Объём: стартовое территориальное владение. Аудит не подтверждает все варианты сценариев, события после старта, боевые показатели, доходы, размеры городов или весь остальной свод правил.",
]
for i, n in enumerate(notes, 1):
    a.set_row(i, 59)
    a.write(i, 0, n, body)


def sheet(name, header, values, widths):
    sh = w.add_worksheet(name)
    sh.freeze_panes(1, 2)
    sh.autofilter(0, 0, len(values), len(header) - 1)
    sh.set_row(0, 36)
    sh.write_row(0, 0, header, head)
    for i, width in enumerate(widths):
        sh.set_column(i, i, width)
    for i, row in enumerate(values, 1):
        sh.write_row(i, 0, row)
    return sh


sheet(
    "Сценарии",
    [
        "Расстановка",
        "Комната",
        "Сторона карты",
        "Игроки",
        "Обязательные боты",
        "Стартовые DNPR",
        "Мест открыто",
        "Города и вассалы PR",
        "Строк DNPR",
        "Страница книги",
    ],
    info,
    [18, 11, 12, 54, 28, 59, 13, 16, 14, 43],
)
sheet("Державы и боты", pr[0], pr[1:], [12, 11, 22, 23, 13, 15, 23, 43, 13])
sheet("DNPR", dnpr[0], dnpr[1:], [12, 11, 23, 25, 22, 22, 24, 24, 24, 14])
sheet(
    "Все места",
    [
        "Расстановка",
        "Комната",
        "Название",
        "Область",
        "На карте",
        "Тип места",
        "Держатель по правилам осады",
        "NPR",
        "Вассальная держава",
        "Жетон DNPR",
        "Инспектор: держава",
    ],
    all_rows,
    [18, 11, 23, 27, 13, 24, 23, 21, 22, 23, 24],
)
w.close()
print(
    "base:",
    [(sum(r[i] for r in info if r[0] in sc)) for i in (6, 7, 8)],
    "all:",
    [sum(r[i] for r in info) for i in (6, 7, 8)],
)

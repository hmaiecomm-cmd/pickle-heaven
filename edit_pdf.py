import fitz
from pathlib import Path

src = Path(r"C:\Users\hmai.ecomm\Downloads\顧好智慧場館_顧客資料與規則設定表_完整版.pdf")
out_dir = Path("output/pdf")
out_dir.mkdir(parents=True, exist_ok=True)
out = out_dir / "顧好智慧場館_顧客資料與規則設定表_已修改.pdf"

doc = fitz.open(src)
font = r"C:\Windows\Fonts\msjh.ttc"

values = {
    3: "紫色",
    5: "環河路152之2號",
    6: "環河路152之2號",
    7: "移除",
    8: "內附停車場，任何空地皆可停車",
    9: "移除",
    10: "移除",
    11: "移除",
    12: "無",
    13: "無休館日",
    15: "2",
    16: "A場、B場",
    17: "移除",
    18: "移除",
    19: "移除",
    20: "移除",
    24: "移除",
    25: "移除",
    27: "移除",
    28: "移除",
    30: "付款後",
    31: "移除",
    32: "移除",
    33: "移除",
    34: "移除",
    35: "移除",
    36: "依現行版本設定",
    37: "台風",
    41: "保留",
    43: "是",
    47: "移除", 48: "移除", 49: "移除", 50: "移除", 51: "移除",
    52: "移除", 53: "移除", 54: "移除", 55: "移除",
    56: "依取消日期設定",
    58: "名字、電話",
    59: "普通會員、VIP會員、點數會員",
    62: "普通會員14天；VIP會員30天",
    63: "保留",
    64: "移除", 65: "移除", 66: "移除", 67: "移除", 68: "移除",
    69: "藍新金流、LINE Pay",
    70: "移除",
    71: "移除", 72: "移除", 73: "移除",
    77: "移除", 78: "移除", 79: "移除", 80: "移除",
    82: "移除",
    83: "移除", 84: "移除", 85: "移除", 86: "移除", 87: "移除",
    88: "移除", 89: "移除", 90: "移除", 91: "移除", 92: "移除",
}
for n in range(93, 120):
    values[n] = "移除"
values[93] = "是，需串接DUPR"

note_by_num = {69: "需串接金流：藍新金流、LINE Pay。"}

def row_rect(page_no, n):
    # 10 rows per page, then 12 rows on page 2, 12 on page 3, etc.;
    # derive from the document's fixed table geometry.
    page = doc[page_no]
    first = 1 if page_no == 0 else (11 + (page_no - 1) * 12)
    idx = n - first
    top = (145.0 if page_no == 0 else 90.0) + idx * 37.0
    return fitz.Rect(38, top, 805, min(top + 37.0, 566))

def page_for(n):
    if n <= 10: return 0
    if n <= 22: return 1
    if n <= 34: return 2
    if n <= 46: return 3
    if n <= 58: return 4
    if n <= 70: return 5
    if n <= 82: return 6
    if n <= 94: return 7
    if n <= 106: return 8
    if n <= 114: return 9
    return 10

def cell_rect(page_no, n, col):
    page = doc[page_no]
    starts = {0: 1, 1: 11, 2: 23, 3: 35, 4: 47, 5: 59, 6: 71, 7: 83, 8: 95, 9: 107, 10: 115}
    idx = n - starts[page_no]
    top = (145.0 if page_no == 0 else 90.0) + idx * 37.0
    if col == "fill": return fitz.Rect(430, top + 1, 594, min(top + 36, 566))
    return fitz.Rect(594, top + 1, 805, min(top + 36, 566))

for n, text in values.items():
    pi = page_for(n)
    page = doc[pi]
    r = cell_rect(pi, n, "fill")
    if n == 3:
        page.draw_rect(r, color=(0.42, 0.18, 0.60), fill=(0.42, 0.18, 0.60), overlay=True)
        color = (1, 1, 1)
    else:
        color = (0.08, 0.08, 0.08)
    page.insert_textbox(r + (5, 4, -5, -3), text, fontname="msjh", fontfile=font,
                        fontsize=10 if len(text) < 13 else 8.3, color=color, align=0, overlay=True)

for n in range(1, 120):
    pi = page_for(n)
    page = doc[pi]
    r = cell_rect(pi, n, "note")
    # Remove template notes; preserve the original alternating row background.
    fill = (1, 1, 1) if ((n - 1) % 2 == 0) else (0.91, 0.95, 0.96)
    page.draw_rect(r, color=fill, fill=fill, overlay=True)
    if n in note_by_num:
        page.insert_textbox(r + (5, 5, -5, -3), note_by_num[n], fontname="msjh", fontfile=font,
                            fontsize=8.2, color=(0.08, 0.08, 0.08), overlay=True)

doc.save(out, garbage=4, deflate=True)
print(out)

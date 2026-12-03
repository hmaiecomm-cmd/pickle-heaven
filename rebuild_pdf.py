import fitz
from pathlib import Path

src = Path(r"C:\Users\hmai.ecomm\Downloads\顧好智慧場館_顧客資料與規則設定表_完整版.pdf")
out = Path("output/pdf/顧好智慧場館_顧客資料與規則設定表_依原稿刪題版.pdf")
out.parent.mkdir(parents=True, exist_ok=True)
doc = fitz.open(src)
new = fitz.open()
font = r"C:\Windows\Fonts\msjh.ttc"

delete = set([7,9,10,11,17,18,19,20,24,27,28,31,32,33,34,35,44,45,46] + list(range(47,56)) + list(range(64,69)) + [70] + [71,72,73] + list(range(77,81)) + [82] + list(range(83,93)) + list(range(94,120)))
values = {1:"大新店森林匹克",2:"DXD",3:"紫色",5:"環河路152之2號",6:"環河路152之2號",8:"內附停車場，任何空地皆可停車",12:"無",13:"無休館日",15:"2",16:"A場、B場",21:"平日離峰：10:00–16:00，NT$500\n平日尖峰：17:00–23:00，NT$800\n假日全天尖峰：NT$800",25:"保留",26:"保留",29:"保留",30:"付款後",36:"依現行版本設定",37:"台風",41:"保留",43:"是",56:"依取消日期設定",57:"LINE 登入",58:"名字、電話",59:"普通會員、VIP會員、點數會員",62:"普通會員14天；VIP會員30天",63:"保留",69:"藍新金流、LINE Pay",93:"是，需串接DUPR"}
notes = {69:"需串接金流：藍新金流、LINE Pay。"}

def bounds(n):
    if n <= 10: return 0, 1, 145.0
    if n <= 22: return 1, 11, 90.0
    if n <= 34: return 2, 23, 90.0
    if n <= 46: return 3, 35, 90.0
    if n <= 58: return 4, 47, 90.0
    if n <= 70: return 5, 59, 90.0
    if n <= 82: return 6, 71, 90.0
    if n <= 94: return 7, 83, 90.0
    if n <= 106: return 8, 95, 90.0
    if n <= 114: return 9, 107, 90.0
    return 10, 115, 90.0

for pno in range(len(doc)):
    srcpage = doc[pno]
    first = [n for n in range(1,120) if bounds(n)[0] == pno]
    keep = [n for n in first if n not in delete]
    head = 145.0 if pno == 0 else 90.0
    page = new.new_page(width=srcpage.rect.width, height=srcpage.rect.height)
    page.show_pdf_page(fitz.Rect(0,0,srcpage.rect.width,head), doc, pno, clip=fitz.Rect(0,0,srcpage.rect.width,head))
    for idx,n in enumerate(keep):
        _, start, top = bounds(n)
        orig_top = top + (n-start)*37.0
        clip = fitz.Rect(38, orig_top, 805, orig_top+37.0)
        target = fitz.Rect(38, head+idx*37.0, 805, head+(idx+1)*37.0)
        page.show_pdf_page(target, doc, pno, clip=clip)
        note_cell = fitz.Rect(594, head+idx*37.0+1, 805, head+(idx+1)*37.0-1)
        row_fill = (1, 1, 1) if ((idx % 2) == 0) else (0.91, 0.95, 0.96)
        page.draw_rect(note_cell, color=row_fill, fill=row_fill, overlay=True)
        if n in values:
            fill = fitz.Rect(430, head+idx*37.0+1, 594, head+(idx+1)*37.0-1)
            if n == 3:
                page.draw_rect(fill, color=(0.42,0.18,0.60), fill=(0.42,0.18,0.60), overlay=True)
                color=(1,1,1)
            else:
                color=(0.08,0.08,0.08)
            if n == 21:
                lines = values[n].split('\n')
                for li, line in enumerate(lines):
                    page.insert_text((fill.x0+5, fill.y0+12+li*10), line, fontname="msjh", fontfile=font, fontsize=6.0, color=color, overlay=True)
            else:
                page.insert_textbox(fill+(5,3,-5,-2), values[n], fontname="msjh", fontfile=font, fontsize=7.2 if len(values[n])>12 else 10, color=color, overlay=True)
        if n in notes:
            nr = fitz.Rect(594, head+idx*37.0+1, 805, head+(idx+1)*37.0-1)
            page.draw_rect(nr, color=(1,1,1), fill=(1,1,1), overlay=True)
            page.insert_textbox(nr+(5,5,-5,-3), notes[n], fontname="msjh", fontfile=font, fontsize=8.2, color=(0.08,0.08,0.08), overlay=True)
    page.show_pdf_page(fitz.Rect(0,560,srcpage.rect.width,srcpage.rect.height), doc, pno, clip=fitz.Rect(0,560,srcpage.rect.width,srcpage.rect.height))

new.save(out, garbage=4, deflate=True)
print(out)

from openpyxl import load_workbook
from openpyxl.styles import Font
from pathlib import Path

p=Path('outputs/顧好智慧場館_顧客資料與規則設定表.xlsx')
w=load_workbook(p); s=w['顧客填寫表']
source=[]
for r in range(10,s.max_row+1):
    cat=s.cell(r,3).value; item=s.cell(r,4).value; level=s.cell(r,6).value; note=s.cell(r,7).value
    for part in [x.strip() for x in str(item).replace('；','、').split('、') if x.strip()]:
        source.append([cat,part,'','確認適用對象、例外處理、負責人與最終版本。'])
for r in range(s.max_row,9,-1): s.delete_rows(r)
for i,row in enumerate(source,10):
    s.cell(i,2,f'{i-9:03d}');
    for j,val in enumerate(row,3): s.cell(i,j,val)
    s.row_dimensions[i].height=34
s['D9']='單一討論項目'; s['E9']='顧客填寫欄'; s['F9']='討論備註'
s.delete_cols(7,2)
s.column_dimensions['B'].width=10; s.column_dimensions['C'].width=18; s.column_dimensions['D'].width=34; s.column_dimensions['E'].width=24; s.column_dimensions['F'].width=58
s.auto_filter.ref=f'B9:F{9+len(source)}'; s.freeze_panes='A10'
s['B2'].font=Font(name='Microsoft JhengHei',size=20,bold=True,color='233B50')
s['B3'].font=Font(name='Microsoft JhengHei',size=14,italic=True,color='666666')
for row in s.iter_rows(min_row=9, max_row=9+len(source), min_col=2, max_col=8):
    for cell in row:
        cell.font=Font(name='Microsoft JhengHei',size=12,bold=(cell.row==9),color='FFFFFF' if cell.row==9 else '1F1F1F')
for r in range(10,10+len(source)):
    s.cell(r,4).font=Font(name='Microsoft JhengHei',size=11)
    s.cell(r,6).font=Font(name='Microsoft JhengHei',size=10)
for r in range(10,10+len(source)): s.row_dimensions[r].height=42
s.row_dimensions[9].height=36
w.save(p)
print(p)

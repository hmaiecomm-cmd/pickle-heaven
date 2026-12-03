from pathlib import Path
from openpyxl import load_workbook
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Table, TableStyle, Spacer, PageBreak
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

pdfmetrics.registerFont(TTFont('CJK','C:\\Windows\\Fonts\\kaiu.ttf'))
OUT=Path('outputs')/'顧好智慧場館_顧客資料與規則設定表_完整版.pdf'
N=colors.HexColor('#233B50'); B=colors.HexColor('#336B87'); L=colors.HexColor('#EAF2F5'); A=colors.HexColor('#FFF2CC'); G=colors.HexColor('#D9E1E5')
ss=getSampleStyleSheet(); ss.add(ParagraphStyle(name='T',fontName='CJK',fontSize=20,leading=27,textColor=N,alignment=TA_CENTER)); ss.add(ParagraphStyle(name='S',fontName='CJK',fontSize=12,leading=16,textColor=colors.HexColor('#555'),alignment=TA_CENTER)); ss.add(ParagraphStyle(name='H',fontName='CJK',fontSize=15,leading=20,textColor=N,spaceBefore=5,spaceAfter=6)); ss.add(ParagraphStyle(name='C',fontName='CJK',fontSize=14,leading=19)); ss.add(ParagraphStyle(name='CI',fontName='CJK',fontSize=11,leading=15)); ss.add(ParagraphStyle(name='CN',fontName='CJK',fontSize=9,leading=12,textColor=colors.HexColor('#333'))); ss.add(ParagraphStyle(name='CH',fontName='CJK',fontSize=14,leading=19,textColor=colors.white,alignment=TA_CENTER))
def P(x,head=False): return Paragraph(str(x).replace('&','&amp;'),ss['CH' if head else 'C'])
def footer(c,d):
 c.saveState(); c.setFont('CJK',7); c.setFillColor(colors.HexColor('#666')); c.drawString(10*mm,8*mm,'顧好智慧場館｜顧客資料與規則設定表'); c.drawRightString(287*mm,8*mm,f'第 {d.page} 頁'); c.restoreState()
wb=load_workbook('outputs/顧好智慧場館_顧客資料與規則設定表.xlsx',data_only=True); sh=wb['顧客填寫表']; rows=[]
for r in range(10,sh.max_row+1):
    category=sh.cell(r,3).value; item=sh.cell(r,4).value; level=sh.cell(r,6).value; note=sh.cell(r,7).value
    parts=[x.strip() for x in str(item).replace('；','、').split('、') if x.strip()]
    for part in parts:
        rows.append([sh.cell(r,2).value,category,part,level,note])
extra=[('個資與資料保存','會員資料用途、保存期限、查詢／更正／刪除流程','必填','需與隱私政策一致'),('帳號安全','管理員雙重驗證、密碼、停權與離職交接','需要討論','避免共用帳號'),('攝影機規範','錄影用途、保存期限、觀看權限、現場告示','使用時必填','涉及個資'),('發票與稅務','發票／收據、統編、載具、對帳與匯出','需要討論','財務窗口'),('第三方整合','LINE、金流、DUPR、API 授權與資料共享','使用時必填','指定資料負責人'),('商品取貨','取貨、寄送、出貨、退貨、瑕疵與退款','使用時必填','商品流程'),('備份與復原','資料備份頻率、保留期間、服務中斷聯絡人','需要討論','營運持續'),('未成年與安全','家長同意、運動傷害、遺失物、責任聲明','使用時必填','如適用'),('申訴與異常','重複付款、退款失敗、客訴與回覆時限','需要討論','指定處理人員'),('驗收與變更','測試帳號、測試日期、上線條件、後續變更流程','必填','正式上線前確認')]
for i,x in enumerate(extra,1): rows.append([f'X{i:02d}','補充規範：'+x[0],x[1],x[2],x[3]])
doc=SimpleDocTemplate(str(OUT),pagesize=landscape(A4),rightMargin=10*mm,leftMargin=10*mm,topMargin=10*mm,bottomMargin=15*mm)
st=[Paragraph('顧好智慧場館網站',ss['T']),Paragraph('顧客資料與規則設定表｜完整版',ss['S']),Spacer(1,4*mm)]
data=[[P('編號',1),P('資料分類',1),P('網站要填／要討論的項目',1),P('顧客填寫欄',1),P('討論備註',1)]]
for i,x in enumerate(rows,1):
    detail='確認適用對象、例外處理、負責人與最終版本。'
    data.append([P(f'{i:03d}'),P(x[1]),Paragraph(str(x[2]),ss['CI']),P(''),Paragraph(detail,ss['CN'])])
t=Table(data,colWidths=[14*mm,32*mm,92*mm,58*mm,74*mm],repeatRows=1); t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),B),('GRID',(0,0),(-1,-1),.35,G),('VALIGN',(0,0),(-1,-1),'MIDDLE'),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,L]),('BACKGROUND',(3,1),(3,-1),A),('ALIGN',(0,0),(0,-1),'CENTER'),('TOPPADDING',(0,0),(-1,-1),9),('BOTTOMPADDING',(0,0),(-1,-1),9)])); st.append(t)
doc.build(st,onFirstPage=footer,onLaterPages=footer); print(OUT)

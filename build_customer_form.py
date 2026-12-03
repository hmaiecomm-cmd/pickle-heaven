from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Border, Side, Alignment
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.utils import get_column_letter
from pathlib import Path

out = Path('outputs')
out.mkdir(exist_ok=True)
wb = Workbook()
ws = wb.active
ws.title = '顧客填寫表'
overview = wb.create_sheet('建置項目總覽')
rules = wb.create_sheet('規則討論清單')

navy='233B50'; blue='336B87'; gray='F2F2F2'; amber='FFF2CC'; white='FFFFFF'
thin=Side(style='thin', color='E0E0E0')

def style_sheet(sh, title, subtitle, last_col):
    sh.sheet_view.showGridLines = False
    sh.column_dimensions['A'].width = 3
    sh['B2']=title; sh['B2'].font=Font(name='Microsoft JhengHei', size=14, bold=True, color=navy)
    sh['B2'].border=Border(bottom=Side(style='thin', color=blue))
    for col in range(3,last_col+1): sh.cell(2,col).border=Border(bottom=Side(style='thin', color=blue))
    sh['B3']=subtitle; sh['B3'].font=Font(name='Microsoft JhengHei', size=10, italic=True, color='666666')
    sh.row_dimensions[4].height=8

style_sheet(ws,'顧好智慧場館網站｜顧客資料與規則設定表','顧客填寫表',7)
ws['B5']='填寫說明'; ws['C5']='請在「顧客填寫欄」填入資料；不適用請填「不使用」。灰色欄位為系統或雙方討論用。'
ws['B6']='場館／品牌名稱'; ws['B7']='填寫人與日期'
for r in range(5,8):
    ws.cell(r,2).fill=PatternFill('solid',fgColor=gray); ws.cell(r,2).font=Font(name='Microsoft JhengHei',bold=True)
    ws.cell(r,3).fill=PatternFill('solid',fgColor=gray)
headers=['編號','資料分類','網站要填／要討論的項目','顧客填寫欄','必填程度','備註／範例']
for c,h in enumerate(headers,2):
    cell=ws.cell(9,c,h); cell.fill=PatternFill('solid',fgColor=navy); cell.font=Font(name='Microsoft JhengHei',bold=True,color=white); cell.alignment=Alignment(horizontal='center',vertical='center',wrap_text=True)
data=[
('A01','基本資料','場館名稱、Logo、主色、封面圖','必填','前台、付款品名、通知'),('A02','基本資料','地址、地圖定位、樓層、入口與停車','必填','預約頁與到場說明'),('A03','基本資料','電話、Email、客服時間','必填','客服窗口'),('A04','基本資料','營業時間、休館日、場館介紹與注意事項','必填','首頁與預約頁'),
('B01','場地設定','場地數量、名稱、類型、容量、照片','必填','例如 A 場、B 場'),('B02','場地設定','各場地開放／不可預約時段','必填','依星期或日期'),('B03','場地設定','尖峰／離峰時段與價格','必填','每面場每小時'),('B04','場地設定','維護、清潔、封場排程','建議','週期與例外日期'),
('C01','預約規則','可提前幾天預約、開打前幾分鐘截止','必填','可依會員等級不同'),('C02','預約規則','每人每日／每週上限、每筆最短／最長時數','必填','沒有上限也請寫明'),('C03','預約規則','付款期限、預約成立條件、連續／跨場預約','必填','付款後成立或暫留'),('C04','預約規則','改期、遲到、未到、提早離場處理','需要討論','需寫成對外規則'),
('D01','取消退款','取消截止時間與各區間退款比例','必填','原付款退款或退點數'),('D02','取消退款','雨天、停電、故障、場館取消的處理','必填','誰判定、如何通知'),('D03','取消退款','退款時間、人工審核、取消後是否釋出時段','需要討論','避免退款爭議'),
('E01','課程／活動','是否啟用課程、球敘、活動報名','必填','使用／不使用'),('E02','課程／活動','活動名稱、教練、日期、場地、名額、價格','使用時必填','單次或系列'),('E03','課程／活動','報名截止、候補、最低開班、退課／缺席規則','使用時必填','與場地規則分開確認'),
('F01','會員制度','登入方式、會員必填資料、會員等級','必填','Google／LINE 等'),('F02','會員制度','折扣、升降級、提前預約天數、有效期限','需要討論','普通／Premium／VIP'),('F03','會員制度','黑名單、限制預約／報名的條件與解除方式','需要討論','誰可操作'),('F04','會員制度','隱私政策、預約條款、退款條款與同意版本','必填','需提供正式文字'),
('G01','付款與帳務','付款方式、付款逾時、發票／收據欄位','必填','LINE Pay、信用卡等'),('G02','付款與帳務','點數、票券、儲值方案、優惠券規則','需要討論','折抵、退款回補、有效期'),
('H01','通知與客服','LINE／Email／SMS 啟用與官方帳號','必填','預約與付款通知'),('H02','通知與客服','預約成立、取消、退款、活動異動通知內容','必填','提供語氣與客服資訊'),
('I01','門禁與設備','門禁、密碼提前／失效時間、備援流程','選配','付款後進場'),('I02','門禁與設備','照明、風扇、攝影機、喇叭與自動化規則','選配','預約前開、結束後關'),('J01','商品與庫存','商品、價格、庫存、取貨／出貨、退款','選配','購物車與商品訂單'),('K01','DUPR／賽事','是否串接、分級、報名資格、成績同步','選配','賽事需求'),('L01','內容與行銷','Banner、公告、FAQ、SEO、推播同意與受眾','建議','文字、圖片、連結'),('M01','後台與報表','管理員／櫃檯／教練／財務角色與權限','必填','退款核准與敏感資料'),('M02','後台與報表','營收、預約率、會員成長等報表需求','需要討論','統計期間'),('N01','例外與驗收','資料保留、刪帳、申訴、上線驗收負責人與日期','必填','含測試情境')]
for i,row in enumerate(data,10):
    vals=[row[0],row[1],row[2],'',row[3],row[4]]
    for j,v in enumerate(vals,2):
        cell=ws.cell(i,j,v); cell.font=Font(name='Microsoft JhengHei',size=10); cell.alignment=Alignment(vertical='center',wrap_text=True); cell.border=Border(bottom=thin)
    ws.cell(i,6).fill=PatternFill('solid',fgColor=amber)
    ws.row_dimensions[i].height=30
for col,width in {'B':10,'C':16,'D':38,'E':28,'F':14,'G':30}.items(): ws.column_dimensions[col].width=width
dv=DataValidation(type='list',formula1='"未填寫,已確認,不使用,待討論"'); ws.add_data_validation(dv); dv.add(f'F10:F{9+len(data)}'); ws.freeze_panes='A10'; ws.auto_filter.ref=f'B9:G{9+len(data)}'

style_sheet(overview,'建置項目總覽','依網站現有功能整理的顧客資料需求',8)
ov=[['模組','顧客要提供的內容','必填／選填','網站用途','未決定的風險','建議順序','完成狀態'],['場館基本資料','名稱、Logo、地址、電話、Email、營業時間、介紹','必填','首頁、預約、通知','資訊不完整','第一優先',''],['場地與價格','場地、容量、開放時段、尖峰離峰、會員價','必填','預約與價格計算','預約或價格錯誤','第一優先',''],['預約規則','提前天數、截止、時數、付款期限、改期、遲到未到','必填','預約流程','營運爭議','第一優先',''],['取消退款','截止、比例、特殊狀況、退款方式','必填','取消與退款','退款爭議','第一優先',''],['課程／活動','活動、名額、價格、報名截止、候補、退課','使用時必填','報名與通知','報名邏輯不一致','第二優先',''],['會員制度','登入、等級、折扣、限制、條款','必填','會員與權限','價格或權限錯誤','第二優先',''],['付款與帳務','付款方式、逾時、發票、點數、優惠券','必填','結帳、訂單、報表','帳務不清','第二優先',''],['通知與客服','官方帳號、通知事件、客服時間','必填','LINE／Email／SMS','收不到通知','第二優先',''],['門禁與設備','門禁、密碼、設備、自動化、備援','選配','進場與智慧控制','無法進場或誤動作','第三優先',''],['商品與庫存','商品、價格、庫存、取貨／出貨','選配','購物車與訂單','超賣或取貨爭議','第三優先',''],['DUPR／賽事','串接、分級、資格、成績規則','選配','賽事與會員','分級不符需求','第三優先',''],['內容與行銷','Banner、公告、FAQ、SEO、推播','建議','首頁與會員溝通','內容空白','第四優先',''],['後台與報表','角色權限、退款核准、操作紀錄、指標','必填','後台管理','權限或追責問題','第四優先',''],['例外與驗收','雨天、停電、故障、刪帳、驗收','必填','客服與上線','只能臨時決定','第四優先','']]
for r,row in enumerate(ov,5):
    for j,v in enumerate(row,2):
        cell=overview.cell(r,j,v); cell.font=Font(name='Microsoft JhengHei',size=10,bold=(r==5),color=white if r==5 else '1F1F1F'); cell.fill=PatternFill('solid',fgColor=navy if r==5 else 'FFFFFF'); cell.alignment=Alignment(vertical='center',horizontal='center' if r==5 else 'left',wrap_text=True); cell.border=Border(bottom=thin)
    overview.row_dimensions[r].height=42
for col,width in {'B':20,'C':34,'D':15,'E':28,'F':24,'G':14,'H':14}.items(): overview.column_dimensions[col].width=width
dv=DataValidation(type='list',formula1='"未開始,資料準備中,待討論,已確認"'); overview.add_data_validation(dv); dv.add('H6:H19'); overview.freeze_panes='A6'; overview.auto_filter.ref='B5:H19'

style_sheet(rules,'規則討論清單','建議與顧客逐項確認，避免上線後修改核心流程',8)
rr=[['討論主題','需確認的問題','建議填寫方式','目前決定','負責人','截止日期','備註'],['營業時間','每天幾點到幾點可預約？休館日？','星期別＋例外日期','','','',''],['價格','尖峰／離峰如何定義？每面場多少？','時段＋價格','','','',''],['預約提前','一般／點數／VIP 可提前幾天？','天數','','','',''],['預約截止','開打前幾分鐘停止？','分鐘數','','','',''],['付款逾時','多久未付款釋出？','分鐘數','','','',''],['取消退款','72／48／24 小時各退多少？退原付款或點數？','區間＋比例／方式','','','',''],['天候取消','誰判定？如何通知？','判定人＋渠道','','','',''],['未到場','遲到、未到、提早離場如何收費？','規則文字','','','',''],['活動退課','何時可取消？可轉讓／候補嗎？','截止＋比例＋候補','','','',''],['會員折扣','等級、折扣、升降級、有效期？','等級＋條件','','','',''],['通知','哪些事件用 LINE／Email／SMS？','事件＋渠道','','','',''],['門禁','密碼何時發送、何時失效？','提前／延後分鐘','','','',''],['設備','預約前開燈、結束後關燈嗎？','條件＋動作','','','',''],['故障備援','誰能人工處理？是否退款？','SOP＋權限','','','',''],['個資條款','誰提供隱私、預約、退款條款？','文件版本＋日期','','','',''],['後台權限','老闆／櫃檯／教練／財務能做什麼？','角色＋權限','','','',''],['上線驗收','誰驗收？測試哪些情境？何時上線？','姓名＋日期＋清單','','','','']]
for r,row in enumerate(rr,5):
    for j,v in enumerate(row,2):
        cell=rules.cell(r,j,v); cell.font=Font(name='Microsoft JhengHei',size=10,bold=(r==5),color=white if r==5 else '1F1F1F'); cell.fill=PatternFill('solid',fgColor=navy if r==5 else 'FFFFFF'); cell.alignment=Alignment(vertical='center',horizontal='center' if r==5 else 'left',wrap_text=True); cell.border=Border(bottom=thin)
    rules.row_dimensions[r].height=34
for col,width in {'B':18,'C':36,'D':28,'E':28,'F':14,'G':14,'H':24}.items(): rules.column_dimensions[col].width=width
dv=DataValidation(type='list',formula1='"未決定,已確認,不適用,需補資料"'); rules.add_data_validation(dv); dv.add('E6:E22'); rules.freeze_panes='A6'; rules.auto_filter.ref='B5:H22'

for sh in wb.worksheets:
    sh.sheet_properties.pageSetUpPr.fitToPage=True
    sh.page_setup.orientation='landscape'; sh.page_setup.fitToWidth=1; sh.page_setup.fitToHeight=0
    sh.sheet_view.zoomScale=90
wb.save(out/'顧好智慧場館_顧客資料與規則設定表.xlsx')
print(out/'顧好智慧場館_顧客資料與規則設定表.xlsx')

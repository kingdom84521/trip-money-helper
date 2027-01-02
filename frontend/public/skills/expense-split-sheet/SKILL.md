---
name: "expense-split-sheet"
description: "Add shared-expense tracking to a Google Sheet: who paid, who shares, bank exchange rate saved per expense, charts, who owes whom, and settling early in local currency. Use for 分帳, 記帳分攤, 誰要給誰多少錢, 用日圓結清, trip or group expenses, or splitting a foreign-currency bill."
---

# Shared expenses -> Google Sheet

The result is ONE visible tab, 「消費紀錄」, holding everything:
- top (frozen): settlement, who gives whom how much, and one-tick repayment
- below: one row per expense
- right of the table: spending totals and charts

A hidden tab 「計算」 holds the helper numbers and the exchange-rate table. Never give the settlement or the charts a visible tab of their own.

Keep the text in Traditional Chinese. Before writing, read the instructions of your own Google Sheets tool or skill, if you have one. If the group already has a spreadsheet (for example a trip sheet), add the tabs there instead of creating a new file.

The examples use 5 members, TWD as home currency and JPY as local currency. For other cases change the row ranges, member columns, currency names and the currency code together. For several foreign currencies, keep one rate table per currency and let the script pick the matching one.

## First question: did the user come from the travel app?

Ask this before anything else, unless the conversation already answers it: 「你是從旅遊錢錢助手 app 過來的嗎？」 The app is https://kingdom84521.github.io/trip-money-helper/ and it creates its own Google Sheets.

If the answer is no, skip this section and continue as usual.

If the answer is yes, ask for these together, in one message:

1. **The link to the spreadsheet the app created.** Tell the user where it is: open the trip in the app, and on the 「行程」 page press 「在試算表填行程」, then copy the address. For a trip shared with others, the person who set it up has the link. Without the link, do not create a new spreadsheet: the app would not read it.
2. **Every permission the whole job needs**, so that nobody has to come back for a second one:
   - Google Sheets and Google Drive connected to the Google account the app uses, or 「編輯者」 access to that spreadsheet for the connected account
   - whether existing rows may be changed, or only new ones added

Then open the link and read the tab names, hidden tabs included. If the spreadsheet cannot be opened or edited, say which permission is missing. If you have no way to write to Google Sheets at all, list the expenses one by one (date, item, category, amount, currency, payment method, who paid, who shares) so that the user can enter them in the app; pasted rows would not count. If it has neither 「行程」 nor 「資料_消費」, it is the wrong file: say so and ask for the link again.

### Working in the app's spreadsheet

The app already records expenses, works out who owes whom and handles repayments. Do not build 「消費紀錄」 or 「計算」 in its spreadsheet, and do not add another script. Skip sections 1 to 8 and do only what the user asks for.

**A shared trip is a small database.** Every record is one row in a hidden tab whose name starts with 「資料_」. The tabs people see (「分帳消費」, 「分帳付款」, 「分帳還錢」, 「分帳結果」, the members in 「分帳設定」, and in an older file 「消費紀錄」, 「付款紀錄」 and 「分帳」) only show those records through formulas. Never type into them: it breaks the formulas and is not counted. Write to the hidden tabs instead, and keep them hidden.

If the file has expense tabs but no 「資料_消費」, the trip has not been moved to the current version. Ask the person who set it up to open the trip in the app and press 「選試算表」 once, then continue.

#### Tables

Row 1 holds the column names. Find each column by its name, not by its position.

| Table | Columns to fill |
|---|---|
| 資料_消費 | 代號, 日期, 項目, 類別, 金額, 幣別, 付款方式, 誰先付, 怎麼結, 哪一站 |
| 資料_分攤 | 代號, 消費, 成員, 多出, 多出的幣別 |
| 資料_付款 | 代號, 消費, 誰付, 日期, 金額, 幣別, 付款方式 |
| 資料_還錢 | 代號, 日期, 誰給, 給誰, 金額, 幣別, 怎麼給 |

- **代號** is the number of a record. Records point to each other with it: 誰先付, 成員, 誰付, 誰給 and 給誰 hold the 代號 of a person in 「資料_成員」, never a name; 消費 holds the 代號 of the expense.
- **New 代號**: in each table, take the largest 代號 in it, add 100, and count up from there. The gap keeps your numbers apart from records that people are adding in the app at the same moment.
- **Leave every other column empty**, above all 列 (the app puts the record into the visible tab and fills it in), 匯率 and 匯率來源 (the app looks up the rate of that date), 有人要多出 and 誰說有人要多出.
- 代號 and 金額 are plain numbers, 日期 is a date such as `2027/2/21`, and everything else is text exactly as listed below.
- 類別 and 怎麼給 must be one of 「消費類別」 and 「還錢方式」 in 「分帳設定」. 幣別 is the currency name there without the code, such as 日圓 or 台幣. 付款方式 is 現金 or 刷卡. In an older file without 「分帳設定」, use the values of the existing records.
- 哪一站 is the 地點 of the itinerary row where the money was spent, or empty.

#### One expense

1. One row in 「資料_消費」. How it was paid decides two columns:
   - One person paid: 誰先付 = that person, 怎麼結 empty.
   - Everybody paid their own part on the spot: 誰先付 empty, 怎麼結 = 「當場結清」.
   - Several people paid, or people will say later what they paid: 誰先付 empty, 怎麼結 = 「大家認領」, and one row in 「資料_付款」 for each payment that is known. Give it a 項目 that no other 「大家認領」 expense has.
2. One row in 「資料_分攤」 for every person who shares it, the payer too if they take part. Without these rows the expense is not counted. 多出 and 多出的幣別 are only for someone who agreed to pay more than the others: how much more, and in which currency. What is left is split equally.

Write the 「資料_分攤」 and 「資料_付款」 rows first and the 「資料_消費」 row last, so that the app never sees half an expense. Add rows at the end of a table, with an append function if your tool has one; never insert, sort or move rows.

Example, with 小明 = 1 and 小華 = 2 in 「資料_成員」 and 12 as the largest 代號 in 「資料_消費」 (30 in 「資料_分攤」): dinner for 3,000 yen in cash, paid by 小明 and shared by both.

| Table | Row |
|---|---|
| 資料_分攤 | 代號 130, 消費 112, 成員 1 |
| 資料_分攤 | 代號 131, 消費 112, 成員 2 |
| 資料_消費 | 代號 112, 日期 2027/2/21, 項目 晚餐, 類別 餐飲, 金額 3000, 幣別 日圓, 付款方式 現金, 誰先付 1 |

#### Check

Ask the user to open the trip in the app; it reads the spreadsheet about every minute while it is open. Then read your rows again. **列 filled in means the record is accepted** and now shows in the visible tab. Still empty means that something is missing or does not match; in a file with 「分帳結果」, that tab also names it, such as 「資料_消費 代號 112」. Correct your own row, nothing else.

#### Limits

- Never guess who paid or who shares. Do not write those expenses; list them for the user and ask.
- Before writing, compare date, item and amount with the existing records, so that nothing is recorded twice.
- Never change or delete a record whose 列 is filled in. Corrections, deletions and paying off particular expenses are done in the app.
- Never add, rename or remove people. Everybody joins through the link of the trip and changes their own name in the app. If a person is missing from 「資料_成員」, they have to join first.
- Never touch 「資料_成員」, 「資料_結清」 or 「資料_結果」, and never rename, show, delete or rearrange a 「資料_」 tab or its columns.
- These are still typed by people, so they may be edited when asked: 消費類別, 還錢方式 and the currency and rate settings in 「分帳設定」, and the itinerary tabs.
- **A trip of one person** has nothing to split and no 「資料_」 tabs. If others join, the user presses 「找朋友一起」 in the settings of the app.
- The file whose name ends with 「我的花費」 is a private copy written by the phone. Changes made there do not go back to the phone, so new personal expenses must be entered in the app.
- Never delete, rename or rearrange the app's own tabs, and never touch the hidden columns 「網站代號」 and 「網站備份」.

## 1. Collect

Take from the existing tabs: members, currencies, travel dates, known expenses with their order dates.

Do not hold up the work for missing details:
- Names unknown: use 「成員 1」, 「成員 2」... and say that they need changing.
- Payer unknown: leave it empty. Never guess from whose account or screenshot an order came. The status column shows that it is not counted yet.
- Split unknown: follow the split the spreadsheet already uses, otherwise split equally, and say which one was used.

In a link-shared file, do not add full names, booking codes or account details that are not already there, unless the user gives them for this sheet.

## 2. Settlement, rows 1-8 of 「消費紀錄」

Putting it above the records keeps it safe when a record is deleted or sorted. Freeze rows 1-9.

| Place | Content |
|---|---|
| A1:G1, H1:P1 | Titles: 分帳結算; 誰要給誰多少錢（給完打勾，會自動記成一筆還錢） |
| Q1, R1, S1 | 台銀現金賣出; latest cash rate; text with the latest 即期賣出 and its date |
| A2:G2 | 成員, 結果, 已經先付, 應該分擔, 已還（收到是負數）(E:F merged), 差額 (G) |
| H2:P2 | 誰給 (H:I merged), 給誰 (J), 用台幣給 (K:L), 用日圓給 (M:N), 已給日圓 (O), 已給台幣 (P) |
| Q2:S8 | Short instructions: which rate is used when, and the three ways to settle |
| A3:A7 | Member names, yellow; the only place where names are typed |
| O3:P7 | Checkboxes |
| A8 | How many records are incomplete, and 目前不用互相給錢 when nobody owes |

Row 3, copied down to row 7 as normal per-row formulas:

```
R1 =IFERROR(INDEX('計算'!$AJ$3:$AJ$340,COUNT('計算'!$AG$3:$AG$340)),"")
B3 =IF(ABS(G3)<0.5,"已經打平",IF(G3>0,"可以收回 ","還要付 ")&TEXT(ABS(G3),"#,##0")&" 元")
C3 =SUMIFS($H$10:$H$309,$J$10:$J$309,$A3,$C$10:$C$309,"<>還錢",$R$10:$R$309,"可以計算")+SUMIFS($P$10:$P$309,INDEX($K$10:$O$309,0,ROW()-2),TRUE,$J$10:$J$309,"當場結清",$C$10:$C$309,"<>還錢",$R$10:$R$309,"可以計算")
D3 =SUMIFS($P$10:$P$309,INDEX($K$10:$O$309,0,ROW()-2),TRUE,$C$10:$C$309,"<>還錢",$R$10:$R$309,"可以計算")
E3 =SUMIFS($H$10:$H$309,$J$10:$J$309,$A3,$C$10:$C$309,"還錢",$R$10:$R$309,"可以計算")-SUMIFS($P$10:$P$309,INDEX($K$10:$O$309,0,ROW()-2),TRUE,$C$10:$C$309,"還錢",$R$10:$R$309,"可以計算")
G3 =ROUND(C3-D3+E3,2)+0
H3 =IFERROR(INDEX('計算'!T$3:T$7,ROW()-2)&"","")
J3 =IFERROR(INDEX('計算'!U$3:U$7,ROW()-2)&"","")
K3 =IF($H3="","",INDEX('計算'!$V$3:$V$7,ROW()-2))
M3 =IF($H3="","",LET(r,INDEX('計算'!$AE$3:$AE$7,MATCH($H3,$A$3:$A$7,0)),IF(ISNUMBER(r),ROUND($K3/r,0),"")))
```

## 3. Records, header in row 9, data in rows 10-309

| Column | Header | Content |
|---|---|---|
| A | 日期 | Filled in by the script when empty |
| B | 項目 | Text |
| C | 類別 | Dropdown: 機票, 住宿, 餐飲, 交通, 門票活動, 購物, 還錢, 其他 |
| D, E | 金額, 幣別 | Original amount; dropdown 日圓, 台幣 |
| F | 付款方式 | Dropdown 現金, 刷卡; empty counts as cash |
| G | 當下匯率 | Fixed number for BOTH currencies, written by the script, editable; the cell note says which rate and which day |
| H, I | 台幣金額, 日圓金額 | Formulas |
| J | 誰先付 | Dropdown from '計算'!X3:X8 (members and 當場結清) |
| K:O | Member names | Checkboxes; header `=INDEX($A$3:$A$7,COLUMN()-10)` |
| P, Q | 每人分擔（元）, 每人分擔（日圓） | Formulas |
| R | 狀態 | Formula; red when incomplete |
| S | 備註 | Text |

```
H10 =IF(OR(D10="",E10=""),"",IF(E10="日圓",IF(ISNUMBER(G10),D10*G10,""),D10))
I10 =IF(OR(D10="",E10=""),"",IF(E10="日圓",D10,IF(ISNUMBER(G10),D10/G10,"")))
P10 =IF(AND(ISNUMBER(H10),COUNTIF(K10:O10,TRUE)>0),H10/COUNTIF(K10:O10,TRUE),"")
Q10 =IF(AND(ISNUMBER(I10),COUNTIF(K10:O10,TRUE)>0),I10/COUNTIF(K10:O10,TRUE),"")
R10 =IF(D10="","",IF(NOT(ISNUMBER(D10)),"金額不是數字",IF(E10="","還沒選幣別",IF(NOT(ISNUMBER(G10)),"缺匯率",IF(J10="","還沒選誰先付",IF(AND(COUNTIF($A$3:$A$7,J10)=0,J10<>"當場結清"),"付款人不在名單",IF(COUNTIF(K10:O10,TRUE)=0,"還沒選誰要分",IF(AND(C10="還錢",J10="當場結清"),"還錢要選給錢的人","可以計算"))))))))
```

Only rows with 「可以計算」 count. An incomplete record must be visible, never silently left out. Do not use ARRAYFORMULA.

**Unequal split**: several records, one per amount. **Card payment**: when the statement arrives, the bank's real rate can replace the number in G.

## 4. Exchange rates: Bank of Taiwan, looked up by the date of each expense

A market rate (GOOGLEFINANCE) is a mid rate nobody can actually buy at, about 2% too low for cash. Use the bank's posted rates, seen from the customer's side:

| Situation | Rate |
|---|---|
| Paid in yen cash | 現金賣出 (the bank sells cash to the customer) |
| Yen charged to a card | 即期賣出 (closest to the card; foreign transaction fee not included) |
| Home-currency expense converted to yen | 現金賣出, because it will be repaid in yen cash |
| Leftover yen sold back to the bank | 現金買入; not an expense, so not used here |

- The date decides the rate, not the moment of typing, so expenses can be entered days later. On weekends and holidays use the last business day and say so in the note.
- If the group overwrites R1 with the rate they really exchanged at, use that for cash and home-currency rows.
- The bank's own site answers automated requests from Google with a human check. Do not work around it. FinMind publishes the same rates through a free open interface; compare a few days with the bank's page before relying on it.
- The rates are one set per business day, not minute by minute. Say so.
- IMPORTDATA needs a one-time 「允許存取」 in the spreadsheet. Ask the user before pressing it.

Rate table in 「計算」, header in AG2:AL2 (日期, 幣別, 現金買入, 現金賣出, 即期買入, 即期賣出), one spilling formula in AG3. Set start_date a few weeks before the first expense:

```
=IFERROR(LET(r,TOROW(IMPORTDATA("https://api.finmindtrade.com/api/v4/data?dataset=TaiwanExchangeRate&data_id=JPY&start_date=2026-12-01&end_date="&TEXT(TODAY()+1,"yyyy-mm-dd")),1),g,WRAPROWS(CHOOSECOLS(r,SEQUENCE(1,COLUMNS(r)-2,3)),6),MAP(g,LAMBDA(x,IFERROR(DATEVALUE(REGEXEXTRACT(x&"","\d{4}-\d{2}-\d{2}")),IFERROR(VALUE(REGEXEXTRACT(x&"",":([\d.]+)")),"JPY"))))),"")
```

## 5. Hidden tab 「計算」

Rows 3-7, one per member:

```
J3  =MAX(0,-'消費紀錄'!$G3)      K3 =MAX(0,'消費紀錄'!$G3)
L3  =SUM(J$3:J3)                 M3 =SUM(K$3:K3)
N3:R7 =MAX(0,MIN($L3,INDEX($M$3:$M$7,COLUMN()-13))-MAX($L3-$J3,INDEX($M$3:$M$7,COLUMN()-13)-INDEX($K$3:$K$7,COLUMN()-13)))
S3  =IFERROR(MIN(FILTER({1,2,3,4,5},$N3:$R3>=0.5)),1)
W3  =IF($K3>=0.5,COUNTIF($K$3:$K3,">=0.5"),0)
T3  =IF($J3>=0.5,'消費紀錄'!$A3,IF($W3=0,"",IF(ISNUMBER(INDEX($Z$3:$Z$27,$W3)),INDEX('消費紀錄'!$A$3:$A$7,INDEX($Z$3:$Z$27,$W3)),"")))
U3  =IF($J3>=0.5,INDEX('消費紀錄'!$A$3:$A$7,$S3),IF($T3="","",INDEX('消費紀錄'!$A$3:$A$7,INDEX($AA$3:$AA$27,$W3))))
V3  =IF($J3>=0.5,INDEX($N3:$R3,$S3),IF($T3="","",INDEX($AB$3:$AB$27,$W3)))
X3:X7 member names, X8 當場結清
Z3  =LET(m,$N$3:$R$7,v,FLATTEN(m),p,FLATTEN(MAP(m,LAMBDA(c,ROW(c)-2))),q,FLATTEN(MAP(m,LAMBDA(c,COLUMN(c)-13))),f,FLATTEN(MAP(m,LAMBDA(c,INDEX($S$3:$S$7,ROW(c)-2)))),IFERROR(FILTER(HSTACK(p,q,v),v>=0.5,q<>f),""))
AD3 yen balance =SUMIFS('消費紀錄'!$I$10:$I$309,'消費紀錄'!$J$10:$J$309,'消費紀錄'!$A3,'消費紀錄'!$R$10:$R$309,"可以計算")-SUMIFS('消費紀錄'!$Q$10:$Q$309,INDEX('消費紀錄'!$K$10:$O$309,0,ROW()-2),TRUE,'消費紀錄'!$J$10:$J$309,"<>當場結清",'消費紀錄'!$R$10:$R$309,"可以計算")
AE3 rate for paying in yen =LET(t,'消費紀錄'!$G3,y,$AD3,now,'消費紀錄'!$R$1,IF(t*y<=0,now,IF(NOT(ISNUMBER(now)),t/y,IF(ABS(t/y/now-1)<0.2,t/y,now))))
```

- N:R lays debts and credits end to end, so at most (members - 1) payments are needed.
- A payer stays on their own row. A list that closes up after each payment would make the next quick tick hit the wrong person. Second payments go on the rows of the people who receive money.
- The yen amount uses the rates saved with each expense, so a 2,000 yen share is paid with exactly 2,000 yen.
- When appending columns through the API, append them before writing formulas that refer to them; references beyond the grid get shifted.

## 6. Settling early in local currency

1. **Cash collected on the spot**: 誰先付 = 「當場結清」. It counts as spending, nobody owes anything.
2. **Paid later**: give the amount in 「用日圓給」 and tick 「已給日圓」 (or 「已給台幣」). The script adds a 還錢 record that clears the debt exactly. Home-currency debts such as flights can be paid in yen the same way.
3. **Only part of it**: add a record by hand, category 還錢, payer = who gives the money, tick only the receiver.

A wrong tick is undone by deleting the record it added.

## 7. Totals and charts, right of the table

- 「花費總覽」 above the charts, in the frozen rows: 總花費, 平均每人, 出發前已經花的, 旅行期間花的, each a small label with a large number under it. Do not put totals into the table's header row; they look like column headers there.
- Five charts: per category (column), each member's share by category (stacked bar), paid versus share (grouped column), per travel day (column, labels such as 2/20), ten largest expenses (bar). Their numbers are in 「計算」, because records can be deleted or sorted.
- 還錢 is not spending: leave it out of every total and chart. 其他 = total minus the named categories, so records without a category are still counted.

## 8. Script

Install through a browser: Extensions > Apps Script. A simple `onEdit` needs no authorization; it cannot open web addresses, so it reads the rate table in 「計算」.

**Read the existing code first.** A project can only have one working `onEdit`. If one exists, keep all the code, add `handleExpenseEdit_(e);` as its first line and append the code below. Otherwise also add `function onEdit(e) { handleExpenseEdit_(e); }`. Check that names do not collide. The editor text is `monaco.editor.getModels()[0]`. Save with Ctrl+S and check that the page says it is saved. When the layout changes, change the column numbers here in the same turn.

```javascript
// ===== 分帳表 =====
const EXPENSE_LOG = '消費紀錄';
const EXPENSE_FIRST_ROW = 10;
const EXPENSE_RATE_CELL = 'R1'; // 現金匯率，可以改成自己換錢的匯率
const EXPENSE_COL = { DATE: 1, ITEM: 2, TYPE: 3, AMOUNT: 4, CURRENCY: 5, PAY: 6, RATE: 7, PAYER: 10, FIRST: 11, COUNT: 5 };
const SETTLE = { FIRST_ROW: 3, LAST_ROW: 7, NAME: 1, FROM: 8, TO: 10, TWD: 11, JPY: 13, PAID_JPY: 15, PAID_TWD: 16 };

function handleExpenseEdit_(e) {
  if (!e || !e.range || e.range.getSheet().getName() !== EXPENSE_LOG) return;
  if (e.range.getLastRow() >= EXPENSE_FIRST_ROW) {
    fillExpenseRow_(e);
  } else {
    renameExpensePayer_(e);
    recordRepayment_(e);
  }
}

function fillExpenseRow_(e) {
  const r = e.range;
  const sheet = r.getSheet();
  const touches = c => r.getColumn() <= c && r.getLastColumn() >= c;
  // 自己改過匯率的話，把備註拿掉，之後改其他欄位也不會蓋掉它
  if (r.getColumn() === EXPENSE_COL.RATE && r.getLastColumn() === EXPENSE_COL.RATE) {
    r.clearNote();
    return;
  }
  const amountEdited = touches(EXPENSE_COL.AMOUNT);
  const rateMayChange = touches(EXPENSE_COL.DATE) || touches(EXPENSE_COL.CURRENCY) || touches(EXPENSE_COL.PAY);
  if (!amountEdited && !rateMayChange) return;
  const tz = e.source.getSpreadsheetTimeZone();
  for (let row = Math.max(EXPENSE_FIRST_ROW, r.getRow()); row <= r.getLastRow(); row++) {
    const amount = sheet.getRange(row, EXPENSE_COL.AMOUNT).getValue();
    const rateCell = sheet.getRange(row, EXPENSE_COL.RATE);
    if (amount === '') {
      if (amountEdited) rateCell.clearContent().clearNote();
      continue;
    }
    if (typeof amount !== 'number') continue;
    const dateCell = sheet.getRange(row, EXPENSE_COL.DATE);
    if (dateCell.getValue() === '') dateCell.setValue(Utilities.formatDate(new Date(), tz, 'yyyy/M/d'));
    const noRate = rateCell.getValue() === '';
    if ((amountEdited || noRate) && sheet.getRange(row, EXPENSE_COL.TYPE).getValue() !== '還錢') {
      const people = sheet.getRange(row, EXPENSE_COL.FIRST, 1, EXPENSE_COL.COUNT);
      if (!people.getValues()[0].includes(true)) people.setValues([new Array(EXPENSE_COL.COUNT).fill(true)]);
    }
    const note = rateCell.getNote();
    const autoRate = note !== '' && !note.includes('還錢用的匯率');
    if (!noRate && !(rateMayChange && autoRate)) continue;
    const [currency, pay] = sheet.getRange(row, EXPENSE_COL.CURRENCY, 1, 2).getValues()[0];
    const found = findRate_(e.source, dateCell.getValue(), currency === '日圓' && pay === '刷卡', tz);
    if (found) {
      rateCell.setValue(found.rate).setNote(found.note);
    } else {
      rateCell.clearContent().clearNote();
      e.source.toast('現在查不到台灣銀行的匯率，請自己在「當下匯率」填一個數字。', '分帳表', 10);
    }
  }
}

// 刷卡用即期賣出；付現金，或是把台幣換算成日圓，都用現金賣出
function findRate_(book, date, byCard, tz) {
  const day = d => Utilities.formatDate(d, tz, 'yyyy/M/d');
  const key = d => Utilities.formatDate(d, tz, 'yyyyMMdd');
  const target = date instanceof Date ? date : new Date();
  if (!byCard) {
    const own = book.getSheetByName(EXPENSE_LOG).getRange(EXPENSE_RATE_CELL);
    if (own.getFormula() === '' && typeof own.getValue() === 'number' && own.getValue() > 0) {
      return { rate: own.getValue(), note: '自己換錢的匯率' };
    }
  }
  const table = book.getSheetByName('計算').getRange('AG3:AL340');
  for (let i = 0; i < 6; i++) {
    const rows = table.getValues().filter(v => v[0] instanceof Date && key(v[0]) <= key(target));
    if (rows.length) {
      const last = rows[rows.length - 1];
      const rate = byCard ? last[5] : last[3];
      if (typeof rate === 'number' && rate > 0) {
        const same = key(last[0]) === key(target);
        return {
          rate: rate,
          note: day(last[0]) + ' 台銀' + (byCard ? '即期賣出' : '現金賣出') +
            (same ? '' : '（' + day(target) + ' 還沒有牌告，用前一個營業日）')
        };
      }
    }
    Utilities.sleep(1000);
    SpreadsheetApp.flush();
  }
  return null;
}

function renameExpensePayer_(e) {
  const r = e.range;
  if (r.getNumRows() !== 1 || r.getColumn() !== SETTLE.NAME) return;
  if (r.getRow() < SETTLE.FIRST_ROW || r.getRow() > SETTLE.LAST_ROW) return;
  if (!e.oldValue || !e.value || e.oldValue === e.value) return;
  const log = r.getSheet();
  const payers = log.getRange(EXPENSE_FIRST_ROW, EXPENSE_COL.PAYER, log.getMaxRows() - EXPENSE_FIRST_ROW + 1, 1);
  payers.setValues(payers.getValues().map(v => [String(v[0]) === e.oldValue ? e.value : v[0]]));
}

function recordRepayment_(e) {
  const r = e.range;
  const row = r.getRow();
  const col = r.getColumn();
  if (r.getNumRows() !== 1 || r.getNumColumns() !== 1) return;
  if (row < SETTLE.FIRST_ROW || row > SETTLE.LAST_ROW) return;
  if (col !== SETTLE.PAID_JPY && col !== SETTLE.PAID_TWD) return;
  if (r.getValue() !== true) return;
  const sheet = r.getSheet();
  const from = String(sheet.getRange(row, SETTLE.FROM).getValue());
  const to = String(sheet.getRange(row, SETTLE.TO).getValue());
  const twd = sheet.getRange(row, SETTLE.TWD).getValue();
  const jpy = sheet.getRange(row, SETTLE.JPY).getValue();
  const useJpy = col === SETTLE.PAID_JPY;
  r.setValue(false);
  if (!from || !to || typeof twd !== 'number') return;
  if (!(typeof jpy === 'number' && jpy > 0)) {
    e.source.toast('現在讀不到匯率，請先在最上面填一個現金匯率。', '分帳表', 10);
    return;
  }
  const names = sheet.getRange(SETTLE.FIRST_ROW, SETTLE.NAME, EXPENSE_COL.COUNT, 1).getValues().map(v => String(v[0]));
  const rows = sheet.getRange(EXPENSE_FIRST_ROW, EXPENSE_COL.ITEM, sheet.getMaxRows() - EXPENSE_FIRST_ROW + 1, 3).getValues();
  const index = rows.findIndex(v => v[0] === '' && v[2] === '');
  if (index < 0) {
    e.source.toast('下面沒有空白的列了，請先在最下面新增幾列。', '分帳表', 10);
    return;
  }
  const target = EXPENSE_FIRST_ROW + index;
  const tz = e.source.getSpreadsheetTimeZone();
  const now = new Date();
  sheet.getRange(target, EXPENSE_COL.DATE, 1, 7).setValues([[
    Utilities.formatDate(now, tz, 'yyyy/M/d'), from + ' 還錢給 ' + to, '還錢',
    useJpy ? jpy : twd, useJpy ? '日圓' : '台幣', useJpy ? '現金' : '', twd / jpy
  ]]);
  sheet.getRange(target, EXPENSE_COL.RATE).setNote(Utilities.formatDate(now, tz, 'yyyy/M/d HH:mm') + ' 還錢用的匯率');
  sheet.getRange(target, EXPENSE_COL.PAYER).setValue(from);
  sheet.getRange(target, EXPENSE_COL.FIRST, 1, EXPENSE_COL.COUNT).setValues([names.map(n => n === to)]);
  e.source.toast('已經記下 ' + from + ' 還錢給 ' + to + '。', '分帳表', 6);
}
```

Do not let the script fill in a default currency: it runs a few seconds late and can overwrite the user's choice. An empty currency already shows in red.

**If the script cannot be installed**, the tab still works with the rate and repayments typed by hand. Give the user the code and the exact place to paste it, and say plainly what is not automatic.

## 9. Test, then clean up

Writes through the Sheets connector do not trigger `onEdit`, so test in the browser and allow about ten seconds; a background tab is slow. The user may be editing at the same time: use empty rows only and read them again before clearing.

1. Test records: one 當場結清, one shared by some members, one in each currency, and one that makes a second person a creditor. Total paid must equal total shared, and the differences must add up to 0.
2. Rates: cash and card on the same day give different numbers; a past date gives that day's rate; a weekend gives the last business day, named in the note.
3. Tick 「已給日圓」 and 「已給台幣」 for different people: each becomes 已經打平.
4. Type an amount: date, ticks and rate appear, and the rate is a plain number.
5. Rename a member who has paid: the payer changes too.
6. Look at the top area and the charts in the browser.
7. If the file had another script, check that its code is still there.
8. Remove every test value, note and temporary name, and read the tab again.

## 10. Report

Keep it short: what is filled in, what was tested, and what only the user can do:
- change the member names
- choose who paid the existing expenses, if unknown
- give the others edit access if they should add records (a view-only link is not enough). Do not change the sharing yourself.

## Minimum deliverable

Even without the script: one visible tab with all known expenses, incomplete records in red, and a correct list of who pays whom in both currencies.
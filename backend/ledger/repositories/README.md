# 帳本要提供的函式

一趟旅行選一個帳本（`new-trip.gs` 或 `osaka-kyoto.gs`）。上面的 services 和 controllers 只透過這些函式讀寫，不知道試算表長什麼樣子，所以要換一種試算表，只要另外寫一個帳本。

```
  ledgerSetUp_()              第一次設定
  ledgerRefresh_()            網站讀取之前先做的事，例如補上缺的匯率
  ledgerMembers_()            所有人的名字，順序固定。空著的位置回傳空字串
  ledgerAddMember_(name)      把名字加進名單的空位，滿了就丟出錯誤
  ledgerRenameMember_(slot, old, now)   改名單上第 slot 個人的名字，以前記過的也一起改。改到一半重來也要對
  ledgerOptions_()            { types, methods, currencies }
  ledgerRates_()              { rates, rateNames }
  ledgerRate_(x)              這筆消費會用的匯率，查不到就回傳 0
  ledgerDebts_()              [{ from, to, amounts }]
  ledgerAddExpense_(x)        寫一筆消費，回傳它在第幾列。x.payer 是「大家認領」時，x.paid 是記帳的人自己先付的部分（可能沒有）
                              x.extra 是說好要多出的人各多出多少，例如 { 小明: { amount: 3000, currency: '日圓' } }
                              x.flag 代表還有人要多出，等他自己認領。x.stop 是在行程的哪一站花的，可能是空的
  ledgerRemoveExpense_(x)     刪掉內容一樣的最後一筆消費
  ledgerExpenses_()           每一筆消費：[{ row, date, item, type, amount, currency, pay, rate, payer, share, extra, flag, stop, payments }]
                              payments 是 [{ row, date, name, amount, currency, pay }]，rate 是這筆消費的匯率，查不到就是 0
  ledgerOrders_(all)          從上面那些挑出開放訂單，以及有人多出錢的消費。沒有給 all 就自己讀
  ledgerRemoveOrder_(o)       刪掉一筆訂單和它的付款
  ledgerAddPayment_(o, p)     記某個人幫這筆訂單付了多少
  ledgerRemovePayment_(o, p)  刪掉一筆付款
  ledgerSetExtra_(o, name, extra, flag)   改某個人多出多少（extra 是 null 就清掉），並改掉「有人要多出」。name 是空的就只改標記
  ledgerSetStop_(o, stop)     改這筆消費是在哪一站花的
  ledgerRepayments_()         每一筆還錢：[{ date, from, to, amount, currency, method, items }]。items 用 readItems_ 從存起來的文字讀回來
  ledgerAddRepayment_(x)      寫一筆還錢。x.settles 有值，代表剛好把那筆欠款還清。x.items 是結哪幾筆，用 itemsText_ 變成文字存起來。
                              x.rate 有值就用這個匯率
  ledgerRemoveRepayment_(x)   刪掉內容一樣的最後一筆還錢
  ledgerPlan_()               每天的行程：[{ date, steps }]，經過的每一個點都要有，包含車站。不提供行程就回傳 []
                              steps 是 [{ time: '09:03', label, name, kind }]。label 是畫面上的名稱，name 是時刻表用的名稱，
                              kind 是 stop（景點、吃飯）、home（飯店）或 via（車站和上下車的地方）。
                              知道的話再加上 stay 待幾小時、end 待到最後、rest 可以縮短、way 怎麼去下一個、min 要幾分鐘、to 是搭車到哪一站、
                              note 備註、rain 雨天備案、map 地圖的網址、info 查班次的網址
  ledgerRides_()              時刻表：[{ date, from, to, line, type, min, times }]，沒有就回傳 []
```

`shared/wishes.gs` 的 `ledgerWishes_()` 讀「想去的餐廳」和「想去的活動」，兩種帳本共用。

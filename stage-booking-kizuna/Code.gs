// ============================================================
// 家族の絆 予約・受付・物販システム  -  コード.gs
// （stage-booking-pos-manager をベースに作成）
// 使い方：
//   1. このファイル（コード.gs）と index.html / checkin.html / register.html を
//      同じGASプロジェクトに貼り付ける
//   2. プロジェクトの設定 → スクリプト プロパティに LINE_CHANNEL_SECRET を登録
//      （チャネルシークレットはコードに書かない。README 参照）
//   3. setup_1 〜 setup_4 を順番に実行
// ============================================================

var CONFIG = {
  title:     "家族の絆",
  organizer: "BSD presents",
  venue:     "シアターグリーン BASE THEATER",
  creditRate: 0.0326,

  // 席種設定（販売有無・単価はスプシの公演マスタで変更可）
  //   cap＝1公演あたりの販売上限。超えた新規申込はキャンセル待ち（仮予約）になる（既存の予約はそのまま）
  seatTypes: [
    { name: "SS席", price: 7000, enabled: true, cap: 10, note: "最前列確保／非売品・役者ブロマイド付" },
    { name: "S席",  price: 6000, enabled: true, cap: 10, note: "2列目確保" },
    { name: "A席",  price: 5000, enabled: true, cap: 35, note: "3列目以降" }
  ],

  // 特別チケット（なし）
  // 全通券を使う場合は { name: "全通券", price: 金額, enabled: true } を追加すると
  // 全公演へ自動展開される（席種は zentsuuSeat）
  specialTickets: [],
  zentsuuSeat: "S席",

  // 全7公演・各60席（dt は開演時刻。フォームの選択肢・受付シート名に使われる）
  shows: [
    // seatCaps＝この公演だけの席種の上限を変えるときに使う（例 seatCaps: { "S席": 8 }）。無ければ CONFIG.seatTypes の cap
    //   SS席の上限超過分は「移動予定」として変更先の席種（S席／A席）から先に差し引く → pendingSeatMoves()
    { dt: "12/4(金) 18:30", cap: 60 },
    // 12/5 13:00：R-060 のキャンセルで空いた SS席1席は、R-079 河原様から期限までにご返信がなかったため（S席のまま）、
    //   10/12 の受付集中で取り込めていなかった SS席のお申し込みのうち、いちばん早い方に割り当てる（11/25）→ SS席は10席で満席
    //   S席は残り2席を、SS席の取り込み漏れでS席をご案内中のお二人（返信待ち）のために確保し、新規受付を止めた（上限 8）
    //   10/12 21:02:03 申込の方は A席（SS特典付き）をご希望 → A席で登録し、確保は残る1名分のみ（上限 9）
    //   残る 10/12 21:06:57 申込の方は S席をご承諾（通路側を確保）→ 上限を外して S席で登録（S席は残り1席を通常販売）
    { dt: "12/5(土) 13:00", cap: 60 },
    { dt: "12/5(土) 18:30", cap: 60 },
    { dt: "12/6(日) 13:00", cap: 60 },
    { dt: "12/6(日) 18:30", cap: 60 },
    // 12/7 18:30：BSD 扱いの招待8名（A席）を取り置くため、A席の上限を 35 → 40 に上げる（12/4）
    // 12/7 18:30：全席満席で販売終了（12/6 運営判断）。上限を今の予約数に合わせる（SS 10・S 2・A 41）→ 予約サイト・フォームは全席「満席」
    //   新しいお申し込みはキャンセル待ちになる。キャンセルが出るとその分だけ空き、キャンセル待ちの方が繰り上がる
    { dt: "12/7(月) 18:30", cap: 60, seatCaps: { "SS席": 10, "S席": 2, "A席": 45 } },   // 12/6 夜：A席を3席増席（R-260・R-261・R-263 を確定）＋R-182 の仮確保で1席
    // 12/8 14:00：全席満席で販売終了（12/6 運営判断）。上限を本予約の数に合わせる（SS 10・S 11・A 29）→ 予約サイト・フォームは全席「満席」
    //   キャンセル申請中の R-106・R-224 は上限に含めない（キャンセルが確定しても空席にしない）。新しいお申し込みはキャンセル待ちになる
    { dt: "12/8(火) 14:00", cap: 60, seatCaps: { "SS席": 10, "S席": 11, "A席": 30 } }   // 12/6 夜：A席を1席増席（R-262 を確定）
  ],
  doorsOpenMinutes: 30, // 開場は開演の30分前

  // 予約受付の開始日時（日本時間）。これより前はフォームを閉じておき、時刻になったら自動で開く → setup_openSchedule()
  reservationOpenAt:    "2026-10-12T21:00:00+09:00",
  reservationOpenLabel: "2026年10月12日（月）21:00",

  groups: [
    {
      name: "家族の絆",
      casts: [
        { name: "菜乃華れみ",   mail: "" },
        { name: "鶴田葵",       mail: "" },
        { name: "三吉織乃",     mail: "" },
        { name: "光藤隆馬",     mail: "" },
        { name: "磐城信治",     mail: "" },
        { name: "屋冨祖弦貴",   mail: "", goodsName: "屋冨祖絃貴" },   // 正しくは「絃」。予約の取り扱いキャスト名は既存データに合わせて「弦」のまま
        { name: "桑野結女凜",   mail: "" },
        { name: "岡本莉瑚",     mail: "" },
        { name: "崎本詩織",     mail: "" },
        { name: "藤野めいり",   mail: "" },
        { name: "石山将隆",     mail: "" },
        { name: "柳瀬佑太",     mail: "" },
        { name: "五味川竜馬",   mail: "" },
        { name: "尾ケ井思織",   mail: "" },
        { name: "天咲ヒカル",   mail: "" },
        { name: "森本真由",     mail: "" },
        { name: "泉谷アキヒロ", mail: "" },
        // 幸村宥弐は主催（BSD）のため、予約フォーム・予約一覧・LINE では「BSD」（個人の予約＝団体予約）。
        // 物販は役者本人の商品なので goodsName の名前で作る。サイト・フライヤーの出演者欄は幸村宥弐のまま
        { name: "BSD",          mail: "", goodsName: "幸村宥弐" }
      ]
    }
  ],

  // スタッフ：LINE登録・取り置き・予約確認はキャストと同じく使えるが、予約フォームの選択肢には出さない
  staffGroup: "家族の絆",
  staff: [
    { name: "スタッフ１", mail: "" },
    { name: "スタッフ２", mail: "" },
    { name: "スタッフ３", mail: "" }
  ],

  notify: {
    line: true,
    mail: false,
    hour: 22,
    // チャネルシークレットはスクリプト プロパティ LINE_CHANNEL_SECRET に登録する。
    // 長期のチャネルアクセストークンを使う場合は LINE_CHANNEL_ACCESS_TOKEN に登録すればそちらを優先。
    lineChannelId: "2011762472"
  },

  // お支払い方法（フォーム・メール・LINE案内に表示）
  payment: {
    ticket: "チケット代は公演当日、会場受付にて現金でお支払いください（現金のみ）。",
    goods:  "物販は現金のほか、各種電子決済がご利用いただけます。"
  },

  // メール送信設定
  //   from はスクリプトを動かすアカウント（tenrou.yorozuya.23@gmail.com）の Gmail で
  //   「他のメールアドレスを追加（Send mail as）」に登録済みである必要がある（README 参照）
  mail: {
    from:        "info.tenrou.event@gmail.com",
    senderName:  "BSD presents「家族の絆」",
    reservation: false, // 予約受付時にお客様へ受付確認メールを自動送信（12/10 全公演終了のため OFF）
    cancel:      false, // キャンセル確定時にお客様へキャンセル受付メールを自動送信（12/10 来場されなかった方をキャンセル扱いにするため OFF）
    cast:        false, // LINE未登録のキャストへ予約・キャンセル通知をメールで送信（12/10 OFF）
    castNotify:  false  // キャストへの予約・キャンセル通知（LINE・メールとも）。12/10 来場されなかった方をキャンセル扱いにするため OFF
  },

  // ウェブアプリの公開URL（デプロイを管理 に表示される /exec のURL）
  // ScriptApp.getService().getUrl() はエディタ実行時に /dev（作成者専用）を返すため固定で持つ
  webAppUrl: "https://script.google.com/macros/s/AKfycbykKQ8mfdPuVXsM52TPlKU-IntZ9Z-b_gYOJvHwAVdh5f2T2OvmZDdnWUqq9HhEI7MB/exec",

  // お客様用の短いURL（GitHub Pages の転送ページ）。末尾にキャスト番号を付けるとそのキャストが選ばれたフォームが開く
  //   例：…/k/1 = 菜乃華れみ。ページは stage-booking-kizuna/tools/make_links.py で生成（キャストの順番を変えたら再生成）
  //   本番：Cloudflare Pages（yoigarou.kizuna.tenrou.info）の _redirects。/c/1〜/c/18。kizuna-site/ で管理
  ticketUrl: "https://yoigarou.kizuna.tenrou.info/c/",

  // LINEリッチメニュー「公式サイト」で案内するリンク（空欄の項目は「準備中」と表示）
  //   予約フォームは空欄なら自動で本システムのフォームURLを使う
  links: {
    site:      "https://yoigarou.kizuna.tenrou.info/",  // 予約サイト（Cloudflare Pages）
    form:      "",  // 予約フォーム（Googleフォームの「送信」→リンク→「URLを短縮」で作った forms.gle のURLを入れる）
    streaming: ""   // 配信購入ページ
  },

  // リッチメニュー画像（2500×1686 PNG）。setup_richMenu() で使う
  //   richMenuImageId（ドライブのファイルID）があればそちらを優先、なければ URL から取得
  richMenuImageId:  "",
  richMenuImageUrl: "https://raw.githubusercontent.com/tenrouyorozuya23-source/yorozuya-tenro-apps/claude/practical-darwin-m904yk/stage-booking-kizuna/richmenu.png",

  // レジの領収書PDFを保存するGoogleドライブのフォルダID
  receiptFolderId: "1tsDjfrVTEoIwNoC1PMZI3FBFFDEkJZmh",

  // 物販ブース（レジ）で販売する商品（2026/12/03 整理）。事前予約商品（応援ブロマイド・お祝い札・アクスタ）は STORES で販売済みのため登録しない
  //   perCast：キャストごとに「キャスト名_商品名」で展開 → buildCastGoods()
  //   stockKey：初期在庫を CONFIG.goodsStock[キャスト名][stockKey] から取る。0・未設定のキャストには商品を作らない
  //   stock：null は在庫管理なし（枚数の上限なし）、数値は初期在庫
  goodsItems: [
    { code: "K1", name: "チェキ券",                          price: 2000, perCast: true, stock: null, note: "在庫管理なし" },
    { code: "K2", name: "ブロマイドL版Aパターン（3枚1組）",  price: 1000, perCast: true, stockKey: "bromideA" },
    { code: "K3", name: "ブロマイドL版Bパターン（3枚1組）",  price: 1000, perCast: true, stockKey: "bromideB" },
    { code: "K4", name: "ランダムソロチェキ",                price: 1500, perCast: true, stockKey: "randomCheki" },
    { code: "G1", name: "オリジナル缶バッジ-宵牙狼",         price: 1000, stock: 10 },
    { code: "G2", name: "オリジナル缶バッジ-家族の絆",       price: 1000, stock: 10 }
  ],
  // キャストごとの初期在庫（物販での名前＝goodsName があればそちら）。ブロマイドは組数
  goodsStock: {
    "菜乃華れみ":   { bromideA: 20, bromideB: 20, randomCheki: 50 },
    "鶴田葵":       { bromideA: 15, bromideB: 15, randomCheki: 15 },
    "三吉織乃":     { bromideA: 20, bromideB: 20, randomCheki: 30 },
    "光藤隆馬":     { bromideA: 5,  bromideB: 5,  randomCheki: 10 },
    "磐城信治":     { bromideA: 3,  bromideB: 3,  randomCheki: 5 },
    "屋冨祖絃貴":   { bromideA: 5,  bromideB: 5,  randomCheki: 5 },
    "岡本莉瑚":     { bromideA: 15, bromideB: 15, randomCheki: 20 },
    "桑野結女凜":   { bromideA: 5,  bromideB: 5,  randomCheki: 3 },
    "崎本詩織":     { bromideA: 10, bromideB: 10, randomCheki: 15 },
    "五味川竜馬":   { bromideA: 3,  bromideB: 3,  randomCheki: 3 },
    "石山将隆":     { bromideA: 5,  bromideB: 5,  randomCheki: 5 },
    "柳瀬佑太":     { bromideA: 3,  bromideB: 3,  randomCheki: 5 },
    "藤野めいり":   { bromideA: 5,  bromideB: 5,  randomCheki: 10 },
    "尾ケ井思織":   {},
    "天咲ヒカル":   { bromideA: 5,  bromideB: 5,  randomCheki: 5 },
    "森本真由":     { bromideA: 3,  bromideB: 3,  randomCheki: 6 },
    "泉谷アキヒロ": { bromideA: 3,  bromideB: 3,  randomCheki: 5 },
    "幸村宥弐":     { bromideA: 10, bromideB: 10, randomCheki: 5 }
  }
};

// 物販商品を「キャスト名_商品名」で全キャスト分に展開（商品ID：商品コード-キャスト番号 例 P1-01）
CONFIG.goods = buildCastGoods();

function buildCastGoods() {
  var goods = [];
  // キャストごとの商品（商品ごとにまとめて並べる：チェキ券→ブロマイドA→B→ランダムソロチェキ）
  CONFIG.goodsItems.forEach(function(item){
    if (!item.perCast) return;
    var no = 0;
    CONFIG.groups.forEach(function(g){
      g.casts.forEach(function(c){
        no++;
        var gname = c.goodsName || c.name;
        var stock = item.stock;
        if (item.stockKey) {
          stock = ((CONFIG.goodsStock || {})[gname] || {})[item.stockKey] || 0;
          if (!stock) return;   // 在庫のないキャストには作らない
        }
        goods.push({ id: item.code + "-" + (no < 10 ? "0" : "") + no, name: gname + "_" + item.name,
                     price: item.price, stock: stock, note: item.note || "" });
      });
    });
  });
  // 単品
  CONFIG.goodsItems.forEach(function(item){
    if (item.perCast) return;
    goods.push({ id: item.code, name: item.name, price: item.price, stock: item.stock, note: item.note || "" });
  });
  return goods;
}

// 物販の商品シート（商品マスタ・物販マスタ・在庫ログ・販売入力）を CONFIG.goods で作り直す。売上ログは消さない
function rebuildGoodsSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ["商品マスタ", "物販マスタ", "在庫ログ", "販売入力"].forEach(function(name){
    var sh = ss.getSheetByName(name);
    if (!sh) return;
    sh.getDataRange().clearDataValidations();
    sh.clear();
  });
  setupGoodsMasterSheet(ss);
  setupGoodsSheet(ss);      // 在庫ログ（初期在庫つき）も作る
  setupSalesInput(ss);
  Logger.log("✅ 物販の商品を " + CONFIG.goods.length + " 件で登録し直しました");
}

// キャスト設定シートに載せる全メンバー（キャスト＋スタッフ）
function allMembers() {
  var list = [];
  CONFIG.groups.forEach(function(g){
    g.casts.forEach(function(c){ list.push({ name: c.name, group: g.name, mail: c.mail || "", staff: false }); });
  });
  (CONFIG.staff || []).forEach(function(c){
    list.push({ name: c.name, group: CONFIG.staffGroup, mail: c.mail || "", staff: true });
  });
  return list;
}

function isStaffName(name) {
  return (CONFIG.staff || []).some(function(c){ return c.name === name; });
}

// ============================================================
// 予約リストの公開範囲とURLの鍵
//   キャスト設定の「予約の公開範囲」が「全員の予約」の人は全予約、それ以外は自分の予約だけ見られる
//   予約リストURLには名前ごとの鍵（key）を付け、鍵が合わないURLでは表示しない
// ============================================================
var SCOPE_OWN = "自分の予約のみ";
var SCOPE_ALL = "全員の予約";
var ADMIN_VIEWER = "運営事務局";  // 操作パネルのリンク用（常に全員の予約）

function listKey(name) {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty("LIST_URL_SECRET");
  if (!secret) {
    secret = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty("LIST_URL_SECRET", secret);
  }
  // 文字コードを UTF-8 と明示する（省略すると日本語が「?」扱いになり、同じ文字数の名前が同じ鍵になる）
  var sig = Utilities.computeHmacSha256Signature(String(name), secret, Utilities.Charset.UTF_8);
  return sig.slice(0, 8).map(function(b){ return ("0" + (b & 0xff).toString(16)).slice(-2); }).join("");
}

function listUrlFor(name) {
  return getWebAppUrl() + "?cast=" + encodeURIComponent(name) + "&key=" + listKey(name);
}

// キャスト設定から、その人の公開範囲を返す（見つからなければ null）
function getViewScope(name) {
  if (name === ADMIN_VIEWER) return SCOPE_ALL;
  var data = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("キャスト設定").getDataRange().getValues();
  var scopeCol = data[0].map(String).indexOf("予約の公開範囲");
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === name) {
      return scopeCol >= 0 && String(data[i][scopeCol]) === SCOPE_ALL ? SCOPE_ALL : SCOPE_OWN;
    }
  }
  return null;
}

// 開演時刻（"12/4(金) 18:30"）から開場時刻（"18:00"）を求める
function doorsOpenTime(dt) {
  var m = String(dt).match(/(\d{1,2}):(\d{2})\s*$/);
  if (!m) return "";
  var t = Number(m[1]) * 60 + Number(m[2]) - (CONFIG.doorsOpenMinutes || 0);
  return Math.floor(t / 60) + ":" + (t % 60 < 10 ? "0" : "") + (t % 60);
}

// フォーム・案内文用の公演スケジュール（開場／開演）
function scheduleText() {
  return CONFIG.shows.map(function(s){
    return "・" + s.dt.replace(/\s*\d{1,2}:\d{2}$/, "") + "　開場 " + doorsOpenTime(s.dt) + "／開演 " + s.dt.match(/\d{1,2}:\d{2}$/)[0];
  }).join("\n");
}

// ============================================================
// セットアップは3ステップに分けて実行してください
//   手順1: setup_1_sheets()   → シート作成
//   手順2: setup_2_form()     → フォーム作成
//   手順3: setup_3_triggers() → トリガー設定
// ============================================================

function setup_1_sheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  createSheets(ss);
  Logger.log("✅ STEP 1 完了：シートを作成しました。次は setup_2_form() を実行してください。");
}

function setup_2_form() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var form = createForm(ss);
  PropertiesService.getScriptProperties().setProperty("FORM_ID", form.getId());
  Logger.log("✅ STEP 2 完了：フォームを作成しました。");
  Logger.log("予約フォームURL: " + form.getPublishedUrl());
  Logger.log("次は setup_3_reservationSheet() を実行してください。");
}

function setup_3_reservationSheet() {
  // フォーム作成後に予約一覧シートを正しい列順で再構築
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("予約一覧");
  if (!sheet) {
    Logger.log("エラー：予約一覧シートが見つかりません。先に setup_1_sheets() を実行してください。");
    return;
  }
  // ヘッダーを正しい順番で上書き（フォームの質問順に合わせる）
  var headers = [
    "タイムスタンプ","取り扱いキャスト","お名前","ふりがな",
    "メールアドレス","公演日時","席種","枚数","備考",
    "予約番号","ステータス","取り置きフラグ","決済方法","キャンセル"
  ];
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  styleHeader(sheet.getRange(1, 1, 1, headers.length));
  Logger.log("✅ STEP 3 完了：予約一覧シートのヘッダーを更新しました。");
  Logger.log("次は setup_4_triggers() を実行してください。");
}

function setup_4_triggers() {
  var formId = PropertiesService.getScriptProperties().getProperty("FORM_ID");
  if (!formId) {
    Logger.log("エラー：先に setup_2_form() を実行してください。");
    return;
  }
  var form = FormApp.openById(formId);
  setTriggers(form);
  Logger.log("✅ STEP 4 完了：セットアップ完了！");
}

// ============================================================
// 修正用（2026/09/28）：作成済みのスプレッドシートに1回だけ実行
//   ・物販マスタの在庫数式（#N/A）を入れ直す
//   ・売上管理シートを作り直す（公演マスタ参照の1行ズレ修正）
//   在庫ログ・予約一覧などのデータは消さない
// ============================================================
function fix_20260928() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("物販マスタ");
  var n = CONFIG.goods.length;
  sheet.getRange(5,4,n,4).setFormulas(CONFIG.goods.map(function(g,i){
    var r = 5 + i;
    return [
      '=SUMIF(在庫ログ!B:B,"' + g.id + '",在庫ログ!D:D)',
      '=SUMIF(売上ログ!B:B,"' + g.id + '",売上ログ!E:E)',
      "=D"+r+"-E"+r,
      '=IF(F'+r+'<=0,"⚠️ 在庫なし",IF(F'+r+'<=5,"△ 残りわずか","◎ 在庫あり"))'
    ];
  }));
  var extra = [];
  for (var i=0; i<10; i++) {
    var r = 5 + n + i;
    extra.push([
      '=IF(A'+r+'="","",SUMIF(在庫ログ!B:B,A'+r+',在庫ログ!D:D))',
      '=IF(A'+r+'="","",SUMIF(売上ログ!B:B,A'+r+',売上ログ!E:E))',
      '=IF(A'+r+'="","",D'+r+'-E'+r+')',
      '=IF(A'+r+'="","",IF(F'+r+'<=0,"⚠️ 在庫なし",IF(F'+r+'<=5,"△ 残りわずか","◎ 在庫あり")))'
    ]);
  }
  sheet.getRange(5+n,4,10,4).setFormulas(extra);
  setupSalesManagementSheet(ss);
  Logger.log("✅ 物販マスタの数式と売上管理シートを修正しました");
}

// ============================================================
// 修正用：予約の記録を「予約一覧」に一本化する（1回だけ実行）
//   フォームとスプレッドシートの連携（回答シート）を解除し、空の回答シート（予約管理など）を削除する
//   予約はフォーム送信トリガーで予約一覧に追加され続ける。回答はフォーム側にも保存されている
//   回答シートにデータが残っている場合は削除せず、非表示にするだけ
// ============================================================
function fix_mergeReservationSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var linked = ss.getSheets().filter(function(sh){ return sh.getFormUrl() && sh.getName() !== "予約一覧"; });

  var formId = PropertiesService.getScriptProperties().getProperty("FORM_ID");
  if (formId) {
    FormApp.openById(formId).removeDestination();
    Logger.log("✅ フォームとスプレッドシートの連携（回答シート）を解除しました");
  }

  linked.forEach(function(sh){
    var name = sh.getName();
    if (sh.getLastRow() <= 1) {
      ss.deleteSheet(sh);
      Logger.log("🗑 空の回答シート「" + name + "」を削除しました");
    } else {
      sh.setName("旧フォーム回答（参照用）");
      sh.hideSheet();
      Logger.log("⚠️ 「" + name + "」にデータがあるため削除せず、「旧フォーム回答（参照用）」として非表示にしました");
    }
  });

  var main = ss.getSheetByName("予約一覧");
  ss.setActiveSheet(main);
  ss.moveActiveSheet(1);
  Logger.log("✅ 予約の記録を「予約一覧」に一本化しました");
}

// ============================================================
// 修正用：フォームの回答シートを「予約一覧」と重複しないよう整理（1回だけ実行）
//   予約の管理は「予約一覧」で行う。フォームの回答シートは自動記録用として
//   名前を「フォーム回答（自動記録）」に変えて非表示にする（削除するとフォーム連携が切れるため残す）
// ============================================================
function fix_formSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    var sh = sheets[i];
    if (sh.getFormUrl() && sh.getName() !== "予約一覧") {
      sh.setName("フォーム回答（自動記録）");
      sh.hideSheet();
      Logger.log("✅ フォームの回答シートを「フォーム回答（自動記録）」に変更して非表示にしました");
    }
  }
  var main = ss.getSheetByName("予約一覧");
  if (main) {
    ss.setActiveSheet(main);
    ss.moveActiveSheet(1);
  }
}

// ============================================================
// STEP 1: シート作成
// ============================================================
function createSheets(ss) {
  // シート間参照の数式が「存在しないシート」を指してエラーのまま残らないよう、先に全シートを用意する
  ["公演マスタ","キャスト設定","操作パネル","販売入力","売上ログ","物販マスタ","在庫ログ","商品マスタ","レシート","LINEユーザー","売上管理"]
    .forEach(function(name){ if (!ss.getSheetByName(name)) ss.insertSheet(name); });
  var defaultSheet = ss.getSheets()[0];
  if (defaultSheet.getName() !== "予約一覧") defaultSheet.setName("予約一覧");
  setupReservationSheet(ss, defaultSheet);
  setupMasterSheet(ss);
  setupCastSheet(ss);
  setupControlPanel(ss);
  setupSalesInput(ss);
  setupSalesLog(ss);
  setupGoodsSheet(ss);
  setupGoodsMasterSheet(ss);
  setupReceiptSheet(ss);
  for (var i = 0; i < CONFIG.shows.length; i++) {
    setupAttendanceSheet(ss, CONFIG.shows[i]);
  }
  setupLineUsersSheet(ss);
  setupSalesManagementSheet(ss);
}

function getOrCreateSheet(ss, name) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  sheet.clearContents();
  return sheet;
}

function styleHeader(range) {
  range.setBackground("#1a1a2e").setFontColor("#ffffff")
    .setFontWeight("bold").setHorizontalAlignment("center");
}

// --- 予約一覧 ---
function setupReservationSheet(ss, sheet) {
  sheet.clearContents();
  var headers = [
    "タイムスタンプ","取り扱いキャスト","お名前","ふりがな",
    "メールアドレス","公演日時","席種","枚数","備考",
    "予約番号","ステータス","取り置きフラグ","決済方法","キャンセル"
  ];
  sheet.getRange(1,1,1,headers.length).setValues([headers]);
  styleHeader(sheet.getRange(1,1,1,headers.length));
  sheet.setFrozenRows(1);
  var widths = [160,150,120,120,200,130,80,60,200,100,100,110,80,80];
  for (var i=0; i<widths.length; i++) sheet.setColumnWidth(i+1, widths[i]);

  // キャンセル列（N列）の設定のみ（チェックボックスは予約追加時に動的に設定）
  // 初期状態では設定しない（空行にチェックボックスがあるとlastRowがずれるため）
}

// --- 公演マスタ ---
function setupMasterSheet(ss) {
  var sheet = getOrCreateSheet(ss, "公演マスタ");
  var _r0 = sheet.getRange("A1");
  _r0.setValue("公演タイトル");
  _r0.setFontWeight("bold");
  sheet.getRange("B1").setValue(CONFIG.title);
  var _r1 = sheet.getRange("A2");
  _r1.setValue("主催団体");
  _r1.setFontWeight("bold");
  sheet.getRange("B2").setValue(CONFIG.organizer);
  var _r2 = sheet.getRange("A3");
  _r2.setValue("会場");
  _r2.setFontWeight("bold");
  sheet.getRange("B3").setValue(CONFIG.venue);

  // 席種テーブル（スプシで販売有無を切り替え可能）
  var _r3 = sheet.getRange("A5");
  _r3.setValue("🎫 席種設定");
  _r3.setFontWeight("bold");
  _r3.setFontSize(12);
  sheet.getRange("A6:D6").setValues([["席種","単価","販売する","備考"]]);
  styleHeader(sheet.getRange("A6:D6"));
  for (var i=0; i<CONFIG.seatTypes.length; i++) {
    var st = CONFIG.seatTypes[i];
    var r = 7 + i;
    sheet.getRange(r,1).setValue(st.name);
    var _r4 = sheet.getRange(r,2);
    _r4.setValue(st.price);
    _r4.setNumberFormat("¥#,##0");
    sheet.getRange(r,3).insertCheckboxes().setValue(st.enabled);
    sheet.getRange(r,4).setValue(st.note || "");
  }

  // 特別チケットテーブル
  var stRow = 7 + CONFIG.seatTypes.length + 1;
  var _r5 = sheet.getRange(stRow,1);
  _r5.setValue("🎟 特別チケット設定");
  _r5.setFontWeight("bold");
  _r5.setFontSize(12);
  var stHead = stRow + 1;
  sheet.getRange(stHead,1,1,4).setValues([["チケット種別","単価","販売する","備考"]]);
  styleHeader(sheet.getRange(stHead,1,1,4));
  for (var i=0; i<CONFIG.specialTickets.length; i++) {
    var sp = CONFIG.specialTickets[i];
    var r = stHead + 1 + i;
    sheet.getRange(r,1).setValue(sp.name);
    var _r6 = sheet.getRange(r,2);
    _r6.setValue(sp.price);
    _r6.setNumberFormat("¥#,##0");
    sheet.getRange(r,3).insertCheckboxes().setValue(sp.enabled);
    if (sp.name === "全通券") {
      sheet.getRange(r,4).setValue("全" + CONFIG.shows.length + "公演分の" + CONFIG.zentsuuSeat + "として計算");
    }
  }

  // 公演リスト
  var showTitleRow = stHead + CONFIG.specialTickets.length + 2;
  var _r7 = sheet.getRange(showTitleRow,1);
  _r7.setValue("📅 公演一覧");
  _r7.setFontWeight("bold");
  _r7.setFontSize(12);
  var showHeadRow = showTitleRow + 1;
  sheet.getRange(showHeadRow,1,1,6).setValues([["公演ID","公演日時","定員","予約数","残席","ステータス"]]);
  styleHeader(sheet.getRange(showHeadRow,1,1,6));
  for (var i=0; i<CONFIG.shows.length; i++) {
    var show = CONFIG.shows[i];
    var row = showHeadRow + 1 + i;
    var showId = "S" + (i<9?"0":"") + (i+1);
    sheet.getRange(row,1).setValue(showId);
    sheet.getRange(row,2).setValue(show.dt);
    sheet.getRange(row,3).setValue(show.cap);
    sheet.getRange(row,4).setFormula('=SUMIFS(予約一覧!H:H,予約一覧!F:F,"' + show.dt + '",予約一覧!K:K,"<>キャンセル",予約一覧!K:K,"<>キャンセル待ち")');
    sheet.getRange(row,5).setFormula("=C"+row+"-D"+row);
    sheet.getRange(row,6).setFormula(
      '=IF(E'+row+'<=0,"満席",IF(E'+row+'<=10,"△ わずか",IF(E'+row+'<=30,"○ 少なめ","◎ 余裕あり")))'
    );
  }

  sheet.setColumnWidth(1,160); sheet.setColumnWidth(2,140);
  sheet.setColumnWidth(3,80);  sheet.setColumnWidth(4,200);
}

// --- キャスト設定 ---
function setupCastSheet(ss) {
  var sheet = getOrCreateSheet(ss, "キャスト設定");
  var headers = ["キャスト名","団体名","メールアドレス","LINE UserID","通知方法","予約数","合計席数","個別URL","予約の公開範囲"];
  sheet.getRange(1,1,1,headers.length).setValues([headers]);
  styleHeader(sheet.getRange(1,1,1,headers.length));
  sheet.setFrozenRows(1);
  allMembers().forEach(function(m, i){ writeMemberRow(sheet, 2 + i, m); });
  var colWidths = [130,130,200,160,90,70,80,300,130];
  for (var i=0; i<colWidths.length; i++) sheet.setColumnWidth(i+1, colWidths[i]);
}

// キャスト設定の1行を書く（LINE UserID・個別URLは既存値を残す）
function writeMemberRow(sheet, row, m) {
  var label = m.name + " 【" + m.group + "】";
  sheet.getRange(row,1,1,3).setValues([[m.name, m.group, m.mail || ""]]);
  if (!sheet.getRange(row,5).getValue()) sheet.getRange(row,5).setValue("LINE");
  sheet.getRange(row,5).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(["LINE","メール","両方","なし"]).setAllowInvalid(false).build()
  );
  // 予約の公開範囲（プルダウン。未設定なら自分の予約のみ）
  var scopeCell = sheet.getRange(row, 9);
  scopeCell.setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList([SCOPE_OWN, SCOPE_ALL]).setAllowInvalid(false).build()
  );
  if (!scopeCell.getValue()) scopeCell.setValue(SCOPE_OWN);
  sheet.getRange(row,6,1,2).setFormulas([[
    '=COUNTIF(予約一覧!B:B,"' + label + '")',
    '=SUMIF(予約一覧!B:B,"' + label + '",予約一覧!H:H)'  // H列=枚数
  ]]);
}

// キャスト設定シートに CONFIG のキャスト・スタッフで足りない行を追加し、集計式を整える
//   既存行の LINE UserID・メールアドレス・個別URL は消さない
function syncCastSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("キャスト設定");
  if (String(sheet.getRange(1, 9).getValue()) !== "予約の公開範囲") {
    sheet.getRange(1, 9).setValue("予約の公開範囲");
    styleHeader(sheet.getRange(1, 9));
    sheet.setColumnWidth(9, 130);
  }
  var data = sheet.getDataRange().getValues();
  var rowByName = {};
  for (var i = 1; i < data.length; i++) if (data[i][0]) rowByName[String(data[i][0]).trim()] = i + 1;
  var added = [];
  allMembers().forEach(function(m){
    var row = rowByName[m.name];
    if (!row) {
      row = sheet.getLastRow() + 1;
      rowByName[m.name] = row;
      added.push(m.name);
    } else if (data[row-1][2]) {
      m.mail = data[row-1][2]; // シートに入力済みのメールアドレスを優先
    }
    writeMemberRow(sheet, row, m);
  });
  // コードにない人（代表者など手で追加した行）にも公開範囲のプルダウンを付ける
  var known = {};
  allMembers().forEach(function(m){ known[m.name] = true; });
  for (var i = 1; i < data.length; i++) {
    var name = String(data[i][0] || "").trim();
    if (!name || known[name]) continue;
    var cell = sheet.getRange(i + 1, 9);
    cell.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList([SCOPE_OWN, SCOPE_ALL]).setAllowInvalid(false).build());
    if (!cell.getValue()) cell.setValue(SCOPE_OWN);
  }
  updateCastUrls();
  return added.length ? added.join("・") + " を追加しました" : "追加が必要なメンバーはいません（集計式と個別URLを更新）";
}

// --- 操作パネル ---
function setupControlPanel(ss) {
  var sheet = getOrCreateSheet(ss, "操作パネル");
  var _r8 = sheet.getRange("A1");
  _r8.setValue("🐺 " + CONFIG.title + " 操作パネル");
  _r8.setFontSize(16);
  _r8.setFontWeight("bold");
  var ops = ["残席を更新する","本予約メールを送信","キャスト別シートを更新","LINE通知を今すぐ送信","受付表を更新する"];
  for (var i=0; i<ops.length; i++) {
    sheet.getRange(3+i,1).setValue(ops[i]);
    sheet.getRange(3+i,1).setFontWeight("bold");
  }
  sheet.setColumnWidth(1, 220);
}

// --- 販売入力 ---
function setupSalesInput(ss) {
  var sheet = getOrCreateSheet(ss, "販売入力");
  var _r10 = sheet.getRange("A1");
  _r10.setValue("公演日時");
  _r10.setFontWeight("bold");
  var showOptions = CONFIG.shows.map(function(s){ return s.dt; });
  sheet.getRange("B1").setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(showOptions).build()
  );
  sheet.getRange("A3:E3").setValues([["商品ID","商品名","単価","数量","小計"]]);
  styleHeader(sheet.getRange("A3:E3"));
  // 商品数が多い（キャスト×商品）ので一括書き込み
  var n = CONFIG.goods.length;
  if (n > 0) {
    sheet.getRange(4,1,n,4).setValues(CONFIG.goods.map(function(g){ return [g.id, g.name, g.price, 0]; }));
    sheet.getRange(4,5,n,1).setFormulas(CONFIG.goods.map(function(g,i){ return ["=C"+(4+i)+"*D"+(4+i)]; }));
  }
}

// --- 売上ログ ---
function setupSalesLog(ss) {
  var sheet = getOrCreateSheet(ss, "売上ログ");
  var headers = ["タイムスタンプ","商品ID","商品名","単価","数量","小計","決済方法","会計ID"];
  sheet.getRange(1,1,1,headers.length).setValues([headers]);
  styleHeader(sheet.getRange(1,1,1,headers.length));
  sheet.setFrozenRows(1);
}

// --- 商品マスタ（商品の登録・管理用）---
function setupGoodsMasterSheet(ss) {
  var sheet = getOrCreateSheet(ss, "商品マスタ");

  var t1 = sheet.getRange("A1");
  t1.setValue("📦 " + CONFIG.title + "　商品マスタ");
  t1.setFontSize(14);
  t1.setFontWeight("bold");

  var t2 = sheet.getRange("A2");
  t2.setValue("商品を追加したら、在庫ログに初期在庫を記録してください。物販マスタに自動反映されます。");
  t2.setFontSize(11);
  t2.setFontColor("#6B6B67");

  var headers = ["商品ID","商品名","単価"];
  sheet.getRange(4,1,1,headers.length).setValues([headers]);
  styleHeader(sheet.getRange(4,1,1,headers.length));
  sheet.setFrozenRows(4);

  var n = CONFIG.goods.length;
  if (n > 0) {
    sheet.getRange(5,1,n,3).setValues(CONFIG.goods.map(function(g){ return [g.id, g.name, g.price]; }));
  }
  // 単価の書式（商品追加用の空行20行分を含む）
  sheet.getRange(5,3,n+20,1).setNumberFormat("¥#,##0");

  sheet.setColumnWidth(1, 80);
  sheet.setColumnWidth(2, 320);
  sheet.setColumnWidth(3, 100);
}

// --- 物販マスタ ---
function setupGoodsSheet(ss) {
  var sheet = getOrCreateSheet(ss, "物販マスタ");

  // タイトル（チェーンを使わず別々に設定）
  var titleCell = sheet.getRange("A1");
  titleCell.setValue("🛍 " + CONFIG.title + "　物販マスタ");
  titleCell.setFontSize(14);
  titleCell.setFontWeight("bold");

  var descCell = sheet.getRange("A2");
  descCell.setValue("在庫数は「在庫ログ」シートへの記録で自動更新されます");
  descCell.setFontSize(11);
  descCell.setFontColor("#6B6B67");

  // ヘッダー
  var headers = ["商品ID","商品名","単価","累計入庫数","累計販売数","現在在庫","販売状況","備考"];
  sheet.getRange(4,1,1,headers.length).setValues([headers]);
  styleHeader(sheet.getRange(4,1,1,headers.length));
  sheet.setFrozenRows(4);

  // 商品データ（商品数が多いので一括書き込み）
  var n = CONFIG.goods.length;
  if (n > 0) {
    sheet.getRange(5,1,n,3).setValues(CONFIG.goods.map(function(g){ return [g.id, g.name, g.price]; }));
    sheet.getRange(5,4,n,4).setFormulas(CONFIG.goods.map(function(g,i){
      var r = 5 + i;
      return [
        '=SUMIF(在庫ログ!B:B,"' + g.id + '",在庫ログ!D:D)',
        '=SUMIF(売上ログ!B:B,"' + g.id + '",売上ログ!E:E)',
        "=D"+r+"-E"+r,
        '=IF(F'+r+'<=0,"⚠️ 在庫なし",IF(F'+r+'<=5,"△ 残りわずか","◎ 在庫あり"))'
      ];
    }));
    sheet.getRange(5,8,n,1).setValues(CONFIG.goods.map(function(g){ return [g.note || ""]; }));
    // 在庫管理なしの商品（チェキ券）は在庫・販売状況を数えない
    CONFIG.goods.forEach(function(g, i){
      if (g.stock === null) sheet.getRange(5 + i, 6, 1, 2).setValues([["―", "在庫管理なし"]]);
    });
  }

  // 商品追加用の空行（10行）
  var extra = [];
  for (var i=0; i<10; i++) {
    var r = 5 + n + i;
    extra.push([
      '=IF(A'+r+'="","",SUMIF(在庫ログ!B:B,A'+r+',在庫ログ!D:D))',
      '=IF(A'+r+'="","",SUMIF(売上ログ!B:B,A'+r+',売上ログ!E:E))',
      '=IF(A'+r+'="","",D'+r+'-E'+r+')',
      '=IF(A'+r+'="","",IF(F'+r+'<=0,"⚠️ 在庫なし",IF(F'+r+'<=5,"△ 残りわずか","◎ 在庫あり")))'
    ]);
  }
  sheet.getRange(5+n,4,10,4).setFormulas(extra);
  sheet.getRange(5,3,n+10,1).setNumberFormat("¥#,##0");

  // 列幅
  var colWidths = [80,320,90,100,100,90,130,200];
  for (var i=0; i<colWidths.length; i++) sheet.setColumnWidth(i+1, colWidths[i]);

  setupStockLogSheet(ss);
}

// --- 在庫管理（天狼祭の商品マスタと同じ形：商品ごとの入庫累計・販売数・現在庫・状況）---
//   数式で在庫ログ・売上ログを集計するので、常に最新。商品が変わったら setupStockManageSheet を実行し直す
function setupStockManageSheet(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("在庫管理");
  if (!sheet) {
    var after = ss.getSheetByName("物販マスタ");
    sheet = ss.insertSheet("在庫管理", after ? after.getIndex() : ss.getNumSheets());
  }
  sheet.clear(); sheet.clearConditionalFormatRules();
  var headers = ["商品ID", "キャスト", "商品名", "単価", "入庫累計", "販売数", "現在庫", "状況", "売上金額", "備考"];
  sheet.getRange(1, 1, 1, headers.length).setValues([headers])
    .setBackground("#1A1A2E").setFontColor("#FFFFFF").setFontWeight("bold").setHorizontalAlignment("center");
  sheet.setFrozenRows(1);
  var goods = CONFIG.goods, n = goods.length;
  if (!n) return;
  sheet.getRange(2, 1, n, 4).setValues(goods.map(function(g){
    var i = g.name.indexOf("_");
    return [g.id, i === -1 ? "単品" : g.name.slice(0, i), i === -1 ? g.name : g.name.slice(i + 1), g.price];
  }));
  sheet.getRange(2, 5, n, 6).setFormulas(goods.map(function(g, k){
    var r = k + 2, unlimited = g.stock === null;
    return [
      '=SUMIF(在庫ログ!B:B,A' + r + ',在庫ログ!D:D)',
      '=SUMIF(売上ログ!B:B,A' + r + ',売上ログ!E:E)',
      unlimited ? '="―"' : '=E' + r + '-F' + r,
      unlimited ? '="在庫管理なし"' : '=IF(G' + r + '<=0,"⚠️ 在庫なし",IF(G' + r + '<=3,"△ 残りわずか","◎ 在庫あり"))',
      '=SUMIF(売上ログ!B:B,A' + r + ',売上ログ!F:F)',
      '="' + (unlimited ? "チェキ券は枚数の上限なし" : "") + '"'
    ];
  }));
  // 合計行
  var t = n + 2;
  sheet.getRange(t, 1, 1, 10).setValues([["合計", "", "", "", "", "", "", "", "", ""]]);
  sheet.getRange(t, 5, 1, 5).setFormulas([[
    "=SUM(E2:E" + (t - 1) + ")", "=SUM(F2:F" + (t - 1) + ")", '=SUMIF(H2:H' + (t - 1) + ',"<>在庫管理なし",G2:G' + (t - 1) + ')', '=COUNTIF(H2:H' + (t - 1) + ',"⚠️ 在庫なし")&"件 在庫なし"', "=SUM(I2:I" + (t - 1) + ")"]]);
  sheet.getRange(t, 1, 1, 10).setFontWeight("bold").setBackground("#F0F7FC");
  sheet.getRange(2, 4, n + 1, 1).setNumberFormat("¥#,##0");
  sheet.getRange(2, 9, n + 1, 1).setNumberFormat("¥#,##0");
  sheet.getRange(2, 5, n + 1, 3).setHorizontalAlignment("right");
  // 状況の色分け
  var rng = sheet.getRange(2, 8, n, 1);
  sheet.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenTextContains("在庫なし").setBackground("#FCEBEB").setFontColor("#C0392B").setRanges([rng]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextContains("残りわずか").setBackground("#FAEEDA").setFontColor("#B9620F").setRanges([rng]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextContains("在庫あり").setBackground("#E1F5EE").setFontColor("#0F6E56").setRanges([rng]).build()
  ]);
  // 商品の種類が変わる行に上罫線（チェキ券→ブロマイドA→B→ランダムソロチェキ→単品）
  for (var k = 1; k < n; k++) {
    if (goods[k].id.split("-")[0] !== goods[k - 1].id.split("-")[0]) sheet.getRange(k + 2, 1, 1, 10).setBorder(true, null, null, null, null, null, "#2980B9", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  }
  var widths = [80, 110, 260, 80, 80, 70, 70, 120, 100, 200];
  widths.forEach(function(w, i){ sheet.setColumnWidth(i + 1, w); });
  if (sheet.getFilter()) sheet.getFilter().remove();
  sheet.getRange(1, 1, n + 1, 10).createFilter();
  Logger.log("✅ 在庫管理シートを作りました（" + n + " 商品）");
}

// 在庫管理シートで 販売数(F)・現在庫(G) が数式でなく数字になっている行を探し、
//   その「現在庫」の数字 − (入庫累計 − 売上ログの販売数) を在庫ログへ調整として記録し、F・G・H を元の数式に戻す。
//   ・売上ログは「今日より前」の分で比べる（手入力は今日の物販前に行われたため。今日の販売は数式に戻した後で自動で引かれる）
//   ・結果は 在庫管理 の備考（J列）にも残す
function restoreStockFormulasWithAdjust(memo) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sm = ss.getSheetByName("在庫管理"), logSh = ss.getSheetByName("在庫ログ"), saleSh = ss.getSheetByName("売上ログ");
  if (!sm || !logSh || !saleSh) return;
  var last = sm.getLastRow();
  var vals = sm.getRange(1, 1, last, 10).getValues(), fmls = sm.getRange(1, 1, last, 10).getFormulas();
  var today0 = new Date(Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy/MM/dd") + " 00:00:00 +0900").getTime();
  // 入庫累計（在庫ログ）・今日より前の販売数（売上ログ）
  var inBy = {}, soldBy = {};
  if (logSh.getLastRow() >= 5) logSh.getRange(5, 1, logSh.getLastRow() - 4, 4).getValues().forEach(function(r){
    if (r[1]) inBy[String(r[1])] = (inBy[String(r[1])] || 0) + (Number(r[3]) || 0);
  });
  if (saleSh.getLastRow() >= 2) saleSh.getRange(2, 1, saleSh.getLastRow() - 1, 5).getValues().forEach(function(r){
    if (!r[1]) return;
    if (r[0] instanceof Date && r[0].getTime() >= today0) return;
    soldBy[String(r[1])] = (soldBy[String(r[1])] || 0) + (Number(r[4]) || 0);
  });
  var adj = [], fixRows = [];
  for (var i = 1; i < last; i++) {
    var id = String(vals[i][0] || "");
    if (!/^[A-Z]\d*-\d+$/.test(id)) continue;
    if (fmls[i][5] && fmls[i][6]) continue;            // どちらも数式なら対象外
    if (String(vals[i][7]).indexOf("在庫管理なし") !== -1 || !fmls[i][4]) continue;   // チェキ券など在庫管理なし・入庫累計が数式でない行は触らない
    var r = i + 1;
    var shown = fmls[i][6] ? null : Number(vals[i][6]);
    if (shown !== null && !isNaN(shown)) {
      var diff = shown - ((inBy[id] || 0) - (soldBy[id] || 0));
      if (diff) adj.push({ id: id, name: String(vals[i][1]) + "_" + String(vals[i][2]), qty: diff });
    }
    fixRows.push({ r: r, id: id, diff: shown === null ? 0 : (shown - ((inBy[id] || 0) - (soldBy[id] || 0))) });
  }
  // 在庫ログに追記（B列が空の最初の行から。C列の数式はそのまま使い、無ければ商品名を書く）
  if (adj.length) {
    var lr = Math.max(logSh.getLastRow(), 4), bcol = logSh.getRange(5, 2, Math.max(lr - 4, 1), 1).getValues();
    var start = 5;
    for (var k = bcol.length - 1; k >= 0; k--) { if (String(bcol[k][0]) !== "") { start = 5 + k + 1; break; } }
    var day = new Date(Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy/MM/dd") + " 00:00:00 +0900");
    adj.forEach(function(a, j){
      var row = start + j;
      logSh.getRange(row, 1, 1, 2).setValues([[day, a.id]]);
      if (!logSh.getRange(row, 3).getFormula()) logSh.getRange(row, 3).setValue(a.name);
      logSh.getRange(row, 4, 1, 3).setValues([[a.qty, memo, "Claude（運営の指示）"]]);
    });
  }
  // 数式に戻す
  fixRows.forEach(function(f){
    var r = f.r;
    sm.getRange(r, 6, 1, 3).setFormulas([[
      '=SUMIF(売上ログ!B:B,A' + r + ',売上ログ!E:E)',
      '=E' + r + '-F' + r,
      '=IF(G' + r + '<=0,"⚠️ 在庫なし",IF(G' + r + '<=3,"△ 残りわずか","◎ 在庫あり"))'
    ]]);
    if (f.diff) sm.getRange(r, 10).setValue(memo + "（在庫ログに " + (f.diff > 0 ? "+" : "") + f.diff + "）");
  });
  SpreadsheetApp.flush();
  Logger.log("在庫管理を数式に戻しました：" + fixRows.length + " 行、在庫ログ調整 " + adj.length + " 件 " + JSON.stringify(adj));
}

// --- 在庫ログ ---
function setupStockLogSheet(ss) {
  var sheet = getOrCreateSheet(ss, "在庫ログ");

  var t1 = sheet.getRange("A1");
  t1.setValue("📦 在庫ログ");
  t1.setFontSize(14);
  t1.setFontWeight("bold");

  var t2 = sheet.getRange("A2");
  t2.setValue("在庫を追加するたびにこのシートに記録してください。物販マスタに自動反映されます。");
  t2.setFontSize(11);
  t2.setFontColor("#6B6B67");

  var headers = ["日付","商品ID","商品名","数量","メモ","記録者"];
  sheet.getRange(4,1,1,headers.length).setValues([headers]);
  styleHeader(sheet.getRange(4,1,1,headers.length));
  sheet.setFrozenRows(4);

  var goodsIds = CONFIG.goods.map(function(g){ return g.id; });
  var idValidation = SpreadsheetApp.newDataValidation()
    .requireValueInList(goodsIds).build();

  var today = Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy/MM/dd");
  var n = CONFIG.goods.length;
  if (n > 0) {
    sheet.getRange(5,1,n,6).setValues(CONFIG.goods.map(function(g){
      return [today, g.id, g.name, typeof g.stock === "number" ? g.stock : 0, g.stock === null ? "在庫管理なし" : "初期在庫", ""];
    }));
  }

  // 追加行（50行分）
  var startRow = 5 + n;
  var lookups = [];
  for (var i=0; i<50; i++) {
    var r = startRow + i;
    lookups.push(['=IF(B'+r+'="","",VLOOKUP(B'+r+',物販マスタ!A:B,2,FALSE))']);
  }
  sheet.getRange(startRow,3,50,1).setFormulas(lookups);
  sheet.getRange(5,2,n+50,1).setDataValidation(idValidation);

  sheet.getRange(5,1,n+50,1).setNumberFormat("yyyy/MM/dd");
  sheet.getRange(5,4,n+50,1).setNumberFormat("0");

  var colWidths = [110,80,320,70,200,100];
  for (var i=0; i<colWidths.length; i++) sheet.setColumnWidth(i+1, colWidths[i]);
}

// --- レシート ---
function setupReceiptSheet(ss) {
  var sheet = getOrCreateSheet(ss, "レシート");
  var _r12 = sheet.getRange("A1");
  _r12.setValue(CONFIG.title + " レシート");
  _r12.setFontSize(14);
  _r12.setFontWeight("bold");
  sheet.getRange("A2").setValue(CONFIG.venue);
}

// --- 受付表（公演ごと）---
function setupAttendanceSheet(ss, show) {
  var name = "受付_" + show.dt.replace(/[\/:() ]/g,"").replace(/　/g,"");
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  sheet.clearContents();
  var _r13 = sheet.getRange("A1");
  _r13.setValue(CONFIG.title + "　受付表");
  _r13.setFontSize(14);
  _r13.setFontWeight("bold");

  // 集計行（2・3行目）はsetupAttendanceSheetの後半で設定するため省略

  // ===== 使い方ガイド（1行目）=====
  sheet.getRange("A1").setValue(CONFIG.title + "　受付表").setFontSize(14).setFontWeight("bold");
  // 検索ガイド
  sheet.getRange("G1").setValue("🔍 検索方法").setFontWeight("bold").setFontColor("#185FA5");
  sheet.getRange("H1").setValue("Ctrl+F（⌘+F）でシート内検索 | 予約番号・名前で素早く検索できます").setFontColor("#6B6B67");
  sheet.getRange("G2").setValue("↕ 並び順").setFontWeight("bold").setFontColor("#0F6E56");
  sheet.getRange("H2").setValue("操作パネルから「予約番号順」または「ふりがな順」に並び替えできます").setFontColor("#6B6B67");

  // ===== 集計行（再設定）=====
  setAttendanceSummary(sheet, show.dt);

  // 列構成：# | 予約番号 | お名前 | ふりがな | キャスト | 枚数 | 席種 | ステータス | 現金 | クレカ | 備考・要望
  var headers = ["#","予約番号","お名前","ふりがな","取り扱いキャスト","枚数","席種","ステータス","現金","クレカ","備考・要望"];
  sheet.getRange(4,1,1,headers.length).setValues([headers]);
  styleHeader(sheet.getRange(4,1,1,headers.length));
  sheet.setFrozenRows(4);

  // 現金(I列=9)・クレカ(J列=10)にチェックボックスを設定（200行分）
  sheet.getRange(5, 9,  200, 1).insertCheckboxes();  // I列：現金
  sheet.getRange(5, 10, 200, 1).insertCheckboxes();  // J列：クレカ

  // 列幅設定
  sheet.setColumnWidth(1,  40);  // #
  sheet.setColumnWidth(2,  90);  // 予約番号
  sheet.setColumnWidth(3, 120);  // お名前
  sheet.setColumnWidth(4, 100);  // ふりがな
  sheet.setColumnWidth(5, 130);  // キャスト
  sheet.setColumnWidth(6,  50);  // 枚数
  sheet.setColumnWidth(7,  80);  // 席種
  sheet.setColumnWidth(8, 120);  // ステータス
  sheet.setColumnWidth(9,  60);  // 現金
  sheet.setColumnWidth(10, 60);  // クレカ
  sheet.setColumnWidth(11,200);  // 備考・要望

  // 検索・ソート用に列を固定
  sheet.setFrozenColumns(1);
}


// --- LINEユーザー管理 ---
function setupLineUsersSheet(ss) {
  var sheet = getOrCreateSheet(ss, "LINEユーザー");
  var headers = ["LINE UserID","キャスト名","団体名","登録日時"];
  sheet.getRange(1,1,1,headers.length).setValues([headers]);
  styleHeader(sheet.getRange(1,1,1,headers.length));
  sheet.setFrozenRows(1);
}

// --- 売上管理シート ---
// 売上管理：公演・席種・決済方法ごとのチケット枚数（予約一覧の「枚数」合計。公演日時の空白揺れ・満席のため受付不可も考慮）
//   決済方法が空欄の予約（当日未記入・取り置き等）は「現金」に数える。席種別の合計が公演マスタの予約数と必ず一致するように
function salesSeatFormula(showRef, seatName, pay) {
  var payCond = pay === "クレカ" ? '(予約一覧!$M$2:$M="クレカ")' : '(予約一覧!$M$2:$M<>"クレカ")';
  return '=SUMPRODUCT(' + liveResCond(showRef) + '*(予約一覧!$G$2:$G="' + seatName + '")*' + payCond + ',予約一覧!$H$2:$H)';
}

// 売上ログ：A=時刻 B=商品ID C=商品名 D=単価 E=数量 F=小計 G=決済方法 H=会計ID
var GOODS_TOTAL_FORMULA = { "現金": '=SUMIF(売上ログ!G:G,"現金",売上ログ!F:F)', "クレカ": '=SUMIF(売上ログ!G:G,"クレカ",売上ログ!F:F)' };

// 売上管理：公演ごとの物販売上（売上ログの時刻で公演に振り分ける。物販の在庫・売上ページと同じ区切り）
//   その日の最初の公演は 0:00 から、同じ日に次の公演があれば「次の公演の開始2時間前」まで、なければ翌日 0:00 まで
function salesGoodsFormula(i, pay) {
  var shows = CONFIG.shows, dt = shows[i].dt, st = showStartMs(dt);
  var day = function(ms){ return Utilities.formatDate(new Date(ms), "Asia/Tokyo", "yyyy/MM/dd"); };
  var lit = function(ms){
    var d = new Date(ms), f = function(p){ return Number(Utilities.formatDate(d, "Asia/Tokyo", p)); };
    return "(DATE(" + f("yyyy") + "," + f("M") + "," + f("d") + ")+TIME(" + f("H") + "," + f("m") + ",0))";
  };
  var dayStart = new Date(day(st) + " 00:00:00 +0900").getTime();
  var from = dayStart, to = dayStart + 24 * 3600 * 1000;
  for (var k = 0; k < shows.length; k++) {
    var t = showStartMs(shows[k].dt);
    if (k === i || day(t) !== day(st)) continue;
    if (t < st) from = Math.max(from, st - 2 * 3600 * 1000);   // 前に公演がある回は「自分の開始2時間前」から
    else to = Math.min(to, t - 2 * 3600 * 1000);
  }
  return '=SUMIFS(売上ログ!F:F,売上ログ!A:A,">="&' + lit(from) + ',売上ログ!A:A,"<"&' + lit(to) + ',売上ログ!G:G,"' + pay + '")';
}

function setupSalesManagementSheet(ss) {
  var sheet = getOrCreateSheet(ss, "売上管理");
  var cr = CONFIG.creditRate;
  var showCount = CONFIG.shows.length;
  var money = "¥#,##0";

  var sm1 = sheet.getRange("A1");
  sm1.setValue("💰 " + CONFIG.title + "　売上管理");
  sm1.setFontSize(14);
  sm1.setFontWeight("bold");

  // 料金は公演マスタの単価セルを参照する（スプシ側で料金を直せば売上も追従）
  var tickets = [];
  for (var i=0; i<CONFIG.seatTypes.length; i++) {
    tickets.push({ name: CONFIG.seatTypes[i].name, label: CONFIG.seatTypes[i].name, priceCell: "公演マスタ!$B$" + (7 + i) });
  }
  var spHead = 7 + CONFIG.seatTypes.length + 1 + 1;
  var zentsuuPriceCell = "";
  for (var i=0; i<CONFIG.specialTickets.length; i++) {
    var sp = CONFIG.specialTickets[i];
    var cell = "公演マスタ!$B$" + (spHead + 1 + i);
    if (sp.name === "全通券") { zentsuuPriceCell = cell; continue; } // 全通券は別途集計
    tickets.push({ name: sp.name, label: sp.name, priceCell: cell });
  }

  var sm2 = sheet.getRange("A2");
  sm2.setValue("クレカ手数料：" + (cr*100).toFixed(2) + "%" +
    (zentsuuPriceCell ? "　／　全通券：全" + showCount + "公演" + CONFIG.zentsuuSeat : "") +
    "　／　枚数は予約一覧の「枚数」合計");
  sm2.setFontSize(11);
  sm2.setFontColor("#6B6B67");

  // ===== 公演ごと集計テーブル =====
  var h1 = ["公演日時","定員","予約数（合計）","残席"];
  for (var t=0; t<tickets.length; t++) h1.push(tickets[t].label + "（現金）", tickets[t].label + "（クレカ）");
  if (zentsuuPriceCell) h1.push("全通券");
  var cTixCash = h1.length + 1;
  h1.push("チケット売上（現金）","チケット売上（クレカ）","チケット売上合計",
          "物販（現金）","物販（クレカ）","物販合計","公演合計");
  var lastCol = h1.length;
  sheet.getRange(4,1,1,lastCol).setValues([h1]);
  styleHeader(sheet.getRange(4,1,1,lastCol));
  sheet.setFrozenRows(4);

  // 公演マスタの公演リスト開始行を計算
  // 公演マスタ：席種(7行目〜) → 空行 → 特別チケット見出し・ヘッダー → 特別チケット → 空行 → 公演一覧見出し → ヘッダー
  var masterShowHeadRow = 7 + CONFIG.seatTypes.length + CONFIG.specialTickets.length + 5;
  var L = columnToLetter;
  var live = '予約一覧!K:K,"<>キャンセル",予約一覧!K:K,"<>キャンセル待ち"';

  for (var i=0; i<showCount; i++) {
    var dt = CONFIG.shows[i].dt;
    var r = 5 + i;
    var masterRow = masterShowHeadRow + 1 + i;

    sheet.getRange(r,1).setValue(dt);
    sheet.getRange(r,2).setFormula("=公演マスタ!C"+masterRow); // 定員
    sheet.getRange(r,3).setFormula("=公演マスタ!D"+masterRow); // 予約数
    sheet.getRange(r,4).setFormula("=公演マスタ!E"+masterRow); // 残席

    // 席種別・決済方法別の枚数（予約一覧のF=公演日時、G=席種、H=枚数、M=決済方法）
    var cashTerms = [], cardTerms = [];
    for (var t=0; t<tickets.length; t++) {
      var cCash = 5 + t*2, cCard = cCash + 1;
      sheet.getRange(r,cCash).setFormula(salesSeatFormula("$A" + r, tickets[t].name, "現金"));
      sheet.getRange(r,cCard).setFormula(salesSeatFormula("$A" + r, tickets[t].name, "クレカ"));
      cashTerms.push(L(cCash)+r+"*"+tickets[t].priceCell);
      cardTerms.push(L(cCard)+r+"*"+tickets[t].priceCell);
    }
    if (zentsuuPriceCell) {
      sheet.getRange(r,cTixCash-1).setFormula(
        '=SUMIFS(予約一覧!H:H,予約一覧!F:F,"'+dt+'",予約一覧!G:G,"'+zentsuuLabel()+'",'+live+')'
      );
    }

    // チケット売上（全通券は別途集計）
    sheet.getRange(r,cTixCash  ).setFormula("=" + (cashTerms.join("+") || "0")).setNumberFormat(money);
    sheet.getRange(r,cTixCash+1).setFormula("=" + (cardTerms.join("+") || "0")).setNumberFormat(money);
    sheet.getRange(r,cTixCash+2).setFormula("="+L(cTixCash)+r+"+"+L(cTixCash+1)+r).setNumberFormat(money);

    // 物販
    sheet.getRange(r,cTixCash+3).setFormula(salesGoodsFormula(i, "現金")).setNumberFormat(money);
    sheet.getRange(r,cTixCash+4).setFormula(salesGoodsFormula(i, "クレカ")).setNumberFormat(money);
    sheet.getRange(r,cTixCash+5).setFormula("="+L(cTixCash+3)+r+"+"+L(cTixCash+4)+r).setNumberFormat(money);
    sheet.getRange(r,cTixCash+6).setFormula("="+L(cTixCash+2)+r+"+"+L(cTixCash+5)+r).setNumberFormat(money);
  }

  // 合計行
  var totalRow = 5 + showCount;
  var _r15 = sheet.getRange(totalRow,1);
  _r15.setValue("合計");
  _r15.setFontWeight("bold");
  for (var c=2; c<=lastCol; c++) {
    var col = L(c);
    sheet.getRange(totalRow,c).setFormula("=SUM("+col+"5:"+col+(totalRow-1)+")")
      .setFontWeight("bold").setNumberFormat(c>=cTixCash?money:"0");
  }
  sheet.getRange(totalRow,1,1,lastCol).setBackground("#E8E6F0");

  // 全通券別集計（全通券を販売する場合のみ）
  var ztRow = totalRow + 2;
  if (zentsuuPriceCell) {
    var _r16 = sheet.getRange(ztRow,1);
    _r16.setValue("🎫 全通券集計（" + showCount + "公演分）");
    _r16.setFontWeight("bold");
    _r16.setFontSize(12);
    sheet.getRange(ztRow+1,1,1,4).setValues([["全通券枚数","売上（現金）","売上（クレカ）","合計"]]);
    styleHeader(sheet.getRange(ztRow+1,1,1,4));
    // 全通券はどの公演にも同じ枚数が展開されるので公演数で割る
    var zt = '予約一覧!G:G,"'+zentsuuLabel()+'",'+live;
    sheet.getRange(ztRow+2,1).setFormula('=SUMIFS(予約一覧!H:H,'+zt+')/'+showCount);
    sheet.getRange(ztRow+2,2).setFormula(
      '=SUMIFS(予約一覧!H:H,'+zt+',予約一覧!M:M,"現金")/'+showCount+'*'+zentsuuPriceCell
    ).setNumberFormat(money);
    sheet.getRange(ztRow+2,3).setFormula(
      '=SUMIFS(予約一覧!H:H,'+zt+',予約一覧!M:M,"クレカ")/'+showCount+'*'+zentsuuPriceCell
    ).setNumberFormat(money);
    sheet.getRange(ztRow+2,4).setFormula("=B"+(ztRow+2)+"+C"+(ztRow+2)).setNumberFormat(money);
  }

  // ===== 決済別サマリー =====
  var sumRow = ztRow + 5;
  var _r17 = sheet.getRange(sumRow,1);
  _r17.setValue("💴 決済別サマリー");
  _r17.setFontSize(13);
  _r17.setFontWeight("bold");
  var sh = sumRow + 1;
  sheet.getRange(sh,1,1,4).setValues([["項目","現金","クレカ","合計"]]);
  styleHeader(sheet.getRange(sh,1,1,4));

  var tRow = sh+1; // チケット売上
  sheet.getRange(tRow,1).setValue("チケット売上（通常）");
  sheet.getRange(tRow,2).setFormula("="+L(cTixCash)+totalRow).setNumberFormat("¥#,##0");
  sheet.getRange(tRow,3).setFormula("="+L(cTixCash+1)+totalRow).setNumberFormat("¥#,##0");
  sheet.getRange(tRow,4).setFormula("=B"+tRow+"+C"+tRow).setNumberFormat("¥#,##0");

  var ztSumRow = sh+2; // 全通券売上
  sheet.getRange(ztSumRow,1).setValue("チケット売上（全通券）");
  sheet.getRange(ztSumRow,2).setFormula(zentsuuPriceCell ? "=B"+(ztRow+2) : "=0").setNumberFormat("¥#,##0");
  sheet.getRange(ztSumRow,3).setFormula(zentsuuPriceCell ? "=C"+(ztRow+2) : "=0").setNumberFormat("¥#,##0");
  sheet.getRange(ztSumRow,4).setFormula("=B"+ztSumRow+"+C"+ztSumRow).setNumberFormat("¥#,##0");

  var gRow = sh+3; // 物販
  sheet.getRange(gRow,1).setValue("物販売上");
  sheet.getRange(gRow,2).setFormula(GOODS_TOTAL_FORMULA.現金).setNumberFormat("¥#,##0");
  sheet.getRange(gRow,3).setFormula(GOODS_TOTAL_FORMULA.クレカ).setNumberFormat("¥#,##0");
  sheet.getRange(gRow,4).setFormula("=B"+gRow+"+C"+gRow).setNumberFormat("¥#,##0");

  var subR = sh+4; // 小計
  var _r18 = sheet.getRange(subR,1);
  _r18.setValue("小計");
  _r18.setFontWeight("bold");
  sheet.getRange(subR,2).setFormula("=B"+tRow+"+B"+ztSumRow+"+B"+gRow).setNumberFormat("¥#,##0").setFontWeight("bold");
  sheet.getRange(subR,3).setFormula("=C"+tRow+"+C"+ztSumRow+"+C"+gRow).setNumberFormat("¥#,##0").setFontWeight("bold");
  sheet.getRange(subR,4).setFormula("=B"+subR+"+C"+subR).setNumberFormat("¥#,##0").setFontWeight("bold");
  sheet.getRange(subR,1,1,4).setBackground("#F0EEE9");

  var feeR = sh+5; // クレカ手数料
  var _feeCell = sheet.getRange(feeR,1);
  _feeCell.setValue("クレカ手数料（"+(cr*100).toFixed(2)+"%）");
  _feeCell.setFontColor("#A32D2D");
  var _r19 = sheet.getRange(feeR,2);
  _r19.setValue(0);
  _r19.setNumberFormat("¥#,##0");
  sheet.getRange(feeR,3).setFormula("=ROUND(C"+subR+"*"+cr+",0)").setNumberFormat("¥#,##0").setFontColor("#A32D2D");
  sheet.getRange(feeR,4).setFormula("=C"+feeR).setNumberFormat("¥#,##0").setFontColor("#A32D2D");

  var bankR = sh+6; // 口座入金
  var _r20 = sheet.getRange(bankR,1);
  _r20.setValue("口座入金額（手数料差引後）");
  _r20.setFontColor("#0F6E56");
  sheet.getRange(bankR,2).setValue("—");
  sheet.getRange(bankR,3).setFormula("=C"+subR+"-C"+feeR).setNumberFormat("¥#,##0").setFontColor("#0F6E56").setFontWeight("bold");
  sheet.getRange(bankR,4).setFormula("=C"+bankR).setNumberFormat("¥#,##0");

  var cashTR = sh+8;
  var _r21 = sheet.getRange(cashTR,1);
  _r21.setValue("💵 現金手元合計");
  _r21.setFontWeight("bold");
  _r21.setFontSize(12);
  sheet.getRange(cashTR,2).setFormula("=B"+subR).setNumberFormat("¥#,##0").setFontWeight("bold").setFontSize(12);
  sheet.getRange(cashTR,1,1,4).setBackground("#EAF3DE");

  var bankTR = sh+9;
  var _r22 = sheet.getRange(bankTR,1);
  _r22.setValue("🏦 口座入金合計");
  _r22.setFontWeight("bold");
  _r22.setFontSize(12);
  sheet.getRange(bankTR,2).setFormula("=C"+bankR).setNumberFormat("¥#,##0").setFontWeight("bold").setFontSize(12);
  sheet.getRange(bankTR,1,1,4).setBackground("#E6F1FB");

  var grandR = sh+10;
  var _r23 = sheet.getRange(grandR,1);
  _r23.setValue("📊 総合売上");
  _r23.setFontWeight("bold");
  _r23.setFontSize(12);
  sheet.getRange(grandR,2).setFormula("=D"+subR).setNumberFormat("¥#,##0").setFontWeight("bold").setFontSize(12);
  sheet.getRange(grandR,1,1,4).setBackground("#EEEDFE");

  sheet.setColumnWidth(1,200);
  for (var c=2; c<=lastCol; c++) sheet.setColumnWidth(c, 120);
}

// フォームの説明文・送信後メッセージ
var FORM_CONFIRMATION = "お申し込みありがとうございます！\nご入力のメールアドレスに「ご予約確定」のメールをお送りしました。\n※送信のタイミングで満席になっていた場合は、ご予約をお受けできなかった旨のメールをお送りしています（キャンセル待ちの受付はしておりません）。";

function formSeatText() {
  return CONFIG.seatTypes.map(function(st){
    return "・" + st.name + "　¥" + String(st.price).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (st.note ? "　" + st.note : "") +
      (st.cap ? "（各回" + st.cap + "席）" : "");
  }).join("\n");
}

function formDescriptionText() {
  return CONFIG.organizer + "\n" + CONFIG.venue + "\n\n" +
    "【公演日時】（開場は開演の" + CONFIG.doorsOpenMinutes + "分前）\n" + scheduleText() + "\n\n" +
    "【チケット】\n" + formSeatText() + "\n\n" +
    "【お支払い】\n" + CONFIG.payment.ticket + "\n" + CONFIG.payment.goods + "\n\n" +
    "【ご予約について】\n送信と同時にご予約が確定し、「ご予約確定」のメールが届きます。\n" +
    "満席の公演・席種はお申し込みいただけません（キャンセル待ちの受付はしておりません）。下の「ご希望の公演日時」の残席をご確認のうえお申し込みください。\n" +
    "全席満席の公演・開演を過ぎた公演は、公演日時の選択肢に表示されません。" +
    (isReservationOpen() ? "" : "\n\n【予約受付開始】" + CONFIG.reservationOpenLabel + "〜");
}

// ============================================================
// 予約受付の開始（CONFIG.reservationOpenAt）
//   setup_openSchedule() を1回実行すると、開始前ならフォームを閉じて案内を表示し、
//   開始時刻に openReservations() が自動で動いてフォームを開く（案内も消える）
// ============================================================
function reservationOpenDate() {
  return new Date(CONFIG.reservationOpenAt);
}

function isReservationOpen() {
  return !CONFIG.reservationOpenAt || new Date() >= reservationOpenDate();
}

function closedFormMessage() {
  return "「" + CONFIG.title + "」のチケット予約受付は " + CONFIG.reservationOpenLabel + " から開始します。\n" +
    "開始時刻になると、このページからご予約いただけるようになります。";
}

// 全公演終了後：予約フォームの受付を止め、閉じたときの表示を「本公演は終了しました。」にする
function closeReservationsEnded() {
  var form = FormApp.openById(PropertiesService.getScriptProperties().getProperty("FORM_ID"));
  ScriptApp.getProjectTriggers().forEach(function(t){
    if (t.getHandlerFunction() === "openReservations") ScriptApp.deleteTrigger(t);
  });
  form.setCustomClosedFormMessage("本公演は終了しました。\n" + CONFIG.title + " にご来場・ご声援いただき、誠にありがとうございました。");
  form.setAcceptingResponses(false);
  return "予約フォームを閉じました（本公演は終了しました）";
}

function setup_openSchedule() {
  var form = FormApp.openById(PropertiesService.getScriptProperties().getProperty("FORM_ID"));
  ScriptApp.getProjectTriggers().forEach(function(t){
    if (t.getHandlerFunction() === "openReservations") ScriptApp.deleteTrigger(t);
  });
  if (isReservationOpen()) {
    openReservations();
    return "予約受付の開始時刻を過ぎているため、フォームを開きました";
  }
  form.setCustomClosedFormMessage(closedFormMessage());
  form.setAcceptingResponses(false);
  form.setDescription(formDescriptionText());
  ScriptApp.newTrigger("openReservations").timeBased().at(reservationOpenDate()).create();
  var msg = "フォームを閉じました。" + CONFIG.reservationOpenLabel + " に自動で予約受付を開始します";
  Logger.log("✅ " + msg);
  return msg;
}

// 開始時刻にトリガーから呼ばれる（手動で実行すれば今すぐ受付開始）
function openReservations() {
  var form = FormApp.openById(PropertiesService.getScriptProperties().getProperty("FORM_ID"));
  form.setAcceptingResponses(true);
  fix_formText();
  ScriptApp.getProjectTriggers().forEach(function(t){
    if (t.getHandlerFunction() === "openReservations") ScriptApp.deleteTrigger(t);
  });
  Logger.log("✅ 予約受付を開始しました: " + form.getPublishedUrl());
  return "予約受付を開始しました";
}

// 更新用：予約フォームの説明文を最新にし、キャスト設定の個別URLを「取り扱いキャスト選択済みのフォーム」にする（1回だけ実行）
function update_formTextAndCastUrls() {
  fix_formText();
  updateCastUrls();
  buildControlPanel();
  Logger.log("✅ フォームの説明文と個別URL、操作パネルのリンクを更新しました");
}

// 更新用（2026/09/28 鍵の修正）：個別URLの鍵を作り直し、操作パネルにテスト予約ボタンを追加し、テスト予約を入れる
function update_fixKeysAndAddTests() {
  updateCastUrls();
  buildControlPanel();
  test_addSampleReservations();
  Logger.log("✅ 個別URLの鍵を作り直し、操作パネルを更新し、テスト予約を入れました");
}

// 更新用：キャスト設定に「予約の公開範囲」列を追加し、鍵付きの個別URLと操作パネルを更新する（1回だけ実行）
function update_viewScope() {
  Logger.log("✅ " + syncCastSheet());
  buildControlPanel();
  Logger.log("✅ 予約の公開範囲の列を追加し、個別URLと操作パネルを更新しました");
}

// 更新用：操作パネルを最新版に作り直し、キャスト設定にスタッフなどの不足行を追加する（1回だけ実行）
function update_panelAndMembers() {
  buildControlPanel();
  Logger.log("✅ 操作パネルを最新版にしました");
  Logger.log("✅ " + syncCastSheet());
}

// ============================================================
// テスト予約：全キャストに3件ずつランダムな予約を入れる／まとめて消す
//   ・メールアドレスは空欄（確認メールは送られない）
//   ・予約番号は Z-001〜（本番の R- 連番を消費しない）、備考は「【テスト】」で始まる
// ============================================================
var TEST_NOTE = "【テスト】";

function test_addSampleReservations() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("予約一覧");
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  var col = function(h){ return headers.indexOf(h); };

  var sei = [["佐藤","さとう"],["鈴木","すずき"],["高橋","たかはし"],["田中","たなか"],["伊藤","いとう"],["渡辺","わたなべ"],
             ["山本","やまもと"],["中村","なかむら"],["小林","こばやし"],["加藤","かとう"],["吉田","よしだ"],["山田","やまだ"],
             ["松本","まつもと"],["井上","いのうえ"],["木村","きむら"],["林","はやし"],["清水","しみず"],["森","もり"]];
  var mei = [["陽菜","ひな"],["結衣","ゆい"],["葵","あおい"],["美咲","みさき"],["さくら","さくら"],["莉子","りこ"],
             ["蓮","れん"],["湊","みなと"],["大翔","ひろと"],["悠真","ゆうま"],["颯太","そうた"],["陽斗","はると"]];
  var notes = ["", "", "", "通路側希望", "初観劇です", "車椅子で来場予定", "差し入れあり"];
  var statuses = ["仮予約済み", "仮予約済み", "本予約済み"];
  var pick = function(a){ return a[Math.floor(Math.random() * a.length)]; };

  var rows = [];
  CONFIG.groups.forEach(function(g){
    g.casts.forEach(function(c){
      for (var k = 0; k < 3; k++) {
        var s1 = pick(sei), m1 = pick(mei);
        var torioki = Math.random() < 0.3;
        var row = headers.map(function(){ return ""; });
        row[col("タイムスタンプ")]   = new Date();
        row[col("取り扱いキャスト")] = c.name + " 【" + g.name + "】";
        row[col("お名前")]           = s1[0] + " " + m1[0];
        row[col("ふりがな")]         = s1[1] + " " + m1[1];
        row[col("公演日時")]         = pick(CONFIG.shows).dt;
        row[col("席種")]             = pick(CONFIG.seatTypes).name;
        row[col("枚数")]             = 1 + Math.floor(Math.random() * 3);
        row[col("備考")]             = TEST_NOTE + pick(notes);
        row[col("予約番号")]         = generateReservationNo("Z");
        row[col("ステータス")]       = torioki ? "本予約済み" : pick(statuses);
        if (col("取り置きフラグ") >= 0) row[col("取り置きフラグ")] = torioki ? "取り置き" : "";
        rows.push(row);
      }
    });
  });

  var start = sheet.getLastRow() + 1;
  sheet.getRange(start, 1, rows.length, headers.length).setValues(rows);
  if (col("キャンセル") >= 0) sheet.getRange(start, col("キャンセル") + 1, rows.length, 1).insertCheckboxes();

  updateAttendanceSheets();
  updateRemainingSeats();
  Logger.log("✅ テスト予約を " + rows.length + " 件追加しました（予約番号 Z-、備考「" + TEST_NOTE + "」）");
}

function test_removeSampleReservations() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("予約一覧");
  var data = sheet.getDataRange().getValues();
  var headers = data[0].map(String);
  var noteCol = headers.indexOf("備考"), resCol = headers.indexOf("予約番号");
  var removed = 0;
  for (var r = data.length - 1; r >= 1; r--) {
    if (String(data[r][noteCol]).indexOf(TEST_NOTE) === 0 && String(data[r][resCol]).indexOf("Z-") === 0) {
      sheet.deleteRow(r + 1);
      removed++;
    }
  }
  PropertiesService.getScriptProperties().deleteProperty("resNo_Z");
  updateAttendanceSheets();
  updateRemainingSeats();
  Logger.log("🗑 テスト予約を " + removed + " 件削除しました");
}

// 修正用：作成済みフォームの説明文・送信後メッセージを最新の文言に更新（1回だけ実行）
function fix_formText() {
  var formId = PropertiesService.getScriptProperties().getProperty("FORM_ID");
  var form = FormApp.openById(formId);
  form.setDescription(formDescriptionText());
  form.setConfirmationMessage(FORM_CONFIRMATION);
  // 席種の質問の説明（料金）も最新にする
  form.getItems(FormApp.ItemType.LIST).forEach(function(item){
    if (item.getTitle() === "席種") item.setHelpText(formSeatText());
  });
  Logger.log("✅ フォームの説明文・席種の料金・送信後メッセージを更新しました: " + form.getPublishedUrl());
}

// ============================================================
// STEP 2: Googleフォーム作成
// ============================================================
function createForm(ss) {
  // 販売中の席種と特別チケットを取得（公演マスタのチェックボックスに従う）
  var masterSheet = ss.getSheetByName("公演マスタ");
  var seatChoices = getSeatChoicesFromMaster(masterSheet);

  var form = FormApp.create(CONFIG.title + " 予約フォーム");
  var seatText = formSeatText();
  form.setDescription(formDescriptionText());
  form.setCollectEmail(false);
  form.setConfirmationMessage(FORM_CONFIRMATION);

  // 質問1：取り扱いキャスト
  var castChoices = [];
  for (var gi=0; gi<CONFIG.groups.length; gi++) {
    var group = CONFIG.groups[gi];
    for (var ci=0; ci<group.casts.length; ci++) {
      castChoices.push(group.casts[ci].name + " 【" + group.name + "】");
    }
  }
  form.addListItem().setTitle("取り扱いキャスト").setChoiceValues(castChoices).setRequired(true);

  // 質問2〜4
  form.addTextItem().setTitle("お名前").setHelpText("例：山田 太郎").setRequired(true);
  form.addTextItem().setTitle("ふりがな").setHelpText("例：やまだ たろう").setRequired(true);
  form.addTextItem().setTitle("メールアドレス")
    .setHelpText("予約受付の確認メールを " + CONFIG.mail.from + " からお送りします")
    .setValidation(FormApp.createTextValidation().requireTextIsEmail().build())
    .setRequired(true);

  // 質問5：公演日時
  var showChoices = CONFIG.shows.map(function(s){ return s.dt; });
  form.addListItem().setTitle("ご希望の公演日時").setChoiceValues(showChoices).setRequired(true);

  // 質問6：席種（販売中のもののみ）
  form.addListItem().setTitle("席種").setHelpText(seatText).setChoiceValues(seatChoices).setRequired(true);

  // 質問7：枚数
  form.addListItem().setTitle("枚数").setChoiceValues(["1枚","2枚","3枚","4枚","5枚"]).setRequired(true);

  // 質問8：備考
  form.addParagraphTextItem().setTitle("備考・ご要望").setRequired(false);

  // 回答シートは作らない（フォーム送信トリガーで予約一覧に直接書き込むため、二重にならないようにする）

  // キャスト別URL記録
  var castSheet = ss.getSheetByName("キャスト設定");
  var baseUrl = form.getPublishedUrl();
  var row = 2;
  for (var gi=0; gi<CONFIG.groups.length; gi++) {
    var group = CONFIG.groups[gi];
    for (var ci=0; ci<group.casts.length; ci++) {
      castSheet.getRange(row,8).setValue(baseUrl + " (entry IDは後で追加)");
      row++;
    }
  }
  return form;
}

// 公演マスタから販売中の席種選択肢を取得
function getSeatChoicesFromMaster(masterSheet) {
  var choices = [];
  // 席種は7行目〜（seatTypes.length分）
  for (var i=0; i<CONFIG.seatTypes.length; i++) {
    var r = 7 + i;
    var enabled = masterSheet.getRange(r,3).getValue();
    if (enabled) choices.push(CONFIG.seatTypes[i].name);
  }
  // 特別チケット
  var spStart = 7 + CONFIG.seatTypes.length + 1 + 1 + 1;
  for (var i=0; i<CONFIG.specialTickets.length; i++) {
    var r = spStart + i;
    var enabled = masterSheet.getRange(r,3).getValue();
    if (enabled) choices.push(CONFIG.specialTickets[i].name);
  }
  if (choices.length === 0) choices = [defaultSeatType()]; // フォールバック
  return choices;
}

// ============================================================
// STEP 3: トリガー設定
// ============================================================
function setTriggers(form) {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i=0; i<triggers.length; i++) ScriptApp.deleteTrigger(triggers[i]);

  // フォーム送信トリガー
  ScriptApp.newTrigger("onFormSubmit").forForm(form).onFormSubmit().create();

  // 5分ごと：GitHub の main を確認して自動反映
  ScriptApp.newTrigger("autoDeployTick").timeBased().everyMinutes(5).create();

  // 1時間ごと：予約フォームの残席表示を更新
  ScriptApp.newTrigger("updateFormAvailability").timeBased().everyHours(1).create();

  // 毎日22時：LINE通知
  ScriptApp.newTrigger("sendDailyLineNotification")
    .timeBased().atHour(CONFIG.notify.hour).everyDays(1).create();

  // 毎日0時：受付表・サマリー更新
  ScriptApp.newTrigger("updateAttendanceSheets")
    .timeBased().atHour(0).everyDays(1).create();

  // スプシ編集時：操作パネルのチェックボックスで関数を実行
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  // ※ 関数名を onEdit にするとシンプルトリガーとしても二重に動き、
  //   そちらではメール・LINE送信が権限エラーになるため handleEdit にしている
  ScriptApp.newTrigger("handleEdit")
    .forSpreadsheet(ss)
    .onEdit()
    .create();

  Logger.log("✅ トリガーを設定しました（フォーム送信・毎日22時・毎日0時・編集時）");
}

// ============================================================
// フォーム送信時の処理
// ============================================================
function onFormSubmit(e) {
  var ss      = SpreadsheetApp.getActiveSpreadsheet();
  var sheet   = ss.getSheetByName("予約一覧");
  var answers = e.response.getItemResponses();

  // 質問タイトルで値を取得
  var seatType = "", seatCount = "", showDt = "";
  for (var i = 0; i < answers.length; i++) {
    var title = answers[i].getItem().getTitle();
    var val   = answers[i].getResponse();
    if (title.indexOf("席種") !== -1)                                     seatType  = val;
    if (title.indexOf("枚数") !== -1)                                     seatCount = toSeatCount(val);
    if (title.indexOf("公演日時") !== -1 || title.indexOf("公演") !== -1) showDt    = val;
  }
  if (e.seatOverride) seatType = e.seatOverride;

  // ヘッダーで列番号を特定
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var colMap  = {};
  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i]);
    if (h === "タイムスタンプ")             colMap.ts          = i + 1;
    if (h === "席種")                       colMap.seatType    = i + 1;
    if (h === "枚数")                       colMap.seatCount   = i + 1;
    if (h === "予約番号")                   colMap.resNo       = i + 1;
    if (h === "ステータス")                 colMap.status      = i + 1;
    if (h.indexOf("取り置きフラグ") !== -1) colMap.torioki     = i + 1;
    if (h === "キャンセル")                 colMap.cancel      = i + 1;
  }

  // この回答の行を特定し、予約番号を付けるところまでをロックして1件ずつ行う
  //   以前は「30秒以内のタイムスタンプで予約番号が空の行」を自分の行とみなしていたため、数秒差で届いた別の方の行を取ってしまい、
  //   後の方の回答が予約一覧に入らず、1行に2つの予約番号が付いて片方が欠番になっていた（10/12 受付開始直後の5件・R-005/010/011/016/025）
  //   → 同じお名前で、タイムスタンプが2秒以内の行だけを自分の行とみなす
  var responseTimestamp = e.response.getTimestamp();
  var cName = headers.map(String).indexOf("お名前");
  var normName = function(v){ return String(v || "").replace(/[\s　]/g, ""); };
  var myName = "";
  for (var i = 0; i < answers.length; i++) if (answers[i].getItem().getTitle().indexOf("お名前") !== -1) myName = normName(answers[i].getResponse());
  var targetRow = -1, reservationNo;
  var rowLock = LockService.getScriptLock();
  rowLock.waitLock(30000);
  try {
    var data = sheet.getDataRange().getValues();
    for (var r = data.length - 1; r >= 1; r--) {
      var rowTs = data[r][colMap.ts - 1];
      if (!rowTs || data[r][colMap.resNo - 1]) continue;
      var diff = Math.abs(new Date(rowTs).getTime() - responseTimestamp.getTime());
      if (diff < 2000 && (cName < 0 || normName(data[r][cName]) === myName)) { targetRow = r + 1; break; }
    }
    // 見つからない場合は予約一覧に行を追加する
    if (targetRow === -1) targetRow = appendResponseToReservationSheet(sheet, headers, answers, responseTimestamp);
    if (targetRow === -1) { Logger.log("onFormSubmit: 対象行が見つかりませんでした"); return; }
    reservationNo = generateReservationNo("R");
    if (colMap.resNo) sheet.getRange(targetRow, colMap.resNo).setValue(reservationNo);
    SpreadsheetApp.flush();
  } finally {
    rowLock.releaseLock();
  }
  e.row = targetRow;

  // 残席があれば本予約、足りなければキャンセル待ち（仮予約）。同時送信で定員を超えないようロックする
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  var waitlisted = false;
  try {
    waitlisted = showDt && seatType !== "全通券" &&
      remainingSeatsFor(sheet, showDt, targetRow, seatType) < (Number(seatCount) || 1);
    // キャンセル待ちは受け付けない：満席なら「満席のため受付不可」にして席数に数えない
    if (colMap.status) sheet.getRange(targetRow, colMap.status).setValue(waitlisted ? STATUS_FULL : STATUS_CONFIRMED);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  if (colMap.resNo)    sheet.getRange(targetRow, colMap.resNo).setValue(reservationNo);
  if (colMap.torioki)  sheet.getRange(targetRow, colMap.torioki).setValue("");
  if (colMap.seatType) sheet.getRange(targetRow, colMap.seatType).setValue(seatType);
  if (colMap.seatCount)sheet.getRange(targetRow, colMap.seatCount).setValue(seatCount);
  if (colMap.cancel)   sheet.getRange(targetRow, colMap.cancel).insertCheckboxes().setValue(false);

  // 全通券の場合：全公演に同じ予約を複製
  if (seatType === "全通券") {
    expandZentsuu(ss, sheet, targetRow, e.response, reservationNo);
  }

  // 該当公演の受付表を即時更新
  if (showDt) {
    try { updateSingleAttendanceSheet(ss, showDt); } catch(err) { Logger.log("受付表更新エラー: " + err.message); }
  }

  // 残席更新
  try { updateRemainingSeats(); } catch(err) {}

  if (!waitlisted) addToDailyStack(e.response);   // お断りした申し込みはキャストへの予約通知に載せない

  // お客様へメール（本予約＝ご予約確定／満席＝キャンセル待ち受付）
  e.resNo = reservationNo; e.waitlisted = waitlisted;
  if (!e.noMail) try { sendReservationReceivedMail(e.response, reservationNo, waitlisted, e.late); } catch(err) { Logger.log("予約メール送信エラー: " + err.message); }
}

// ============================================================
// 本予約／キャンセル待ち
// ============================================================
var STATUS_CONFIRMED = "本予約済み";
var STATUS_WAIT      = "キャンセル待ち";
var STATUS_FULL      = "満席のため受付不可";   // 12/6〜：キャンセル待ちは受け付けず、満席の席種へのお申し込みはこの状態にしてお断りのメールを送る

// 席数に数える予約か（キャンセル・キャンセル待ちは数えない）
function countsAsSeat(status) {
  status = String(status || "");
  return status !== "キャンセル" && status !== STATUS_WAIT && status !== STATUS_FULL;
}

function sameShow(a, b) {
  a = String(a || "").trim(); b = String(b || "").trim();
  return a === b || a.replace(/\s/g, "") === b.replace(/\s/g, "");
}

// 公演の定員（公演マスタの値を優先）
function showCapacity(showDt) {
  var master = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("公演マスタ");
  if (master) {
    var data = master.getDataRange().getValues();
    for (var i = 0; i < data.length; i++) {
      if (sameShow(data[i][1], showDt) && typeof data[i][2] === "number") return data[i][2];
    }
  }
  for (var i = 0; i < CONFIG.shows.length; i++) if (sameShow(CONFIG.shows[i].dt, showDt)) return CONFIG.shows[i].cap;
  return 0;
}

// 席種ごとの販売上限（公演の seatCaps → CONFIG.seatTypes の cap の順。未設定なら上限なし）
function seatCap(seatType, showDt) {
  for (var j = 0; showDt && j < CONFIG.shows.length; j++) {
    var sc = CONFIG.shows[j].seatCaps;
    if (sc && sameShow(CONFIG.shows[j].dt, showDt) && sc[String(seatType)] !== undefined) return sc[String(seatType)];
  }
  for (var i = 0; i < CONFIG.seatTypes.length; i++) {
    if (CONFIG.seatTypes[i].name === String(seatType || "")) return CONFIG.seatTypes[i].cap || Infinity;
  }
  return Infinity;
}

// SS席の上限超過分（まだ SS席のままの予約）を、変更先の席種ごとに数える：{ "S席": n, "A席": m }
//   お客様の席種を予約一覧で書き換えれば超過ではなくなるので、二重には数えない
function pendingSeatMoves(showDt) {
  var cache = pendingSeatMoves._cache || (pendingSeatMoves._cache = ssOverflowTargets());
  var out = {};
  cache.forEach(function(t){ if (sameShow(t.show, showDt)) out[t.newSeat] = (out[t.newSeat] || 0) + t.count; });
  return out;
}

// 残席（excludeRow の行は数えない。1始まりの行番号）
//   seatType を渡すと、公演全体の残席と、その席種の残り（上限 − 予約済み）の少ない方を返す
function remainingSeatsFor(sheet, showDt, excludeRow, seatType) {
  if (showEnded(showDt)) return 0;   // 開演を過ぎた公演は受付終了（予約フォーム・取り置きとも確定にしない）
  var data = sheet.getDataRange().getValues();
  var hdr = data[0].map(String);
  var cShow = hdr.indexOf("公演日時"), cStatus = hdr.indexOf("ステータス"), cCount = hdr.indexOf("枚数"), cSeat = hdr.indexOf("席種");
  var used = 0, usedSeat = 0;
  for (var i = 1; i < data.length; i++) {
    if (i + 1 === excludeRow) continue;
    if (!sameShow(data[i][cShow], showDt) || !countsAsSeat(data[i][cStatus])) continue;
    var n = toSeatCount(data[i][cCount]);
    used += n;
    if (seatType && String(data[i][cSeat]) === String(seatType)) usedSeat += n;
  }
  var left = showCapacity(showDt) - used;
  return seatType ? Math.min(left, seatCap(seatType, showDt) - usedSeat - (pendingSeatMoves(showDt)[seatType] || 0)) : left;
}

// キャンセル待ちを申込順に繰り上げる（空きに収まる予約だけ本予約にしてメールを送る）
//   showDt を省略すると全公演
function promoteWaitlist(showDt) {
  if (!CONFIG.mail.cancel && Object.keys(CONFIG.shows).length && CONFIG.shows.every(function(sh){ return showEnded(sh.dt); })) return "全公演終了のため繰り上げは行いません";   // 全公演終了後は繰り上げ（確定メール）をしない
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  var promoted = [];
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("予約一覧");
    var data = sheet.getDataRange().getValues();
    var hdr = data[0].map(String);
    var c = {
      ts: hdr.indexOf("タイムスタンプ"), show: hdr.indexOf("公演日時"), status: hdr.indexOf("ステータス"),
      count: hdr.indexOf("枚数"), name: hdr.indexOf("お名前"), mail: hdr.indexOf("メールアドレス"),
      seat: hdr.indexOf("席種"), resNo: hdr.indexOf("予約番号"), cast: hdr.indexOf("取り扱いキャスト")
    };
    var shows = showDt ? [showDt] : CONFIG.shows.map(function(s){ return s.dt; });
    shows.forEach(function(dt){
      var used = 0, usedBySeat = {}, waits = [];
      for (var i = 1; i < data.length; i++) {
        if (!sameShow(data[i][c.show], dt)) continue;
        var st = String(data[i][c.status] || "");
        if (st === STATUS_WAIT) waits.push(i);
        else if (countsAsSeat(st)) {
          var k = toSeatCount(data[i][c.count]), seat = String(data[i][c.seat]);
          used += k;
          usedBySeat[seat] = (usedBySeat[seat] || 0) + k;
        }
      }
      var left = showCapacity(dt) - used;
      var pend = pendingSeatMoves(dt);
      Object.keys(pend).forEach(function(k){ usedBySeat[k] = (usedBySeat[k] || 0) + pend[k]; });
      waits.sort(function(a, b){ return new Date(data[a][c.ts]) - new Date(data[b][c.ts]); });
      waits.forEach(function(i){
        var n = toSeatCount(data[i][c.count]), seat = String(data[i][c.seat]);
        // 公演全体と席種の上限の両方に収まるときだけ繰り上げる
        if (n > left || (usedBySeat[seat] || 0) + n > seatCap(seat, dt)) return;
        left -= n;
        usedBySeat[seat] = (usedBySeat[seat] || 0) + n;
        sheet.getRange(i + 1, c.status + 1).setValue(STATUS_CONFIRMED);
        data[i][c.status] = STATUS_CONFIRMED;
        try {
          sendBookingConfirmedMail({
            mail: data[i][c.mail], name: data[i][c.name], show: data[i][c.show], seat: data[i][c.seat],
            count: n, resNo: data[i][c.resNo], cast: data[i][c.cast]
          }, true);
        } catch(err) { Logger.log("繰り上げメール送信エラー: " + err.message); }
        promoted.push(data[i][c.resNo]);
      });
      if (promoted.length) {
        try { updateSingleAttendanceSheet(ss, dt); } catch(err) {}
      }
    });
    if (promoted.length) { try { updateRemainingSeats(); } catch(err) {} }
  } finally {
    lock.releaseLock();
  }
  var msg = promoted.length ? promoted.join("・") + " をキャンセル待ちから本予約に繰り上げました" : "繰り上げできるキャンセル待ちはありません";
  Logger.log("✅ " + msg);
  return msg;
}

// 更新用（1回だけ実行）：幸村宥弐の予約名義を「BSD」に変える
//   キャスト設定・LINEユーザー・予約一覧の名前を置き換え、予約フォームの「取り扱いキャスト」の選択肢と個別URLを作り直す
//   LINE登録（UserID）・メールアドレス・既存の予約はそのまま引き継ぐ
function update_renameToBSD() {
  var OLD = "幸村宥弐", NEW = "BSD";
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var group = CONFIG.groups[0].name;
  var replaced = 0;
  [["キャスト設定", 1, OLD, NEW], ["LINEユーザー", 2, OLD, NEW],
   ["予約一覧", 2, OLD + " 【" + group + "】", NEW + " 【" + group + "】"]].forEach(function(t){
    var sh = ss.getSheetByName(t[0]);
    if (!sh || sh.getLastRow() < 2) return;
    var rng = sh.getRange(2, t[1], sh.getLastRow() - 1, 1);
    var vals = rng.getValues();
    vals.forEach(function(v){ if (String(v[0]).trim() === t[2]) { v[0] = t[3]; replaced++; } });
    rng.setValues(vals);
  });
  updateFormCastChoices();
  Logger.log("✅ " + syncCastSheet());
  buildControlPanel();
  Logger.log("✅ 幸村宥弐 → BSD に " + replaced + " か所置き換え、フォームの選択肢と個別URLを更新しました");
}

// 予約フォームの「取り扱いキャスト」の選択肢を CONFIG のキャストで作り直す
function updateFormCastChoices() {
  var form = FormApp.openById(PropertiesService.getScriptProperties().getProperty("FORM_ID"));
  var choices = [];
  CONFIG.groups.forEach(function(g){ g.casts.forEach(function(c){ choices.push(c.name + " 【" + g.name + "】"); }); });
  form.getItems(FormApp.ItemType.LIST).forEach(function(item){
    if (item.getTitle() === "取り扱いキャスト") item.asListItem().setChoiceValues(choices);
  });
}

// ============================================================
// 残席表示（予約フォーム・予約サイト）
//   15席以上＝余裕あり／11〜14席＝残りわずか／10席以下＝残り○席／0＝満席
// ============================================================
// 公演の開演時刻（ミリ秒）。開演を過ぎた公演は「受付終了」にする
function showStartMs(dt) {
  var m = String(dt).match(/^(\d{1,2})\/(\d{1,2}).*?(\d{1,2}):(\d{2})/);
  if (!m) return 0;
  var y = Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy");
  return new Date(y + "/" + m[1] + "/" + m[2] + " " + m[3] + ":" + m[4] + ":00 +0900").getTime();
}
function showEnded(dt) {
  var t = showStartMs(dt);
  return t > 0 && Date.now() >= t;
}

function availabilityLabel(n) {
  if (n <= 0)  return "満席";
  if (n >= 15) return "余裕あり";
  if (n >= 11) return "残りわずか";
  return "残り" + n + "席";
}

// 公演ごと・席種ごとの残席（公演全体の残りと席種の上限の少ない方）
function seatAvailability() {
  var data = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("予約一覧").getDataRange().getValues();
  var hdr = data[0].map(String);
  var cShow = hdr.indexOf("公演日時"), cStatus = hdr.indexOf("ステータス"), cCount = hdr.indexOf("枚数"), cSeat = hdr.indexOf("席種");
  return CONFIG.shows.map(function(show){
    var used = 0, bySeat = {};
    for (var i = 1; i < data.length; i++) {
      if (!sameShow(data[i][cShow], show.dt) || !countsAsSeat(data[i][cStatus])) continue;
      var n = toSeatCount(data[i][cCount]), seat = String(data[i][cSeat]);
      used += n;
      bySeat[seat] = (bySeat[seat] || 0) + n;
    }
    var left = showCapacity(show.dt) - used;
    var pending = pendingSeatMoves(show.dt);
    return {
      show: show.dt, booked: used, capacity: showCapacity(show.dt),
      seats: CONFIG.seatTypes.map(function(st){
        var ended = showEnded(show.dt);
        var rem = ended ? 0 : Math.max(0, Math.min(left, seatCap(st.name, show.dt) - (bySeat[st.name] || 0) - (pending[st.name] || 0)));
        return { seat: st.name, remaining: rem, label: ended ? "受付終了" : availabilityLabel(rem),
                 booked: bySeat[st.name] || 0, cap: seatCap(st.name, show.dt), pending: pending[st.name] || 0 };
      })
    };
  });
}

// 売上管理シートの下に「席種別の残席」表を書く（予約一覧から毎回計算し直す。数式ではなく値）
//   残席の更新・キャンセル・フォーム送信のたび、と1時間ごとに自動で更新される
var SEAT_SUMMARY_TITLE = "🎟 席種別の残席（予約サイト・フォームと同じ計算）";
function writeSeatSummary() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("売上管理");
  if (!sheet) return;
  var av = seatAvailability();
  var seats = CONFIG.seatTypes.map(function(st){ return st.name; });
  // 既存の表の位置を探す（無ければ一番下の2行あけた所）
  var colA = sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), 1).getValues();
  var top = -1;
  for (var i = 0; i < colA.length; i++) if (String(colA[i][0]) === SEAT_SUMMARY_TITLE) { top = i + 1; break; }
  if (top < 0) top = sheet.getLastRow() + 3;
  var width = 1 + seats.length * 3 + 2;
  var height = 3 + av.length + 2;
  sheet.getRange(top, 1, height, width).breakApart().clear();

  sheet.getRange(top, 1).setValue(SEAT_SUMMARY_TITLE).setFontWeight("bold").setFontSize(12);
  sheet.getRange(top, 4).setValue("更新：" + Utilities.formatDate(new Date(), "Asia/Tokyo", "M/d HH:mm"))
    .setFontColor("#6B6B67");
  var h1 = ["公演日時"], h2 = [""];
  seats.forEach(function(n){ h1.push(n, "", ""); h2.push("予約", "上限", "残り"); });
  h1.push("全体", ""); h2.push("予約／定員", "残り");
  sheet.getRange(top + 1, 1, 2, width).setValues([h1, h2]);
  styleHeader(sheet.getRange(top + 1, 1, 2, width));
  for (var k = 0; k < seats.length; k++) sheet.getRange(top + 1, 2 + k * 3, 1, 3).merge().setHorizontalAlignment("center");
  sheet.getRange(top + 1, 2 + seats.length * 3, 1, 2).merge().setHorizontalAlignment("center");

  var rows = av.map(function(a){
    var r = [a.show];
    a.seats.forEach(function(x){ r.push(x.booked, x.cap, x.remaining === 0 ? "満席" : x.remaining); });
    r.push(a.booked + " ／ " + a.capacity, Math.max(0, a.capacity - a.booked));
    return r;
  });
  var body = sheet.getRange(top + 3, 1, rows.length, width);
  body.setValues(rows).setHorizontalAlignment("center");
  sheet.getRange(top + 3, 1, rows.length, 1).setHorizontalAlignment("left");
  // 残りの列に色：満席＝赤、3席以下＝黄、それ以外＝緑
  av.forEach(function(a, i){
    a.seats.forEach(function(x, k){
      var cell = sheet.getRange(top + 3 + i, 4 + k * 3);
      cell.setFontWeight("bold").setBackground(x.remaining === 0 ? "#F4C7C3" : x.remaining <= 3 ? "#FCE8B2" : "#D9EAD3");
      if (x.booked > x.cap) sheet.getRange(top + 3 + i, 2 + k * 3).setFontColor("#C0392B").setFontWeight("bold");
    });
  });
  sheet.getRange(top + 3 + rows.length, 1).setValue(
    "※「残り」は予約サイト・フォームの残席表示と同じ数（キャンセル・キャンセル待ちは数えない）。予約数が上限を超えている席種は赤字。")
    .setFontColor("#6B6B67");
}

// 予約サイトに返すデータ（1分キャッシュ）
function availabilityJson() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get("availability");
  if (hit) return JSON.parse(hit);
  var out = {
    updated: Utilities.formatDate(new Date(), "Asia/Tokyo", "M/d HH:mm"),
    shows: seatAvailability().map(function(s){
      return { show: s.show, seats: s.seats.map(function(x){ return { seat: x.seat, label: x.label }; }) };
    })
  };
  cache.put("availability", JSON.stringify(out), 60);
  return out;
}

function availabilityText() {
  return "【残席状況】" + Utilities.formatDate(new Date(), "Asia/Tokyo", "M/d HH:mm") + " 時点\n" +
    seatAvailability().map(function(s){
      return "・" + s.show + "　" + s.seats.map(function(x){ return x.seat + " " + x.label; }).join("／");
    }).join("\n") +
    "\n※満席の席種へのお申し込みはお受けできません（キャンセル待ちの受付はしておりません）。全席満席の公演・開演を過ぎた公演は選択肢に表示されません。";
}

// 予約フォームの「ご希望の公演日時」の説明欄に残席を表示する
function updateFormAvailability() {
  // キャンセルの取りこぼしを拾う（1時間ごとの実行時）
  try { if (normalizeShowTexts()) updateRemainingSeats(); } catch (err) { Logger.log("公演日時の表記確認エラー: " + err.message); }
  try { reconcileCancellations(); } catch (err) { Logger.log("キャンセル取りこぼし確認エラー: " + err.message); }
  try { fillMissingTimestamps(); } catch (err) { Logger.log("タイムスタンプ補完エラー: " + err.message); }
  // 売上管理シートの「席種別の残席」表も一緒に更新（失敗してもフォームの更新は止めない）
  try { writeSeatSummary(); } catch (err) { Logger.log("席種別の残席表の更新エラー: " + err.message); }
  var form = FormApp.openById(PropertiesService.getScriptProperties().getProperty("FORM_ID"));
  // 開演を過ぎた公演・全席満席の公演は「ご希望の公演日時」の選択肢から外す（予約・キャンセルのたびと1時間ごとに見直す。選べる公演が無くなったら選択肢はそのまま）
  // 全席満席の公演も選択肢から外す（キャンセル待ちは受け付けないため）
  var av = {}; seatAvailability().forEach(function(a){ av[a.show] = a.seats.some(function(x){ return x.remaining > 0; }); });
  var openShows = CONFIG.shows.filter(function(s){ return !showEnded(s.dt) && av[s.dt]; }).map(function(s){ return s.dt; });
  form.getItems(FormApp.ItemType.LIST).forEach(function(item){
    if (item.getTitle() !== "ご希望の公演日時") return;
    item.setHelpText(availabilityText());
    if (openShows.length) {
      var li = item.asListItem(), now = li.getChoices().map(function(c){ return c.getValue(); });
      if (now.join("|") !== openShows.join("|")) li.setChoiceValues(openShows);
    }
  });
  CacheService.getScriptCache().remove("availability");
}

// 更新用（1回だけ実行）：残席表示を始める。フォームに残席を出し、1時間ごとの自動更新を設定する
function setup_availability() {
  ScriptApp.getProjectTriggers().forEach(function(t){
    if (t.getHandlerFunction() === "updateFormAvailability") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("updateFormAvailability").timeBased().everyHours(1).create();
  updateFormAvailability();
  Logger.log("✅ 予約フォームに残席を表示しました（1時間ごと・予約やキャンセルのたびに更新）");
  Logger.log(availabilityText());
}

// ============================================================
// GitHub からの自動反映・自動デプロイ（このスクリプトが自分自身を更新する）
//   5分ごとに GitHub の main の Code.gs・HTML を確認し、変わっていれば
//   ① Apps Script API でこのプロジェクトのファイルを書き換え ② 版を作り ③ Webアプリのデプロイを新しい版に差し替え（URLは同じ）
//   ④ 新しいコードで ?api=migrate を呼んで、未実行の更新処理（MIGRATIONS）を実行する
//   初回：appsscript.json に oauthScopes（script.projects・script.deployments ほか）を入れ、setup_selfDeploy() を1回実行
// ============================================================
// コードの目印（変更のたびに更新すると、?api=version で反映を確認できる）
var CODE_REVISION = "2026-12-12-preorder-final";

var SELF_DEPLOY = {
  repo:   "tenrouyorozuya23-source/yorozuya-tenro-apps",
  branch: "main",
  dir:    "stage-booking-kizuna",
  html:   ["index", "checkin", "register", "stock"]
};

function webAppDeploymentId() {
  return CONFIG.webAppUrl.match(/\/s\/([^\/]+)\/exec/)[1];
}

function scriptApi(method, path, body) {
  var res = UrlFetchApp.fetch("https://script.googleapis.com/v1/projects/" + ScriptApp.getScriptId() + path, {
    method: method,
    contentType: "application/json",
    headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
    payload: body ? JSON.stringify(body) : undefined,
    muteHttpExceptions: true
  });
  var code = res.getResponseCode(), text = res.getContentText();
  if (code >= 300) throw new Error("Apps Script API " + method.toUpperCase() + " " + path + " → " + code + ": " + text.slice(0, 500));
  return text ? JSON.parse(text) : {};
}

// GitHub（公開リポジトリ）から Code.gs と HTML を取る
function fetchSourcesFromGitHub() {
  var base = "https://raw.githubusercontent.com/" + SELF_DEPLOY.repo + "/" + SELF_DEPLOY.branch + "/" + SELF_DEPLOY.dir + "/";
  var get = function(name) {
    var res = UrlFetchApp.fetch(base + encodeURIComponent(name) + "?t=" + Date.now(), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error("GitHub から " + name + " を取得できません（" + res.getResponseCode() + "）");
    return res.getContentText("UTF-8");
  };
  var out = { code: get("Code.gs"), html: {} };
  SELF_DEPLOY.html.forEach(function(n){ out.html[n] = get(n + ".html"); });
  // 壊れたファイルや自動反映の仕組みが無いコードで上書きしないための確認
  if (out.code.indexOf("var CONFIG = {") === -1 || out.code.indexOf("function selfDeployFromGitHub") === -1) {
    throw new Error("GitHub の Code.gs が想定と違うため反映を止めました");
  }
  return out;
}

// トリガー・操作パネルから呼ぶ。force=true なら変更が無くても反映する
function selfDeployFromGitHub(force) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return "別の更新が実行中です";
  var version;
  try {
    var props = PropertiesService.getScriptProperties();
    var src = fetchSourcesFromGitHub();
    var hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(src), Utilities.Charset.UTF_8));
    if (force !== true && hash === props.getProperty("SELF_DEPLOY_HASH")) return "変更はありません";

    // ① ファイルを書き換え（appsscript.json など、ほかのファイルはそのまま）
    var files = scriptApi("get", "/content").files;
    var codeFile = files.filter(function(f){ return f.type === "SERVER_JS" && f.source.indexOf("var CONFIG = {") !== -1; })[0];
    if (!codeFile) throw new Error("CONFIG を定義しているファイルが見つかりません");
    codeFile.source = src.code;
    SELF_DEPLOY.html.forEach(function(n){
      var f = files.filter(function(x){ return x.type === "HTML" && x.name === n; })[0];
      if (f) f.source = src.html[n];
      else files.push({ name: n, type: "HTML", source: src.html[n] });
    });
    scriptApi("put", "/content", { files: files });

    // ②③ 版を作って Webアプリのデプロイを差し替え
    var stamp = Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy/MM/dd HH:mm");
    version = scriptApi("post", "/versions", { description: "GitHub自動反映 " + stamp });
    scriptApi("put", "/deployments/" + webAppDeploymentId(), { deploymentConfig: {
      scriptId: ScriptApp.getScriptId(), versionNumber: version.versionNumber,
      manifestFileName: "appsscript", description: "GitHub自動反映 " + stamp
    }});
    props.setProperty("SELF_DEPLOY_HASH", hash);
    props.setProperty("SELF_DEPLOY_INFO", JSON.stringify({ version: version.versionNumber, at: stamp }));
  } finally {
    lock.releaseLock();
  }

  // ④ 新しいコードで未実行の更新処理を実行（更新処理も同じロックを使うので、ロックを外してから呼ぶ）
  var mig = UrlFetchApp.fetch(CONFIG.webAppUrl + "?api=migrate", { muteHttpExceptions: true }).getContentText();
  var msg = "版 " + version.versionNumber + " を反映・デプロイしました／更新処理: " + mig.slice(0, 300);
  Logger.log("✅ " + msg);
  return msg;
}

// 5分ごとのトリガーから呼ばれる（エラーはログだけ残す）
function autoDeployTick() {
  if (inShowWindow(new Date())) { Logger.log("公演の前後のため自動反映を見送りました"); return; }
  try { Logger.log(selfDeployFromGitHub(false)); } catch (err) { Logger.log("自動反映エラー: " + err.message); }
}

// 公演の開演90分前〜開演3時間後か（この間は自動反映でWebアプリを差し替えない。受付・レジが途中で切り替わらないように）
//   すぐ反映したいときは操作パネルの「GitHubから今すぐ反映」を使う
function inShowWindow(now) {
  var y = Number(Utilities.formatDate(now, "Asia/Tokyo", "yyyy"));
  return CONFIG.shows.some(function(s){
    var m = String(s.dt).match(/^(\d{1,2})\/(\d{1,2}).*?(\d{1,2}):(\d{2})/);
    if (!m) return false;
    var start = new Date(y + "/" + m[1] + "/" + m[2] + " " + m[3] + ":" + m[4] + ":00 +0900").getTime();
    var t = now.getTime();
    return t >= start - 90 * 60000 && t <= start + 180 * 60000;
  });
}

// 初回だけ実行：Apps Script API が使えるか確認し、5分ごとの自動反映を始める
function setup_selfDeploy() {
  scriptApi("get", "");  // ここで失敗する場合は README「自動反映」の確認項目を見る
  ScriptApp.getProjectTriggers().forEach(function(t){
    if (t.getHandlerFunction() === "autoDeployTick") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("autoDeployTick").timeBased().everyMinutes(5).create();
  Logger.log("✅ Apps Script API に接続できました。5分ごとに GitHub の main を確認して自動で反映します");
  Logger.log(selfDeployFromGitHub(true));
}

// ============================================================
// 更新処理（自動反映のあとに ?api=migrate で実行される）
//   ここに並べた処理のうち、まだ実行していないものを上から1回ずつ実行する（実行済みはスクリプト プロパティに記録）。
//   新しい「1回だけ実行」の処理を作ったら、関数を書いてここに id を足す（id は変えない）。
// ============================================================
var MIGRATIONS = [
  { id: "2026-11-05-seat-caps-and-availability", run: function(){ fix_formText(); setup_availability(); } },
  { id: "2026-11-06-ss-overflow-apology-drafts",   run: function(){ createSsOverflowApologyDrafts(); } },
  { id: "2026-11-06-fix-T002-and-pending-moves",   run: function(){ fixShowTextT002(); updateRemainingSeats(); } },
  { id: "2026-11-06-apply-ss-seat-changes",        run: function(){ applySsOverflowSeatChanges(); } },
  { id: "2026-11-06-R048-back-to-SS",              run: function(){ returnToSsSeat("R-048"); } },
  { id: "2026-11-06-seat-summary-table",           run: function(){ writeSeatSummary(); } },
  { id: "2026-11-16-reconcile-cancellations",      run: function(){ reconcileCancellations(); } },
  { id: "2026-11-16-normalize-show-texts",         run: function(){ normalizeShowTexts(); updateRemainingSeats(); updateAttendanceSheets(); } },
  { id: "2026-11-16-offer-ss-R079",                run: function(){ offerSsSeatDraft("R-079"); updateRemainingSeats(); } },
  // 予約一覧に取り込めていなかったフォーム回答のうち SS席以外の6件を受け付ける（SS席の漏れは対応を検討中のため取り込まない）
  //   10/12 受付開始直後の1件、11/14〜11/16 の認証切れ期間の5件。回答日時（秒まで）で指定する
  { id: "2026-11-25-import-missed-non-ss",         run: function(){
      normalizeShowTexts();
      importMissedResponses(["2026/10/12 21:01:39", "2026/11/14 12:48:49", "2026/11/15 18:31:50",
                             "2026/11/15 21:56:07", "2026/11/16 01:42:30", "2026/11/16 01:43:09"]);
      reconcileFormResponses(); writeSeatSummary(); } },
  // SS席で取り込めていなかった4件：12/5 13:00 の空き1席をいちばん早い方に割り当て、全員へお詫びとご案内のメールを「下書き」で作る
  { id: "2026-11-25-hold-s-1205",                  run: function(){ updateFormAvailability(); updateRemainingSeats(); writeSeatSummary(); } },
  // 1回目（fukuda-a-seat）は SS席の回答を取り込まない判定に当たり何もしなかったため、allowSS を付けてやり直す
  { id: "2026-11-25-fukuda-a-seat-2",              run: function(){
      var r = importMissedResponses(["2026/10/12 21:02:03"], { seat: "A席", allowSS: true, noMail: true, detail: true,
        note: "【11/25 SS席取り込み漏れのお詫び：ご希望により A席で登録・SS特典の非売品ブロマイドを受付でお渡し】" })[0];
      var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("SS超過のご連絡");
      if (r && sh) {
        var d = sh.getDataRange().getValues();
        for (var i = 0; i < d.length; i++) if (String(d[i][6]).indexOf("2026/10/12 21:02:03") !== -1) {
          sh.getRange(i + 1, 1).setValue(r.resNo); sh.getRange(i + 1, 8).setValue("A席（ご希望・SS特典付き）"); sh.getRange(i + 1, 10).setValue("A席で登録済み");
        }
      }
      updateFormAvailability(); updateRemainingSeats(); reconcileFormResponses(); writeSeatSummary(); } },
  { id: "2026-11-25-morota-s-seat",                run: function(){
      var r = importMissedResponses(["2026/10/12 21:06:57"], { seat: "S席", allowSS: true, noMail: true, detail: true,
        note: "【11/25 SS席取り込み漏れのお詫び：S席に変更・通路側の席を確保・SS特典の非売品ブロマイドを受付でお渡し】" })[0];
      var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("SS超過のご連絡");
      if (r && sh) {
        var d = sh.getDataRange().getValues();
        for (var i = 0; i < d.length; i++) if (String(d[i][6]).indexOf("2026/10/12 21:06:57") !== -1) {
          sh.getRange(i + 1, 1).setValue(r.resNo); sh.getRange(i + 1, 8).setValue("S席（通路側・SS特典付き）"); sh.getRange(i + 1, 10).setValue(r.waitlisted ? "要確認（キャンセル待ちになった）" : "S席で登録済み");
        }
      }
      updateFormAvailability(); updateRemainingSeats(); reconcileFormResponses(); writeSeatSummary(); } },
  { id: "2026-12-03-goods-v2",                     run: function(){ rebuildGoodsSheets(); } },
  { id: "2026-12-03-goods-v2b-itoki",              run: function(){ rebuildGoodsSheets(); } },
  // 10/12 の取り違えで、お客様の確定メールは R-025・予約一覧は R-026 になっていた予約のキャンセル（お客様のご依頼）
  //   キャンセルメールはお客様の控えの番号 R-025 で送る。予約一覧の行は R-026
  { id: "2026-12-03-cancel-R026-as-R025",          run: function(){
      var ss = SpreadsheetApp.getActiveSpreadsheet(), sheet = ss.getSheetByName("予約一覧");
      var d = sheet.getDataRange().getValues(), h = d[0].map(String);
      var cNo = h.indexOf("予約番号"), cShow = h.indexOf("公演日時"), cCast = h.indexOf("取り扱いキャスト"), cCan = h.indexOf("キャンセル"), cNote = h.indexOf("備考");
      for (var i = 1; i < d.length; i++) {
        if (String(d[i][cNo]) !== "R-026") continue;
        if (!sameShow(d[i][cShow], "12/4(金) 18:30") || String(d[i][cCast]).indexOf("鶴田葵") === -1) { Logger.log("⚠️ R-026 の内容が想定と違うため中止"); return; }
        if (cNote >= 0) sheet.getRange(i + 1, cNote + 1).setValue("【12/3 お客様のご依頼でキャンセル。確定メールの予約番号は R-025（10/12 の取り違え）】" + (d[i][cNote] ? " " + d[i][cNote] : ""));
        if (cCan >= 0) sheet.getRange(i + 1, cCan + 1).setValue(true);
        processCancelRow(ss, sheet, i + 1, { mailResNo: "R-025" });
        return;
      }
      Logger.log("⚠️ R-026 が見つかりません");
    } },
  // 12/4 18:30：R-026 のキャンセル（12/3）で SS席が1席空いたため、SS→S に移っていただいた R-053 様へご案内の下書き
  { id: "2026-12-03-offer-ss-R053",                run: function(){ offerSsSeatDraft("R-053"); } },
  // 「以前に予約したが入っていますか？」のお問い合わせへの返信（下書き）：R-105・R-106 が確定済み。R-224 は確認のための重複申込（キャンセル待ち・まだ残す）
  { id: "2026-12-03-confirm-R105-R106",            run: function(){ draftReservationConfirmation(["R-105", "R-106"], "R-224"); } },
  { id: "2026-12-04-dayof-drafts-1204",            run: function(){ draftDayOfMails("12/4(金) 18:30"); } },
  // R-053 様から「SS席を希望」のご返信（12/4）→ SS席に戻す。当日案内の下書きは S席で作ってしまったため、SS席の内容で作り直す
  { id: "2026-12-04-R053-back-to-ss",              run: function(){
      returnToSsSeat("R-053", { noDraft: true, noteText: "【12/4 ご返信により SS席に戻し】", logText: "SS席（12/4 ご返信で戻し）" });
      draftDayOfMails("12/4(金) 18:30", { resNos: ["R-053"], noLog: true,
        lead: "先日ご案内いたしましたとおり、ご希望によりお座席を SS席に変更いたしました。ご返信いただき、誠にありがとうございます。\n" });
      writeSeatSummary(); } },
  // 取り置き（BSD 扱い）：12/8 14:00 A席2名（1名車椅子）
  { id: "2026-12-04-torioki-bsd-1208",             run: function(){
      addTorioki("BSD 【家族の絆】", "内藤 様", "ないとう", "12/8(火) 14:00", 2, "A席", "1名車椅子（可能であれば車椅子でのご観劇に対応）");
      updateRemainingSeats(); updateAttendanceSheets(); updateFormAvailability(); writeSeatSummary(); } },
  // 取り置き（BSD 扱い）：12/7 18:30 A席8名（招待扱い）
  { id: "2026-12-04-torioki-bsd-1207",             run: function(){
      addTorioki("BSD 【家族の絆】", "内藤 様", "ないとう", "12/7(月) 18:30", 8, "A席", "招待扱い");
      updateRemainingSeats(); updateAttendanceSheets(); updateFormAvailability(); writeSeatSummary(); } },
  { id: "2026-12-04-stock-page-link",              run: function(){ buildControlPanel(); } },
  { id: "2026-12-05-stock-manage-sheet",           run: function(){ setupStockManageSheet(); } },
  { id: "2026-12-05-dayof-drafts-1205",            run: function(){ draftDayOfMails("12/5(土) 13:00"); draftDayOfMails("12/5(土) 18:30"); } },
  // T-037（公演日時が「12/5(金) 12:30」で登録された取り置き）は T-038 と重複のためキャンセル（12/5 運営判断）
  { id: "2026-12-05-cancel-T037-duplicate",        run: function(){
      var ss = SpreadsheetApp.getActiveSpreadsheet(), sheet = ss.getSheetByName("予約一覧");
      var d = sheet.getDataRange().getValues(), h = d[0].map(String);
      var cNo = h.indexOf("予約番号"), cCan = h.indexOf("キャンセル"), cNote = h.indexOf("備考");
      for (var i = 1; i < d.length; i++) {
        if (String(d[i][cNo]) !== "T-037") continue;
        if (cNote >= 0) sheet.getRange(i + 1, cNote + 1).setValue("【12/5 T-038 と重複のためキャンセル】" + (d[i][cNote] ? " " + d[i][cNote] : ""));
        if (cCan >= 0) sheet.getRange(i + 1, cCan + 1).setValue(true);
        processCancelRow(ss, sheet, i + 1);
        return;
      }
      Logger.log("⚠️ T-037 が見つかりません");
    } },
  { id: "2026-12-05-daybefore-drafts-1206",        run: function(){ draftDayOfMails("12/6(日) 13:00", { dayBefore: true }); draftDayOfMails("12/6(日) 18:30", { dayBefore: true }); } },
  { id: "2026-12-06-close-1207",                   run: function(){ updateFormAvailability(); updateRemainingSeats(); writeSeatSummary(); } },
  { id: "2026-12-06-close-1208",                   run: function(){ updateFormAvailability(); updateRemainingSeats(); writeSeatSummary(); } },
  { id: "2026-12-06-ended-shows",                  run: function(){ updateFormAvailability(); } },
  // 12/8 の與那覇様：R-106（A席2枚）は手違いで「キャンセル申請」になっていたので本予約に戻す。R-224（確認のための重複・SS席2枚）はキャンセル
  //   どちらもお客様へのメールは送らない。代わりに R-105・R-106 の2件が確定している旨のご連絡を下書きで作る
  { id: "2026-12-06-yonaha-fix",                   run: function(){
      var ss = SpreadsheetApp.getActiveSpreadsheet(), sheet = ss.getSheetByName("予約一覧");
      var d = sheet.getDataRange().getValues(), h = d[0].map(String);
      var cNo = h.indexOf("予約番号"), cSt = h.indexOf("ステータス"), cCan = h.indexOf("キャンセル"), cNote = h.indexOf("備考");
      for (var i = 1; i < d.length; i++) {
        var no = String(d[i][cNo]);
        if (no === "R-106" && String(d[i][cSt]) === "キャンセル申請") {
          sheet.getRange(i + 1, cSt + 1).setValue(STATUS_CONFIRMED);
          sheet.getRange(i + 1, cNote + 1).setValue("【12/6 手違いで「キャンセル申請」になっていたため本予約に戻し】" + (d[i][cNote] ? " " + d[i][cNote] : ""));
        }
        if (no === "R-224" && String(d[i][cSt]) !== "キャンセル") {
          sheet.getRange(i + 1, cNote + 1).setValue("【12/6 R-105 と重複（確認のための申込）のためキャンセル・メールなし】" + (d[i][cNote] ? " " + d[i][cNote] : ""));
          if (cCan >= 0) sheet.getRange(i + 1, cCan + 1).setValue(true);
          sheet.getRange(i + 1, cSt + 1).setValue(STATUS_CONFIRMED);   // processCancelRow は「キャンセル申請」でも動くが、念のため通常の状態から処理する
          processCancelRow(ss, sheet, i + 1, { noMail: true });
        }
      }
      SpreadsheetApp.flush();
      draftReservationConfirmation(["R-105", "R-106"]);
      updateRemainingSeats(); updateAttendanceSheets(); writeSeatSummary();
    } },
  // 12/7 18:30 の前日確認メールを送信（運営の指示：下書きにせず info.tenrou.event@gmail.com から送る）。キャンセル待ちの R-182 は送らず、状況のお知らせを下書き
  { id: "2026-12-06-send-daybefore-1207",          run: function(){ draftDayOfMails("12/7(月) 18:30", { dayBefore: true, send: true }); draftWaitlistNotice("R-182"); } },
  { id: "2026-12-06-no-waitlist",                  run: function(){ fix_formText(); updateFormAvailability(); } },
  { id: "2026-12-06-confirm-waitlist-A",           run: function(){ confirmWaitlisted(["R-260", "R-261", "R-262", "R-263"]); } },
  // R-182（12/7 SS席のキャンセル待ち）：A席で1席確保。来場かキャンセルかはお客様のご返事次第。運営から個別に連絡済みのためメールは送らない
  { id: "2026-12-07-R182-hold-A",                  run: function(){
      var ss = SpreadsheetApp.getActiveSpreadsheet(), sheet = ss.getSheetByName("予約一覧");
      var d = sheet.getDataRange().getValues(), h = d[0].map(String);
      var c = function(n){ return h.indexOf(n); };
      for (var i = 1; i < d.length; i++) {
        if (String(d[i][c("予約番号")]) !== "R-182" || String(d[i][c("ステータス")]) !== STATUS_WAIT) continue;
        sheet.getRange(i + 1, c("席種") + 1).setValue("A席");
        sheet.getRange(i + 1, c("ステータス") + 1).setValue(STATUS_CONFIRMED);
        var note = String(d[i][c("備考")] || "");
        sheet.getRange(i + 1, c("備考") + 1).setValue("【12/7 SS席のキャンセル待ち→A席で仮確保。A席で来場かキャンセルかはご返事待ち（運営から個別に連絡済み）】" + (note ? " " + note : ""));
        SpreadsheetApp.flush();
        try { updateSingleAttendanceSheet(ss, String(d[i][c("公演日時")])); } catch (err) {}
      }
      updateRemainingSeats(); updateFormAvailability();
    } },
  { id: "2026-12-07-attendance-summary",           run: function(){ updateAttendanceSheets(); } },
  // 12/8 14:00 の前日確認メールを送信（運営の指示）。info.tenrou.event@gmail.com が送信元に未登録なら、予約システムのアカウントから送る（返信先は info）
  { id: "2026-12-07-send-daybefore-1208",          run: function(){ draftDayOfMails("12/8(火) 14:00", { dayBefore: true, send: true, allowFallback: true }); } },
  // 12/8 列ずれの並べ直しは、実行前に予約一覧のずれが解消していたため取りやめ。実行を試みたときに作られた控えのシートを1つ（最初の分）だけ残して消す
  { id: "2026-12-08-realign-cleanup",              run: function(){
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      var backups = ss.getSheets().filter(function(sh){ return sh.getName().indexOf("予約一覧_ずれ修正前_") === 0; })
                      .sort(function(a, b){ return a.getName() < b.getName() ? -1 : 1; });
      backups.slice(1).forEach(function(sh){ ss.deleteSheet(sh); });
    } },
  // 12/8 在庫管理で「販売数」「現在庫」が手入力の数字に置き換わっていた行（ブロマイドA/Bの押し間違いを実数で直したもの）を、
  //   今の在庫数を変えずに計算式へ戻す：実物との差を在庫ログに「12/8 棚卸し調整」として記録してから数式を入れ直す
  { id: "2026-12-08-stock-adjust",                 run: function(){ restoreStockFormulasWithAdjust("12/8 棚卸し調整"); } },
  // 12/8 棚卸し調整は 12/9 になってから実行されたため、12/8 の販売分まで調整に含めてしまった（12/8 の販売は手入力の後）。
  //   12/8 に売れた分を差し引いた正しい調整数に直し、日付も 12/8 にする
  { id: "2026-12-09-stock-adjust-fix",             run: function(){
      var want = { "K2-02": 1, "K2-09": 1, "K3-02": -1, "K3-09": -1 };
      var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("在庫ログ");
      var n = sh.getLastRow() - 4; if (n < 1) return;
      var d = sh.getRange(5, 1, n, 5).getValues();
      var day = new Date("2026/12/08 00:00:00 +0900");
      for (var i = 0; i < n; i++) {
        if (String(d[i][4]) !== "12/8 棚卸し調整") continue;
        sh.getRange(i + 5, 1).setValue(day);
        var id = String(d[i][1]);
        if (want.hasOwnProperty(id)) sh.getRange(i + 5, 4).setValue(want[id]);
      }
      var sm = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("在庫管理");
      var ids = sm.getRange(1, 1, sm.getLastRow(), 1).getValues();
      ids.forEach(function(r, k){ if (want.hasOwnProperty(String(r[0]))) sm.getRange(k + 1, 10).setValue("12/8 棚卸し調整（在庫ログに " + (want[r[0]] > 0 ? "+" : "") + want[r[0]] + "）"); });
    } },
  // 12/9 実数確認：三吉さんのランダムソロチェキは実物0枚（記録は入庫40・販売42で −2）。入庫の記録漏れ2枚を在庫ログに足して0に合わせる
  { id: "2026-12-09-miyoshi-solo",                 run: function(){
      var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("在庫ログ");
      var b = sh.getRange(5, 2, Math.max(sh.getLastRow() - 4, 1), 1).getValues(), start = 5;
      for (var k = b.length - 1; k >= 0; k--) { if (String(b[k][0]) !== "") { start = 5 + k + 1; break; } }
      sh.getRange(start, 1, 1, 2).setValues([[new Date("2026/12/09 00:00:00 +0900"), "K4-03"]]);
      if (!sh.getRange(start, 3).getFormula()) sh.getRange(start, 3).setValue("三吉織乃_ランダムソロチェキ");
      sh.getRange(start, 4, 1, 3).setValues([[2, "12/9 棚卸し調整（実物0枚に合わせる・入庫の記録漏れ）", "Claude（運営の指示）"]]);
      var sm = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("在庫管理");
      sm.getRange(1, 1, sm.getLastRow(), 1).getValues().forEach(function(r, i){
        if (String(r[0]) === "K4-03") sm.getRange(i + 1, 10).setValue("12/9 棚卸し調整（在庫ログに +2）");
      });
    } },
  // 12/10 公演マスタの予約数・残席・ステータスと、売上管理の席種別枚数を計算式にする（予約一覧で枚数を直すとすぐ反映）
  { id: "2026-12-10-live-seat-count",              run: function(){
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      var m = ss.getSheetByName("公演マスタ"), md = m.getDataRange().getValues(), start = -1;
      for (var i = 0; i < md.length; i++) if (String(md[i][0]).indexOf("公演ID") !== -1) { start = i + 1; break; }
      if (start > 0) for (var i = start; i < md.length; i++) if (md[i][1]) setShowMasterFormulas(m, i + 1);
      // 売上管理：見出し「SS席（現金）」などの列だけ式を入れ直す（ほかのセルは触らない）
      var sm = ss.getSheetByName("売上管理"); if (!sm) return;
      var hdr = sm.getRange(4, 1, 1, sm.getLastColumn()).getValues()[0].map(String);
      var a = sm.getRange(5, 1, CONFIG.shows.length, 1).getValues();
      hdr.forEach(function(h, c){
        var mm = h.match(/^(.+席)（(現金|クレカ)）$/); if (!mm) return;
        for (var k = 0; k < a.length; k++) if (a[k][0] && String(a[k][0]) !== "合計") sm.getRange(5 + k, c + 1).setFormula(salesSeatFormula("$A" + (5 + k), mm[1], mm[2]));
      });
    } },
  // 12/10 売上管理の物販が参照する列がずれていて ¥0 だったのを直す（公演ごと＝時刻で振り分け、決済別サマリー＝全体）
  { id: "2026-12-10-goods-sales-fix",                  run: function(){
      var sm = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("売上管理"); if (!sm) return;
      var hdr = sm.getRange(4, 1, 1, sm.getLastColumn()).getValues()[0].map(String);
      var cc = hdr.indexOf("物販（現金）") + 1, ck = hdr.indexOf("物販（クレカ）") + 1;
      var a = sm.getRange(5, 1, CONFIG.shows.length, 1).getValues();
      for (var k = 0; k < a.length; k++) {
        var i = -1;
        for (var j = 0; j < CONFIG.shows.length; j++) if (sameShow(CONFIG.shows[j].dt, a[k][0])) i = j;
        if (i < 0) continue;
        if (cc > 0) sm.getRange(5 + k, cc).setFormula(salesGoodsFormula(i, "現金"));
        if (ck > 0) sm.getRange(5 + k, ck).setFormula(salesGoodsFormula(i, "クレカ"));
      }
      var col = sm.getRange(1, 1, sm.getLastRow(), 1).getValues();
      for (var r = 0; r < col.length; r++) if (String(col[r][0]) === "物販売上") {
        sm.getRange(r + 1, 2).setFormula(GOODS_TOTAL_FORMULA.現金);
        sm.getRange(r + 1, 3).setFormula(GOODS_TOTAL_FORMULA.クレカ);
      }
    } },
  // 12/10 全公演終了：予約フォームを閉じ（送信不可）、「本公演は終了しました。」を表示する
  { id: "2026-12-10-close-form",                   run: function(){ closeReservationsEnded(); } },
  // 12/12 STORES の先行販売（事前物販）の販売数を取り込み、1時間ごとに新しい注文CSVを確認する
  { id: "2026-12-12-preorder",                     run: function(){ setupPreorderTrigger(); importStoresPreorder(true); } },
  // 先行販売は締め切り済み：最終の注文管理シート（10/27）＋崎本アクスタ+1 で取り込み直し、1時間ごとの確認は止める
  { id: "2026-12-12-preorder-final",               run: function(){ ScriptApp.getProjectTriggers().forEach(function(t){ if (t.getHandlerFunction() === "importStoresPreorder") ScriptApp.deleteTrigger(t); }); importStoresPreorder(true); } },
  { id: "2026-11-25-missed-ss-drafts",             run: function(){ missedSsApologyDrafts(); updateRemainingSeats(); reconcileFormResponses(); writeSeatSummary(); } }
];

// SS席にキャンセルが出たので、上限超過で S席にご案内した予約を SS席に戻し、お詫びとご案内のメールを「下書き」で作る（送信はしない）
//   12/4(金) 18:30：塩田様の重複予約のキャンセルで SS席が1席空いた → SS席11枚目だった R-048 を戻す
//   SS席の空きが足りないとき・すでに SS席のときは何もしない
//   opts.noDraft：お戻しの下書きを作らない　opts.noteText：備考に付ける文　opts.logText：「SS超過のご連絡」の変更先に書く文
function returnToSsSeat(resNo, opts) {
  opts = opts || {};
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("予約一覧");
  var data = sheet.getDataRange().getValues();
  var hdr = data[0].map(String);
  var c = function(name){ return hdr.indexOf(name); };
  var row = -1;
  for (var i = 1; i < data.length; i++) if (String(data[i][c("予約番号")]) === resNo) { row = i; break; }
  if (row < 0) { Logger.log("⚠️ " + resNo + " が見つかりません"); return; }
  var r = data[row];
  var show = String(r[c("公演日時")]), count = toSeatCount(r[c("枚数")]), seat = String(r[c("席種")]);
  if (seat === "SS席") { Logger.log("ℹ️ " + resNo + " はすでに SS席です"); return; }
  pendingSeatMoves._cache = null;
  var left = remainingSeatsFor(sheet, show, row + 1, "SS席");
  if (left < count) { Logger.log("⚠️ " + show + " の SS席の空きが " + left + " 席のため、" + resNo + " を戻せません"); return; }
  sheet.getRange(row + 1, c("席種") + 1).setValue("SS席");
  var note = String(r[c("備考")] || "");
  sheet.getRange(row + 1, c("備考") + 1).setValue((opts.noteText || "【11/6 SS席にキャンセルが出たため SS席に戻し】") + (note ? " " + note : ""));
  var t = { resNo: resNo, name: String(r[c("お名前")]), mail: String(r[c("メールアドレス")] || ""), show: show, count: count, from: seat };
  if (!opts.noDraft && t.mail.indexOf("@") !== -1) {
    GmailApp.createDraft(t.mail, "【" + CONFIG.title + "】SS席へのお戻しのご連絡（予約番号 " + resNo + "）",
      withSignature(returnToSsMailBody(t)), mailOptions());
  }
  var log = ss.getSheetByName("SS超過のご連絡");
  if (log && log.getLastRow() > 1) {
    var nos = log.getRange(2, 1, log.getLastRow() - 1, 1).getValues();
    for (var k = 0; k < nos.length; k++) if (String(nos[k][0]) === resNo) {
      log.getRange(k + 2, 8).setValue(opts.logText || "SS席（11/6 戻し）");
      if (!opts.noDraft) log.getRange(k + 2, 9).setValue(t.mail.indexOf("@") !== -1 ? "戻しの下書き作成済み" : "要個別連絡（メールアドレスなし）");
      log.getRange(k + 2, 10).setValue("SS席に戻し済み");
    }
  }
  pendingSeatMoves._cache = null;
  updateRemainingSeats();
  updateAttendanceSheets();
  Logger.log("✅ " + resNo + " " + t.name + "：" + seat + " → SS席 に戻しました");
}

// SS席に空きが出たことをご案内し、SS席へのお戻しをご希望か伺うメールを「下書き」で作る（席種はまだ変えない）
function offerSsSeatDraft(resNo) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("予約一覧");
  var data = sheet.getDataRange().getValues(), hdr = data[0].map(String);
  var c = function(n){ return hdr.indexOf(n); };
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][c("予約番号")]) !== resNo) continue;
    var r = data[i], mail = String(r[c("メールアドレス")] || "");
    if (mail.indexOf("@") === -1) { Logger.log("⚠️ " + resNo + " はメールアドレスがありません"); return; }
    var t = { resNo: resNo, name: String(r[c("お名前")]), show: String(r[c("公演日時")]), count: toSeatCount(r[c("枚数")]) };
    var ss = getSeatPrice("SS席"), sp = getSeatPrice("S席");
    var body = t.name + " 様\n\n" +
      "いつも BSD presents 舞台「" + CONFIG.title + "」を応援いただき、誠にありがとうございます。\n\n" +
      "先日は、SS席の販売上限超過のため、S席へのご変更をお願いしてしまい大変申し訳ございませんでした。\n" +
      "このたび、同じ公演のSS席にキャンセルが出て1席空きましたので、お申し込み順にご案内しております。\n\n" +
      "━━━━━━━━━━━━━━━━━━━━\n" +
      "予約番号　　：" + t.resNo + "\n" +
      "公演日時　　：" + t.show + "（開場 " + doorsOpenTime(t.show) + "）\n" +
      "現在のお座席：S席" + (sp ? "（" + yenText(sp) + "）" : "") + " × " + t.count + "枚\n" +
      "ご案内のお座席：SS席" + (ss ? "（" + yenText(ss) + "）" : "") + " × " + t.count + "枚（当初のご予約どおり）\n" +
      "━━━━━━━━━━━━━━━━━━━━\n\n" +
      "SS席へのお戻しをご希望の場合は、このメールに「SS席を希望」とご返信ください。\n" +
      "ご返信をいただいた時点で、お座席をSS席に変更いたします。チケット代は当日受付にてSS席の料金を現金でお支払いください。\n" +
      "このままS席でよろしい場合は、ご返信は不要です（お手数ですが、その旨お知らせいただけますと助かります）。\n\n" +
      "なお、非売品・役者ブロマイドは、どちらのお座席でも受付にてお渡しいたします。\n" +
      "お席には限りがございますので、恐れ入りますが数日以内にご返信いただけますと幸いです。\n" +
      "何卒よろしくお願い申し上げます。";
    GmailApp.createDraft(mail, "【" + CONFIG.title + "】SS席に空きが出ました（予約番号 " + resNo + "）", withSignature(body), mailOptions());
    Logger.log("✅ " + resNo + " " + t.name + " 様へのご案内の下書きを作りました");
    return;
  }
}

// 公演当日のご来場確認メールを Gmail 下書きで作る（送信しない）。送信元は CONFIG.mail.from（Gmail の送信元に登録済みの場合）
//   対象：その公演の「本予約済み」の予約。同じメールアドレスの予約はまとめて1通にする
//   メールアドレスのない予約は下書きを作らず、シート「当日確認メール」に「要個別連絡」と書く（作った下書きの一覧も同じシートに残す）
//   opts.dayBefore：前日に送る「明日のご来場のご案内」にする　opts.send：下書きにせず送信する（運営の指示があったときだけ）
//   opts.allowFallback：送信元 CONFIG.mail.from が使えないときも、予約システムのアカウントから送る（返信先は CONFIG.mail.from）
//   opts.resNos：この予約番号だけを対象にする　opts.lead：本文の冒頭に入れる文　opts.noLog：シートに記録しない
function draftDayOfMails(showDt, opts) {
  opts = opts || {};
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("予約一覧");
  var data = sheet.getDataRange().getValues(), hdr = data[0].map(String);
  var c = function(n){ return hdr.indexOf(n); };
  var groups = {}, order = [], noMail = [];
  for (var i = 1; i < data.length; i++) {
    var r = data[i];
    if (!sameShow(r[c("公演日時")], showDt) || String(r[c("ステータス")]) !== STATUS_CONFIRMED) continue;
    if (opts.resNos && opts.resNos.indexOf(String(r[c("予約番号")])) === -1) continue;
    var mail = String(r[c("メールアドレス")] || "").trim();
    var t = { resNo: String(r[c("予約番号")]), name: String(r[c("お名前")] || ""), seat: String(r[c("席種")] || ""),
              count: toSeatCount(r[c("枚数")]), cast: String(r[c("取り扱いキャスト")] || "").replace(/\s*【.+】/, "").replace("屋冨祖弦貴", "屋冨祖絃貴") };
    if (mail.indexOf("@") === -1) { noMail.push(t); continue; }
    var k = mail.toLowerCase();
    if (!groups[k]) { groups[k] = { mail: mail, items: [] }; order.push(k); }
    groups[k].items.push(t);
  }
  var log = [["予約番号", "お名前", "取り扱いキャスト", "席種", "枚数", "状態"]];
  var mailOpts = mailOptions();   // 引数 opts を上書きしないよう別名にする
  order.forEach(function(k){
    var g = groups[k], first = g.items[0], hasSS = false, total = 0;
    var lines = g.items.map(function(t){
      var price = getSeatPrice(t.seat); total += price * t.count;
      if (t.seat === "SS席") hasSS = true;
      return "予約番号　：" + t.resNo + "\n" +
             "お座席　　：" + t.seat + " × " + t.count + "枚" + (price ? "（" + yenText(price * t.count) + "）" : "") + "\n" +
             "取り扱い　：" + t.cast;
    });
    var body = first.name + " 様\n\n" +
      "この度は BSD presents 舞台「" + CONFIG.title + "」にご予約いただき、誠にありがとうございます。\n" +
      (opts.lead ? opts.lead + "\n" : "") +
      (opts.dayBefore ? "いよいよ明日の公演となりました。ご予約内容を改めてご案内いたします。\n\n"
                      : "いよいよ本日の公演となりました。ご予約内容を改めてご案内いたします。\n\n") +
      "━━━━━━━━━━━━━━━━━━━━\n" +
      "公演日時　：" + showDt + "（開場 " + doorsOpenTime(showDt) + "）\n" +
      "会場　　　：" + CONFIG.venue + "\n" +
      "　　　　　　〒171-0022 東京都豊島区南池袋2-20-4\n" +
      "　　　　　　JR池袋駅 南改札より地下通路39番出口から徒歩約2分\n" +
      "━━━━━━━━━━━━━━━━━━━━\n" +
      lines.join("\n――――――――――\n") + "\n" +
      (g.items.length > 1 ? "チケット代合計：" + yenText(total) + "\n" : "") +
      "━━━━━━━━━━━━━━━━━━━━\n\n" +
      "・受付では「予約番号」または「お名前」をお伝えください。\n" +
      "・チケット代は受付にて現金でお支払いください（現金のみ）。お釣りのないようご用意いただけますと助かります。\n" +
      "・受付・開場は開演の" + CONFIG.doorsOpenMinutes + "分前（" + doorsOpenTime(showDt) + "）です。\n" +
      (hasSS ? "・SS席の特典「非売品・役者ブロマイド」は受付にてお渡しいたします。\n" : "") +
      "・" + CONFIG.payment.goods + "\n\n" +
      "ご都合が悪くなった場合は、お手数ですがこのメールにご返信ください。\n" +
      (opts.dayBefore ? "明日、劇場にてお待ちしております。" : "本日、劇場にてお待ちしております。");
    var subject = "【" + CONFIG.title + "】" + (opts.dayBefore ? "明日" : "本日") + "のご来場のご案内（" + showDt + "）";
    var state = "下書き作成済み";
    if (opts.send && !mailOpts.from && !opts.allowFallback) {
      // 指定の送信元（CONFIG.mail.from）が Gmail の送信元に登録されていないときは、別のアドレスから送らず下書きにする
      GmailApp.createDraft(g.mail, subject, withSignature(body), mailOpts);
      state = "送信元 " + CONFIG.mail.from + " が使えないため下書き";
    } else if (opts.send) {
      try { GmailApp.sendEmail(g.mail, subject, withSignature(body), mailOpts); state = "送信済み（" + (mailOpts.from || Session.getEffectiveUser().getEmail()) + "）"; }
      catch (err) { state = "送信エラー：" + err.message; Logger.log("送信エラー " + g.mail + ": " + err.message); }
    } else {
      GmailApp.createDraft(g.mail, subject, withSignature(body), mailOpts);
    }
    g.items.forEach(function(t){ log.push([t.resNo, t.name, t.cast, t.seat, t.count, state]); });
  });
  noMail.forEach(function(t){ log.push([t.resNo, t.name, t.cast, t.seat, t.count, "要個別連絡（メールアドレスなし）"]); });
  if (opts.noLog) return { drafts: order.length, noMail: noMail.length };
  var sh = ss.getSheetByName("当日確認メール") || ss.insertSheet("当日確認メール");
  var start = sh.getLastRow() + (sh.getLastRow() ? 2 : 1);
  sh.getRange(start, 1).setValue(showDt + (opts.dayBefore ? "　前日確認" : "") + (opts.send ? "　送信 " : "　下書き ") + order.length + " 通（" + Utilities.formatDate(new Date(), "Asia/Tokyo", "MM/dd HH:mm") + " 作成）").setFontWeight("bold");
  sh.getRange(start + 1, 1, log.length, log[0].length).setValues(log);
  styleHeader(sh.getRange(start + 1, 1, 1, log[0].length));
  Logger.log("✅ " + showDt + " の当日確認メールを " + order.length + " 通下書きしました（メールなし " + noMail.length + " 件）");
  return { drafts: order.length, noMail: noMail.length };
}

// 増席したキャンセル待ちを本予約にして、ご予約確定（繰り上げ）のメールを送る。キャンセル待ち以外の行は変えない
function confirmWaitlisted(resNos) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sheet = ss.getSheetByName("予約一覧");
  var data = sheet.getDataRange().getValues(), hdr = data[0].map(String);
  var c = function(n){ return hdr.indexOf(n); };
  var shows = {}, done = [];
  for (var i = 1; i < data.length; i++) {
    var r = data[i], no = String(r[c("予約番号")]);
    if (resNos.indexOf(no) === -1 || String(r[c("ステータス")]) !== STATUS_WAIT) continue;
    sheet.getRange(i + 1, c("ステータス") + 1).setValue(STATUS_CONFIRMED);
    var note = String(r[c("備考")] || "");
    sheet.getRange(i + 1, c("備考") + 1).setValue("【" + Utilities.formatDate(new Date(), "Asia/Tokyo", "M/d") + " 増席によりキャンセル待ちから確定】" + (note ? " " + note : ""));
    try {
      sendBookingConfirmedMail({ mail: r[c("メールアドレス")], name: r[c("お名前")], show: r[c("公演日時")], seat: r[c("席種")],
                                 count: toSeatCount(r[c("枚数")]), resNo: no, cast: r[c("取り扱いキャスト")] }, true);
    } catch (err) { Logger.log("確定メール送信エラー " + no + ": " + err.message); }
    shows[String(r[c("公演日時")])] = true; done.push(no);
  }
  SpreadsheetApp.flush();
  Object.keys(shows).forEach(function(dt){ try { updateSingleAttendanceSheet(ss, dt); } catch (err) {} });
  updateRemainingSeats(); updateFormAvailability();
  Logger.log("✅ 増席で確定：" + done.join("・"));
  return done;
}

// 予約一覧の A〜H列（お客様の情報）と I〜N列（予約番号・ステータスなど）が行ごとにずれたのを直す
//   原因：一部の列だけにフィルタがかかった状態で並べ替えをして、A〜H列だけが並び替わった（12/8）
//   mapFileId：予約番号 → 「タイムスタンプ（秒）|お名前（空白なし）」の対応表（ずれる前の時点から作った JSON。ドライブの非公開ファイル）
//   I〜N列はそのままにして、A〜H列を予約番号に合う行へ並べ直す。対応表にない A〜H列（後から手で足した行）は表の最後に移す
//   実行前に「予約一覧」をまるごと別シートに控えておく
function realignReservationColumns(mapFileId) {
  var mp = JSON.parse(DriveApp.getFileById(mapFileId).getBlob().getDataAsString("UTF-8"));
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sheet = ss.getSheetByName("予約一覧");
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var stamp = Utilities.formatDate(new Date(), "Asia/Tokyo", "MMdd_HHmm");
    sheet.copyTo(ss).setName("予約一覧_ずれ修正前_" + stamp);
    var last = sheet.getLastRow(), width = sheet.getLastColumn();
    var all = sheet.getRange(2, 1, last - 1, width).getValues();
    var hdr = sheet.getRange(1, 1, 1, width).getValues()[0].map(String);
    var cNo = hdr.indexOf("予約番号");
    if (cNo !== 9) throw new Error("予約番号の列が想定（J列）と違うため中止");
    var key = function(row){
      var t = row[0], ts = t instanceof Date ? "s" + Math.floor(t.getTime() / 1000) : "x" + String(t === null || t === undefined ? "" : t);
      return ts + "|" + String(row[2] || "").replace(/[\s\u3000]/g, "");
    };
    var lefts = all.map(function(r){ return r.slice(0, 8); });
    var idx = {};
    lefts.forEach(function(l, i){ if (l.join("") !== "") { var k = key(l); if (idx[k] !== undefined) throw new Error("同じキーの行が2つあるため中止：行" + (i + 2)); idx[k] = i; } });
    var newLeft = all.map(function(){ return ["", "", "", "", "", "", "", ""]; }), used = {}, missing = [];
    all.forEach(function(r, i){
      var no = String(r[cNo] || "");
      if (!no) return;
      var k = mp[no];
      if (k === undefined || idx[k] === undefined) { missing.push(no); newLeft[i] = lefts[i]; used[i] = true; return; }
      newLeft[i] = lefts[idx[k]]; used[idx[k]] = true;
    });
    if (missing.length) Logger.log("⚠️ 対応表で見つからず元の位置のまま：" + missing.join(","));
    // 予約番号のない行に残っている A〜H列（手で足した行など）は、最後の予約の下に順に置く
    var extra = lefts.filter(function(l, i){ return !used[i] && l.join("") !== ""; });
    var lastNo = -1; all.forEach(function(r, i){ if (String(r[cNo] || "")) lastNo = i; });
    var rows = newLeft.slice(0, lastNo + 1).concat(extra);
    while (rows.length < newLeft.length) rows.push(["", "", "", "", "", "", "", ""]);
    sheet.getRange(2, 1, rows.length, 8).setValues(rows);
    SpreadsheetApp.flush();
    Logger.log("✅ 予約一覧のずれを直しました（予約 " + (lastNo + 1) + " 行・予約番号のない行 " + extra.length + " 件は最後に移動）");
  } finally {
    lock.releaseLock();
  }
  updateAttendanceSheets(); updateRemainingSeats(); updateFormAvailability();
}

// キャンセル待ちのお客様へ、前日時点の状況（まだお席をご用意できていないこと）をお知らせする下書き（送信しない）
function draftWaitlistNotice(resNo) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("予約一覧");
  var data = sheet.getDataRange().getValues(), hdr = data[0].map(String);
  var c = function(n){ return hdr.indexOf(n); };
  for (var i = 1; i < data.length; i++) {
    var r = data[i];
    if (String(r[c("予約番号")]) !== resNo) continue;
    var mail = String(r[c("メールアドレス")] || ""), name = String(r[c("お名前")] || ""), show = String(r[c("公演日時")]);
    if (mail.indexOf("@") === -1) { Logger.log("⚠️ " + resNo + " はメールアドレスがありません"); return; }
    var body = name + " 様\n\n" +
      "この度は BSD presents 舞台「" + CONFIG.title + "」にお申し込みいただき、誠にありがとうございます。\n\n" +
      "キャンセル待ちでお申し込みいただいている以下の公演について、現時点ではまだお席をご用意できておりません。\n\n" +
      "━━━━━━━━━━━━━━━━━━━━\n" +
      "受付番号　：" + resNo + "（キャンセル待ち）\n" +
      "公演日時　：" + show + "（開場 " + doorsOpenTime(show) + "）\n" +
      "ご希望の席：" + r[c("席種")] + " × " + toSeatCount(r[c("枚数")]) + "枚\n" +
      "取り扱い　：" + String(r[c("取り扱いキャスト")] || "").replace(/\s*【.+】/, "") + "\n" +
      "━━━━━━━━━━━━━━━━━━━━\n\n" +
      "本公演は全席満席となっております。キャンセルが出てお席をご用意できた場合は、改めて「ご予約確定」のメールをお送りいたします。\n" +
      "※ご予約確定のメールが届くまでは、ご予約は確定しておりません。\n\n" +
      "キャンセル待ちの取り消しをご希望の場合は、このメールにご返信ください。\n" +
      "ご希望に添えず申し訳ございませんが、何卒よろしくお願い申し上げます。";
    GmailApp.createDraft(mail, "【" + CONFIG.title + "】キャンセル待ちの状況のお知らせ（受付番号 " + resNo + "）", withSignature(body), mailOptions());
    Logger.log("✅ " + resNo + " へのキャンセル待ちの状況の下書きを作りました");
    return;
  }
}

// 予約確認のお問い合わせへの返信を Gmail 下書きで作る（送信しない）。宛名・宛先は最初の予約番号の行から取る
//   resNos：確定しているご予約の予約番号（同じ公演・同じお客様）。dupNo：確認のために重ねて申し込まれた予約番号（取り消す旨を書く。行はそのまま）
function draftReservationConfirmation(resNos, dupNo) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("予約一覧");
  var data = sheet.getDataRange().getValues(), hdr = data[0].map(String);
  var c = function(n){ return hdr.indexOf(n); };
  var rows = resNos.map(function(no){ for (var i = 1; i < data.length; i++) if (String(data[i][c("予約番号")]) === no) return data[i]; return null; });
  if (rows.some(function(r){ return !r; })) { Logger.log("⚠️ 予約番号が見つかりません：" + resNos.join(",")); return; }
  var first = rows[0], mail = String(first[c("メールアドレス")] || ""), name = String(first[c("お名前")] || "");
  if (mail.indexOf("@") === -1) { Logger.log("⚠️ メールアドレスがありません"); return; }
  var show = String(first[c("公演日時")]), cast = String(first[c("取り扱いキャスト")]).replace(/\s*【.+】/, "").replace("屋冨祖弦貴", "屋冨祖絃貴");
  var circled = ["①","②","③","④","⑤"], hasSS = false;
  var lines = rows.map(function(r, i){
    var seat = String(r[c("席種")]), n = toSeatCount(r[c("枚数")]), price = getSeatPrice(seat);
    if (seat === "SS席") hasSS = true;
    return circled[i] + " 予約番号 " + r[c("予約番号")] + "：" + seat + " × " + n + "枚" + (price ? "（" + yenText(price * n) + "）" : "");
  });
  var body = name + " 様\n\n" +
    "お問い合わせいただき、誠にありがとうございます。\n" +
    "BSD presents 舞台「" + CONFIG.title + "」制作部でございます。\n\n" +
    "以前にお申し込みいただいたご予約は、以下の" + rows.length + "件で確定しております。どうぞご安心ください。\n\n" +
    "━━━━━━━━━━━━━━━━━━━━\n" +
    "公演日時：" + show + "（開場 " + doorsOpenTime(show) + "）\n" +
    "会場　　：" + CONFIG.venue + "\n" +
    "取り扱い：" + cast + "\n\n" +
    lines.join("\n") + "\n" +
    "━━━━━━━━━━━━━━━━━━━━\n\n" +
    "当日は受付で「予約番号」または「お名前」をお伝えください。\n" +
    "チケット代は、公演当日に会場受付にて現金でお支払いください（現金のみ）。\n" +
    (hasSS ? "SS席の特典「非売品・役者ブロマイド」は、当日受付にてお渡しいたします。\n" : "") +
    (dupNo ? "\nなお、本日ご確認のためにお申し込みいただいた分（" + dupNo + "・キャンセル待ち）は、上記のご予約と重複するため、こちらで取り消しいたします。\n" : "") +
    "\n当日のご来場を、キャスト・スタッフ一同心よりお待ちしております。";
  GmailApp.createDraft(mail, "【" + CONFIG.title + "】ご予約内容のご確認（予約番号 " + resNos.join("・") + "）", withSignature(body), mailOptions());
  Logger.log("✅ " + resNos.join("・") + " のご予約確認の下書きを作りました");
}

function returnToSsMailBody(t) {
  var price = getSeatPrice("SS席");
  return t.name + " 様\n\n" +
    "いつも BSD presents 舞台「" + CONFIG.title + "」を応援いただき、誠にありがとうございます。\n\n" +
    "先日、SS席の販売上限超過のため" + t.from + "へのご変更をお願いするご連絡を差し上げたばかりのところ、\n" +
    "その後、同じ公演のSS席にキャンセルが出たため、お客様のお座席をSS席に戻させていただきました。\n" +
    "ご連絡が行ったり来たりとなり、混乱させてしまい大変申し訳ございません。\n\n" +
    "━━━━━━━━━━━━━━━━━━━━\n" +
    "予約番号　：" + t.resNo + "\n" +
    "公演日時　：" + t.show + "（開場 " + doorsOpenTime(t.show) + "）\n" +
    "お座席　　：SS席" + (price ? "（" + yenText(price) + "）" : "") + " × " + t.count + "枚（当初のご予約どおり）\n" +
    "━━━━━━━━━━━━━━━━━━━━\n\n" +
    "SS席の特典「非売品・役者ブロマイド」は、当日受付にてお渡しいたします。\n" +
    "チケット代は、SS席の料金を当日受付にて現金でお支払いください。\n\n" +
    "なお、" + t.from + "のままをご希望の場合や、ご不明な点がございましたら、お手数ですがこのメールにご返信ください。\n" +
    "このたびは度重なるご連絡となり、誠に申し訳ございません。当日のご来場を心よりお待ちしております。";
}

// SS席の上限超過分の予約を、お詫びメールでご案内した席種（S席／A席）に書き換える（2026/11/06 メール送信済み）
//   備考の先頭に変更の記録を残し、シート「SS超過のご連絡」の J列に「席種変更済み」と書く
function applySsOverflowSeatChanges() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("予約一覧");
  var hdr = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  var cSeat = hdr.indexOf("席種") + 1, cNote = hdr.indexOf("備考") + 1;
  var targets = ssOverflowTargets();
  var done = {};
  targets.forEach(function(t){
    sheet.getRange(t.row, cSeat).setValue(t.newSeat);
    var note = String(sheet.getRange(t.row, cNote).getValue() || "");
    sheet.getRange(t.row, cNote).setValue("【11/6 SS席→" + t.newSeat + "に変更（上限超過のお詫び・非売品ブロマイドは受付でお渡し）】" + (note ? " " + note : ""));
    done[t.resNo] = true;
    Logger.log("✅ " + t.resNo + " " + t.name + "：SS席 → " + t.newSeat);
  });
  var log = ss.getSheetByName("SS超過のご連絡");
  if (log && log.getLastRow() > 1) {
    log.getRange(1, 10).setValue("席種変更");
    styleHeader(log.getRange(1, 10));
    var nos = log.getRange(2, 1, log.getLastRow() - 1, 1).getValues();
    log.getRange(2, 10, nos.length, 1).setValues(nos.map(function(r){ return [done[String(r[0])] ? "席種変更済み" : ""]; }));
    // メールアドレスが無く下書きを作れなかった予約（T-002 など）も一覧に足す
    targets.forEach(function(t){
      if (nos.some(function(r){ return String(r[0]) === String(t.resNo); })) return;
      log.appendRow([t.resNo, t.name, t.mail, t.cast, t.show, t.count, t.from + "〜" + t.to + "枚目", t.newSeat,
        t.mail ? "" : "要個別連絡（メールアドレスなし）", "席種変更済み"]);
    });
  }
  pendingSeatMoves._cache = null;
  updateRemainingSeats();
  updateAttendanceSheets();
  Logger.log("✅ SS席の上限超過分 " + targets.length + " 件の席種を書き換えました");
}

// 取り置き T-002 の公演日時が手入力（「12/5土曜日 13時」）で、どの公演にも数えられていなかったのを正しい表記に直す
// 予約一覧の公演日時が公演の表記と一致しない行（かっこ抜けなど手入力の揺れ）を、日付と開演時刻から正しい表記に直す
//   例：「12/6(日 18:30」→「12/6(日) 18:30」。1時間ごとの処理からも呼ぶ
function normalizeShowTexts() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("予約一覧");
  var data = sheet.getDataRange().getValues();
  var cShow = data[0].map(String).indexOf("公演日時");
  if (cShow < 0) return 0;
  var key = function(t){
    var m = String(t).replace(/\s/g, "").match(/^(\d{1,2})\/(\d{1,2}).*?(\d{1,2})[:：;；時](\d{2})?/);
    return m ? [+m[1], +m[2], +m[3], +(m[4] || 0)].join("-") : null;
  };
  var shows = {}; CONFIG.shows.forEach(function(s){ shows[key(s.dt)] = s.dt; });
  var n = 0;
  for (var i = 1; i < data.length; i++) {
    var v = String(data[i][cShow] || "");
    if (!v || CONFIG.shows.some(function(s){ return sameShow(v, s.dt); })) continue;
    var dt = shows[key(v)];
    if (dt) { sheet.getRange(i + 1, cShow + 1).setValue(dt); n++; Logger.log("✅ 公演日時を直しました：" + v + " → " + dt); }
  }
  return n;
}

function fixShowTextT002() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("予約一覧");
  var data = sheet.getDataRange().getValues();
  var hdr = data[0].map(String), cNo = hdr.indexOf("予約番号"), cShow = hdr.indexOf("公演日時");
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][cNo]) === "T-002" && String(data[i][cShow]).indexOf("12/5土曜日") === 0) {
      sheet.getRange(i + 1, cShow + 1).setValue("12/5(土) 13:00");
      Logger.log("✅ T-002 の公演日時を 12/5(土) 13:00 に直しました");
    }
  }
}

// ============================================================
// SS席の上限（10席）超過分のお客様へ、お詫びと席種変更のお願いのメールを「下書き」で作る（送信はしない）
//   公演ごとに、本予約済みの SS席を申込順（タイムスタンプ→行の順）に数え、11枚目以降を含む予約が対象
//   変更先：S席。ただし 12/4(金) 18:30 の 20・21枚目は A席
//   結果はシート「SS超過のご連絡」に一覧で残す（メールアドレスが無い予約は下書きを作らず、一覧に「要個別連絡」と書く）
// ============================================================
var SS_OVERFLOW_LIMIT = 10;
var SS_OVERFLOW_TO_A = { "12/4(金) 18:30": [20, 21] };  // この枚目は A席へ

function ssOverflowTargets() {
  var data = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("予約一覧").getDataRange().getValues();
  var hdr = data[0].map(String);
  var c = function(h){ return hdr.indexOf(h); };
  var targets = [];
  CONFIG.shows.forEach(function(show){
    var rows = [];
    for (var i = 1; i < data.length; i++) {
      if (!sameShow(data[i][c("公演日時")], show.dt)) continue;
      if (String(data[i][c("席種")]) !== "SS席" || String(data[i][c("ステータス")]) !== STATUS_CONFIRMED) continue;
      rows.push(i);
    }
    rows.sort(function(a, b){
      var ta = new Date(data[a][c("タイムスタンプ")]).getTime() || 0, tb = new Date(data[b][c("タイムスタンプ")]).getTime() || 0;
      return ta - tb || a - b;
    });
    var cum = 0;
    rows.forEach(function(i){
      var n = toSeatCount(data[i][c("枚数")]);
      var from = cum + 1, to = cum + n;
      cum = to;
      if (to <= SS_OVERFLOW_LIMIT) return;
      var toA = (SS_OVERFLOW_TO_A[show.dt] || []).filter(function(k){ return k >= from && k <= to; }).length > 0;
      targets.push({
        row: i + 1, show: show.dt, resNo: data[i][c("予約番号")], name: data[i][c("お名前")],
        mail: String(data[i][c("メールアドレス")] || "").trim(), count: n, from: from, to: to,
        newSeat: toA ? "A席" : "S席", cast: String(data[i][c("取り扱いキャスト")] || "").replace(/\s*【.+】/, "")
      });
    });
  });
  return targets;
}

function ssOverflowMailBody(t) {
  var newPrice = getSeatPrice(t.newSeat), oldPrice = getSeatPrice("SS席");
  return t.name + " 様\n\n" +
    "この度は BSD presents 舞台「" + CONFIG.title + "」にご予約いただき、誠にありがとうございます。\n\n" +
    "誠に申し訳ございません。予約システムのエラーにより、下記公演のSS席について、販売上限を超えてご予約を受け付けてしまっておりました。\n" +
    "本来であればすぐにご連絡すべきところ、ご連絡が遅くなりましたこと、心よりお詫び申し上げます。\n\n" +
    "楽しみにお待ちいただいている中、大変恐縮ではございますが、" + t.newSeat + "へのご変更をご案内させていただきたく存じます。\n\n" +
    "━━━━━━━━━━━━━━━━━━━━\n" +
    "予約番号　　　：" + t.resNo + "\n" +
    "公演日時　　　：" + t.show + "（開場 " + doorsOpenTime(t.show) + "）\n" +
    "ご予約の席種　：SS席" + (oldPrice ? "（" + yenText(oldPrice) + "）" : "") + " × " + t.count + "枚\n" +
    "ご変更後の席種：" + t.newSeat + (newPrice ? "（" + yenText(newPrice) + "）" : "") + " × " + t.count + "枚\n" +
    "━━━━━━━━━━━━━━━━━━━━\n\n" +
    "なお、SS席の特典「非売品・役者ブロマイド」は、お詫びとして受付にてお客様へお渡しいたします。\n" +
    "チケット代は、ご変更後の席種の料金を当日受付にて現金でお支払いください。\n\n" +
    "ご不明な点やご希望がございましたら、お手数ですがこのメールにご返信ください。\n" +
    "このたびはご迷惑をおかけし、誠に申し訳ございません。何卒よろしくお願い申し上げます。";
}

function createSsOverflowApologyDrafts() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var targets = ssOverflowTargets();
  var opts = mailOptions();
  var out = [["予約番号", "お名前", "メールアドレス", "取り扱いキャスト", "公演日時", "枚数", "SS席の順番", "変更先", "下書き"]];
  targets.forEach(function(t){
    var state;
    if (t.mail.indexOf("@") === -1) {
      state = "要個別連絡（メールアドレスなし）";
    } else {
      GmailApp.createDraft(t.mail, "【" + CONFIG.title + "】お詫びとお座席変更のお願い（予約番号 " + t.resNo + "）",
        withSignature(ssOverflowMailBody(t)), opts);
      state = "下書き作成済み";
    }
    out.push([t.resNo, t.name, t.mail, t.cast, t.show, t.count, t.from + "〜" + t.to + "枚目", t.newSeat, state]);
  });
  var sheet = ss.getSheetByName("SS超過のご連絡") || ss.insertSheet("SS超過のご連絡");
  sheet.clearContents();
  sheet.getRange(1, 1, out.length, out[0].length).setValues(out);
  styleHeader(sheet.getRange(1, 1, 1, out[0].length));
  sheet.setFrozenRows(1);
  Logger.log("✅ SS席超過のお詫びメールの下書きを " + (out.length - 1) + " 件分処理しました（シート「SS超過のご連絡」）");
}

function runMigrations() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { ok: false, error: "別の更新処理が実行中です" };
  var props = PropertiesService.getScriptProperties();
  var done = JSON.parse(props.getProperty("MIGRATIONS_DONE") || "[]");
  var ran = [];
  try {
    for (var i = 0; i < MIGRATIONS.length; i++) {
      var m = MIGRATIONS[i];
      if (done.indexOf(m.id) !== -1) continue;
      m.run();
      done.push(m.id);
      props.setProperty("MIGRATIONS_DONE", JSON.stringify(done));
      ran.push(m.id);
      Logger.log("✅ 更新処理を実行しました: " + m.id);
    }
    return { ok: true, ran: ran };
  } catch (err) {
    Logger.log("更新処理のエラー: " + err.message);
    return { ok: false, ran: ran, error: String(err.message || err) };
  } finally {
    lock.releaseLock();
  }
}

// 更新用：本予約・キャンセル待ちの仕組みを入れたあと1回だけ実行
//   売上管理・公演マスタの集計式をキャンセル待ちを除く形に直し、予約受付の開始スケジュールを設定する
function update_bookingFlow() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  setupSalesManagementSheet(ss);
  updateRemainingSeats();
  fix_formText();
  buildControlPanel();
  Logger.log("✅ " + setup_openSchedule());
  Logger.log("✅ 本予約・キャンセル待ちの仕組みに更新しました");
}


// フォーム回答を予約一覧の見出しに合わせて1行追加し、その行番号を返す
// 予約フォームに届いた回答と予約一覧を突き合わせ、予約一覧に入っていない回答をシート「フォーム照合」に書き出す
//   戻り値：{ responses: 回答数, missing: 見つからない数 }（個人情報は返さない）
// 予約一覧に取り込めていなかったフォーム回答を、通常の申し込みと同じ流れ（予約番号・残席判定・受付表・キャスト通知・確定メール）で受け付ける
//   stamps：回答日時（"yyyy/MM/dd HH:mm:ss"、日本時間）の配列。予約一覧にすでに入っている回答・SS席の回答は取り込まない
//   確定メールには受付が遅れたことのお詫び文を入れる。戻り値：取り込んだ件数（個人情報は返さない）
function importMissedResponses(stamps, opts) {
  opts = opts || {};
  var done = [];
  var want = {}; stamps.forEach(function(s){ want[s] = true; });
  var form = FormApp.openById(PropertiesService.getScriptProperties().getProperty("FORM_ID"));
  var n = 0;
  form.getResponses().forEach(function(fr){
    var key = Utilities.formatDate(fr.getTimestamp(), "Asia/Tokyo", "yyyy/MM/dd HH:mm:ss");
    if (!want[key]) return;
    var seat = "";
    fr.getItemResponses().forEach(function(ir){ if (ir.getItem().getTitle().indexOf("席種") !== -1) seat = String(ir.getResponse()); });
    if (seat === "SS席" && !opts.allowSS) { Logger.log("SS席の回答のため取り込みません：" + key); return; }
    if (responseInSheet(fr, true)) { Logger.log("すでに予約一覧にあります：" + key); return; }
    var ev = { response: fr, late: true, noMail: !!opts.noMail, seatOverride: opts.seat || "" };
    onFormSubmit(ev);
    if (opts.note && ev.row) {
      var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("予約一覧");
      var cNote = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String).indexOf("備考");
      if (cNote >= 0) { var old = String(sh.getRange(ev.row, cNote + 1).getValue() || ""); sh.getRange(ev.row, cNote + 1).setValue(opts.note + (old ? " " + old : "")); }
    }
    n++; done.push({ key: key, row: ev.row, resNo: ev.resNo, waitlisted: ev.waitlisted });
    Logger.log("✅ 取り込みました：" + key + "（" + (ev.row ? ev.row + "行目" : "行不明") + "）");
  });
  return opts.detail ? done : n;
}

// SS席で申し込まれたのに予約一覧に取り込めていなかったお客様へのお詫び（11/25）
//   ・12/5 13:00 の SS席の空き1席は、いちばん早く申し込まれた方（10/12 21:02:02）に割り当てて予約一覧に登録（確定メールは自動送信せず、お詫び入りの下書きにする）
//   ・ほかの方は SS席が満席のため、S席（空きがなければ A席）をご案内。「S席を希望」とご返信いただいたら登録する
//   ・10/12 の3件は受付開始直後の申し込み集中によるエラー、11/14 の1件はシステムの不具合（認証切れ）が原因
//   回答日時（秒まで）で指定し、結果はシート「SS超過のご連絡」の下に追記する
var MISSED_SS = [
  { at: "2026/10/12 21:02:02", assign: true,  cause: "rush" },
  { at: "2026/10/12 21:02:03", assign: false, cause: "rush" },
  { at: "2026/10/12 21:06:57", assign: false, cause: "rush" },
  { at: "2026/11/14 21:37:59", assign: false, cause: "system" }
];

function missedSsCauseText(cause, name) {
  if (cause === "rush") {
    return "10月12日（月）21:00の受付開始直後、短時間にお申し込みが集中したことにより予約システムでエラーが発生し、\n" +
      name + " 様のお申し込みの受付が完了しておりませんでした。\n" +
      "受付開始直後に「ご予約確定」のメールがお手元に届いておりました場合も、システム上の登録が正しく行われておらず、\n" +
      "お席を確保できていない状態となっておりました。\n";
  }
  return "システムの不具合により、" + name + " 様のお申し込みの受付処理が行われておらず、\n" +
    "「ご予約確定」のメールもお送りできていない状態となっておりました。\n";
}

function missedSsApologyDrafts() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("予約一覧");
  var form = FormApp.openById(PropertiesService.getScriptProperties().getProperty("FORM_ID"));
  var byKey = {};
  form.getResponses().forEach(function(fr){ byKey[Utilities.formatDate(fr.getTimestamp(), "Asia/Tokyo", "yyyy/MM/dd HH:mm:ss")] = fr; });
  var log = [];
  MISSED_SS.forEach(function(m){
    var fr = byKey[m.at];
    if (!fr) { Logger.log("⚠️ 回答が見つかりません：" + m.at); return; }
    var a = {};
    fr.getItemResponses().forEach(function(ir){ a[ir.getItem().getTitle()] = ir.getResponse(); });
    var pick = function(k){ for (var t in a) if (t.indexOf(k) !== -1) return a[t]; return ""; };
    var t = { name: String(pick("お名前")), mail: String(fr.getRespondentEmail() || pick("メール")), show: String(pick("公演")),
              count: toSeatCount(pick("枚数")), cast: String(pick("キャスト")).replace(/\s*【.+】/, "") };
    if (t.mail.indexOf("@") === -1) { Logger.log("⚠️ メールアドレスがありません：" + m.at); return; }
    var head = t.name + " 様\n\n" +
      "いつも BSD presents 舞台「" + CONFIG.title + "」を応援いただき、誠にありがとうございます。\n" +
      "制作部より、" + t.name + " 様のご予約について大切なお知らせとお詫びがございます。\n\n" +
      missedSsCauseText(m.cause, t.name) + "\n" +
      "本来であればすぐにご予約確定のご連絡を差し上げるべきところ、確認が遅れ、ご連絡がこのように遅くなってしまいましたこと、\n" +
      "また、ご希望のお座席をご用意できない状況となってしまいましたことを、心より深くお詫び申し上げます。\n\n";
    var body, subject, seatOut, resNo = "（未登録）", state;
    if (m.assign) {
      var res = (responseInSheet(fr, true) ? [] : importMissedResponses([m.at], { allowSS: true, noMail: true, detail: true }))[0];
      if (!res || res.waitlisted || !res.resNo) { Logger.log("⚠️ SS席を割り当てられませんでした：" + m.at); log.push(["—", t.name, t.mail, t.cast, t.show, t.count, "", "SS席（割り当て失敗）", "下書きなし", "要確認"]); return; }
      resNo = res.resNo;
      var price = getSeatPrice("SS席");
      body = head +
        "このたび、同じ公演の SS席に1席空きが出ましたので、お申し込み順に " + t.name + " 様のお席としてご用意いたしました。\n" +
        "以下の内容でご予約が確定しております。\n\n" +
        "━━━━━━━━━━━━━━━━━━━━\n" +
        "予約番号　：" + resNo + "\n" +
        "公演日時　：" + t.show + "（開場 " + doorsOpenTime(t.show) + "）\n" +
        "お座席　　：SS席" + (price ? "（" + yenText(price) + "）" : "") + " × " + t.count + "枚\n" +
        "取り扱い　：" + t.cast + "\n" +
        "会場　　　：" + CONFIG.venue + "\n" +
        "━━━━━━━━━━━━━━━━━━━━\n\n" +
        "当日は受付で「予約番号」または「お名前」をお伝えください。\n" +
        CONFIG.payment.ticket + "\n" +
        "SS席の特典「非売品・役者ブロマイド」は、当日受付にてお渡しいたします。\n\n" +
        "このたびはご迷惑とご心配をおかけし、誠に申し訳ございませんでした。\n" +
        "ご不明な点やご予約内容の変更がございましたら、このメールにご返信ください。\n" +
        "当日のご来場を、キャスト・スタッフ一同心よりお待ちしております。";
      subject = "【" + CONFIG.title + "】ご予約についてのお詫びとご予約確定のお知らせ（予約番号 " + resNo + "）";
      seatOut = "SS席（空き1席を割り当て）"; state = "SS席で登録済み";
    } else {
      var sLeft = remainingSeatsFor(sheet, t.show, -1, "S席");
      var alt = sLeft >= t.count ? "S席" : "A席";
      var ap = getSeatPrice(alt), sp = getSeatPrice("SS席");
      body = head +
        "大変申し訳ございませんが、" + t.show + " の SS席はすでに上限に達しており、ご用意することができません。\n" +
        "代わりに、同じ公演の " + alt + (alt === "S席" ? "（2列目）" : "") + "をご用意いたします。\n\n" +
        "━━━━━━━━━━━━━━━━━━━━\n" +
        "公演日時　　　：" + t.show + "（開場 " + doorsOpenTime(t.show) + "）\n" +
        "お申し込みの席：SS席" + (sp ? "（" + yenText(sp) + "）" : "") + " × " + t.count + "枚\n" +
        "ご案内のお席　：" + alt + (ap ? "（" + yenText(ap) + "）" : "") + " × " + t.count + "枚\n" +
        "取り扱い　　　：" + t.cast + "\n" +
        "会場　　　　　：" + CONFIG.venue + "\n" +
        "━━━━━━━━━━━━━━━━━━━━\n\n" +
        alt + "でのご来場をご希望の場合は、このメールに「" + alt + "を希望」とご返信ください。\n" +
        "ご返信をいただいた時点でご予約を確定し、予約番号をお知らせいたします。\n" +
        "チケット代は " + alt + " の料金を、当日受付にて現金でお支払いください。\n" +
        "なお、SS席の特典「非売品・役者ブロマイド」は、お詫びとして当日受付にてお渡しいたします。\n\n" +
        "お席には限りがございますので、恐れ入りますが数日以内にご返信いただけますと幸いです。\n" +
        "ほかの公演日時をご希望の場合や、今回はご遠慮されたい場合も、このメールにご返信いただければ対応いたします。\n\n" +
        "このたびはご迷惑とご心配をおかけし、誠に申し訳ございませんでした。何卒よろしくお願い申し上げます。";
      subject = "【" + CONFIG.title + "】ご予約についてのお詫びとお座席のご案内";
      seatOut = alt + "（ご案内中・返信待ち）"; state = "未登録（「" + alt + "を希望」の返信待ち）";
    }
    GmailApp.createDraft(t.mail, subject, withSignature(body), mailOptions());
    Logger.log("✅ " + t.name + " 様へのお詫びの下書きを作りました");
    log.push([resNo, t.name, t.mail, t.cast, t.show, t.count, "取り込み漏れ（" + m.at + " 申込）", seatOut, "お詫びの下書き作成済み", state]);
  });
  var sh = ss.getSheetByName("SS超過のご連絡");
  if (sh && log.length) sh.getRange(sh.getLastRow() + 2, 1, log.length, log[0].length).setValues(log);
  return log.length;
}

// フォーム回答が予約一覧に入っているか（名前が一致し、タイムスタンプが1分以内か同じ日）
//   strict=true：タイムスタンプが2秒以内のときだけ一致とみなす（同じ方が同じ日に2回申し込んだ回答を取りこぼさないため）
function responseInSheet(fr, strict) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("予約一覧");
  var data = sheet.getDataRange().getValues(), hdr = data[0].map(String);
  var cTs = hdr.indexOf("タイムスタンプ"), cName = hdr.indexOf("お名前");
  var norm = function(v){ return String(v || "").replace(/[\s　]/g, ""); };
  var name = "";
  fr.getItemResponses().forEach(function(ir){ if (ir.getItem().getTitle().indexOf("お名前") !== -1) name = norm(ir.getResponse()); });
  var ts = fr.getTimestamp();
  return data.slice(1).some(function(r){
    var d = r[cTs] instanceof Date ? r[cTs] : new Date(r[cTs]);
    var diff = Math.abs(d.getTime() - ts.getTime());
    return norm(r[cName]) === name && (strict ? diff < 2000 : (diff < 60000 || d.toDateString() === ts.toDateString()));
  });
}

function reconcileFormResponses() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var form = FormApp.openById(PropertiesService.getScriptProperties().getProperty("FORM_ID"));
  var sheet = ss.getSheetByName("予約一覧");
  var data = sheet.getDataRange().getValues(), hdr = data[0].map(String);
  var cTs = hdr.indexOf("タイムスタンプ"), cName = hdr.indexOf("お名前");
  var norm = function(v){ return String(v || "").replace(/[\s　]/g, ""); };
  var rows = data.slice(1).map(function(r){ var d = r[cTs] instanceof Date ? r[cTs] : new Date(r[cTs]); return { t: d.getTime(), day: d.toDateString(), name: norm(r[cName]) }; });
  var out = [["回答日時", "取り扱いキャスト", "お名前", "メールアドレス", "公演日時", "席種", "枚数", "備考", "状態"]];
  var res = form.getResponses(), miss = 0;
  res.forEach(function(fr){
    var ts = fr.getTimestamp(), t = ts.getTime(), by = {};
    fr.getItemResponses().forEach(function(ir){ by[ir.getItem().getTitle()] = ir.getResponse(); });
    var pick = function(key){ for (var k in by) if (k.indexOf(key) !== -1) return by[k]; return ""; };
    var name = norm(pick("お名前"));
    // 予約一覧のタイムスタンプが日付だけのこともあるため、名前が一致して時刻が近いか同じ日なら「入っている」とみなす
    var found = rows.some(function(r){ return r.name === name && (Math.abs(r.t - t) < 60000 || r.day === ts.toDateString()); });
    if (!found) {
      miss++;
      out.push([ts, pick("キャスト"), pick("お名前"), fr.getRespondentEmail() || pick("メール"), pick("公演"), pick("席種"), pick("枚数"), pick("備考"), "予約一覧に見つかりません"]);
    }
  });
  var sh = ss.getSheetByName("フォーム照合") || ss.insertSheet("フォーム照合");
  sh.clearContents();
  sh.getRange(1, 1, out.length, out[0].length).setValues(out);
  styleHeader(sh.getRange(1, 1, 1, out[0].length)); sh.setFrozenRows(1);
  sh.getRange(1, 11).setValue("確認日時：" + Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy/MM/dd HH:mm") + "　回答 " + res.length + " 件／予約一覧に見つからない " + miss + " 件");
  return { responses: res.length, missing: miss, sheetRows: rows.length };
}

function appendResponseToReservationSheet(sheet, headers, answers, timestamp) {
  var byTitle = {};
  for (var i = 0; i < answers.length; i++) {
    byTitle[answers[i].getItem().getTitle()] = answers[i].getResponse();
  }
  // 予約一覧の見出し → フォームの質問名
  var alias = { "公演日時": "ご希望の公演日時", "備考": "備考・ご要望" };
  var row = headers.map(function(h) {
    h = String(h);
    if (h === "タイムスタンプ") return timestamp;
    var v = byTitle[alias[h] || h];
    return v === undefined ? "" : v;
  });
  // 呼び出し元（onFormSubmit）がスクリプトロックを取った中で呼ぶ（同時送信で同じ行に上書きしないため）
  var newRow = sheet.getLastRow() + 1;
  sheet.getRange(newRow, 1, 1, row.length).setValues([row]);
  var cTs = headers.map(String).indexOf("タイムスタンプ");
  if (cTs >= 0 && timestamp) sheet.getRange(newRow, cTs + 1).setValue(new Date(timestamp.getTime())).setNumberFormat("yyyy/MM/dd H:mm:ss");
  SpreadsheetApp.flush();
  return newRow;
}

// 予約番号はあるのにタイムスタンプが空の行に、同じ方（お名前・メールアドレス・公演日時が一致）のフォーム回答日時を入れる
//   戻り値：{ filled: 入れた件数, blank: まだ空の件数 }（個人情報は返さない）
function fillMissingTimestamps() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("予約一覧");
  var data = sheet.getDataRange().getValues(), hdr = data[0].map(String);
  var c = function(n){ return hdr.indexOf(n); };
  var cTs = c("タイムスタンプ"), cName = c("お名前"), cMail = c("メールアドレス"), cShow = c("公演日時"), cNo = c("予約番号");
  var norm = function(v){ return String(v || "").replace(/[\s　]/g, "").toLowerCase(); };
  var blank = [];
  for (var i = 1; i < data.length; i++) if (!data[i][cTs] && data[i][cNo] && String(data[i][cNo]).indexOf("R-") === 0) blank.push(i);
  if (!blank.length) return { filled: 0, blank: 0 };
  var used = {};
  for (var i = 1; i < data.length; i++) if (data[i][cTs] instanceof Date) used[data[i][cTs].getTime()] = true;
  var form = FormApp.openById(PropertiesService.getScriptProperties().getProperty("FORM_ID"));
  var resps = form.getResponses().map(function(fr){
    var by = {}; fr.getItemResponses().forEach(function(ir){ by[ir.getItem().getTitle()] = ir.getResponse(); });
    var pick = function(k){ for (var t in by) if (t.indexOf(k) !== -1) return by[t]; return ""; };
    return { t: fr.getTimestamp(), key: norm(pick("お名前")) + "|" + norm(fr.getRespondentEmail() || pick("メール")) + "|" + norm(pick("公演")) };
  });
  var filled = 0;
  blank.forEach(function(i){
    var key = norm(data[i][cName]) + "|" + norm(data[i][cMail]) + "|" + norm(data[i][cShow]);
    var hit = resps.filter(function(r){ return r.key === key && !used[r.t.getTime()]; });
    if (!hit.length) return;
    var t = hit[hit.length - 1].t; used[t.getTime()] = true;
    sheet.getRange(i + 1, cTs + 1).setValue(new Date(t.getTime())).setNumberFormat("yyyy/MM/dd H:mm:ss");
    filled++;
  });
  SpreadsheetApp.flush();
  return { filled: filled, blank: blank.length - filled };
}

// 受付表の上の集計欄（2・3行目）。列：A # | B 予約番号 | C お名前 | D ふりがな | E キャスト | F 枚数 | G 席種 | H ステータス | I 現金 | J クレカ
//   以前は列を1つ足す前の位置（枚数＝E列、チェック＝H・I列）を見ていたため、合計枚数・来場枚数が0のままだった
//   来場は「ステータスが受付済み」で数える（受付アプリで受付すると受付済みになる）
function setAttendanceSummary(sheet, showDt) {
  var n = 1000;
  sheet.getRange("A2").setValue(showDt + "　定員：" + showCapacity(showDt) + "名");
  sheet.getRange("B2:F2").setValues([["来場枚数", "来場者数", "合計枚数", "未着枚数", "未着者数"]]).setFontWeight("bold");
  sheet.getRange("A3").setValue("集計");
  sheet.getRange("B3:F3").setFormulas([[
    '=SUMIF(H5:H' + n + ',"受付済み",F5:F' + n + ')',
    '=COUNTIF(H5:H' + n + ',"受付済み")',
    '=SUM(F5:F' + n + ')',
    '=D3-B3',
    '=COUNTA(B5:B' + n + ')-C3'
  ]]);
  sheet.getRange("A2:F3").setBackground("#F0EEE9");
  sheet.getRange("A3:F3").setFontWeight("bold");
}

// 特定公演の受付表のみ更新（フォーム送信時に使用）
function updateSingleAttendanceSheet(ss, showDt) {
  var sheetName = "受付_" + showDt.replace(/[\/:() ]/g,"").replace(/\u3000/g,"");
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return;
  try { setAttendanceSummary(sheet, showDt); } catch (err) { Logger.log("集計欄の更新エラー: " + err.message); }

  var resSheet      = ss.getSheetByName("予約一覧");
  var reservations  = resSheet.getDataRange().getValues();
  var resSheetName  = resSheet.getName();

  // 既存データをクリア（ヘッダー4行は残す）
  var lastRow = sheet.getLastRow();
  if (lastRow > 4) sheet.getRange(5, 1, lastRow-4, 10).clearContent();

  // 予約一覧のヘッダーで列を特定
  var hdrs = reservations[0];
  var rCol = {};
  for (var ci = 0; ci < hdrs.length; ci++) {
    var h = String(hdrs[ci]);
    if (h.indexOf("キャスト") !== -1)    rCol.cast   = ci;
    if (h === "お名前")                  rCol.name   = ci;
    if (h === "ふりがな")                rCol.kana   = ci;
    if (h.indexOf("公演") !== -1)        rCol.show   = ci;
    if (h === "席種")                    rCol.seat   = ci;
    if (h === "枚数")                    rCol.count  = ci;
    if (h === "ステータス")              rCol.status = ci;
    if (h === "予約番号")                rCol.resNo  = ci;
  }

  // スプシ上の列番号（1-indexed）
  var statusColLetter = columnToLetter(rCol.status + 1);
  var resNoColLetter  = columnToLetter(rCol.resNo + 1);

  var row = 5; var num = 1;
  for (var i = 1; i < reservations.length; i++) {
    var r = reservations[i];
    var rowShowDt = String(r[rCol.show]||"").trim();
    // スペース等の揺れを吸収して照合
    if (rowShowDt !== showDt &&
        rowShowDt.replace(/\s/g,"") !== showDt.replace(/\s/g,"")) continue;
    if (!countsAsSeat(r[rCol.status])) continue;  // キャンセル・キャンセル待ちは受付表に載せない

    var resNo = String(r[rCol.resNo] || "");

    // 新列順：1=#, 2=予約番号, 3=名前, 4=かな, 5=キャスト, 6=枚数, 7=席種, 8=ステータス, 9=現金, 10=クレカ, 11=備考
    sheet.getRange(row,1).setValue(num++);
    sheet.getRange(row,2).setValue(resNo);                 // 予約番号
    sheet.getRange(row,3).setValue(r[rCol.name]  || "");  // お名前
    sheet.getRange(row,4).setValue(r[rCol.kana]  || "");  // ふりがな
    sheet.getRange(row,5).setValue(r[rCol.cast]  || "");  // キャスト
    sheet.getRange(row,6).setValue(r[rCol.count] || 0);   // 枚数
    sheet.getRange(row,7).setValue(r[rCol.seat]  || "");  // 席種

    // H列(8)：ステータスをVLOOKUPでリアルタイム参照
    if (resNo) {
      sheet.getRange(row,8).setFormula(
        '=IFERROR(VLOOKUP("' + resNo + '",予約一覧!' + resNoColLetter + ':' + statusColLetter + ',' +
        (rCol.status - rCol.resNo + 1) + ',FALSE),"仮予約済み")'
      );
    } else {
      sheet.getRange(row,8).setValue(r[rCol.status] || "仮予約済み");
    }

    // I列(9)：現金チェックボックス
    sheet.getRange(row,9).insertCheckboxes().setValue(false);
    // J列(10)：クレカチェックボックス
    sheet.getRange(row,10).insertCheckboxes().setValue(false);

    // K列(11)：備考・要望
    var noteColIdx = -1;
    for (var ni = 0; ni < hdrs.length; ni++) {
      if (String(hdrs[ni]) === "備考") { noteColIdx = ni; break; }
    }
    if (noteColIdx >= 0) sheet.getRange(row,11).setValue(r[noteColIdx] || "");

    // ステータスに応じて行の背景色を設定
    var status = String(r[rCol.status] || "仮予約済み");
    var rowBg = status === "受付済み"  ? "#E8F5E9"
              : status === "本予約済み" ? "#E3F2FD"
              : status === "キャンセル" ? "#F5F5F5"
              : "#FFFDE7";
    sheet.getRange(row, 1, 1, 11).setBackground(rowBg);

    row++;
  }
}

// 列番号をアルファベットに変換（例：1→A, 27→AA）
function columnToLetter(col) {
  var letter = "";
  while (col > 0) {
    var rem = (col - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    col = Math.floor((col - 1) / 26);
  }
  return letter;
}



// 全通券を全公演分に展開
function expandZentsuu(ss, sheet, originalRow, response, reservationNo) {
  var answers = response.getItemResponses();

  // タイトルで取得
  var castLabel = "", name = "", kana = "", mail = "", seats = 1, note = "";
  for (var i = 0; i < answers.length; i++) {
    var t = answers[i].getItem().getTitle();
    var v = answers[i].getResponse();
    if (t.indexOf("キャスト") !== -1)                                     castLabel = v;
    if (t === "お名前")                                                    name      = v;
    if (t === "ふりがな")                                                  kana      = v;
    if (t.indexOf("メール") !== -1)                                        mail      = v;
    if (t.indexOf("枚数") !== -1)                                         seats     = toSeatCount(v);
    if (t.indexOf("備考") !== -1)                                         note      = v;
  }
  var now = new Date();

  // 元行の席種を全通券(S席)に更新（ヘッダーで列を特定）
  var hdrs = sheet.getRange(1,1,1,sheet.getLastColumn()).getValues()[0];
  var seatCol = -1;
  for (var ci = 0; ci < hdrs.length; ci++) {
    if (String(hdrs[ci]) === "席種") { seatCol = ci + 1; break; }
  }
  if (seatCol > 0) sheet.getRange(originalRow, seatCol).setValue(zentsuuLabel());

  // 残りの公演分を追加
  for (var i=0; i<CONFIG.shows.length; i++) {
    var showDt = CONFIG.shows[i].dt;
    // 元行と同じ公演はスキップ（タイトルで取得）
    var origShow = "";
    for (var ai = 0; ai < answers.length; ai++) {
      var at = answers[ai].getItem().getTitle();
      if (at.indexOf("公演日時") !== -1 || at.indexOf("公演") !== -1) {
        origShow = answers[ai].getResponse(); break;
      }
    }
    if (showDt === origShow ||
        showDt.replace(/\s/g,"") === origShow.replace(/\s/g,"")) {
      if (seatCol > 0) sheet.getRange(originalRow, seatCol).setValue(zentsuuLabel());
      continue;
    }
    var newRow = sheet.getLastRow() + 1;
    var newNo  = reservationNo + "-" + (i+1);
    var hdrs = sheet.getRange(1,1,1,sheet.getLastColumn()).getValues()[0];
    var cm = {};
    for (var ci=0; ci<hdrs.length; ci++) {
      var h = String(hdrs[ci]);
      if (h==="タイムスタンプ") cm.ts=ci+1;
      if (h.indexOf("キャスト")!==-1) cm.cast=ci+1;
      if (h==="お名前") cm.name=ci+1;
      if (h==="ふりがな") cm.kana=ci+1;
      if (h==="メールアドレス") cm.mail=ci+1;
      if (h.indexOf("公演")!==-1) cm.show=ci+1;
      if (h==="席種") cm.seat=ci+1;
      if (h==="枚数") cm.count=ci+1;
      if (h==="備考") cm.note=ci+1;
      if (h==="予約番号") cm.resNo=ci+1;
      if (h==="ステータス") cm.status=ci+1;
      if (h.indexOf("取り置き")!==-1) cm.torioki=ci+1;
    }
    if (cm.ts)      sheet.getRange(newRow, cm.ts).setValue(now);
    if (cm.cast)    sheet.getRange(newRow, cm.cast).setValue(castLabel);
    if (cm.name)    sheet.getRange(newRow, cm.name).setValue(name);
    if (cm.kana)    sheet.getRange(newRow, cm.kana).setValue(kana);
    if (cm.mail)    sheet.getRange(newRow, cm.mail).setValue(mail);
    if (cm.show)    sheet.getRange(newRow, cm.show).setValue(showDt);
    if (cm.seat)    sheet.getRange(newRow, cm.seat).setValue(zentsuuLabel());
    if (cm.count)   sheet.getRange(newRow, cm.count).setValue(seats);
    if (cm.note)    sheet.getRange(newRow, cm.note).setValue(note);
    if (cm.resNo)   sheet.getRange(newRow, cm.resNo).setValue(newNo);
    if (cm.status)  sheet.getRange(newRow, cm.status).setValue("受付済み");
    if (cm.torioki) sheet.getRange(newRow, cm.torioki).setValue("全通券");
  }
}

// 席種が省略されたときの既定値（CONFIG.seatTypes の先頭）
function defaultSeatType() {
  return CONFIG.seatTypes.length ? CONFIG.seatTypes[0].name : "自由席";
}

// 全通券を展開した行の席種表記（例：全通券(S席)）
function zentsuuLabel() {
  return "全通券(" + CONFIG.zentsuuSeat + ")";
}

// 枚数「2枚」などを数値に正規化（残席・売上計算で数値として扱うため）
function toSeatCount(v) {
  return parseInt(String(v).replace(/[^0-9]/g, ""), 10) || 1;
}

function padZero(n, len) {
  var s = String(n);
  while (s.length < len) s = "0" + s;
  return s;
}

function addToDailyStack(response) {
  var props = PropertiesService.getScriptProperties();
  var today = Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy-MM-dd");
  var key = "daily_" + today;
  var stack = JSON.parse(props.getProperty(key) || "[]");
  var answers = response.getItemResponses();

  // タイトルで取得
  var cast = "", name = "", show = "", seats = "", seatType = "";
  for (var i = 0; i < answers.length; i++) {
    var title = answers[i].getItem().getTitle();
    var val   = answers[i].getResponse();
    if (title.indexOf("取り扱いキャスト") !== -1)                                cast     = val;
    if (title.indexOf("お名前") !== -1 || title === "名前")                  name     = val;
    if (title.indexOf("公演日時") !== -1 || title.indexOf("公演") !== -1)    show     = val;
    if (title.indexOf("枚数") !== -1)                                        seats    = val;
    if (title.indexOf("席種") !== -1)                                        seatType = val;
  }

  stack.push({ cast: cast, name: name, show: show, seats: seats, seat_type: seatType });
  props.setProperty(key, JSON.stringify(stack));
}

// ============================================================
// LINE通知（毎日定時）
// ============================================================
function sendDailyLineNotification() {
  if (CONFIG.mail.castNotify === false) return;   // キャストへの通知 OFF
  var today = Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy-MM-dd");
  var key = "daily_" + today;
  var props = PropertiesService.getScriptProperties();
  var stack = JSON.parse(props.getProperty(key) || "[]");
  if (stack.length === 0) return;

  var byCast = {};
  for (var i=0; i<stack.length; i++) {
    var entry = stack[i];
    if (!byCast[entry.cast]) byCast[entry.cast] = [];
    byCast[entry.cast].push(entry);
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var castData = ss.getSheetByName("キャスト設定").getDataRange().getValues();

  for (var castLabel in byCast) {
    var entries = byCast[castLabel];
    var castName = castLabel.replace(/\s*【.+】/, "");
    var lineUserId = "", castMail = "";
    for (var r=1; r<castData.length; r++) {
      var fullLabel = castData[r][0] + " 【" + castData[r][1] + "】";
      if (fullLabel === castLabel) { lineUserId = castData[r][3]; castMail = castData[r][2]; break; }
    }
    var msg = buildNotificationMessage(castName, entries);
    if (lineUserId) {
      sendLineMessage(lineUserId, msg);
    } else if (castMail && CONFIG.mail.cast) {
      // LINE未登録のキャストにはメールで通知
      sendMail(castMail, "【" + CONFIG.title + "】本日の予約通知（" + castName + "さん）", msg);
    }
  }
  props.deleteProperty(key);
}

function buildNotificationMessage(castName, entries) {
  var count = entries.length;
  var totalSeats = 0;
  for (var i=0; i<entries.length; i++) totalSeats += parseInt(entries[i].seats) || 0;
  var msg = "🐺 " + castName + "さん\n本日の予約通知です\n\n";
  msg += "📋 新規予約：" + count + "件 / " + totalSeats + "席\n\n";
  for (var i=0; i<entries.length; i++) {
    msg += "[" + (i+1) + "] " + entries[i].name + "\n　" +
      entries[i].show + " / " + entries[i].seats +
      (entries[i].seat_type ? " (" + entries[i].seat_type + ")" : "") + "\n";
  }
  msg += "\n最新の予約リストはこちら👇\n" + getWebAppUrl() + "?cast=" + encodeURIComponent(castName);
  return msg;
}

// LINE のチャネルアクセストークンを取得
//   1) スクリプト プロパティ LINE_CHANNEL_ACCESS_TOKEN（長期トークン）があればそれを使う
//   2) なければチャネルID＋LINE_CHANNEL_SECRET で短期トークン（30日）を発行してキャッシュ
function getLineToken() {
  var props = PropertiesService.getScriptProperties();
  var longToken = props.getProperty("LINE_CHANNEL_ACCESS_TOKEN");
  if (longToken) return longToken;

  var cached  = props.getProperty("LINE_TOKEN_CACHE");
  var expires = Number(props.getProperty("LINE_TOKEN_EXPIRES") || 0);
  if (cached && Date.now() < expires) return cached;

  var secret = props.getProperty("LINE_CHANNEL_SECRET");
  if (!secret) throw new Error("スクリプト プロパティ LINE_CHANNEL_SECRET が未設定です");
  var res = UrlFetchApp.fetch("https://api.line.me/v2/oauth/accessToken", {
    method: "post",
    contentType: "application/x-www-form-urlencoded",
    payload: {
      grant_type:    "client_credentials",
      client_id:     CONFIG.notify.lineChannelId,
      client_secret: secret
    },
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) {
    throw new Error("LINEトークン発行エラー: " + res.getResponseCode() + " / " + res.getContentText());
  }
  var json = JSON.parse(res.getContentText());
  // 有効期限の1日前に再発行する
  props.setProperty("LINE_TOKEN_CACHE", json.access_token);
  props.setProperty("LINE_TOKEN_EXPIRES", String(Date.now() + (json.expires_in - 86400) * 1000));
  return json.access_token;
}

// 文字列はテキストメッセージに、オブジェクト（Flex など）はそのまま送る
function toLineMessage(m) {
  return typeof m === "string" ? { type: "text", text: m } : m;
}

// ポストバックのデータを、リッチメニューの文言（予約確認など）に読み替える
//   data が「予約確認」のような文言そのもの、または action=予約確認 / text=… / cmd=… の形に対応
//   英語のキー（reservation, hold, site, url など）も読み替える
function postbackToText(pb) {
  var raw = String((pb && pb.data) || "").trim();
  if (!raw) return "";
  var val = raw;
  if (raw.indexOf("=") !== -1) {
    var params = {};
    raw.split("&").forEach(function(kv){
      var i = kv.indexOf("=");
      if (i > 0) params[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " "));
    });
    val = params.action || params.text || params.cmd || params.menu || params.type || raw;
  }
  var alias = {
    "reservation": "予約確認", "reserve": "予約確認", "check": "予約確認", "status": "予約確認", "list": "予約確認",
    "hold": "取り置き/キャンセル", "torioki": "取り置き/キャンセル", "cancel": "取り置き/キャンセル",
    "site": "公式サイト", "official": "公式サイト", "links": "公式サイト",
    "url": "個別URL", "personal": "個別URL", "myurl": "個別URL", "ticket": "個別URL"
  };
  return alias[String(val).toLowerCase()] || val;
}

// doPost 処理中の返信バッファ（replyToken で返せる相手への送信はここに溜める）
var LINE_OUTBOX = null;

function flushLineOutbox() {
  var box = LINE_OUTBOX;
  LINE_OUTBOX = null;
  if (!box || box.messages.length === 0) return;
  // 応答メッセージは1回5件まで。超えた分はプッシュで送る
  var first = box.messages.slice(0, 5), rest = box.messages.slice(5);
  var ok = false;
  if (box.replyToken) {
    var res = UrlFetchApp.fetch("https://api.line.me/v2/bot/message/reply", {
      method: "post",
      contentType: "application/json",
      headers: { "Authorization": "Bearer " + getLineToken() },
      payload: JSON.stringify({ replyToken: box.replyToken, messages: first.map(toLineMessage) }),
      muteHttpExceptions: true
    });
    ok = res.getResponseCode() === 200;
    if (!ok) lineLog("返信エラー", res.getResponseCode() + " / " + res.getContentText(), box.userId);
  }
  var pushList = ok ? rest : box.messages;
  for (var i = 0; i < pushList.length; i++) pushLineMessage(box.userId, pushList[i]);
}

function sendLineMessage(userId, message) {
  if (LINE_OUTBOX && LINE_OUTBOX.userId === userId && LINE_OUTBOX.replyToken) {
    LINE_OUTBOX.messages.push(message);
    return;
  }
  pushLineMessage(userId, message);
}

function pushLineMessage(userId, message) {
  var token = getLineToken();
  Logger.log("sendLineMessage 開始 userId=" + userId + " tokenLength=" + (token ? token.length : 0));

  var response = UrlFetchApp.fetch("https://api.line.me/v2/bot/message/push", {
    method: "post",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + token
    },
    payload: JSON.stringify({ to: userId, messages: [toLineMessage(message)] }),
    muteHttpExceptions: true
  });

  var code = response.getResponseCode();
  var body = response.getContentText();
  Logger.log("LINE API response: " + code + " / " + body);
  if (code !== 200) lineLog("送信エラー", code + " / " + body, userId);
}

// LINEの受信・エラーを「LINEログ」シートに記録（動作確認・トラブル調査用）
function lineLog(kind, detail, userId) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("LINEログ");
    if (!sheet) {
      sheet = ss.insertSheet("LINEログ");
      sheet.getRange(1,1,1,4).setValues([["日時","種類","内容","LINE UserID"]]);
      styleHeader(sheet.getRange(1,1,1,4));
      sheet.setFrozenRows(1);
    }
    sheet.appendRow([Utilities.formatDate(new Date(),"Asia/Tokyo","yyyy/MM/dd HH:mm:ss"), kind, detail, userId || ""]);
  } catch(e) {
    Logger.log("lineLog error: " + e.message);
  }
}

// ============================================================
// リッチメニュー作成（Apps Scriptエディタから1回実行）
//   2×2：予約確認／取り置き/キャンセル／公式サイト／個別URL
//   タップするとその文言がトークに送られ、handleMessage が返信する
//   画像は CONFIG.richMenuImageId / richMenuImageUrl（2500×1686 PNG、stage-booking-kizuna/richmenu.png）
//   再実行すると同名の古いメニューを削除して作り直す
// ============================================================
function setup_richMenu() {
  var token = getLineToken();
  var name = CONFIG.title + " メニュー";
  var auth = { "Authorization": "Bearer " + token };

  // 同名の古いメニューを削除
  var list = JSON.parse(UrlFetchApp.fetch("https://api.line.me/v2/bot/richmenu/list", { headers: auth }).getContentText());
  (list.richmenus || []).forEach(function(m) {
    if (m.name === name) {
      UrlFetchApp.fetch("https://api.line.me/v2/bot/richmenu/" + m.richMenuId, { method: "delete", headers: auth });
      Logger.log("古いメニューを削除: " + m.richMenuId);
    }
  });

  var W = 2500, H = 1686, hw = W / 2, hh = H / 2;
  var labels = [["予約確認", "取り置き/キャンセル"], ["公式サイト", "個別URL"]];
  var areas = [];
  for (var r = 0; r < 2; r++) {
    for (var c = 0; c < 2; c++) {
      areas.push({
        bounds: { x: c * hw, y: r * hh, width: hw, height: hh },
        action: { type: "message", label: labels[r][c], text: labels[r][c] }
      });
    }
  }
  var res = UrlFetchApp.fetch("https://api.line.me/v2/bot/richmenu", {
    method: "post", contentType: "application/json", headers: auth, muteHttpExceptions: true,
    payload: JSON.stringify({ size: { width: W, height: H }, selected: true, name: name, chatBarText: "メニュー", areas: areas })
  });
  if (res.getResponseCode() !== 200) throw new Error("リッチメニュー作成エラー: " + res.getContentText());
  var menuId = JSON.parse(res.getContentText()).richMenuId;

  var blob = CONFIG.richMenuImageId
    ? DriveApp.getFileById(CONFIG.richMenuImageId).getBlob()
    : UrlFetchApp.fetch(CONFIG.richMenuImageUrl).getBlob().setContentType("image/png");
  res = UrlFetchApp.fetch("https://api-data.line.me/v2/bot/richmenu/" + menuId + "/content", {
    method: "post", contentType: blob.getContentType(), headers: auth, payload: blob.getBytes(), muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) throw new Error("画像アップロードエラー: " + res.getContentText());

  res = UrlFetchApp.fetch("https://api.line.me/v2/bot/user/all/richmenu/" + menuId, {
    method: "post", headers: auth, muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) throw new Error("デフォルト設定エラー: " + res.getContentText());
  Logger.log("✅ リッチメニューを作成し、全員のデフォルトに設定しました（" + menuId + "）");
}

// LINE接続テスト：トークンが有効か確認する（Apps Scriptエディタから実行）
function test_line() {
  var props = PropertiesService.getScriptProperties();
  Logger.log("登録済みのスクリプト プロパティ: " + props.getKeys().filter(function(k){ return k.indexOf("processed_") !== 0; }).join(", "));
  var token = getLineToken();
  var res = UrlFetchApp.fetch("https://api.line.me/v2/bot/info", {
    headers: { "Authorization": "Bearer " + token },
    muteHttpExceptions: true
  });
  var msg;
  if (res.getResponseCode() === 200) {
    var info = JSON.parse(res.getContentText());
    msg = "✅ LINE接続OK：公式アカウント「" + info.displayName + "」（" + info.basicId + "）";
  } else {
    msg = "❌ LINE接続エラー：" + res.getResponseCode() + " / " + res.getContentText();
  }
  // 今月のメッセージ送信数と上限（応答メッセージは数えられない。プッシュ通知が対象）
  try {
    var q = JSON.parse(UrlFetchApp.fetch("https://api.line.me/v2/bot/message/quota", { headers: { "Authorization": "Bearer " + token } }).getContentText());
    var c = JSON.parse(UrlFetchApp.fetch("https://api.line.me/v2/bot/message/quota/consumption", { headers: { "Authorization": "Bearer " + token } }).getContentText());
    msg += "／今月の送信数 " + c.totalUsage + " 通" + (q.type === "limited" ? "（上限 " + q.value + " 通）" : "（上限なし）");
  } catch (err) {
    msg += "／送信数の取得に失敗: " + err.message;
  }
  Logger.log(msg);
  Logger.log("ウェブアプリURL（LINEのWebhook URLと一致しているか確認）: " + getWebAppUrl());
  return msg;
}

// ============================================================
// LINE Webhook（doPost）
// ============================================================
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return ContentService.createTextOutput(JSON.stringify({status:"ok"}))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var json = JSON.parse(e.postData.contents);
    var events = json.events || [];

    if (events.length === 0) {
      return ContentService.createTextOutput(JSON.stringify({status:"ok"}))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var props = PropertiesService.getScriptProperties();

    for (var i=0; i<events.length; i++) {
      var event = events[i];

      // 重複処理防止：イベントIDをチェック
      var eventId = event.webhookEventId || (event.source.userId + "_" + event.timestamp);
      var processedKey = "processed_" + eventId;
      if (props.getProperty(processedKey)) {
        Logger.log("重複イベントをスキップ: " + eventId);
        continue;
      }
      props.setProperty(processedKey, "1");

      // 古いキーを削除（5分以上前のもの）
      var now = new Date().getTime();
      var allKeys = props.getKeys();
      for (var k=0; k<allKeys.length; k++) {
        if (allKeys[k].indexOf("processed_") === 0) {
          var ts = parseInt(allKeys[k].replace("processed_","").split("_").pop());
          if (!isNaN(ts) && (now - ts) > 300000) {
            props.deleteProperty(allKeys[k]);
          }
        }
      }

      lineLog("受信", event.type +
        (event.message && event.message.text ? "：" + event.message.text : "") +
        (event.postback ? "：" + event.postback.data : ""), event.source.userId);
      // このイベントへの返信は応答メッセージ（無料・送信数にカウントされない）でまとめて返す
      LINE_OUTBOX = { userId: event.source.userId, replyToken: event.replyToken, messages: [] };
      try {
        if (event.type === "follow") {
          handleFollow(event.source.userId);
        } else if (event.type === "message" && event.message.type === "text") {
          handleMessage(event.source.userId, event.message.text);
        } else if (event.type === "postback") {
          // ポストバック方式のボタン（管理画面や別ツールで作ったリッチメニュー等）も文字のボタンと同じに扱う
          var cmd = postbackToText(event.postback);
          if (cmd) handleMessage(event.source.userId, cmd);
        }
      } finally {
        flushLineOutbox();
      }
    }
  } catch(err) {
    Logger.log("doPost error: " + err.message);
    lineLog("エラー", err.message);
  }

  return ContentService.createTextOutput(JSON.stringify({status:"ok"}))
    .setMimeType(ContentService.MimeType.JSON);
}

// ============================================================
// リッチメニュー用の返信文
// ============================================================

// 予約確認：残席状況＋予約リストURL
function reservationStatusText(castName, webUrl) {
  try { updateRemainingSeats(); } catch(e) {}
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var data = ss.getSheetByName("公演マスタ").getDataRange().getValues();
  var lines = [];
  var inShows = false;
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][0]).indexOf("公演ID") !== -1) { inShows = true; continue; }
    if (!inShows || !data[i][1]) continue;
    var remain = Number(data[i][4]);
    var mark = remain <= 0 ? "×満席" : remain <= 10 ? "△残" + remain : "○残" + remain;
    lines.push(String(data[i][1]) + "　" + mark);
  }
  var all = getViewScope(castName) === SCOPE_ALL;
  return "📋 残席状況（" + Utilities.formatDate(new Date(), "Asia/Tokyo", "M/d HH:mm") + "時点）\n\n" +
    lines.join("\n") + "\n\n" +
    (all ? "📝 全員の予約リスト（" + castName + "さん用）👇\n" : "📝 " + castName + "さんの予約リスト👇\n") + webUrl +
    "\n※このリンクはあなた専用です。他の人に送らないでください。";
}

function toriokiGuideText() {
  var seats = CONFIG.seatTypes.map(function(s){ return s.name; }).join("／");
  return "🎫 取り置きのしかた\n" +
    "次のメッセージ（【取り置き】から始まる文）を長押しでコピーし、内容を書き換えて送ってください。登録されると予約番号（T-001など）が届きます。\n\n" +
    "・公演日時：\n" + CONFIG.shows.map(function(s){ return "　" + s.dt; }).join("\n") + "\n" +
    "・席種：" + seats + "\n" +
    "・枚数：数字のみ\n" +
    "・お支払い：当日受付で現金のみ（お客様にお伝えください）\n\n" +
    "🗑 キャンセルのしかた\n" +
    "「キャンセル 予約番号」を送ってください（最後のメッセージをコピーして番号を書き換え）。\n" +
    "キャンセル申請として受け付け、運営が確認後に確定します。ご自身の取り扱い予約のみ申請できます。";
}

function toriokiTemplate() {
  return "【取り置き】\n" +
    "お客様名：\n" +
    "ふりがな：\n" +
    "公演日時：" + CONFIG.shows[0].dt + "\n" +
    "席種：" + defaultSeatType() + "\n" +
    "枚数：1\n" +
    "備考：";
}

// 予約フォームの公開URL
function getFormPublishedUrl() {
  if (CONFIG.links.form) return CONFIG.links.form;
  if (CONFIG.ticketUrl) return CONFIG.ticketUrl.replace(/c\/$/, "form");  // 例 https://yoigarou.kizuna.tenrou.info/form
  var formId = PropertiesService.getScriptProperties().getProperty("FORM_ID");
  return formId ? FormApp.openById(formId).getPublishedUrl() : "";
}

function officialLinksText() {
  var l = CONFIG.links;
  var form = "";
  try { form = getFormPublishedUrl(); } catch(e) {}
  return "🌐 " + CONFIG.title + " 公式リンク\n\n" +
    "■ 予約サイト\n" + (l.site || "準備中") + "\n\n" +
    "■ 予約フォーム\n" + (form || "準備中") + "\n\n" +
    "■ 配信購入ページ\n" + (l.streaming || "準備中");
}

// 個別URL：取り扱いキャストが入力済みの予約フォーム（お客様に送る用）
function getCastFormUrl(castLabel) {
  return ticketUrlFor(String(castLabel).replace(/\s*【[^】]*】/, "").trim());
}

function personalUrlText(castName, castLabel) {
  if (isStaffName(castName)) {
    var formUrl = "";
    try { formUrl = getFormPublishedUrl(); } catch(e) {}
    return "🔗 予約フォームのURL\n" +
      "スタッフは予約フォームの取り扱い先に表示されないため、通常の予約フォームをご案内ください（お客様がキャストを選んで予約します）。\n" +
      "スタッフ扱いの予約は「取り置き」から登録してください。\n\n" + (formUrl || "準備中");
  }
  var url = "";
  try { url = getCastFormUrl(castLabel); } catch(e) { Logger.log("個別URLエラー: " + e.message); }
  return "🔗 " + castName + "さん専用の予約URL\n" +
    "お客様にこのURLを送ると、取り扱いキャストが「" + castName + "」になった状態で予約フォームが開きます。\n\n" +
    (url || "（フォームが見つかりません。運営にお問い合わせください）");
}

function handleFollow(userId) {
  sendLineMessage(userId,
    CONFIG.organizer + "「" + CONFIG.title + "」予約管理LINEへようこそ！\n\n" +
    "【キャスト・スタッフの方へ】\n" +
    "下のボタンからご自身のお名前をタップすると登録が完了します。登録後はメニューから\n" +
    "・予約確認（残席・予約リスト）\n" +
    "・取り置き／キャンセル\n" +
    "・公式サイト\n" +
    "・個別URL（お客様用の予約リンク）\n" +
    "が使えます。\n\n" +
    "※間違えて登録した場合は「登録解除」と送ってください。"
  );
  sendLineMessage(userId, memberButtonsMessage());
}

// 未登録のキャスト・スタッフの名前ボタン（タップでその名前がトークに送られ、登録される）
//   キャスト設定シートの LINE UserID が空の人だけを並べる
function memberButtonsMessage() {
  var data = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("キャスト設定").getDataRange().getValues();
  var casts = [], staff = [];
  for (var i = 1; i < data.length; i++) {
    var name = String(data[i][0] || "").trim();
    if (!name || String(data[i][3] || "").trim()) continue;
    (isStaffName(name) ? staff : casts).push(name);
  }
  if (casts.length + staff.length === 0) {
    return "登録できる名前がありません。運営事務局にお問い合わせください。";
  }
  var MAX = 8;  // 1枚のカードに並べるボタンの上限（枚数が均等になるよう割り振る）
  var bubbles = [];
  function addCards(names, title) {
    if (!names.length) return;
    var PER = Math.ceil(names.length / Math.ceil(names.length / MAX));
    for (var k = 0; k < names.length; k += PER) {
      var chunk = names.slice(k, k + PER);
      var contents = [{ type: "text", text: title + (names.length > PER ? "（" + (k / PER + 1) + "/" + Math.ceil(names.length / PER) + "）" : ""),
                        weight: "bold", size: "sm", color: "#8a7a5c" }];
      chunk.forEach(function(n){
        contents.push({ type: "button", style: "secondary", height: "sm",
                        action: { type: "message", label: n, text: n } });
      });
      bubbles.push({ type: "bubble", size: "kilo",
                     body: { type: "box", layout: "vertical", spacing: "sm", contents: contents } });
    }
  }
  addCards(casts, "キャスト");
  addCards(staff, "スタッフ");
  return {
    type: "flex",
    altText: "お名前をタップして登録してください",
    contents: bubbles.length === 1 ? bubbles[0] : { type: "carousel", contents: bubbles.slice(0, 12) }
  };
}

function handleMessage(userId, text) {
  Logger.log("handleMessage: userId=" + userId + " text=" + text);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var castSheet = ss.getSheetByName("キャスト設定");
  var lineSheet  = ss.getSheetByName("LINEユーザー");
  var castData = castSheet.getDataRange().getValues();
  var isRegistered = false;
  for (var i=1; i<castData.length; i++) {
    if (castData[i][3] === userId) { isRegistered = true; break; }
  }
  if (!isRegistered) {
    var matched = false;
    for (var i=1; i<castData.length; i++) {
      if (String(castData[i][0]).trim() === text.trim()) {
        if (String(castData[i][3] || "").trim()) {
          // 別のLINEアカウントで登録済みの名前は上書きしない
          sendLineMessage(userId, "「" + castData[i][0] + "」はすでに別のLINEアカウントで登録されています。\nお心当たりがない場合は運営事務局にお問い合わせください。");
          matched = true; break;
        }
        castSheet.getRange(i+1,4).setValue(userId);
        castSheet.getRange(i+1,5).setValue("LINE");
        var nr = lineSheet.getLastRow()+1;
        lineSheet.getRange(nr,1,1,4).setValues([[
          userId, castData[i][0], castData[i][1],
          Utilities.formatDate(new Date(),"Asia/Tokyo","yyyy/MM/dd HH:mm")
        ]]);
        sendLineMessage(userId, "✅ " + castData[i][0] + "さんとして登録しました！\n\n下のメニューから「予約確認」「取り置き/キャンセル」「公式サイト」「個別URL」が使えます。\nまずは「個別URL」で、お客様にお送りする予約リンクを受け取ってください。\n\n※名前を間違えた場合は「登録解除」と送ってください。");
        matched = true; break;
      }
    }
    if (!matched) {
      if (text.trim() === "公式サイト") {
        sendLineMessage(userId, officialLinksText());
      } else {
        sendLineMessage(userId, "キャスト登録がまだ完了していません。\n下のボタンからご自身のお名前をタップしてください。");
        sendLineMessage(userId, memberButtonsMessage());
      }
    }
  } else {
    var castName  = getCastNameByUserId(userId, castData);
    var castLabel = getCastLabelByUserId(userId, castData); // 「名前 【団体名】」形式
    var webUrl    = listUrlFor(castName);

    var cmd = text.trim();
    if (cmd === "登録解除") {
      for (var ri = 1; ri < castData.length; ri++) {
        if (castData[ri][3] === userId) castSheet.getRange(ri+1, 4).setValue("");
      }
      sendLineMessage(userId, "登録を解除しました（" + castName + "）。\n下のボタンから正しいお名前をタップしてください。");
      sendLineMessage(userId, memberButtonsMessage());
    } else if (cmd === "予約確認") {
      sendLineMessage(userId, reservationStatusText(castName, webUrl));
    } else if (cmd === "取り置き/キャンセル" || cmd === "取り置き・キャンセル") {
      sendLineMessage(userId, toriokiGuideText());
      sendLineMessage(userId, toriokiTemplate());
      sendLineMessage(userId, "キャンセル " + "R-001");
    } else if (cmd === "公式サイト") {
      sendLineMessage(userId, officialLinksText());
    } else if (cmd === "個別URL") {
      sendLineMessage(userId, personalUrlText(castName, castLabel));
    } else if (text.indexOf("【取り置き】") !== -1) {
      // 取り置きフォーマットをパースして予約登録
      var result = parseTorioki(text, castLabel, userId);
      if (result.success) {
        sendLineMessage(userId,
          "\u2705 取り置き予約を登録しました！\n\n" +
          "予約番号：" + result.reservationNo + "\n" +
          "お客様名：" + result.guestName + "\n" +
          "公演日時：" + result.showDt + "\n" +
          "席種：" + result.seatType + "\n" +
          "枚数：" + result.seats + "\n\n" +
          "\ud83d\udccb 予約リストで確認\ud83d\udc47\n" + webUrl
        );
      } else if (result.full) {
        sendLineMessage(userId,
          "\u274c 満席のため、取り置き予約を登録できませんでした\n\n" +
          "お客様名：" + (result.guestName || "") + "\n" +
          "公演日時：" + result.showDt + "\n" +
          "席種：" + result.seatType + "　枚数：" + result.seats + "\n\n" +
          "\ud83d\udcca " + result.showDt + " の残席\n" + result.availability + "\n\n" +
          "空いている席種・公演でよければ、席種や公演日時を変えてもう一度送ってください。"
        );
      } else {
        sendLineMessage(userId,
          "\u274c 取り置き予約の登録に失敗しました\n\n" +
          "エラー：" + result.error + "\n\n" +
          "以下の形式で再送してください\ud83d\udc47\n\n" +
          "【取り置き】\n" +
          "お客様名：山田太郎\n" +
          "ふりがな：やまだたろう\n" +
          "公演日時：" + CONFIG.shows[0].dt + "\n" +
          "席種：" + defaultSeatType() + "\n" +
          "枚数：2\n" +
          "備考：（任意）"
        );
      }
    } else if (text.indexOf("予約") !== -1 || text.indexOf("確認") !== -1 || text.indexOf("リスト") !== -1) {
      sendLineMessage(userId, reservationStatusText(castName, webUrl));
    } else if (text.indexOf("取り置き") !== -1 || text.indexOf("とりおき") !== -1) {
      sendLineMessage(userId,
        "\ud83c\udfab 取り置き予約を追加するには以下の形式で送ってください\ud83d\udc47\n\n" +
        "【取り置き】\n" +
        "お客様名：山田太郎\n" +
        "ふりがな：やまだたろう\n" +
        "公演日時：" + CONFIG.shows[0].dt + "\n" +
        "席種：" + defaultSeatType() + "\n" +
        "枚数：2\n" +
        "備考：（任意）"
      );
    } else if (text.indexOf("キャンセル") !== -1 || text.indexOf("cancel") !== -1) {
      // キャンセル申請
      var cancelResult = processCancelRequest(userId, text, castLabel);
      sendLineMessage(userId, cancelResult.message);
    } else {
      // その他のメッセージ → 操作メニュー
      sendLineMessage(userId,
        "\ud83d\udc3a " + castName + "さん、こんにちは！\n\n" +
        "以下のキーワードで操作できます\ud83d\udc47\n\n" +
        "\ud83d\udccb「予約確認」→ 予約リストを表示\n" +
        "\ud83c\udfab「取り置き」→ 取り置き予約の追加\n" +
        "\ud83d\uddd1「キャンセル R0001」→ キャンセル申請"
      );
    }
  }
}


// ============================================================
// 取り置きメッセージをパースして予約登録
// ============================================================
function parseTorioki(text, castLabel, userId) {
  try {
    var lines = text.split("\n");
    var data = {};

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      // コロン（全角・半角）で分割
      var colonIdx = line.search(/[：:]/);
      if (colonIdx === -1) continue;
      var key   = line.substring(0, colonIdx).trim();
      var value = line.substring(colonIdx + 1).trim();

      if (key.indexOf("お客様名") !== -1 || key.indexOf("名前") !== -1)     data.guestName = value;
      if (key.indexOf("ふりがな") !== -1 || key.indexOf("フリガナ") !== -1) data.guestKana = value;
      if (key.indexOf("公演日時") !== -1 || key.indexOf("公演") !== -1)      data.showDt    = value;
      if (key.indexOf("席種") !== -1)                                        data.seatType  = value;
      if (key.indexOf("枚数") !== -1)                                        data.seats     = parseInt(value) || 1;
      if (key.indexOf("備考") !== -1)                                        data.note      = value;
    }

    // 必須項目チェック
    if (!data.guestName) return { success: false, error: "お客様名が見つかりません" };
    if (!data.showDt)    return { success: false, error: "公演日時が見つかりません" };

    // 公演日時の存在確認
    var validShows = CONFIG.shows.map(function(s){ return s.dt; });
    var matchedShow = "";
    for (var i = 0; i < validShows.length; i++) {
      if (validShows[i].indexOf(data.showDt) !== -1 || data.showDt.indexOf(validShows[i]) !== -1) {
        matchedShow = validShows[i];
        break;
      }
    }
    // 完全一致も試みる
    if (!matchedShow) {
      for (var i = 0; i < validShows.length; i++) {
        if (validShows[i] === data.showDt) { matchedShow = validShows[i]; break; }
      }
    }
    // 書き方の揺れ（曜日違い・全角かっこ・「13時」「13;00」など）は、月・日・時・分が同じ公演に合わせる
    if (!matchedShow) {
      var sk = function(t){ var m = String(t).normalize("NFKC").replace(/\s/g, "").match(/^(\d{1,2})\/(\d{1,2}).*?(\d{1,2})[:;時](\d{2})?/); return m ? [+m[1], +m[2], +m[3], +(m[4] || 0)].join("-") : ""; };
      var want = sk(data.showDt);
      for (var i = 0; want && i < validShows.length; i++) if (sk(validShows[i]) === want) { matchedShow = validShows[i]; break; }
    }
    // 公演日時が分からないと残席を確かめられないので登録しない（以前は一致しなくてもそのまま登録していた）
    if (!matchedShow) return { success: false, error: "公演日時「" + data.showDt + "」が見つかりません。" + validShows.join("／") + " のどれかで送ってください" };

    // 取り置きも残席を確かめてから登録する（予約フォームと同じ席種ごとの上限）。同時に登録されないようロックする
    var seatType = data.seatType || defaultSeatType(), seats = data.seats || 1;
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    var reservationNo;
    try {
      if (seatType !== "全通券") {
        var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("予約一覧");
        var left = remainingSeatsFor(sheet, matchedShow, -1, seatType);
        if (left < seats) {
          return { success: false, full: true, guestName: data.guestName, showDt: matchedShow, seatType: seatType, seats: seats,
                   error: matchedShow + " の" + seatType + "は残り" + Math.max(left, 0) + "席のため、" + seats + "枚の取り置きは登録できませんでした",
                   availability: seatAvailabilityLine(sheet, matchedShow) };
        }
      }
      reservationNo = addTorioki(castLabel, data.guestName, data.guestKana || "", matchedShow, seats, seatType, data.note || "");
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }
    try { updateRemainingSeats(); updateFormAvailability(); } catch (err) { Logger.log("残席更新エラー: " + err.message); }

    return {
      success:       true,
      reservationNo: reservationNo,
      guestName:     data.guestName,
      showDt:        matchedShow,
      seatType:      data.seatType || defaultSeatType(),
      seats:         data.seats    || 1
    };

  } catch(e) {
    return { success: false, error: e.message };
  }
}

// その公演の席種ごとの残席（取り置きが満席で登録できなかったときにキャストへ伝える）
function seatAvailabilityLine(sheet, showDt) {
  return CONFIG.seatTypes.filter(function(t){ return t.enabled !== false; }).map(function(t){
    var n = remainingSeatsFor(sheet, showDt, -1, t.name);
    return t.name + "：" + (n > 0 ? "残り" + n + "席" : "満席");
  }).join("／");
}

function getCastNameByUserId(userId, castData) {
  for (var i=1; i<castData.length; i++) if (castData[i][3] === userId) return castData[i][0];
  return "";
}

// 「キャスト名 【団体名】」形式で返す
function getCastLabelByUserId(userId, castData) {
  for (var i=1; i<castData.length; i++) {
    if (castData[i][3] === userId) {
      var name  = castData[i][0];
      var group = castData[i][1];
      return group ? name + " 【" + group + "】" : name;
    }
  }
  return "";
}

function getWebAppUrl() { return CONFIG.webAppUrl || ScriptApp.getService().getUrl(); }

// ============================================================
// WebアプリURL出力（doGet）
// ============================================================
function doGet(e) {
  var page = e && e.parameter && e.parameter.page ? e.parameter.page : "";

  // 自動デプロイ（GitHub Actions）の後に呼ばれる：未実行の更新処理を実行する
  if (e && e.parameter && e.parameter.api === "migrate") {
    return ContentService.createTextOutput(JSON.stringify(runMigrations()))
      .setMimeType(ContentService.MimeType.JSON);
  }

  // 自動反映の確認用：今動いているコードの版と反映日時
  if (e && e.parameter && e.parameter.api === "formcheck") {
    var r;
    try {
      var f = fillMissingTimestamps();
      r = reconcileFormResponses(); r.tsFilled = f.filled; r.tsBlank = f.blank;
      try {
        var fm = FormApp.openById(PropertiesService.getScriptProperties().getProperty("FORM_ID"));
        r.formLinkedHere = fm.getDestinationId() === SpreadsheetApp.getActiveSpreadsheet().getId();
      } catch (err2) { r.formLinkedHere = "unknown"; }
    } catch (err) { r = { error: String(err && err.message || err) }; }
    return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
  }
  if (e && e.parameter && e.parameter.api === "version") {
    var info = JSON.parse(PropertiesService.getScriptProperties().getProperty("SELF_DEPLOY_INFO") || "{}");
    info.code = CODE_REVISION;
    try { info.triggers = ScriptApp.getProjectTriggers().map(function(t){ return t.getHandlerFunction(); }); } catch (err) { info.triggers = "error"; }
    return ContentService.createTextOutput(JSON.stringify(info)).setMimeType(ContentService.MimeType.JSON);
  }

  // 予約サイト用：公演×席種の残席（JSON）。個人情報は含めない
  if (e && e.parameter && e.parameter.api === "availability") {
    return ContentService.createTextOutput(JSON.stringify(availabilityJson()))
      .setMimeType(ContentService.MimeType.JSON);
  }

  // レジ画面
  if (page === "register") {
    return HtmlService.createHtmlOutputFromFile("register")
      .setTitle(CONFIG.title + " レジ")
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  // 物販の在庫・売上
  if (page === "stock") {
    return HtmlService.createHtmlOutputFromFile("stock")
      .setTitle(CONFIG.title + " 物販の在庫・売上")
      .addMetaTag("viewport", "width=device-width, initial-scale=1")
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  // 受付アプリ
  if (page === "checkin") {
    return HtmlService.createHtmlOutputFromFile("checkin")
      .setTitle(CONFIG.title + " 受付")
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  // 予約リスト（デフォルト）：名前と鍵が正しいURLのみ表示
  var viewer = e && e.parameter && e.parameter.cast ? String(e.parameter.cast).trim() : "";
  var key    = e && e.parameter && e.parameter.key  ? String(e.parameter.key) : "";
  var scope  = viewer ? getViewScope(viewer) : null;
  if (!viewer || !scope || key !== listKey(viewer)) {
    return HtmlService.createHtmlOutput(
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<div style="font-family:sans-serif;max-width:420px;margin:15vh auto;padding:0 16px;text-align:center;line-height:1.8">' +
      '<h2 style="font-size:18px">このURLでは予約リストを表示できません</h2>' +
      '<p style="color:#666;font-size:14px">公式LINEのメニュー「予約確認」から届くリンクを開いてください。</p></div>'
    ).setTitle(CONFIG.title + " 予約リスト");
  }
  var castName = scope === SCOPE_ALL ? "" : viewer;  // 全員の予約 → 絞り込みなし（キャスト別フィルタ付き）
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var reservations = getReservationsForCast(ss, castName);
  var template = HtmlService.createTemplateFromFile("index");
  template.castName = castName;
  template.reservations = reservations;
  template.config = { title: CONFIG.title, venue: CONFIG.venue, shows: CONFIG.shows };
  template.now = Utilities.formatDate(new Date(), "Asia/Tokyo", "M月d日 HH:mm");
  template.remainLabels = getRemainingLabels(ss);
  return template.evaluate()
    .setTitle(CONFIG.title + " 予約リスト")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function getReservationsForCast(ss, castName) {
  var sheet = ss.getSheetByName("予約一覧");
  var data  = sheet.getDataRange().getValues();
  var hdrs  = data[0];

  // ヘッダーで列番号を特定
  var col = {};
  for (var i = 0; i < hdrs.length; i++) {
    var h = String(hdrs[i]);
    if (h.indexOf("キャスト") !== -1)    col.cast    = i;
    if (h === "お名前")                  col.name    = i;
    if (h === "ふりがな")                col.kana    = i;
    if (h.indexOf("公演") !== -1)        col.show    = i;
    if (h === "席種")                    col.seat    = i;
    if (h === "枚数")                    col.count   = i;
    if (h === "備考")                    col.note    = i;
    if (h === "予約番号")                col.resNo   = i;
    if (h === "ステータス")              col.status  = i;
    if (h.indexOf("取り置きフラグ") !== -1) col.torioki = i;
  }

  var result = {};
  for (var i=0; i<CONFIG.shows.length; i++) result[CONFIG.shows[i].dt] = [];

  for (var i=1; i<data.length; i++) {
    var row = data[i];
    var castLabel = String(row[col.cast]||"");
    if (castName && castLabel.replace(/\s*【[^】]*】/, "").trim() !== castName) continue;
    if (String(row[col.status]) === "キャンセル") continue;

    var showDt = String(row[col.show]||"").trim();

    // CONFIG.showsの公演日時と照合（スペース等の揺れを吸収）
    var matchedDt = "";
    for (var si = 0; si < CONFIG.shows.length; si++) {
      var configDt = CONFIG.shows[si].dt;
      // 完全一致 or スペース除去後一致
      if (showDt === configDt ||
          showDt.replace(/\s/g,"") === configDt.replace(/\s/g,"")) {
        matchedDt = configDt;
        break;
      }
    }
    if (!matchedDt) matchedDt = showDt; // 一致しなくてもそのまま使う

    if (result[matchedDt] !== undefined) {
      result[matchedDt].push({
        name:      row[col.name]   || "",
        kana:      row[col.kana]   || "",
        seats:     row[col.count]  || 0,
        status:    row[col.status] || "仮予約済み",
        note:      row[col.note]   || "",
        seatType:  row[col.seat]   || "",
        resNo:     row[col.resNo]  || "",
        castLabel: row[col.cast]   || ""
      });
    }
  }
  return result;
}

function getRemainingLabels(ss) {
  var sheet = ss.getSheetByName("公演マスタ");
  var data = sheet.getDataRange().getValues();
  var labels = {};
  for (var i=1; i<data.length; i++) if (data[i][1]) labels[data[i][1]] = String(data[i][5]||"");
  return labels;
}

// ============================================================
// ============================================================
// 受付表更新（毎日0時 + 手動実行）
// ============================================================
function updateAttendanceSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // 全公演の受付表シートを更新
  for (var si=0; si<CONFIG.shows.length; si++) {
    updateSingleAttendanceSheet(ss, CONFIG.shows[si].dt);
  }

  // キャスト別予約サマリーをキャスト設定に反映
  updateCastSummary(ss);

  Logger.log("受付表・キャスト別サマリーを更新しました");
}

// キャスト別の予約数・合計席数をキャスト設定シートに反映
function updateCastSummary(ss) {
  var castSheet    = ss.getSheetByName("キャスト設定");
  var castData     = castSheet.getDataRange().getValues();
  var reservations = ss.getSheetByName("予約一覧").getDataRange().getValues();

  for (var i = 1; i < castData.length; i++) {
    var castName  = castData[i][0];
    var groupName = castData[i][1];
    if (!castName || !groupName) continue;

    var castLabel  = castName + " 【" + groupName + "】";
    var totalCount = 0;
    var totalSeats = 0;

    // ヘッダーで列を特定
    var hdrs = reservations[0];
    var castCol = 1, statusCol2 = 10, countCol = 7; // K列=ステータス(10), H列=枚数(7)
    for (var ci = 0; ci < hdrs.length; ci++) {
      var h = String(hdrs[ci]);
      if (h.indexOf("キャスト") !== -1) castCol   = ci;
      if (h === "ステータス")           statusCol2 = ci;
      if (h === "枚数")                 countCol   = ci;
    }
    for (var j = 1; j < reservations.length; j++) {
      var r = reservations[j];
      if (String(r[castCol]) !== castLabel) continue;
      if (!countsAsSeat(r[statusCol2])) continue;
      totalCount++;
      totalSeats += Number(r[countCol]) || 0;
    }

    castSheet.getRange(i+1, 6).setValue(totalCount);
    castSheet.getRange(i+1, 7).setValue(totalSeats);
  }
}


// ============================================================
// 取り置き予約追加
// ============================================================
function addTorioki(castLabel, guestName, guestKana, showDt, seats, seatType, note) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("予約一覧");

  // タイムスタンプ列（A列）を基準に実際のデータ最終行を取得
  // チェックボックスのみの空行を除外する
  var allData = sheet.getDataRange().getValues();
  var lastDataRow = 1; // ヘッダー行
  // ヘッダーでタイムスタンプ列・予約番号列を特定
  var hdrsCheck = allData[0];
  var tsIdxC = 0, resNoIdxC = 9;
  for (var hi = 0; hi < hdrsCheck.length; hi++) {
    if (String(hdrsCheck[hi]) === "タイムスタンプ") tsIdxC = hi;
    if (String(hdrsCheck[hi]) === "予約番号")      resNoIdxC = hi;
  }
  for (var ri = 1; ri < allData.length; ri++) {
    if (allData[ri][tsIdxC] || allData[ri][resNoIdxC]) {
      lastDataRow = ri + 1;
    }
  }
  var lastRow = lastDataRow + 1; // 新規行
  var reservationNo = generateReservationNo("T");
  // ヘッダーで列番号を特定して正しく書き込む
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var colMap = {};
  for (var ci = 0; ci < headers.length; ci++) {
    var h = String(headers[ci]);
    if (h === "タイムスタンプ")      colMap.ts       = ci + 1;
    if (h.indexOf("キャスト") !== -1) colMap.cast     = ci + 1;
    if (h === "お名前")              colMap.name     = ci + 1;
    if (h === "ふりがな")            colMap.kana     = ci + 1;
    if (h === "メールアドレス")       colMap.mail     = ci + 1;
    if (h.indexOf("公演") !== -1)    colMap.show     = ci + 1;
    if (h === "席種")                colMap.seat     = ci + 1;
    if (h === "枚数")                colMap.count    = ci + 1;
    if (h === "備考")                colMap.note     = ci + 1;
    if (h === "予約番号")            colMap.resNo    = ci + 1;
    if (h === "ステータス")          colMap.status   = ci + 1;
    if (h.indexOf("取り置き") !== -1) colMap.torioki  = ci + 1;
    if (h === "決済方法")            colMap.payment  = ci + 1;
  }
  if (colMap.ts)      sheet.getRange(lastRow, colMap.ts).setValue(new Date());
  if (colMap.cast)    sheet.getRange(lastRow, colMap.cast).setValue(castLabel);
  if (colMap.name)    sheet.getRange(lastRow, colMap.name).setValue(guestName);
  if (colMap.kana)    sheet.getRange(lastRow, colMap.kana).setValue(guestKana);
  if (colMap.show)    sheet.getRange(lastRow, colMap.show).setValue(showDt);
  if (colMap.seat)    sheet.getRange(lastRow, colMap.seat).setValue(seatType || defaultSeatType());
  if (colMap.count)   sheet.getRange(lastRow, colMap.count).setValue(seats);
  if (colMap.note)    sheet.getRange(lastRow, colMap.note).setValue(note || "");
  if (colMap.resNo)   sheet.getRange(lastRow, colMap.resNo).setValue(reservationNo);
  if (colMap.status)  sheet.getRange(lastRow, colMap.status).setValue("本予約済み");
  if (colMap.torioki) sheet.getRange(lastRow, colMap.torioki).setValue("取り置き");

  // キャンセル列にチェックボックスを設定
  var cancelColIdx = -1;
  for (var ci = 0; ci < headers.length; ci++) {
    if (String(headers[ci]) === "キャンセル") { cancelColIdx = ci + 1; break; }
  }
  if (cancelColIdx > 0) sheet.getRange(lastRow, cancelColIdx).insertCheckboxes().setValue(false);

  // 全通券の場合は全公演に展開
  if (seatType === "全通券") {
    for (var i=0; i<CONFIG.shows.length; i++) {
      if (CONFIG.shows[i].dt === showDt) continue;
      var nr = sheet.getLastRow() + 1;
      var nrHdrs = sheet.getRange(1,1,1,sheet.getLastColumn()).getValues()[0];
      var nrCm = {};
      for (var ci=0; ci<nrHdrs.length; ci++) {
        var h = String(nrHdrs[ci]);
        if (h==="タイムスタンプ") nrCm.ts=ci+1;
        if (h.indexOf("キャスト")!==-1) nrCm.cast=ci+1;
        if (h==="お名前") nrCm.name=ci+1;
        if (h==="ふりがな") nrCm.kana=ci+1;
        if (h.indexOf("公演")!==-1) nrCm.show=ci+1;
        if (h==="席種") nrCm.seat=ci+1;
        if (h==="枚数") nrCm.count=ci+1;
        if (h==="備考") nrCm.note=ci+1;
        if (h==="予約番号") nrCm.resNo=ci+1;
        if (h==="ステータス") nrCm.status=ci+1;
        if (h.indexOf("取り置き")!==-1) nrCm.torioki=ci+1;
      }
      if (nrCm.ts)      sheet.getRange(nr, nrCm.ts).setValue(new Date());
      if (nrCm.cast)    sheet.getRange(nr, nrCm.cast).setValue(castLabel);
      if (nrCm.name)    sheet.getRange(nr, nrCm.name).setValue(guestName);
      if (nrCm.kana)    sheet.getRange(nr, nrCm.kana).setValue(guestKana);
      if (nrCm.show)    sheet.getRange(nr, nrCm.show).setValue(CONFIG.shows[i].dt);
      if (nrCm.seat)    sheet.getRange(nr, nrCm.seat).setValue(zentsuuLabel());
      if (nrCm.count)   sheet.getRange(nr, nrCm.count).setValue(seats);
      if (nrCm.note)    sheet.getRange(nr, nrCm.note).setValue(note||"");
      if (nrCm.resNo)   sheet.getRange(nr, nrCm.resNo).setValue(reservationNo+"-"+(i+1));
      if (nrCm.status)  sheet.getRange(nr, nrCm.status).setValue("受付済み");
      if (nrCm.torioki) sheet.getRange(nr, nrCm.torioki).setValue("全通券");
    }
    // 全通券は全公演の受付表を更新
    for (var i=0; i<CONFIG.shows.length; i++) {
      try { updateSingleAttendanceSheet(ss, CONFIG.shows[i].dt); } catch(err) {}
    }
  } else {
    // 該当公演の受付表を即時更新
    if (showDt) {
      try { updateSingleAttendanceSheet(ss, showDt); } catch(err) {}
    }
  }

  // 残席も更新
  try { updateRemainingSeats(); } catch(err) {}

  return reservationNo;
}


// ============================================================
// 売上ログのヘッダーを修正する（1回だけ実行）
// ============================================================
function fixSalesLogHeader() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("売上ログ");

  // ヘッダーを正しい8列に上書き
  var headers = ["タイムスタンプ","商品ID","商品名","単価","数量","小計","決済方法","会計ID"];
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  styleHeader(sheet.getRange(1, 1, 1, headers.length));

  // B列（公演日時）以降のデータがずれている場合は列を削除
  // まず現在のデータ構造を確認
  var data = sheet.getDataRange().getValues();
  Logger.log("現在のヘッダー: " + JSON.stringify(data[0]));
  Logger.log("行数: " + data.length);

  // B列が「公演日時」になっている場合はB列を削除してデータを詰める
  if (data[0][1] === "公演日時" || data.length > 1 && data[1][1] && !isNaN(data[1][1])) {
    Logger.log("B列（公演日時）を削除します");
    sheet.deleteColumn(2);
    Logger.log("削除完了");
  }

  Logger.log("✅ 売上ログヘッダー修正完了");
}

// ============================================================
// レジシステム用関数
// ============================================================

var RECEIPT_FOLDER_ID = CONFIG.receiptFolderId;

// レジ画面を表示
function doGetRegister(e) {
  return HtmlService.createHtmlOutputFromFile("register")
    .setTitle(CONFIG.title + " レジ")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// レジ画面用データ取得
function getRegisterData() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // 物販マスタから商品一覧取得（4行目がヘッダー、5行目以降がデータ）
  var goodsSheet = ss.getSheetByName("物販マスタ");
  var goodsData  = goodsSheet.getDataRange().getValues();
  var goods = [];
  Logger.log("物販マスタ行数: " + goodsData.length);
  for (var i = 4; i < goodsData.length; i++) {
    var row = goodsData[i];
    if (!row[0] || !row[1] || !row[2]) continue;
    var rawPrice = row[2];
    // 書式付きの場合は数値に変換
    var price = typeof rawPrice === "number" ? rawPrice : Number(String(rawPrice).replace(/[¥,]/g, ""));
    if (isNaN(price) || price <= 0) continue;
    // 事前予約商品（STORESで先行販売）はレジに出さない：物販マスタの備考 または CONFIG.goodsItems の note で判定
    if (isPreorderGoods(String(row[0]), row[7])) continue;
    goods.push({ id: String(row[0]), name: String(row[1]), price: price });
  }
  Logger.log("goods: " + JSON.stringify(goods));

  // 公演マスタから公演一覧取得
  var masterSheet = ss.getSheetByName("公演マスタ");
  var masterData  = masterSheet.getDataRange().getValues();
  var shows = [];
  var inShowSection = false;
  for (var i = 0; i < masterData.length; i++) {
    var cell = String(masterData[i][0] || "");
    if (cell.indexOf("公演一覧") !== -1) { inShowSection = true; continue; }
    if (inShowSection && masterData[i][1]) {
      shows.push(String(masterData[i][1]));
    }
  }

  return { goods: goods, shows: shows };
}

// ============================================================
// 事前物販（STORES の先行販売）
//   STORES の管理画面から書き出した注文CSV（order_YYYYMMDDHHMM.csv）をドライブに置くと、いちばん新しいものを読み、
//   キャスト×商品ごとの販売数・金額だけをシート「事前物販」に書く（氏名・住所などの個人情報はシートに書かない）。
//   1時間ごとに新しいCSVがないか確認し、物販の在庫・売上ページに表示する。
// ============================================================
var PREORDER_SHEET = "事前物販";

function findLatestStoresCsv() {
  var it = DriveApp.searchFiles("title contains 'order_' and trashed = false");
  var best = null, bestKey = "";
  while (it.hasNext()) {
    var f = it.next();
    var m = f.getName().match(/^order_(\d{12})\D*\.csv$/i);
    if (!m) continue;
    var key = m[1] + "|" + f.getLastUpdated().getTime();
    if (key > bestKey) { best = f; bestKey = key; }
  }
  return best;
}

// 先行販売は締め切り済み。最終の注文は社内用の注文管理シート（order_202610271033.csv から作ったもの）にある。
// そのシートの「商品」「出演者」だけを読み（1行＝1点）、個人情報は読まない・書かない。
// シートには金額の列が商品ごとにないので、商品の単価（税込・送料別）で金額を出す。
var PREORDER_PRICES = { "スペシャル応援セット": 5000, "アクリルスタンド": 2000, "お祝い札": 2000, "応援ブロマイド": 3000 };
// 注文データに入っていない販売分（ユーザーからの連絡で足す）
var PREORDER_ADJUST = [
  { cast: "崎本詩織", product: "アクリルスタンド", qty: 1, note: "崎本詩織 アクスタ +1（注文データ外の販売分）" }
];

function findPreorderOrderSheet() {
  var it = DriveApp.searchFiles("title contains '注文管理_家族の絆物販' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false");
  var best = null;
  while (it.hasNext()) { var f = it.next(); if (!best || f.getLastUpdated() > best.getLastUpdated()) best = f; }
  return best;
}

function importStoresPreorder(force) {
  var props = PropertiesService.getScriptProperties();
  var agg = {}, order = [], orders = {};
  var add = function(cast, product, q, amount, paid, no) {
    var k = cast + "\t" + product;
    if (!agg[k]) { agg[k] = { cast: cast, product: product, qty: 0, amount: 0, unpaid: 0 }; order.push(k); }
    if (paid) { agg[k].qty += q; agg[k].amount += amount; if (no) orders[no] = true; }
    else agg[k].unpaid += q;
  };
  var srcName, srcKey, os = findPreorderOrderSheet();
  if (os) {
    srcName = os.getName();
    srcKey = os.getId() + "|" + os.getLastUpdated().getTime() + "|" + JSON.stringify(PREORDER_ADJUST);
    if (force !== true && props.getProperty("PREORDER_SRC") === srcKey) return "注文データに変更はありません（" + srcName + "）";
    var v = SpreadsheetApp.openById(os.getId()).getSheets()[0].getDataRange().getValues();
    var hr = -1;
    for (var i = 0; i < v.length && hr < 0; i++) if (String(v[i][0]).trim() === "注文番号") hr = i;
    if (hr < 0) return "注文管理シートの見出し（注文番号）が見つかりません";
    var cNo = 0, cProd = v[hr].indexOf("商品"), cCast = v[hr].indexOf("出演者");
    if (cProd < 0 || cCast < 0) return "注文管理シートの見出し（商品・出演者）が見つかりません";
    var cur = "";
    for (var j = hr + 1; j < v.length; j++) {
      if (v[j][cNo]) cur = String(v[j][cNo]);
      var product = String(v[j][cProd] || "").trim();
      if (!product) continue;
      add(String(v[j][cCast] || "").trim() || "（指定なし）", product, 1, PREORDER_PRICES[product] || 0, true, cur);
    }
  } else {
    var f = findLatestStoresCsv();
    if (!f) return "注文管理シートも STORES の注文CSV（order_….csv）もドライブに見つかりません";
    srcName = f.getName();
    srcKey = f.getId() + "|" + f.getLastUpdated().getTime() + "|" + JSON.stringify(PREORDER_ADJUST);
    if (force !== true && props.getProperty("PREORDER_SRC") === srcKey) return "新しい注文CSVはありません（" + srcName + "）";
    var blob = f.getBlob(), text = blob.getDataAsString("UTF-8");
    if (text.indexOf("アイテム名") === -1) text = blob.getDataAsString("Shift_JIS");
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var rows = Utilities.parseCsv(text);
    if (!rows.length) return "注文CSVが空です";
    var h = rows[0], c = function(name){ return h.indexOf(name); };
    var cItem = c("アイテム名"), cVar = c("バリエーション名"), cQty = c("個数"), cSub = c("小計(税込)"), cPay = c("決済ステータス"), cNo2 = c("オーダー番号");
    if (cItem < 0 || cQty < 0) return "注文CSVの見出しが想定と違います（アイテム名・個数が見つかりません）";
    for (var i2 = 1; i2 < rows.length; i2++) {
      var r = rows[i2], item = String(r[cItem] || "");
      if (!item || item.indexOf("家族の絆") === -1) continue;
      var m = item.match(/【([^】]+)】/);
      add(String(cVar >= 0 ? r[cVar] : "").trim() || "（指定なし）", m ? m[1] : item, Number(r[cQty]) || 0,
          Number(String(cSub >= 0 ? r[cSub] : 0).replace(/[^\d.-]/g, "")) || 0,
          cPay < 0 || String(r[cPay]) === "決済済み", cNo2 >= 0 ? r[cNo2] : "");
    }
  }
  var notes = [];
  PREORDER_ADJUST.forEach(function(a){ add(a.cast, a.product, a.qty, a.qty * (PREORDER_PRICES[a.product] || 0), true, ""); notes.push(a.note); });
  var f = { getName: function(){ return srcName + (notes.length ? "＋調整：" + notes.join("、") : ""); } };
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(PREORDER_SHEET) || ss.insertSheet(PREORDER_SHEET);
  sh.clear();
  var now = Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy/MM/dd HH:mm");
  sh.getRange("A1").setValue("🛒 事前物販（STORES 先行販売）").setFontSize(14).setFontWeight("bold");
  sh.getRange("A2").setValue("データ元：" + f.getName() + "／取り込み：" + now + "／決済済みの注文だけを販売数に数えています（未決済は別の列）。個人情報は載せていません").setFontColor("#6B6B67");
  var hdr = ["キャスト", "商品", "販売数", "金額（税込）", "未決済の数"];
  sh.getRange(4, 1, 1, hdr.length).setValues([hdr]);
  styleHeader(sh.getRange(4, 1, 1, hdr.length));
  sh.setFrozenRows(4);
  order.sort();
  var out = order.map(function(k){ var a = agg[k]; return [a.cast, a.product, a.qty, a.amount, a.unpaid]; });
  if (out.length) {
    sh.getRange(5, 1, out.length, hdr.length).setValues(out);
    var t = 5 + out.length;
    sh.getRange(t, 1, 1, 2).setValues([["合計", Object.keys(orders).length + " 件の注文"]]);
    sh.getRange(t, 3, 1, 3).setFormulas([["=SUM(C5:C" + (t - 1) + ")", "=SUM(D5:D" + (t - 1) + ")", "=SUM(E5:E" + (t - 1) + ")"]]);
    sh.getRange(t, 1, 1, hdr.length).setFontWeight("bold").setBackground("#E8E6F0");
    sh.getRange(5, 4, out.length + 1, 1).setNumberFormat("¥#,##0");
  }
  [130, 180, 80, 110, 90].forEach(function(w, i){ sh.setColumnWidth(i + 1, w); });
  props.setProperty("PREORDER_SRC", srcKey);
  props.setProperty("PREORDER_INFO", JSON.stringify({ file: f.getName(), at: now }));
  return "事前物販を取り込みました（" + f.getName() + "、" + out.length + " 行）";
}

// 1時間ごとに新しい注文CSVがないか確認するトリガーを入れる（重複しないように一度消してから）
function setupPreorderTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t){ if (t.getHandlerFunction() === "importStoresPreorder") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("importStoresPreorder").timeBased().everyHours(1).create();
}

// 在庫・売上ページ用：事前物販の集計（シート「事前物販」から）
function getPreorderData() {
  var info = {};
  try { info = JSON.parse(PropertiesService.getScriptProperties().getProperty("PREORDER_INFO") || "{}"); } catch (e) {}
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(PREORDER_SHEET);
  var items = [];
  if (sh && sh.getLastRow() >= 5) {
    sh.getRange(5, 1, sh.getLastRow() - 4, 5).getValues().forEach(function(r){
      if (r[0] && r[0] !== "合計") items.push({ cast: String(r[0]), product: String(r[1]), qty: Number(r[2]) || 0, amount: Number(r[3]) || 0, unpaid: Number(r[4]) || 0 });
    });
  }
  return { file: info.file || "", at: info.at || "", items: items,
           casts: CONFIG.groups[0].casts.map(function(c){ return c.goodsName || c.name; }) };
}

// 在庫・売上ページの「読み込み直す」ボタン
function reloadPreorderFromPage() {
  var msg = importStoresPreorder(true);
  return { msg: msg, preorder: getPreorderData() };
}

// 事前予約商品か（物販マスタの備考に「事前予約」、または商品コード P1〜P4 のように CONFIG で事前予約商品になっているもの）
function isPreorderGoods(id, note) {
  if (String(note || "").indexOf("事前予約") !== -1) return true;
  var code = String(id).split("-")[0];
  return CONFIG.goodsItems.some(function(g){ return g.code === code && String(g.note || "").indexOf("事前予約") !== -1; });
}

// 物販の在庫・売上ページ用：物販マスタの商品ごとに入庫・販売・在庫・売上と、売上ログの日別集計を返す
function getStockData() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var gd = ss.getSheetByName("物販マスタ").getDataRange().getValues();
  var logSh = ss.getSheetByName("売上ログ");
  var ld = logSh && logSh.getLastRow() > 1 ? logSh.getRange(2, 1, logSh.getLastRow() - 1, 8).getValues() : [];
  var soldBy = {}, amtBy = {}, daily = {}, dOrder = [], checkouts = {}, sum = { total: 0, cash: 0, card: 0, qty: 0, lines: 0 };
  var sales = [];   // 公演別の集計用（時刻・商品ID・数量だけ。個人情報なし）
  ld.forEach(function(r){
    if (!r[1]) return;
    // [時刻, 商品ID, 数量, 小計, 現金か, 会計ID]
    if (r[0] instanceof Date) sales.push([r[0].getTime(), String(r[1]), Number(r[4]) || 0, Number(r[5]) || 0, String(r[6]) === "現金" ? 1 : 0, String(r[7] || "")]);
    var id = String(r[1]), qty = Number(r[4]) || 0, sub = Number(r[5]) || 0, cash = String(r[6]) === "現金";
    soldBy[id] = (soldBy[id] || 0) + qty; amtBy[id] = (amtBy[id] || 0) + sub;
    var day = r[0] instanceof Date ? Utilities.formatDate(r[0], "Asia/Tokyo", "MM/dd（E）") : String(r[0]).slice(0, 10);
    if (!daily[day]) { daily[day] = { date: day, checkouts: 0, qty: 0, cash: 0, card: 0, total: 0, _ids: {} }; dOrder.push(day); }
    var d = daily[day];
    d.qty += qty; d.total += sub; d[cash ? "cash" : "card"] += sub;
    // 12/4 は画面を開き直すたびに会計IDが 001 から振り直されていたため、時台も合わせて1会計とみなす（12/5 以降はサーバーで重ならない番号を発行）
    var cid = r[7] ? String(r[7]) + "|" + (r[0] instanceof Date ? Utilities.formatDate(r[0], "Asia/Tokyo", "MMddHH") : "") : "";
    if (cid && !d._ids[cid]) { d._ids[cid] = true; d.checkouts++; }
    if (cid) checkouts[cid] = true;
    sum.total += sub; sum[cash ? "cash" : "card"] += sub; sum.qty += qty; sum.lines++;
  });
  var goods = [], stockLeft = 0;
  for (var i = 4; i < gd.length; i++) {
    var r = gd[i];
    if (!r[0] || !r[1]) continue;
    var id = String(r[0]), unlimited = String(r[7] || "").indexOf("在庫管理なし") !== -1;
    var stockIn = Number(r[3]) || 0, sold = soldBy[id] || 0, stock = stockIn - sold;
    if (!unlimited) stockLeft += Math.max(stock, 0);
    goods.push({ id: id, name: String(r[1]), price: Number(String(r[2]).replace(/[¥,]/g, "")) || 0,
                 stockIn: stockIn, sold: sold, stock: stock, amount: amtBy[id] || 0, unlimited: unlimited });
  }
  sum.checkouts = Object.keys(checkouts).length; sum.stockLeft = stockLeft;
  return {
    updated: Utilities.formatDate(new Date(), "Asia/Tokyo", "MM/dd HH:mm"),
    summary: sum,
    daily: dOrder.map(function(k){ var d = daily[k]; delete d._ids; return d; }),
    goods: goods,
    sales: sales,
    preorder: (function(){ try { return getPreorderData(); } catch (e) { return null; } })(),
    shows: CONFIG.shows.map(function(sh){
      var y = Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy");
      var m = String(sh.dt).match(/^(\d{1,2})\/(\d{1,2}).*?(\d{1,2}):(\d{2})/);
      return { dt: sh.dt, start: m ? new Date(y + "/" + m[1] + "/" + m[2] + " " + m[3] + ":" + m[4] + ":00 +0900").getTime() : 0 };
    })
  };
}

// 会計IDをサーバーで1件ずつ発行する（例 20261204-009）。レジを開き直しても・複数の端末でも重ならない
//   日付ごとの連番をスクリプトのプロパティに持つ。初めての日は売上ログのその日の最大番号の続きから
function nextCheckoutId() {
  var day = Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyyMMdd");
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var props = PropertiesService.getScriptProperties(), key = "checkoutNo_" + day;
    var n = parseInt(props.getProperty(key) || "0", 10);
    if (!n) {
      var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("売上ログ");
      if (sh && sh.getLastRow() > 1) {
        sh.getRange(2, 8, sh.getLastRow() - 1, 1).getValues().forEach(function(r){
          var m = String(r[0]).match(new RegExp("^" + day + "-(\\d+)$"));
          if (m) n = Math.max(n, parseInt(m[1], 10));
        });
      }
    }
    n++;
    props.setProperty(key, String(n));
    return day + "-" + (n < 10 ? "00" : n < 100 ? "0" : "") + n;
  } finally {
    lock.releaseLock();
  }
}

// 会計処理
function processCheckout(payload) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  // 通信が切れて送り直された同じ会計は、二重に記録しない（clientKey で判定。6時間覚えておく）
  var cache = CacheService.getScriptCache(), ckey = payload.clientKey ? "co_" + payload.clientKey : "";
  if (ckey) { var seen = cache.get(ckey); if (seen) return { success: true, customerId: seen, duplicate: true }; }
  payload.customerId = nextCheckoutId();   // 画面側の番号は使わず、ここで発行した会計IDで記録する
  var now = payload.clientTime ? new Date(Number(payload.clientTime)) : new Date();   // レジで会計した時刻
  var dateStr = Utilities.formatDate(now, "Asia/Tokyo", "yyyy/MM/dd");
  var timeStr = Utilities.formatDate(now, "Asia/Tokyo", "HH:mm:ss");

  function yen(n) { return "\xa5" + Number(n).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

  // ① 売上ログに記録
  try {
    var logSheet = ss.getSheetByName("売上ログ");
    if (!logSheet) return { success: false, error: "売上ログシートが見つかりません" };
    var rows = payload.cart.map(function(item){
      return [now, item.id, item.name, item.price, item.qty, item.price * item.qty,
              payload.payment === "cash" ? "現金" : "クレカ", payload.customerId];
    });
    if (rows.length) logSheet.getRange(logSheet.getLastRow() + 1, 1, rows.length, 8).setValues(rows);   // まとめて1回で書く
    if (ckey) cache.put(ckey, payload.customerId, 21600);
  } catch(e) {
    return { success: false, error: "売上ログ記録エラー: " + e.message };
  }

  // ② レシートシートに書き込み（レシートPDFを保存するときだけ。失敗しても会計の記録は成功扱い）
  if (payload.saveReceipt) try {
    var receiptSheet = ss.getSheetByName("レシート");
    if (!receiptSheet) return { success: false, error: "レシートシートが見つかりません" };
    receiptSheet.clearContents();
    receiptSheet.getRange("A1").setValue(CONFIG.title);
    receiptSheet.getRange("A2").setValue(CONFIG.venue);
    receiptSheet.getRange("A3").setValue("──────────────────");
    receiptSheet.getRange("A4").setValue("ID : " + payload.customerId);
    receiptSheet.getRange("A5").setValue("日時：" + dateStr + " " + timeStr);
    receiptSheet.getRange("A6").setValue("支払：" + (payload.payment === "cash" ? "現金" : "電子決済"));
    receiptSheet.getRange("A7").setValue("──────────────────");

    var row = 8;
    for (var i = 0; i < payload.cart.length; i++) {
      var item = payload.cart[i];
      receiptSheet.getRange(row, 1).setValue(item.name);
      receiptSheet.getRange(row, 2).setValue("x" + item.qty);
      receiptSheet.getRange(row, 3).setValue(yen(item.price * item.qty));
      row++;
    }

    receiptSheet.getRange(row,   1).setValue("──────────────────");
    receiptSheet.getRange(row+1, 1).setValue("税抜");
    receiptSheet.getRange(row+1, 3).setValue(yen(payload.taxEx));
    receiptSheet.getRange(row+2, 1).setValue("消費税(10%)");
    receiptSheet.getRange(row+2, 3).setValue(yen(payload.tax));
    receiptSheet.getRange(row+3, 1).setValue("合計");
    receiptSheet.getRange(row+3, 3).setValue(yen(payload.total));

    if (payload.payment === "cash") {
      receiptSheet.getRange(row+4, 1).setValue("お預かり");
      receiptSheet.getRange(row+4, 3).setValue(yen(payload.received));
      receiptSheet.getRange(row+5, 1).setValue("おつり");
      receiptSheet.getRange(row+5, 3).setValue(yen(payload.change));
    }
    receiptSheet.getRange(row+6, 1).setValue("ありがとうございました");
  } catch(e) {
    Logger.log("レシート書き込みエラー: " + e.message);
    return { success: true, customerId: payload.customerId, warning: "レシート書き込みエラー: " + e.message };
  }

  // ③ PDFをGoogleDriveに保存
  if (payload.saveReceipt) {
    try {
      saveReceiptPDF(ss, payload.customerId, dateStr);
    } catch(e) {
      Logger.log("PDF保存エラー: " + e.message);
      return { success: true, customerId: payload.customerId, warning: "PDF保存失敗: " + e.message };
    }
  }

  return { success: true, customerId: payload.customerId };
}

// レシートPDFをDriveに保存
function saveReceiptPDF(ss, customerId, dateStr) {
  var ssId = ss.getId();
  var receiptSheet = ss.getSheetByName("レシート");
  var sheetId = receiptSheet.getSheetId();

  var url = "https://docs.google.com/spreadsheets/d/" + ssId +
    "/export?format=pdf" +
    "&gid=" + sheetId +
    "&size=A4" +
    "&portrait=true" +
    "&fitw=true" +
    "&sheetnames=false" +
    "&printtitle=false" +
    "&pagenumbers=false" +
    "&gridlines=false" +
    "&fzr=false";

  var token = ScriptApp.getOAuthToken();
  var response = UrlFetchApp.fetch(url, {
    headers: { "Authorization": "Bearer " + token }
  });

  var folder = DriveApp.getFolderById(RECEIPT_FOLDER_ID);
  var fileName = "レシート_" + dateStr.replace(/\//g,"-") + "_" + customerId + ".pdf";
  folder.createFile(response.getBlob().setName(fileName));
}

// ============================================================
// 操作パネルにレジURLボタンを追加（1回だけ実行）
// ============================================================
function addRegisterButton() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("操作パネル");

  var webAppUrl = getWebAppUrl();
  var registerUrl = webAppUrl + "?page=register";

  // レジURLを記載
  sheet.getRange("A10").setValue("🖥 レジシステム").setFontWeight("bold").setFontSize(13);
  sheet.getRange("A11").setValue("レジURL（クリックで開く）").setFontColor("#6B6B67");

  var urlCell = sheet.getRange("A12");
  urlCell.setValue(registerUrl);
  urlCell.setFontColor("#185FA5");

  // ハイパーリンクとして設定
  sheet.getRange("B12").setFormula('=HYPERLINK("' + registerUrl + '","🖥 レジを開く")');
  sheet.getRange("B12").setFontSize(13).setFontWeight("bold").setFontColor("#185FA5");

  // 予約リストURLも追加
  sheet.getRange("A14").setValue("📋 予約リスト").setFontWeight("bold").setFontSize(13);
  sheet.getRange("A15").setValue("キャスト別予約リスト（?cast=キャスト名 を末尾に追加）").setFontColor("#6B6B67");
  var listCell = sheet.getRange("A16");
  listCell.setValue(webAppUrl);
  listCell.setFontColor("#185FA5");

  sheet.getRange("B16").setFormula('=HYPERLINK("' + webAppUrl + '","📋 予約リストを開く")');
  sheet.getRange("B16").setFontSize(13).setFontWeight("bold").setFontColor("#0F6E56");

  sheet.setColumnWidth(1, 400);
  sheet.setColumnWidth(2, 160);

  Logger.log("✅ 完了！操作パネルシートを確認してください");
  Logger.log("レジURL: " + registerUrl);
}

// ============================================================
// 既存スプシの物販マスタSUMIF関数を修正（1回だけ実行）
// ============================================================
function fixBuhanMasterFormulas() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("物販マスタ");
  if (!sheet) { Logger.log("物販マスタシートが見つかりません"); return; }

  var data = sheet.getDataRange().getValues();
  var fixed = 0;

  for (var i = 3; i < data.length; i++) {
    var r = i + 1;
    var id = data[i][0];
    if (!id) {
      // 空行：汎用数式
      sheet.getRange(r, 5).setFormula('=IF(A'+r+'="","",SUMIF(売上ログ!B:B,A'+r+',売上ログ!E:E))');
    } else {
      // データ行：商品ID固定
      sheet.getRange(r, 5).setFormula('=SUMIF(売上ログ!B:B,"' + id + '",売上ログ!E:E)');
      fixed++;
    }
  }
  Logger.log("✅ " + fixed + "件の商品のSUMIF関数を修正しました");
}


// ============================================================
// 予約一覧の「生きている予約」（キャンセル・キャンセル待ち・満席のため受付不可を除く）の条件式。
//   公演日時は空白（半角・全角）の揺れを吸収する。showRef はセル参照（例 B16）か "文字列" のどちらか
function liveResCond(showRef) {
  return '(SUBSTITUTE(SUBSTITUTE(予約一覧!$F$2:$F," ",""),"　","")=SUBSTITUTE(SUBSTITUTE(' + showRef + '," ",""),"　",""))' +
    '*(予約一覧!$K$2:$K<>"キャンセル")*(予約一覧!$K$2:$K<>"' + STATUS_WAIT + '")*(予約一覧!$K$2:$K<>"' + STATUS_FULL + '")';
}

// 公演マスタの1行に 予約数・残席・ステータスの計算式を入れる
function setShowMasterFormulas(masterSheet, r) {
  masterSheet.getRange(r, 4, 1, 3).setFormulas([[
    '=SUMPRODUCT(' + liveResCond("$B" + r) + ',予約一覧!$H$2:$H)',
    '=C' + r + '-D' + r,
    '=IF(E' + r + '<=0,"満席",IF(E' + r + '<=10,"△ わずか",IF(E' + r + '<=30,"○ 少なめ","◎ 余裕あり")))'
  ]]);
}

// 残席更新（公演マスタのステータスをフォームに反映）
// ============================================================
function updateRemainingSeats() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var masterSheet = ss.getSheetByName("公演マスタ");
  var data = masterSheet.getDataRange().getValues();

  // 公演一覧の開始行を探す
  var showStartRow = -1;
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][0]).indexOf("公演ID") !== -1) {
      showStartRow = i + 1;
      break;
    }
  }
  if (showStartRow === -1) {
    throw new Error("公演マスタの公演一覧が見つかりません");
  }

  // 予約一覧のヘッダーで列を特定
  var reservationSheet = ss.getSheetByName("予約一覧");
  var reservations = reservationSheet.getDataRange().getValues();
  var resHdrs = reservations[0];
  var resCol = {};
  for (var ci = 0; ci < resHdrs.length; ci++) {
    var h = String(resHdrs[ci]);
    if (h.indexOf("公演") !== -1)    resCol.show   = ci;
    if (h === "ステータス")          resCol.status = ci;
    if (h === "枚数")                resCol.count  = ci;
  }

  var updated = 0;
  for (var i = showStartRow; i < data.length; i++) {
    var showDt = data[i][1];
    if (!showDt) continue;

    var count = 0;
    for (var j = 1; j < reservations.length; j++) {
      var rowShow   = String(reservations[j][resCol.show]   || "").trim();
      var rowStatus = String(reservations[j][resCol.status] || "");
      // スペース揺れを吸収して公演日時を照合
      if ((rowShow === showDt || rowShow.replace(/\s/g,"") === showDt.replace(/\s/g,"")) &&
          countsAsSeat(rowStatus)) {
        count += Number(reservations[j][resCol.count]) || 0;
      }
    }

    var cap = Number(data[i][2]) || 0;
    var remaining = cap - count;

    // 公演マスタのD列（予約数）・E列（残席）・F列（ステータス）は計算式にする
    //   予約一覧で枚数・ステータス・公演日時を手で直しても、その場で数字が変わる
    setShowMasterFormulas(masterSheet, i + 1);

    updated++;
  }

  // 予約フォームの残席表示も更新（失敗しても残席の更新は止めない）
  try { updateFormAvailability(); } catch (err) { Logger.log("フォームの残席表示の更新エラー: " + err.message); }

  return updated + "件の公演の残席を更新しました";
}


// ============================================================
// キャスト別予約表シートを自動作成
// ============================================================
function createCastSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var castSheet = ss.getSheetByName("キャスト設定");
  var castData = castSheet.getDataRange().getValues();
  var webAppUrl = getWebAppUrl();

  var created = 0;
  var skipped = 0;

  for (var i = 1; i < castData.length; i++) {
    var castName  = castData[i][0];
    var groupName = castData[i][1];
    var existingUrl = castData[i][7];

    if (!castName || !groupName) continue;
    if (existingUrl && existingUrl.toString().indexOf("http") !== -1) {
      skipped++;
      continue; // すでにURLがあるキャストはスキップ
    }

    var castLabel = castName + " 【" + groupName + "】";

    // キャスト別スプレッドシートを新規作成
    var newSs = SpreadsheetApp.create(CONFIG.title + "_" + castName + "_予約リスト");
    var newSheet = newSs.getActiveSheet();
    newSheet.setName("予約リスト");

    // ヘッダー設定
    var headers = ["#","お名前","ふりがな","公演日時","枚数","席種","ステータス","備考"];
    newSheet.getRange(1,1,1,headers.length).setValues([headers]);
    styleHeader(newSheet.getRange(1,1,1,headers.length));
    newSheet.setFrozenRows(1);

    // 予約一覧から該当キャストのデータをコピー
    var reservationSheet = ss.getSheetByName("予約一覧");
    var reservations = reservationSheet.getDataRange().getValues();
    var row = 2;
    var num = 1;
    for (var j = 1; j < reservations.length; j++) {
      var r = reservations[j];
      if (String(r[1]) !== castLabel) continue;
      newSheet.getRange(row,1,1,8).setValues([[
        num++, r[2], r[3], r[5], r[6], r[11]||"", r[9]||"受付済み", r[7]||""
      ]]);
      row++;
    }

    // URLをキャスト設定シートに記録
    var castUrl = newSs.getUrl();
    castSheet.getRange(i+1, 8).setValue(castUrl);

    // 個別予約リストURL（GAS Webアプリ）も記録
    var webUrl = webAppUrl + "?cast=" + encodeURIComponent(castName);
    castSheet.getRange(i+1, 8).setValue(webUrl);

    created++;
  }

  return created + "件のキャスト別シートを作成しました（スキップ：" + skipped + "件）";
}

// ============================================================
// 操作パネルを作り込む（1回だけ実行）
// ============================================================
// 操作パネルのボタン（上から順に並ぶ。handleEdit もこの一覧で実行する）
var CONTROL_OPS = [
  { func: "updateRemainingSeats",      name: "残席を更新する",             desc: "公演マスタの予約数・残席を最新化します",
    run: function(){ return updateRemainingSeats(); } },
  { func: "promoteWaitlist",           name: "キャンセル待ちを繰り上げ",   desc: "空席があれば、キャンセル待ち（仮予約）を申込順に本予約へ繰り上げ、ご予約確定メールを送ります（キャンセル確定時は自動で実行）",
    run: function(){ return promoteWaitlist(); } },
  { func: "selfDeployFromGitHub",      name: "GitHubから今すぐ反映",       desc: "GitHub の main の Code.gs・HTML をこのスクリプトに反映し、Webアプリを新しい版でデプロイします（通常は5分ごとに自動）",
    run: function(){ return selfDeployFromGitHub(true); } },
  { func: "updateFormAvailability",    name: "フォームの残席表示を更新",   desc: "予約フォームの「ご希望の公演日時」に表示している残席を今すぐ最新にします（通常は予約・キャンセルのたびと1時間ごとに自動更新）",
    run: function(){ updateFormAvailability(); return "残席表示を更新しました"; } },
  { func: "openReservations",          name: "予約受付を今すぐ開始",       desc: "予約フォームを開きます（通常は " + CONFIG.reservationOpenLabel + " に自動で開きます）",
    run: function(){ return openReservations(); } },
  { func: "updateAttendanceSheets",    name: "受付表を更新する",           desc: "各公演の受付表シートとキャスト別の集計を最新化します",
    run: function(){ updateAttendanceSheets(); return "受付表を更新しました"; } },
  { func: "sortAllAttendanceByResNo",  name: "受付表を予約番号順に並べる", desc: "全公演の受付表を予約番号（R-001）の昇順に並び替えます",
    run: function(){ sortAllAttendanceByResNo(); return "受付表を予約番号順に並べました"; } },
  { func: "sortAllAttendanceByKana",   name: "受付表をふりがな順に並べる", desc: "全公演の受付表をふりがなのあいうえお順に並び替えます",
    run: function(){ sortAllAttendanceByKana(); return "受付表をふりがな順に並べました"; } },
  { func: "sendDailyLineNotification", name: "LINE通知を今すぐ送信",       desc: "本日分の新規予約をキャスト・スタッフにLINE（未登録者はメール）で通知します",
    run: function(){ sendDailyLineNotification(); return "通知を送信しました"; } },
  { func: "syncCastSheet",             name: "キャスト・スタッフを同期",   desc: "コードのキャスト・スタッフ一覧でキャスト設定の不足行を追加し、集計式と個別URLを更新します",
    run: function(){ return syncCastSheet(); } },
  { func: "updateCastUrls",            name: "個別URLを更新",             desc: "キャスト設定の個別URL（予約リストのリンク）を公開URLで書き直します",
    run: function(){ updateCastUrls(); return "個別URLを更新しました"; } },
  { func: "test_addSampleReservations",    name: "テスト予約を入れる",   desc: "全キャストに3件ずつランダムなテスト予約（予約番号 Z-、備考【テスト】、メール送信なし）を入れます",
    run: function(){ test_addSampleReservations(); return "テスト予約を追加しました"; } },
  { func: "test_removeSampleReservations", name: "テスト予約を消す",     desc: "予約番号 Z- ・備考【テスト】のテスト予約をすべて削除します",
    run: function(){ test_removeSampleReservations(); return "テスト予約を削除しました"; } },
  { func: "test_line",                 name: "LINE接続テスト",             desc: "LINEのトークンが有効か確認します（結果はメッセージ欄）",
    run: function(){ return test_line(); } }
];

function buildControlPanel() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("操作パネル");
  sheet.clearContents();
  sheet.clearFormats();

  // ===== タイトル =====
  var titleCell = sheet.getRange("A1");
  titleCell.setValue("🐺 " + CONFIG.title + " 操作パネル");
  titleCell.setFontSize(18);
  titleCell.setFontWeight("bold");
  sheet.getRange("A1:G1").merge().setBackground("#1a1a2e").setFontColor("#ffffff");

  // ===== ヘッダー行 =====
  var headerRow = 3;
  var headers = ["実行", "操作名", "説明", "最終実行日時", "ステータス", "メッセージ", ""];
  sheet.getRange(headerRow, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(headerRow, 1, 1, headers.length)
    .setBackground("#2a2845").setFontColor("#ffffff").setFontWeight("bold");

  // ===== 操作一覧 =====
  var ops = CONTROL_OPS;

  for (var i = 0; i < ops.length; i++) {
    var row = headerRow + 1 + i;
    var op = ops[i];

    // チェックボックス
    sheet.getRange(row, 1).insertCheckboxes().setValue(false);

    // 操作名
    var nameCell = sheet.getRange(row, 2);
    nameCell.setValue(op.name);
    nameCell.setFontWeight("bold");

    // 説明
    sheet.getRange(row, 3).setValue(op.desc).setFontColor("#6B6B67");

    // 最終実行日時（空欄）
    sheet.getRange(row, 4).setValue("—").setFontColor("#9B9B97").setHorizontalAlignment("center");

    // ステータス（空欄）
    sheet.getRange(row, 5).setValue("待機中").setFontColor("#9B9B97").setHorizontalAlignment("center");

    // メッセージ（空欄）
    sheet.getRange(row, 6).setValue("").setFontColor("#6B6B67");

    // 行の背景色（交互）
    if (i % 2 === 0) {
      sheet.getRange(row, 1, 1, 6).setBackground("#F7F6F3");
    } else {
      sheet.getRange(row, 1, 1, 6).setBackground("#FFFFFF");
    }
  }

  // ===== リンクセクション =====
  var linkRow = headerRow + ops.length + 2;
  var webAppUrl = getWebAppUrl();
  var registerUrl = webAppUrl + "?page=register";

  var linkTitle = sheet.getRange(linkRow, 1);
  linkTitle.setValue("🔗 リンク");
  linkTitle.setFontSize(13);
  linkTitle.setFontWeight("bold");
  sheet.getRange(linkRow, 1, 1, 6).merge().setBackground("#1a1a2e").setFontColor("#ffffff");

  sheet.getRange(linkRow+1, 1).setValue("🖥 レジシステム").setFontWeight("bold");
  sheet.getRange(linkRow+1, 2).setFormula('=HYPERLINK("' + registerUrl + '","レジを開く →")');
  sheet.getRange(linkRow+1, 2).setFontColor("#185FA5");
  sheet.getRange(linkRow+1, 3).setValue(registerUrl).setFontColor("#9B9B97");

  sheet.getRange(linkRow+2, 1).setValue("📋 予約リスト").setFontWeight("bold");
  var adminListUrl = listUrlFor(ADMIN_VIEWER);
  sheet.getRange(linkRow+2, 2).setFormula('=HYPERLINK("' + adminListUrl + '","予約リスト（全員）を開く →")');
  sheet.getRange(linkRow+2, 2).setFontColor("#185FA5");
  sheet.getRange(linkRow+2, 3).setValue("運営用・全員の予約（URLは外部に共有しないでください）").setFontColor("#9B9B97");

  var checkinUrl = webAppUrl + "?page=checkin";
  sheet.getRange(linkRow+3, 1).setValue("📱 受付アプリ").setFontWeight("bold");
  sheet.getRange(linkRow+3, 2).setFormula('=HYPERLINK("' + checkinUrl + '","受付アプリを開く →")');
  sheet.getRange(linkRow+3, 2).setFontColor("#0F6E56");
  sheet.getRange(linkRow+3, 3).setValue(checkinUrl).setFontColor("#9B9B97");

  var formUrl = "";
  try { formUrl = getFormPublishedUrl(); } catch(e) {}
  sheet.getRange(linkRow+4, 1).setValue("📝 予約フォーム").setFontWeight("bold");
  if (formUrl) sheet.getRange(linkRow+4, 2).setFormula('=HYPERLINK("' + formUrl + '","予約フォームを開く →")').setFontColor("#185FA5");
  sheet.getRange(linkRow+4, 3).setValue(formUrl || "未作成").setFontColor("#9B9B97");
  var stockUrl = webAppUrl + "?page=stock";
  sheet.getRange(linkRow+5, 1).setValue("📦 物販の在庫・売上").setFontWeight("bold");
  sheet.getRange(linkRow+5, 2).setFormula('=HYPERLINK("' + stockUrl + '","在庫・売上を開く →")').setFontColor("#185FA5");
  sheet.getRange(linkRow+5, 3).setValue(stockUrl).setFontColor("#9B9B97");
  sheet.getRange(linkRow+1, 1, 5, 6).setBackground("#F0F7FC");

  // ===== 列幅 =====
  sheet.setColumnWidth(1, 60);   // チェックボックス
  sheet.setColumnWidth(2, 200);  // 操作名
  sheet.setColumnWidth(3, 280);  // 説明
  sheet.setColumnWidth(4, 150);  // 最終実行日時
  sheet.setColumnWidth(5, 100);  // ステータス
  sheet.setColumnWidth(6, 300);  // メッセージ

  sheet.setFrozenRows(3);

  Logger.log("✅ 操作パネルを作成しました");
}

// チェックボックスのONで対応する関数を実行するトリガー
// 予約一覧の1行をキャンセルにする（ステータス変更・グレーアウト・受付表と残席の更新・キャストとお客様への通知・繰り上げ）
//   すでにキャンセル済みの行は何もしない。戻り値：処理したら true
//   opts.mailResNo：お客様へのキャンセルメールに書く予約番号（お客様の控えの番号が予約一覧と違うとき）
//   opts.noMail：お客様へのキャンセルメールを送らない
function processCancelRow(ss, sheet, row, opts) {
  opts = opts || {};
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var c = {};
  headers.forEach(function(h, i){
    h = String(h);
    if (h === "メールアドレス") c.mail = i + 1;
    if (h === "席種") c.seat = i + 1;
    if (h === "枚数") c.count = i + 1;
    if (h === "ステータス") c.status = i + 1;
    if (h.indexOf("キャスト") !== -1) c.cast = i + 1;
    if (h === "予約番号") c.resNo = i + 1;
    if (h === "お名前") c.name = i + 1;
    if (h.indexOf("公演") !== -1) c.show = i + 1;
  });
  if (!c.status) return false;
  var v = sheet.getRange(row, 1, 1, sheet.getLastColumn()).getValues()[0];
  var get = function(k){ return c[k] ? v[c[k] - 1] : ""; };
  if (String(get("status")) === "キャンセル") return false;
  sheet.getRange(row, c.status).setValue("キャンセル");
  sheet.getRange(row, 1, 1, sheet.getLastColumn()).setBackground("#E0E0E0").setFontColor("#888888");
  var showDt = get("show");
  if (showDt) {
    try { updateSingleAttendanceSheet(ss, showDt); } catch (err) {}
    try { updateRemainingSeats(); } catch (err) {}
  }
  var castLabel = get("cast"), guestName = get("name"), resNo = get("resNo");
  if (castLabel) {
    try { notifyCancelTocast(castLabel, guestName, resNo, showDt); } catch (err) { Logger.log("キャスト通知エラー: " + err.message); }
  }
  if (!opts.noMail) try { sendCancelMail(get("mail"), guestName, opts.mailResNo || resNo, showDt, get("seat"), get("count")); }
  catch (err) { Logger.log("キャンセルメール送信エラー: " + err.message); }
  if (showDt) { try { promoteWaitlist(showDt); } catch (err) { Logger.log("繰り上げエラー: " + err.message); } }
  Logger.log("✅ " + resNo + " をキャンセルにしました");
  return true;
}

// キャンセル欄にチェックが入っているのにステータスがキャンセルになっていない行を探して、キャンセル処理をやり直す
//   （編集時の自動処理がまれに動かなかったときの取りこぼし対策。1時間ごとの処理からも呼ぶ）
function reconcileCancellations() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("予約一覧");
  var data = sheet.getDataRange().getValues();
  var hdr = data[0].map(String), cc = hdr.indexOf("キャンセル"), cs = hdr.indexOf("ステータス");
  if (cc < 0 || cs < 0) return 0;
  var n = 0;
  for (var i = 1; i < data.length; i++) {
    if (data[i][cc] === true && String(data[i][cs]) !== "キャンセル") {
      if (processCancelRow(ss, sheet, i + 1)) n++;
    }
  }
  if (n) Logger.log("✅ キャンセルの取りこぼし " + n + " 件を処理しました");
  return n;
}

function handleEdit(e) {
  var sheet = e.source.getActiveSheet();
  var row = e.range.getRow();
  var col = e.range.getColumn();

  // 予約一覧のキャンセルチェックボックス処理
  if (sheet.getName() === "予約一覧") {
    // キャンセル列を特定
    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var cancelCol = -1;
    var statusCol = -1;
    var castCol   = -1;
    var resNoCol  = -1;
    var nameCol   = -1;
    var showCol   = -1;
    var mailCol   = -1;
    var seatCol   = -1;
    var countCol  = -1;
    for (var i = 0; i < headers.length; i++) {
      var h = String(headers[i]);
      if (h === "メールアドレス")          mailCol   = i + 1;
      if (h === "席種")                    seatCol   = i + 1;
      if (h === "枚数")                    countCol  = i + 1;
      if (h === "キャンセル")              cancelCol = i + 1;
      if (h === "ステータス")              statusCol = i + 1;
      if (h.indexOf("キャスト") !== -1)    castCol   = i + 1;
      if (h === "予約番号")                resNoCol  = i + 1;
      if (h === "お名前")                  nameCol   = i + 1;
      if (h.indexOf("公演") !== -1)        showCol   = i + 1;
    }

    if (col === cancelCol && row >= 2 && (e.value === "TRUE" || e.value === undefined && sheet.getRange(row, cancelCol).getValue() === true)) {
      // キャンセルチェックをONにした
      processCancelRow(e.source, sheet, row);
    } else if (col === cancelCol && row >= 2 && e.value === "FALSE") {
      // キャンセルチェックをOFFにした（キャンセル取り消し）
      if (statusCol > 0) {
        sheet.getRange(row, statusCol).setValue(STATUS_CONFIRMED);  // キャンセル取り消し→本予約に戻す
        sheet.getRange(row, 1, 1, sheet.getLastColumn())
          .setBackground(null).setFontColor(null);
        var showDt = showCol > 0 ? sheet.getRange(row, showCol).getValue() : "";
        if (showDt) {
          var ss = e.source;
          try { updateSingleAttendanceSheet(ss, showDt); } catch(err) {}
          try { updateRemainingSeats(); } catch(err) {}
        }
      }
    }
    return;
  }

  // 受付表シートのチェックボックス処理
  if (sheet.getName().indexOf("受付_") === 0) {
    if (row < 5) return;
    // I列(現金=9) or J列(クレカ=10)のみ処理
    if (col !== 9 && col !== 10) return;

    // B列（2列目）に予約番号を格納
    var resNo = String(sheet.getRange(row, 2).getValue() || "").trim();
    if (!resNo) return;

    var reservationSheet = e.source.getSheetByName("予約一覧");
    var resData = reservationSheet.getDataRange().getValues();
    var resHdrs = resData[0];
    var resNoColR = -1, statusColR = -1;
    for (var ci = 0; ci < resHdrs.length; ci++) {
      var h = String(resHdrs[ci]);
      if (h === "予約番号")  resNoColR = ci;
      if (h === "ステータス") statusColR = ci;
    }

    // 予約一覧から予約番号で該当行を検索
    var targetResRow = -1;
    for (var ri = 1; ri < resData.length; ri++) {
      if (String(resData[ri][resNoColR]) === resNo) {
        targetResRow = ri + 1;
        break;
      }
    }
    if (targetResRow === -1 || statusColR === -1) return;

    // 現金(I=9)・クレカ(J=10)両方のチェック状態を確認
    var cashChecked   = sheet.getRange(row, 9).getValue()  === true;
    var creditChecked = sheet.getRange(row, 10).getValue() === true;
    var eitherChecked = cashChecked || creditChecked;

    if (eitherChecked) {
      // どちらかチェックあり → 受付済みに
      reservationSheet.getRange(targetResRow, statusColR+1).setValue("受付済み");
    } else {
      // 両方外れた → 本予約済みに戻す
      var curStatus = reservationSheet.getRange(targetResRow, statusColR+1).getValue();
      if (curStatus === "受付済み") {
        reservationSheet.getRange(targetResRow, statusColR+1).setValue("本予約済み");
      }
    }
    return;
  }

  // 操作パネルのチェックボックス処理
  if (sheet.getName() !== "操作パネル") return;
  if (col !== 1 || row < 4) return;
  if (e.value !== "TRUE") return;

  var opIndex = row - 4;
  if (opIndex < 0 || opIndex >= CONTROL_OPS.length) return;
  var op = CONTROL_OPS[opIndex];
  var now = Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy/MM/dd HH:mm:ss");

  // ステータスを「実行中」に更新
  sheet.getRange(row, 4).setValue(now);
  sheet.getRange(row, 5).setValue("⏳ 実行中").setFontColor("#e67e22");
  sheet.getRange(row, 6).setValue("");

  try {
    var result = op.run() || "完了しました";

    // 成功
    sheet.getRange(row, 5).setValue("✅ 完了").setFontColor("#0F6E56");
    sheet.getRange(row, 6).setValue(result).setFontColor("#0F6E56");

  } catch(e) {
    // エラー
    sheet.getRange(row, 5).setValue("❌ エラー").setFontColor("#A32D2D");
    sheet.getRange(row, 6).setValue(e.message).setFontColor("#A32D2D");
  }

  // チェックボックスを戻す
  sheet.getRange(row, 1).setValue(false);
}

// ============================================================
// キャスト設定のURLを現在のWebアプリURLに一括更新（1回だけ実行）
// ============================================================
// キャスト設定のURLを書き込む
//   H列「個別URL」         … 取り扱いキャストが選択済みの予約フォーム（お客様に送る用。スタッフは通常のフォーム）
//   J列「予約リストURL」   … 本人専用の予約リスト（鍵付き）
function updateCastUrls() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var castSheet = ss.getSheetByName("キャスト設定");
  castSheet.getRange(1, 8).setValue("個別URL（お客様用予約フォーム）");
  castSheet.getRange(1, 10).setValue("予約リストURL（本人専用）");
  styleHeader(castSheet.getRange(1, 8));
  styleHeader(castSheet.getRange(1, 10));
  castSheet.setColumnWidth(10, 300);
  var castData = castSheet.getDataRange().getValues();

  var updated = 0;
  for (var i = 1; i < castData.length; i++) {
    var castName = String(castData[i][0] || "").trim();
    if (!castName) continue;
    // お客様用：短いURL（転送ページ経由で取り扱いキャスト選択済みのフォームが開く）。スタッフは通常フォーム
    castSheet.getRange(i+1, 8).setValue(ticketUrlFor(castName));
    castSheet.getRange(i+1, 10).setValue(listUrlFor(castName));
    updated++;
  }
  Logger.log("✅ " + updated + "件の個別URL（予約フォーム）と予約リストURLを更新しました");
  return updated + "件のURLを更新しました";
}

// キャスト番号（CONFIG のキャスト順、1始まり。スタッフは 0）
function castNumber(castName) {
  var casts = allMembers().filter(function(m){ return !m.staff; });
  for (var i = 0; i < casts.length; i++) if (casts[i].name === castName) return i + 1;
  return 0;
}

// お客様に案内する個別URL（キャスト番号付きの短いURL。スタッフなどは通常の予約フォーム）
function ticketUrlFor(castName) {
  var no = castNumber(castName);
  return no && CONFIG.ticketUrl ? CONFIG.ticketUrl + no : getFormPublishedUrl();
}

// 取り扱いキャストの選択肢ごとの「選択済み予約フォームURL」をまとめて作る
function getCastFormUrls() {
  var result = { byLabel: {}, general: "" };
  var formId = PropertiesService.getScriptProperties().getProperty("FORM_ID");
  if (!formId) return result;
  var form = FormApp.openById(formId);
  result.general = form.getPublishedUrl();
  var items = form.getItems(FormApp.ItemType.LIST);
  for (var i = 0; i < items.length; i++) {
    if (items[i].getTitle() !== "取り扱いキャスト") continue;
    var list = items[i].asListItem();
    list.getChoices().forEach(function(ch){
      var label = ch.getValue();
      result.byLabel[label] = form.createResponse().withItemResponse(list.createResponse(label)).toPrefilledUrl();
    });
  }
  return result;
}

// ============================================================
// フォームを再作成して正しい列順でスプシに連携（1回だけ実行）
// ============================================================
function recreateForm() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // 既存のフォーム連携シートを削除
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    var name = sheets[i].getName();
    if (name === "フォームの回答 1" || name === "Form Responses 1" || name === "Form_Responses") {
      ss.deleteSheet(sheets[i]);
      Logger.log("既存の回答シートを削除: " + name);
      break;
    }
  }

  // 既存トリガーを全削除
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    ScriptApp.deleteTrigger(triggers[i]);
  }
  Logger.log("既存トリガーを削除しました");

  // フォームを新規作成
  var form = createForm(ss);
  PropertiesService.getScriptProperties().setProperty("FORM_ID", form.getId());
  Logger.log("新しいフォームを作成: " + form.getPublishedUrl());

  // トリガーを再設定
  setTriggers(form);
  Logger.log("トリガーを再設定しました");

  Logger.log("✅ フォーム再作成完了！");
  Logger.log("新しいフォームURL: " + form.getPublishedUrl());
  Logger.log("編集URL: " + form.getEditUrl());
}

// ============================================================
// キャストへのキャンセル通知
// ============================================================
function notifyCancelTocast(castLabel, guestName, resNo, showDt) {
  if (CONFIG.mail.castNotify === false) return;   // キャストへの通知 OFF
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var castSheet = ss.getSheetByName("キャスト設定");
  var castData  = castSheet.getDataRange().getValues();

  // castLabelから名前部分を抽出（「高嶺瀧 【天狼殺陣会】」→「高嶺瀧」）
  var castName = String(castLabel || "").replace(/\s*\u3010[^\u3011]*\u3011/, "").trim();
  Logger.log("notifyCancelTocast: castLabel=" + castLabel + " castName=" + castName);

  var userId = "", castMail = "";
  for (var i = 1; i < castData.length; i++) {
    if (String(castData[i][0]).trim() === castName) {
      userId   = String(castData[i][3] || "").trim();
      castMail = String(castData[i][2] || "").trim();
      break;
    }
  }
  Logger.log("notifyCancelTocast: userId=" + userId);
  if (!userId && !(castMail && CONFIG.mail.cast)) {
    Logger.log("キャストのLINE UserID・メールアドレスが見つかりません: " + castName);
    return;
  }

  var msg =
    "\ud83d\uddd1 \u30ad\u30e3\u30f3\u30bb\u30eb\u306e\u304a\u77e5\u3089\u305b\n\n" +
    "\u4ee5\u4e0b\u306e\u4e88\u7d04\u3092\u30ad\u30e3\u30f3\u30bb\u30eb\u3057\u307e\u3057\u305f\u3002\n\n" +
    "\u4e88\u7d04\u756a\u53f7\uff1a" + resNo + "\n" +
    "\u304a\u5ba2\u69d8\u540d\uff1a" + guestName + "\n" +
    "\u516c\u6f14\u65e5\u6642\uff1a" + showDt + "\n\n" +
    "\u3054\u78ba\u8a8d\u304f\u3060\u3055\u3044\u3002";

  if (userId) {
    sendLineMessage(userId, msg);
  } else {
    sendMail(castMail, "【" + CONFIG.title + "】キャンセルのお知らせ（" + castName + "さん）", msg);
  }
}


// ============================================================
// LINEからのキャンセル申請処理
// ============================================================
function processCancelRequest(userId, text, castLabel) {
  // 「キャンセル R0001」の形式で予約番号を取得
  var match = text.match(/[RrTt]-?\d{3,4}/);
  if (!match) {
    return {
      success: false,
      message:
        "❌ 予約番号が見つかりませんでした。\n\n" +
        "以下の形式で送ってください👇\n" +
        "キャンセル R0001"
    };
  }

  var resNo = match[0].toUpperCase().replace(/^([RT])-?/, "$1-");
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("予約一覧");
  var data  = sheet.getDataRange().getValues();
  var headers = data[0];

  // ヘッダーで列を特定
  var colMap = {};
  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i]);
    if (h === "予約番号")                colMap.resNo  = i;
    if (h === "ステータス")              colMap.status = i;
    if (h.indexOf("キャスト") !== -1)    colMap.cast   = i;
    if (h === "お名前")                  colMap.name   = i;
    if (h.indexOf("公演") !== -1)        colMap.show   = i;
    if (h === "キャンセル")              colMap.cancel = i;
  }

  // 予約番号で行を検索
  var targetRow = -1;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][colMap.resNo]) === resNo) {
      // 自分のキャストの予約かチェック
      var rowCast = String(data[i][colMap.cast] || "");
      var castName = castLabel.replace(/\s*【.+】/, "");
      if (rowCast.indexOf(castName) === -1) {
        return {
          success: false,
          message: "❌ 予約番号 " + resNo + " はあなたの取り扱い予約ではありません。"
        };
      }
      targetRow = i + 1; // 1-indexed
      break;
    }
  }

  if (targetRow === -1) {
    return {
      success: false,
      message: "❌ 予約番号 " + resNo + " が見つかりませんでした。\n予約番号を確認してください。"
    };
  }

  // ステータスをキャンセル申請に変更
  if (colMap.status >= 0) sheet.getRange(targetRow, colMap.status + 1).setValue("キャンセル申請");
  if (colMap.cancel >= 0) sheet.getRange(targetRow, colMap.cancel + 1).setValue(false);

  // 行を黄色でハイライト（申請中）
  sheet.getRange(targetRow, 1, 1, sheet.getLastColumn())
    .setBackground("#FFF9C4").setFontColor("#555");

  var guestName = String(data[targetRow-1][colMap.name] || "");
  var showDt    = String(data[targetRow-1][colMap.show] || "");

  return {
    success: true,
    message:
      "✅ キャンセル申請を受け付けました。\n\n" +
      "予約番号：" + resNo + "\n" +
      "お客様名：" + guestName + "\n" +
      "公演日時：" + showDt + "\n\n" +
      "運営が確認後、正式にキャンセルします。"
  };
}

// ============================================================
// 既存予約一覧のキャンセル列をチェックボックスに変換（1回だけ実行）
// ============================================================
function fixCancelCheckboxes() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("予約一覧");
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) { Logger.log("データがありません"); return; }

  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var cancelCol = -1;
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i]) === "キャンセル") { cancelCol = i + 1; break; }
  }
  if (cancelCol === -1) { Logger.log("キャンセル列が見つかりません"); return; }

  // データ行全体にチェックボックスを設定
  var range = sheet.getRange(2, cancelCol, lastRow - 1, 1);
  range.insertCheckboxes();

  // FALSEのままの行は未チェック状態を維持
  // TRUEになっている行はチェック済み状態を維持
  var values = range.getValues();
  for (var i = 0; i < values.length; i++) {
    if (values[i][0] !== true) values[i][0] = false;
  }
  range.setValues(values);

  Logger.log("✅ " + (lastRow - 1) + "行のキャンセル列をチェックボックスに変換しました");
}

// ============================================================
// 本予約確認メール送信（仮予約済みの予約に対して送信）
// ============================================================
function sendBookingEmails() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("予約一覧");
  var data  = sheet.getDataRange().getValues();
  var hdrs  = data[0];

  // ヘッダーで列を特定
  var col = {};
  for (var i = 0; i < hdrs.length; i++) {
    var h = String(hdrs[i]);
    if (h === "お名前")                  col.name    = i;
    if (h === "メールアドレス")           col.mail    = i;
    if (h.indexOf("公演") !== -1)        col.show    = i;
    if (h === "席種")                    col.seat    = i;
    if (h === "枚数")                    col.count   = i;
    if (h === "予約番号")                col.resNo   = i;
    if (h === "ステータス")              col.status  = i;
  }

  var sent = 0;
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (String(row[col.status]) !== "仮予約済み") continue;
    var mail = String(row[col.mail] || "").trim();
    if (!mail || mail.indexOf("@") === -1) continue;

    var name   = row[col.name]  || "";
    var show   = row[col.show]  || "";
    var seat   = row[col.seat]  || "";
    var count  = row[col.count] || "";
    var resNo  = row[col.resNo] || "";

    var subject = "「" + CONFIG.title + "」本予約確認のご連絡";
    var body =
      name + " 様\n\n" +
      "この度は " + CONFIG.title + " にご予約いただきありがとうございます。\n" +
      "以下の内容で本予約を承りました。\n\n" +
      "━━━━━━━━━━━━━━━━━━━━\n" +
      "予約番号：" + resNo + "\n" +
      "公演日時：" + show  + "（開場 " + doorsOpenTime(show) + "）\n" +
      "席種　　：" + seat  + "\n" +
      "枚数　　：" + toSeatCount(count) + "枚\n" +
      (getSeatPrice(seat) ? "チケット代：" + yenText(getSeatPrice(seat) * toSeatCount(count)) + "\n" : "") +
      "会場　　：" + CONFIG.venue + "\n" +
      "━━━━━━━━━━━━━━━━━━━━\n\n" +
      "当日は「予約番号」または「お名前」を受付スタッフにお伝えください。\n" +
      CONFIG.payment.ticket + "\n" +
      "予約番号：" + resNo + "\n\n" +
      "ご不明な点はお気軽にご連絡ください。\n\n" +
      MAIL_SIGNATURE;
    try {
      // 下書きとして保存（送信はしない）
      GmailApp.createDraft(mail, subject, body, mailOptions());
      sheet.getRange(i+1, col.status+1).setValue("本予約済み");
      sent++;
    } catch(err) {
      Logger.log("下書き作成エラー: " + mail + " / " + err.message);
    }
  }
  Logger.log("✅ " + sent + "件の下書きメールを作成し、ステータスを本予約済みに更新しました");
  return sent + "件の下書きメールを作成しました";
}

// ============================================================
// SETUP3：既存データを壊さずシートのヘッダー・書式を更新
// ============================================================
function setup_3_reservationSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // 予約一覧のヘッダーを更新（データ行は保持）
  var sheet = ss.getSheetByName("予約一覧");
  if (sheet) {
    var headers = [
      "タイムスタンプ","取り扱いキャスト","お名前","ふりがな",
      "メールアドレス","公演日時","席種","枚数","備考",
      "予約番号","ステータス","取り置きフラグ","決済方法","キャンセル"
    ];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    styleHeader(sheet.getRange(1, 1, 1, headers.length));

    // タイムスタンプか予約番号がある行だけをデータ行とみなす
    var allData = sheet.getDataRange().getValues();
    var cancelCol = headers.indexOf("キャンセル") + 1;
    var dataRows = [];
    // ヘッダーで予約番号列とタイムスタンプ列を特定
    var hdrsForCheck = allData[0];
    var tsIdx = 0, resNoIdx = 9; // デフォルト
    for (var hi = 0; hi < hdrsForCheck.length; hi++) {
      if (String(hdrsForCheck[hi]) === "タイムスタンプ") tsIdx = hi;
      if (String(hdrsForCheck[hi]) === "予約番号")      resNoIdx = hi;
    }
    for (var ri = 1; ri < allData.length; ri++) {
      if (allData[ri][tsIdx] || allData[ri][resNoIdx]) {
        dataRows.push(ri + 1); // 1-indexed行番号
      }
    }

    // チェックボックスをデータ行にのみ設定
    for (var di = 0; di < dataRows.length; di++) {
      var cell = sheet.getRange(dataRows[di], cancelCol);
      var val  = cell.getValue();
      cell.insertCheckboxes();
      if (val === true) cell.setValue(true);
    }

    // 空行のチェックボックスを削除（クリア）
    var totalRows = sheet.getLastRow();
    for (var ri = 2; ri <= totalRows; ri++) {
      var tsVal  = sheet.getRange(ri, 1).getValue();
      var resVal = sheet.getRange(ri, 10).getValue();
      if (!tsVal && !resVal) {
        sheet.getRange(ri, cancelCol).clearContent().clearDataValidations();
      }
    }
    Logger.log("✅ 予約一覧ヘッダーを更新しました（データ行: " + dataRows.length + "件）");
  }

  // 全受付表シートのチェックボックスを更新
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    var name = sheets[i].getName();
    if (name.indexOf("受付_") === 0) {
      var s = sheets[i];
      var lr = s.getLastRow();
      if (lr >= 5) {
        s.getRange(5, 8, lr-4, 1).insertCheckboxes();  // H列：現金
        s.getRange(5, 9, lr-4, 1).insertCheckboxes();  // I列：クレカ
        // J列（予約番号）の幅を1にして非表示化
        s.setColumnWidth(10, 1);
      }
      Logger.log("✅ " + name + " のチェックボックスを更新しました");
    }
  }

  // 全受付表を最新データで更新
  for (var i = 0; i < CONFIG.shows.length; i++) {
    try {
      updateSingleAttendanceSheet(ss, CONFIG.shows[i].dt);
      Logger.log("✅ 受付表更新: " + CONFIG.shows[i].dt);
    } catch(err) {
      Logger.log("受付表更新エラー: " + CONFIG.shows[i].dt + " / " + err.message);
    }
  }

  Logger.log("✅ SETUP3 完了：既存データを保持したまま書式・受付表を更新しました");
  Logger.log("次は setup_4_triggers() を実行してください。");
}

// ============================================================
// 固定予約番号を生成（通し連番、行移動・削除しても変わらない）
// 例）R-001, R-002 / T-001, T-002
// ============================================================
// ============================================================
// メール送信（送信元：CONFIG.mail.from）
// ============================================================

// GmailApp の送信オプション。from が「Send mail as」に登録されていなければ
// スクリプト実行アカウントから送り、返信先だけ from にする
function mailOptions() {
  var opts = { name: CONFIG.mail.senderName, replyTo: CONFIG.mail.from };
  var aliases = GmailApp.getAliases();
  if (aliases.indexOf(CONFIG.mail.from) !== -1) {
    opts.from = CONFIG.mail.from;
  } else {
    Logger.log("⚠️ " + CONFIG.mail.from + " が Gmail の送信元（Send mail as）に未登録のため、" +
      Session.getEffectiveUser().getEmail() + " から送信します（返信先は " + CONFIG.mail.from + "）");
  }
  return opts;
}

function sendMail(to, subject, body) {
  to = String(to || "").trim();
  if (!to || to.indexOf("@") === -1) return false;
  GmailApp.sendEmail(to, subject, withSignature(body), mailOptions());
  return true;
}

// 公演マスタの単価（スプシで変更されていればそちらを優先）
function getSeatPrice(seatType) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("公演マスタ");
  if (sheet) {
    var rows = sheet.getRange(7, 1, CONFIG.seatTypes.length, 2).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === String(seatType) && typeof rows[i][1] === "number") return rows[i][1];
    }
  }
  for (var i = 0; i < CONFIG.seatTypes.length; i++) {
    if (CONFIG.seatTypes[i].name === seatType) return CONFIG.seatTypes[i].price;
  }
  return 0;
}

function yenText(n) {
  return "¥" + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

// すべてのメールの最後に付ける署名（sendMail が自動で付ける）
var MAIL_SIGNATURE =
  "――――――――――――――\n" +
  "BSD presents 公演　宵牙狼  「家族の絆」 制作部\n" +
  "(同)萬屋天狼 イベント事業部\n" +
  "メール：info.tenrou.event@gmail.com\n" +
  "――――――――――――――";

function withSignature(body) {
  return String(body).replace(/\s+$/, "") + "\n\n" + MAIL_SIGNATURE;
}

function mailFooter() {
  return "\n※このメールは予約システムから自動送信しています。";
}

// フォーム送信時のメール：本予約ならご予約確定、満席ならキャンセル待ち受付
function sendReservationReceivedMail(response, reservationNo, waitlisted, late) {
  if (!CONFIG.mail.reservation) return;
  var a = {};
  var answers = response.getItemResponses();
  for (var i = 0; i < answers.length; i++) {
    a[answers[i].getItem().getTitle()] = answers[i].getResponse();
  }
  var r = {
    mail: a["メールアドレス"], name: a["お名前"] || "", show: a["ご希望の公演日時"] || "",
    seat: a["席種"] || "", count: toSeatCount(a["枚数"]), resNo: reservationNo, cast: a["取り扱いキャスト"] || ""
  };
  r.late = !!late;
  if (waitlisted) sendFullRejectMail(r);
  else sendBookingConfirmedMail(r, false);
}

function reservationDetailText(r) {
  var price = getSeatPrice(r.seat);
  var count = toSeatCount(r.count);
  return "━━━━━━━━━━━━━━━━━━━━\n" +
    "予約番号　：" + r.resNo + "\n" +
    "公演日時　：" + r.show + "（開場 " + doorsOpenTime(r.show) + "）\n" +
    "席種　　　：" + r.seat + "\n" +
    "枚数　　　：" + count + "枚\n" +
    (price ? "チケット代：" + yenText(price * count) + "（" + yenText(price) + " × " + count + "枚）\n" : "") +
    "取り扱い　：" + String(r.cast || "").replace(/\s*【.+】/, "") + "\n" +
    "会場　　　：" + CONFIG.venue + "\n" +
    "━━━━━━━━━━━━━━━━━━━━\n\n";
}

// 取り込みが遅れた予約のメールに入れるお詫び文（r.late のときだけ）
function lateApologyText(r) {
  return r && r.late ? "システムの不具合によりお申し込みの受付処理が遅れ、ご連絡が大変遅くなりましたことを深くお詫び申し上げます。\n\n" : "";
}

// ご予約確定（本予約）メール。promoted=true はキャンセル待ちからの繰り上げ
function sendBookingConfirmedMail(r, promoted) {
  var body =
    r.name + " 様\n\n" +
    "この度は「" + CONFIG.title + "」にご予約いただき、誠にありがとうございます。\n" +
    lateApologyText(r) +
    (promoted ? "お待たせいたしました。キャンセル待ちでお申し込みのお席が確保できましたので、\n以下の内容でご予約が確定しました（本予約）。\n\n"
              : "以下の内容でご予約が確定しました（本予約）。\n\n") +
    reservationDetailText(r) +
    "当日は受付で「予約番号」または「お名前」をお伝えください。\n" +
    CONFIG.payment.ticket + "\n" +
    "開場は開演の" + CONFIG.doorsOpenMinutes + "分前です。\n" +
    CONFIG.payment.goods + "\n\n" +
    "ご予約内容の変更・キャンセルは、このメールへの返信または取り扱いキャストまでご連絡ください。\n" +
    mailFooter();
  sendMail(r.mail, "【" + CONFIG.title + "】ご予約確定のお知らせ（予約番号 " + r.resNo + "）", body);
}

// 満席のためお受けできなかったお申し込みへのメール（キャンセル待ちは受け付けない）
function sendFullRejectMail(r) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("予約一覧");
  var others = CONFIG.shows.filter(function(s){ return !showEnded(s.dt) && !sameShow(s.dt, r.show); }).map(function(s){
    return "・" + s.dt + "　" + seatAvailabilityLine(sheet, s.dt);
  }).filter(function(l){ return l.indexOf("残り") !== -1; });
  var body =
    r.name + " 様\n\n" +
    "この度は「" + CONFIG.title + "」にお申し込みいただき、誠にありがとうございます。\n" +
    "大変申し訳ございませんが、お申し込みの公演・席種はお申し込みの時点で満席となっていたため、ご予約をお受けできませんでした。\n" +
    "（キャンセル待ちの受付は行っておりません。このお申し込みでご予約は確定しておりません）\n\n" +
    "━━━━━━━━━━━━━━━━━━━━\n" +
    "公演日時：" + r.show + "\n" +
    "席種　　：" + r.seat + " × " + toSeatCount(r.count) + "枚\n" +
    "この公演の残席：" + seatAvailabilityLine(sheet, r.show) + "\n" +
    "━━━━━━━━━━━━━━━━━━━━\n\n" +
    (others.length ? "お席に空きのあるほかの公演（" + Utilities.formatDate(new Date(), "Asia/Tokyo", "M/d HH:mm") + " 時点）\n" + others.join("\n") + "\n\n" +
                     "ご希望の場合は、お手数ですが予約フォームから改めてお申し込みください。\n" : "") +
    "ご不明な点は、このメールへの返信または取り扱いキャストまでご連絡ください。\n" +
    mailFooter();
  sendMail(r.mail, "【" + CONFIG.title + "】満席のためご予約をお受けできませんでした（" + r.show + "）", body);
}

// キャンセル待ち（仮予約）受付メール
function sendWaitlistMail(r) {
  var body =
    r.name + " 様\n\n" +
    "この度は「" + CONFIG.title + "」にお申し込みいただき、誠にありがとうございます。\n" +
    lateApologyText(r) +
    "ご希望の公演・席種はただいま満席のため、キャンセル待ち（仮予約）として受け付けました。\n" +
    "お席が空き次第、お申し込み順に「ご予約確定」のメールをお送りします。\n" +
    "※ご予約確定のメールが届くまでは、ご予約は確定しておりません。\n\n" +
    reservationDetailText(r) +
    "キャンセル待ちの取り消しは、このメールへの返信または取り扱いキャストまでご連絡ください。\n" +
    mailFooter();
  sendMail(r.mail, "【" + CONFIG.title + "】キャンセル待ち受付のお知らせ（受付番号 " + r.resNo + "）", body);
}

// キャンセル受付メール：予約一覧でキャンセルを確定したとき
function sendCancelMail(mail, name, resNo, showDt, seat, count) {
  if (!CONFIG.mail.cancel) return;
  var body =
    name + " 様\n\n" +
    "「" + CONFIG.title + "」の以下のご予約のキャンセルを承りました。\n\n" +
    "━━━━━━━━━━━━━━━━━━━━\n" +
    "予約番号：" + resNo + "\n" +
    "公演日時：" + showDt + "\n" +
    (seat  ? "席種　　：" + seat + "\n" : "") +
    (count ? "枚数　　：" + toSeatCount(count) + "枚\n" : "") +
    "━━━━━━━━━━━━━━━━━━━━\n\n" +
    "またのご来場を心よりお待ちしております。\n" +
    mailFooter();
  sendMail(mail, "【" + CONFIG.title + "】ご予約キャンセルのお知らせ（予約番号 " + resNo + "）", body);
}

function generateReservationNo(prefix) {
  var props   = PropertiesService.getScriptProperties();
  var key     = "resNo_" + prefix;
  var counter = parseInt(props.getProperty(key) || "0") + 1;
  props.setProperty(key, String(counter));

  var pad3 = function(n){ var s=String(n); while(s.length<3) s="0"+s; return s; };
  return prefix + "-" + pad3(counter);
  // 例）R-001, R-002, T-001
}

// ============================================================
// 受付表の検索機能（予約番号 or お名前で検索）
// ============================================================
function searchAttendance(showDt, query) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetName = "受付_" + showDt.replace(/[\/:() ]/g,"").replace(/\u3000/g,"");
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return;

  var lastRow = sheet.getLastRow();
  if (lastRow < 5) return;

  var data = sheet.getRange(5, 1, lastRow-4, 11).getValues();
  query = String(query || "").trim().toLowerCase();

  // 全行を表示
  if (!query) {
    sheet.showRows(5, lastRow-4);
    return;
  }

  // 検索：B列(予約番号) or C列(お名前) or D列(ふりがな)
  for (var i = 0; i < data.length; i++) {
    var resNo  = String(data[i][1] || "").toLowerCase();
    var name   = String(data[i][2] || "").toLowerCase();
    var kana   = String(data[i][3] || "").toLowerCase();
    var matched = resNo.indexOf(query) !== -1 || name.indexOf(query) !== -1 || kana.indexOf(query) !== -1;
    if (matched) {
      sheet.showRows(i + 5);
    } else {
      sheet.hideRows(i + 5);
    }
  }
}

// 受付表を予約番号順にソート（デフォルト）
function sortAttendanceByResNo(showDt) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetName = "受付_" + showDt.replace(/[\/:() ]/g,"").replace(/\u3000/g,"");
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  if (lastRow < 6) return;

  // 5行目以降をB列(予約番号)で昇順ソート
  var range = sheet.getRange(5, 1, lastRow-4, 11);
  range.sort({column: 2, ascending: true});

  // 番号を振り直す
  for (var i = 0; i < lastRow-4; i++) {
    sheet.getRange(5+i, 1).setValue(i+1);
  }
  Logger.log("✅ 予約番号順にソートしました: " + sheetName);
}

// 受付表をふりがな順にソート
function sortAttendanceByKana(showDt) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetName = "受付_" + showDt.replace(/[\/:() ]/g,"").replace(/\u3000/g,"");
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  if (lastRow < 6) return;

  // D列(ふりがな)で昇順ソート
  var range = sheet.getRange(5, 1, lastRow-4, 11);
  range.sort({column: 4, ascending: true});

  // 番号を振り直す
  for (var i = 0; i < lastRow-4; i++) {
    sheet.getRange(5+i, 1).setValue(i+1);
  }
  Logger.log("✅ ふりがな順にソートしました: " + sheetName);
}

// 全公演の受付表を予約番号順にソート（一括）
function sortAllAttendanceByResNo() {
  for (var i = 0; i < CONFIG.shows.length; i++) {
    sortAttendanceByResNo(CONFIG.shows[i].dt);
  }
  Logger.log("✅ 全公演の受付表を予約番号順にソートしました");
}

// 全公演の受付表をふりがな順にソート（一括）
function sortAllAttendanceByKana() {
  for (var i = 0; i < CONFIG.shows.length; i++) {
    sortAttendanceByKana(CONFIG.shows[i].dt);
  }
  Logger.log("✅ 全公演の受付表をふりがな順にソートしました");
}

// ============================================================
// 受付アプリ用関数
// ============================================================

// 公演一覧と予約件数を取得
function getCheckinData() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var resSheet = ss.getSheetByName("予約一覧");
  var resData  = resSheet.getDataRange().getValues();
  var resHdrs  = resData[0];

  // ヘッダーで列を特定
  var col = {};
  for (var i = 0; i < resHdrs.length; i++) {
    var h = String(resHdrs[i]);
    if (h.indexOf("公演") !== -1)   col.show   = i;
    if (h === "ステータス")          col.status = i;
    if (h === "枚数")                col.count  = i;
  }

  // 公演ごとの予約人数（枚数の合計）と件数を集計（受付アプリは人数で統一）
  var shows = CONFIG.shows.map(function(s) {
    var people = 0, count = 0;
    for (var i = 1; i < resData.length; i++) {
      if (!sameShow(resData[i][col.show], s.dt) || !countsAsSeat(resData[i][col.status])) continue;
      people += col.count !== undefined ? toSeatCount(resData[i][col.count]) : 1;
      count++;
    }
    return { dt: s.dt, cap: s.cap, reserved: people, reservedCount: count };
  });

  return { shows: shows };
}

// 特定公演の予約一覧を取得（受付アプリ用）
function getReservationsForCheckin(showDt) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("予約一覧");
  var data  = sheet.getDataRange().getValues();
  var hdrs  = data[0];

  // ヘッダーで列を特定
  var col = {};
  for (var i = 0; i < hdrs.length; i++) {
    var h = String(hdrs[i]);
    if (h.indexOf("キャスト") !== -1)    col.cast    = i;
    if (h === "お名前")                  col.name    = i;
    if (h === "ふりがな")                col.kana    = i;
    if (h.indexOf("公演") !== -1)        col.show    = i;
    if (h === "席種")                    col.seat    = i;
    if (h === "枚数")                    col.count   = i;
    if (h === "備考")                    col.note    = i;
    if (h === "予約番号")                col.resNo   = i;
    if (h === "ステータス")              col.status  = i;
    if (h === "決済方法")                col.payment = i;
  }

  var reservations = [], priceCache = {};
  var priceOf = function(seat){ seat = String(seat || ""); if (!(seat in priceCache)) priceCache[seat] = getSeatPrice(seat) || 0; return priceCache[seat]; };
  for (var i = 1; i < data.length; i++) {
    var row    = data[i];
    var rowDt  = String(row[col.show] || "").trim();
    // スペース揺れを吸収
    if (rowDt !== showDt && rowDt.replace(/\s/g,"") !== showDt.replace(/\s/g,"")) continue;

    var status = String(row[col.status] || "仮予約済み");
    var resNo  = String(row[col.resNo]  || "");
    if (!resNo) continue;

    // 決済方法からpayMethodを推定
    var payMethod = null;
    var payment = String(row[col.payment] || "");
    if (status === "受付済み") {
      payMethod = payment.indexOf("クレカ") !== -1 ? "credit" : "cash";
    }

    reservations.push({
      resNo:    resNo,
      name:     row[col.name]   || "",
      kana:     row[col.kana]   || "",
      cast:     String(row[col.cast] || "").replace(/\s*【[^】]*】/, ""),
      seats:    row[col.count]  || 0,
      seatType: row[col.seat]   || "",
      price:    priceOf(row[col.seat]),   // 1枚あたりのチケット代（現金の集計用）
      note:     row[col.note]   || "",
      status:   status,
      payMethod: payMethod
    });
  }

  // 予約番号順にソート
  reservations.sort(function(a,b){ return String(a.resNo).localeCompare(String(b.resNo), "ja"); });

  return { reservations: reservations };
}

// 受付処理（受付アプリから呼び出し）
function processCheckin(resNo, payMethod, showDt) {
  try {
    var ss    = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("予約一覧");
    var data  = sheet.getDataRange().getValues();
    var hdrs  = data[0];

    // ヘッダーで列を特定
    var col = {};
    for (var i = 0; i < hdrs.length; i++) {
      var h = String(hdrs[i]);
      if (h === "予約番号") col.resNo   = i;
      if (h === "ステータス") col.status = i;
      if (h === "決済方法")   col.payment = i;
    }

    // 予約番号で行を検索
    var targetRow = -1;
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][col.resNo]) === String(resNo)) {
        targetRow = i + 1;
        break;
      }
    }
    if (targetRow === -1) return { success: false, retry: false, error: "予約番号が見つかりません: " + resNo };

    // ステータスと決済方法を更新し、書き込めたか読み直して確かめる
    sheet.getRange(targetRow, col.status  + 1).setValue("受付済み");
    sheet.getRange(targetRow, col.payment + 1).setValue(payMethod === "cash" ? "現金" : "クレカ");
    SpreadsheetApp.flush();
    if (String(sheet.getRange(targetRow, col.status + 1).getValue()) !== "受付済み") return { success: false, retry: true, error: "書き込みを確認できませんでした" };

    // 受付表シートのチェックボックスも更新（失敗しても受付の記録は成功扱い。受付表は1時間ごとにも作り直される）
    try { updateAttendanceCheckin(ss, showDt, resNo, payMethod); } catch (err) { Logger.log("受付表の更新エラー: " + err.message); }

    return { success: true };
  } catch(e) {
    return { success: false, retry: true, error: e.message };   // 一時的なエラー（混雑・タイムアウト）は送り直せば記録される
  }
}

// 受付取り消し（受付アプリから呼び出し）
function undoCheckin(resNo, showDt) {
  try {
    var ss    = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("予約一覧");
    var data  = sheet.getDataRange().getValues();
    var hdrs  = data[0];

    var col = {};
    for (var i = 0; i < hdrs.length; i++) {
      var h = String(hdrs[i]);
      if (h === "予約番号")  col.resNo   = i;
      if (h === "ステータス") col.status  = i;
      if (h === "決済方法")   col.payment = i;
    }

    var targetRow = -1;
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][col.resNo]) === String(resNo)) {
        targetRow = i + 1;
        break;
      }
    }
    if (targetRow === -1) return { success: false, retry: false, error: "予約番号が見つかりません" };

    sheet.getRange(targetRow, col.status  + 1).setValue("本予約済み");
    sheet.getRange(targetRow, col.payment + 1).setValue("");
    SpreadsheetApp.flush();

    // 受付表シートのチェックボックスをOFF（失敗しても取り消しの記録は成功扱い）
    try { updateAttendanceCheckin(ss, showDt, resNo, null); } catch (err) { Logger.log("受付表の更新エラー: " + err.message); }

    return { success: true };
  } catch(e) {
    return { success: false, retry: true, error: e.message };
  }
}

// 受付表シートのチェックボックスを受付アプリと同期
function updateAttendanceCheckin(ss, showDt, resNo, payMethod) {
  if (!showDt) return;
  var sheetName = "受付_" + showDt.replace(/[\/:() ]/g,"").replace(/\u3000/g,"");
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return;

  var lastRow = sheet.getLastRow();
  if (lastRow < 5) return;

  // B列（予約番号）で行を検索
  var data = sheet.getRange(5, 1, lastRow-4, 11).getValues();
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][1]) === String(resNo)) {
      var row = i + 5;
      if (payMethod === "cash") {
        sheet.getRange(row, 9).setValue(true);   // I列:現金ON
        sheet.getRange(row, 10).setValue(false);  // J列:クレカOFF
      } else if (payMethod === "credit") {
        sheet.getRange(row, 9).setValue(false);  // I列:現金OFF
        sheet.getRange(row, 10).setValue(true);  // J列:クレカON
      } else {
        // 取り消し
        sheet.getRange(row, 9).setValue(false);
        sheet.getRange(row, 10).setValue(false);
      }
      // 行の背景色を更新
      var bg = payMethod ? "#E8F5E9" : "#E3F2FD";
      sheet.getRange(row, 1, 1, 11).setBackground(bg);
      break;
    }
  }
}

#!/usr/bin/env python3
"""STORES の注文CSV（order_*.csv）から、クリックポスト「まとめ申込」用のCSVと発送一覧を作る。

使い方:
  python3 stores_to_clickpost.py order_YYYYMMDDHHMM.csv 出力フォルダ

出力:
  clickpost_01.csv, clickpost_02.csv, ...  … まとめ申込にそのままアップロードする CSV（Shift-JIS・1ファイル40件まで）
  発送一覧.csv                              … 封入チェック用（1行＝1通。同じお届け先の注文はまとめて1通）
  要確認.txt                                … 文字数オーバー・Shift-JIS にない文字などの注意

クリックポスト まとめ申込の仕様（公式「まとめ申込 詳細フロー」より）
  A お届け先郵便番号【必須】 ハイフンなし7桁 or ハイフンあり8桁
  B お届け先氏名【必須】     敬称を除き 全角20文字/半角40文字以内（Amazon でログインする場合は 全角15文字/半角30文字以内）
  C お届け先敬称             「様」または「御中」
  D〜G お届け先住所1〜4行目【いずれか必須】 各 全角20文字/半角40文字以内
  H 内容品【必須】           全角15文字/半角30文字以内
  ファイル形式 CSV・文字コード Shift-JIS・1回のアップロードは40件まで・1行目（ヘッダー）は変えない

個人情報（住所・氏名）を含むファイルを作るので、出力先は共有範囲を絞ったフォルダにすること。
このスクリプト自体には個人情報を書かない。
"""
import csv
import os
import re
import sys
import unicodedata
from collections import OrderedDict

HEADER = ["お届け先郵便番号", "お届け先氏名", "お届け先敬称", "お届け先住所1行目",
          "お届け先住所2行目", "お届け先住所3行目", "お届け先住所4行目", "内容品"]
NAME_MAX = 30      # 半角換算。Yahoo は 40 だが、Amazon でも通るよう 30（全角15文字）に合わせる
ADDR_MAX = 40      # 半角換算（全角20文字）
ITEM_MAX = 30      # 半角換算（全角15文字）
PER_FILE = 40

# 商品名 → 内容品の短い名前
ITEM_SHORT = [("スペシャル応援セット", "ブロマイド"), ("応援ブロマイド", "ブロマイド"),
              ("ブロマイド", "ブロマイド"), ("アクリルスタンド", "アクスタ"), ("お祝い札", "お祝い札")]


def width(s):
    """クリックポストの文字数の数え方：全角＝2、半角＝1"""
    return sum(2 if unicodedata.east_asian_width(c) in "WFA" else 1 for c in s)


def cut(s, limit):
    out = ""
    for c in s:
        if width(out + c) > limit:
            break
        out += c
    return out


def wrap_address(text, limit=ADDR_MAX, lines=4):
    """住所を各行 limit 以内に分ける。空白の位置で区切れるときは空白で区切る"""
    text = re.sub(r"\s+", " ", text.strip())
    parts, cur = [], ""
    for token in re.split(r"(\s)", text):
        if token == " ":
            if cur and width(cur) < limit:
                cur += " "
            continue
        while token:
            room = limit - width(cur)
            take = cut(token, room)
            if not take:            # 今の行に入らない → 改行
                parts.append(cur.rstrip())
                cur = ""
                continue
            cur += take
            token = token[len(take):]
            if token:
                parts.append(cur.rstrip())
                cur = ""
    if cur.strip():
        parts.append(cur.rstrip())
    ok = len(parts) <= lines
    return (parts + [""] * lines)[:lines], ok


def zip7(z):
    d = re.sub(r"\D", "", unicodedata.normalize("NFKC", z or ""))
    return d[:3] + "-" + d[3:] if len(d) == 7 else d


def short_item(name):
    for key, short in ITEM_SHORT:
        if key in name:
            return short
    return "グッズ"


def sjis_ok(s):
    try:
        s.encode("cp932")
        return True
    except UnicodeEncodeError:
        return False


def read_orders(path):
    raw = open(path, "rb").read()
    for enc in ("utf-8-sig", "cp932"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    return list(csv.DictReader(text.splitlines()))


def main(src, outdir):
    rows = read_orders(src)
    os.makedirs(outdir, exist_ok=True)
    parcels = OrderedDict()
    for r in rows:
        if r.get("決済ステータス") and r["決済ステータス"] != "決済済み":
            continue
        name = (r.get("氏(配送先)", "") + " " + r.get("名(配送先)", "")).strip()
        addr = (r.get("都道府県(配送先)", "") + r.get("住所(配送先)", "")).strip()
        zp = zip7(r.get("郵便番号(配送先)", ""))
        key = (zp, re.sub(r"\s", "", addr), re.sub(r"\s", "", name))
        p = parcels.setdefault(key, {"zip": zp, "name": name, "addr": addr, "orders": [], "items": [],
                                     "tel": r.get("電話番号(配送先)", ""), "mail": r.get("メールアドレス", "")})
        if r["オーダー番号"] not in p["orders"]:
            p["orders"].append(r["オーダー番号"])
        p["items"].append((r.get("バリエーション名", ""), r.get("アイテム名", ""), r.get("個数", "1")))

    warn, cp_rows, list_rows = [], [], []
    for i, p in enumerate(parcels.values(), 1):
        nm = p["name"]
        if width(nm) > NAME_MAX:
            warn.append(f"{i}通目 氏名が長いため切り詰めました：{nm}")
            nm = cut(nm, NAME_MAX)
        lines, ok = wrap_address(p["addr"])
        if not ok:
            warn.append(f"{i}通目 住所が4行に収まりません。手で調整してください：{p['addr']}")
        kinds = []
        for _, item, _ in p["items"]:
            k = short_item(item)
            if k not in kinds:
                kinds.append(k)
        content = cut("・".join(kinds), ITEM_MAX)
        row = [p["zip"], nm, "様"] + lines + [content]
        for v in row:
            if not sjis_ok(v):
                warn.append(f"{i}通目 Shift-JIS にない文字があります（そのままでは取り込めません）：{v}")
        if len(re.sub(r"\D", "", p["zip"])) != 7:
            warn.append(f"{i}通目 郵便番号が7桁ではありません：{p['zip']}")
        cp_rows.append(row)
        detail = " / ".join(f"{cast}：{item.replace('舞台「家族の絆」', '').strip()}×{qty}" for cast, item, qty in p["items"])
        list_rows.append([i, " ".join(p["orders"]), p["name"], p["zip"], p["addr"], content, len(p["items"]), detail, "", ""])

    files = []
    for n in range(0, len(cp_rows), PER_FILE):
        fn = os.path.join(outdir, f"clickpost_{n // PER_FILE + 1:02d}.csv")
        with open(fn, "w", encoding="cp932", errors="replace", newline="") as f:
            w = csv.writer(f, lineterminator="\r\n")
            w.writerow(HEADER)
            w.writerows(cp_rows[n:n + PER_FILE])
        files.append(fn)
    with open(os.path.join(outdir, "発送一覧.csv"), "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["通番", "注文番号", "お届け先氏名", "郵便番号", "住所", "内容品（ラベル）", "点数", "封入する商品（キャスト：商品×個数）", "封入チェック", "投函チェック"])
        w.writerows(list_rows)
    with open(os.path.join(outdir, "要確認.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(warn) if warn else "要確認の項目はありません。\n")
    print(f"注文 {len({o for p in parcels.values() for o in p['orders']})} 件 → 発送 {len(cp_rows)} 通（同じお届け先はまとめました）")
    print("CSV：", ", ".join(os.path.basename(x) for x in files))
    print("要確認：", len(warn), "件")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "clickpost_out")

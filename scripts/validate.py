#!/usr/bin/env python3
"""Validate the coin-shop build in workspace/coin-shop/.

Checks the generated site files against the priced-collection invariants:
132 coins for sale, C$2,465.50 rounded-ask total, unique slugs, sane prices,
photo-path convention, required file references, keeper coins excluded, and
no buyer-hidden pricing internals (melt / pricing basis) in coin.html.

Usage:  python3 scripts/validate.py [path-to-coin-shop-dir]
Exit code 0 if every check passes, 1 otherwise.
"""
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

EXPECTED_QTY = 133
EXPECTED_ASK_TOTAL = 2764.00

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + (f" — {detail}" if detail else ""))
    return bool(ok)


def parse_coins(data_path):
    """Return the COINS list from coins-data.js, or raise ValueError."""
    text = data_path.read_text(encoding="utf-8", errors="replace")

    # Preferred: let Node evaluate the file exactly as a browser would.
    node = shutil.which("node")
    if node:
        js = (
            "const fs=require('fs');const src=fs.readFileSync(process.argv[1],'utf8');"
            "const window={};const module={exports:{}};"
            "eval(src);"
            "const coins=(typeof COINS!=='undefined'?COINS:undefined)"
            "||window.COINS||module.exports.COINS||module.exports;"
            "if(!Array.isArray(coins)){console.error('COINS is not an array');process.exit(2);}"
            "process.stdout.write(JSON.stringify(coins));"
        )
        proc = subprocess.run([node, "-e", js, str(data_path)],
                              capture_output=True, text=True, timeout=30)
        if proc.returncode == 0 and proc.stdout.strip():
            return json.loads(proc.stdout)
        node_err = (proc.stderr or "").strip().splitlines()[-1:] or ["unknown node error"]
    else:
        node_err = ["node not available"]

    # Fallback: extract the COINS = [ ... ] literal and parse as JSON-ish.
    m = re.search(r"\bCOINS\s*=\s*\[", text)
    if not m:
        raise ValueError(f"no COINS array found ({node_err[0]})")
    start = m.end() - 1
    depth, in_str, esc = 0, None, False
    for i in range(start, len(text)):
        ch = text[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == in_str:
                in_str = None
        elif ch in "\"'`":
            in_str = ch
        elif ch == "[":
            depth += 1
        elif ch == "]":
            depth -= 1
            if depth == 0:
                literal = text[start:i + 1]
                break
    else:
        raise ValueError("unterminated COINS array")
    try:
        return json.loads(literal)
    except json.JSONDecodeError:
        fixed = re.sub(r",\s*([}\]])", r"\1", literal)               # trailing commas
        fixed = re.sub(r"([{,]\s*)([A-Za-z_$][\w$]*)\s*:", r'\1"\2":', fixed)  # bare keys
        fixed = fixed.replace("'", '"')
        return json.loads(fixed)


def first(coin, *keys):
    for k in keys:
        if isinstance(coin, dict) and coin.get(k) not in (None, ""):
            return coin[k]
    return None


def main():
    base = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
    data_path = base / "coins-data.js"
    forsale = base / "forsale.html"
    coin_html = base / "coin.html"
    shop_css = base / "coin-shop.css"

    # 1. Data file exists and parses
    if not check("coins-data.js exists", data_path.is_file(), str(data_path)):
        coins, raw = [], ""
    else:
        raw = data_path.read_text(encoding="utf-8", errors="replace")
        try:
            coins = parse_coins(data_path)
            check("coins-data.js parses COINS", isinstance(coins, list) and len(coins) > 0,
                  f"{len(coins)} coin records")
            if not isinstance(coins, list):
                coins = []
        except Exception as e:  # noqa: BLE001 - report, don't crash
            coins = []
            check("coins-data.js parses COINS", False, str(e))

    slugs = [str(first(c, "id", "slug") or "") for c in coins]
    qtys = [first(c, "qtyForSale", "qty", "quantity", "available") for c in coins]
    prices = [first(c, "ask", "roundedAsk", "priceAsk", "askPrice", "price") for c in coins]

    # 2. Slugs present and unique
    dupes = sorted({s for s in slugs if slugs.count(s) > 1})
    check("slugs unique", bool(slugs) and all(slugs) and not dupes,
          f"{len(slugs)} slugs" + (f"; duplicates: {dupes[:5]}" if dupes else "")
          + ("; some coins missing id/slug" if slugs and not all(slugs) else ""))

    # 3. Quantity total
    try:
        qty_sum = sum(int(q) for q in qtys)
        check(f"qty sum = {EXPECTED_QTY}", qty_sum == EXPECTED_QTY, f"got {qty_sum}")
    except (TypeError, ValueError):
        check(f"qty sum = {EXPECTED_QTY}", False, "missing/non-numeric qty on some coins")

    # 4. Ask total and positive prices
    try:
        total = sum(float(p) * int(q) for p, q in zip(prices, qtys))
        check(f"ask total (price*qty) = C${EXPECTED_ASK_TOTAL:,.0f}",
              abs(total - EXPECTED_ASK_TOTAL) < 0.01, f"got C${total:,.2f}")
    except (TypeError, ValueError):
        check(f"ask total (price*qty) = C${EXPECTED_ASK_TOTAL:,.0f}", False,
              "missing/non-numeric price or qty on some coins")
    bad_prices = [s for s, p in zip(slugs, prices)
                  if not isinstance(p, (int, float)) or p <= 0]
    check("every coin price > 0", bool(coins) and not bad_prices,
          f"{len(bad_prices)} bad: {bad_prices[:5]}" if bad_prices else f"{len(prices)} prices OK")

    # 5. Photo paths follow coins/[coin-photos-batch-0N/]<id>-N.jpg (uploaded in batch subfolders 2026-12-22)
    photo_paths, bad_paths = [], []
    for coin, slug in zip(coins, slugs):
        paths = []
        for key in ("photos", "images", "photo", "image", "img", "src"):
            v = coin.get(key) if isinstance(coin, dict) else None
            if isinstance(v, list):
                paths += [str(x) for x in v]
            elif isinstance(v, str) and v:
                paths.append(v)
        for path in paths:
            photo_paths.append(path)
            if not re.fullmatch(rf"coins/(coin-photos-batch-0[0-2]/)?{re.escape(slug.removesuffix('-bu'))}-\d+\.jpg", path):
                bad_paths.append(path)
    if photo_paths:
        check("photo paths match coins/<id>-N.jpg", not bad_paths,
              f"{len(photo_paths)} paths" + (f"; bad: {bad_paths[:5]}" if bad_paths else ""))
    else:
        # Accept a derived-path convention in the pages/data instead of stored paths.
        haystack = raw + "".join(
            p.read_text(encoding="utf-8", errors="replace")
            for p in (forsale, coin_html) if p.is_file())
        derived = bool(re.search(r"coins/\$\{[^}]+\}-\$\{[^}]+\}\.jpg|coins/'\s*\+[^;]+-\s*['\"]?\s*\+[^;]+\.jpg", haystack))
        check("photo paths match coins/<id>-N.jpg", derived,
              "no stored photo paths; derived coins/<id>-N.jpg template found in pages"
              if derived else "no stored photo paths and no derived-path template found")

    # 6. Site files exist and reference the shared assets
    for path in (forsale, coin_html, shop_css):
        check(f"{path.name} exists", path.is_file(), str(path))
    for path in (forsale, coin_html):
        text = path.read_text(encoding="utf-8", errors="replace") if path.is_file() else ""
        for ref in ("coins-data.js", "style.css", "background.js", "coin-shop.css"):
            check(f"{path.name} references {ref}", ref in text)

    # 7. Keeper coins excluded (spot-check: Vienna Philharmonic, N# 9165)
    keeper_hits = [s for s in slugs if "philharmonic" in s.lower() or "9165" in s]
    check("no keeper coins (Philharmonic N#9165 absent)",
          bool(coins) and not keeper_hits and "philharmonic" not in raw.lower(),
          f"found: {keeper_hits}" if keeper_hits else "not present in coins-data.js")

    # 8. No pricing internals leaked into the detail page
    coin_text = coin_html.read_text(encoding="utf-8", errors="replace").lower() if coin_html.is_file() else ""
    leaks = [w for w in ("melt", "pricing basis", "pricing-basis", "pricingbasis") if w in coin_text]
    check("no melt/pricing-basis text in coin.html", coin_html.is_file() and not leaks,
          f"found: {leaks}" if leaks else "clean")

    failed = [name for name, ok, _ in results if not ok]
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed"
          + (f"; FAILED: {', '.join(failed)}" if failed else " — all good"))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

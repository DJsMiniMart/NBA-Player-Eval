"""Trades this season (data/trades.json), for the trade pop-up on The Morning Press.

ESPN's transaction log lists a trade once per team, often only from one side, so this:
  - groups each trade's lines (both teams' sides when ESPN has them)
  - adds Basketball-Reference's write-up of the whole deal once it's posted there (a few days later)
  - finds the players in it (matched against the player index)
  - keeps every ESPN story about it as it comes out (stories drop out of ESPN's feed within days, so they're saved
    here), plus the opening paragraphs of the main one, which spell out the terms

Run hourly with the lines update and again every morning. Each part is optional: what can't be fetched is kept."""
import datetime as dt
import html as htmlmod
import json
import os
import re
import time

from espn_games import SITE, get_json, load, save, tri

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "data", "trades.json")
MORNING = os.path.join(HERE, "data", "morning.json")
INDEX = os.path.join(HERE, "data", "players", "index.json")
BBR = "https://www.basketball-reference.com"
STORY = "https://content.core.api.espn.com/v1/sports/news/{}"
NEWS_PER_TRADE = 10

TEAM_WORDS = {   # code -> phrases ESPN and Basketball-Reference use for the team
    "ATL": ["Atlanta", "Hawks"], "BOS": ["Boston", "Celtics"], "BKN": ["Brooklyn", "Nets"], "CHA": ["Charlotte", "Hornets"],
    "CHI": ["Chicago", "Bulls"], "CLE": ["Cleveland", "Cavaliers", "Cavs"], "DAL": ["Dallas", "Mavericks", "Mavs"],
    "DEN": ["Denver", "Nuggets"], "DET": ["Detroit", "Pistons"], "GSW": ["Golden State", "Warriors"],
    "HOU": ["Houston", "Rockets"], "IND": ["Indiana", "Pacers"], "LAC": ["LA Clippers", "L.A. Clippers", "Clippers"],
    "LAL": ["Los Angeles Lakers", "L.A. Lakers", "Lakers"], "MEM": ["Memphis", "Grizzlies"], "MIA": ["Miami", "Heat"],
    "MIL": ["Milwaukee", "Bucks"], "MIN": ["Minnesota", "Timberwolves", "Wolves"], "NOP": ["New Orleans", "Pelicans"],
    "NYK": ["New York", "Knicks"], "OKC": ["Oklahoma City", "Thunder"], "ORL": ["Orlando", "Magic"],
    "PHI": ["Philadelphia", "76ers", "Sixers"], "PHX": ["Phoenix", "Suns"], "POR": ["Portland", "Trail Blazers", "Blazers"],
    "SAC": ["Sacramento", "Kings"], "SAS": ["San Antonio", "Spurs"], "TOR": ["Toronto", "Raptors"], "UTA": ["Utah", "Jazz"],
    "WAS": ["Washington", "Wizards"],
}
TEAM_RE = {c: re.compile(r"\b(" + "|".join(re.escape(w) for w in ws) + r")\b") for c, ws in TEAM_WORDS.items()}
TRADE_WORDS = re.compile(r"\b(trade[sd]?|trading|acquir\w+|deal|sends?|sent|swap\w*|land\w*|ship\w*)\b", re.I)


def teams_in(text):
    t = text or ""
    found = [c for c, rx in TEAM_RE.items() if rx.search(t)]
    if "LAL" in found and "LAC" in found and not re.search(r"Lakers", t):
        found.remove("LAL")
    return found


def fold(s):
    import unicodedata
    s = unicodedata.normalize("NFD", s or "")
    return re.sub(r"[^a-z ]", "", "".join(ch for ch in s if unicodedata.category(ch) != "Mn").lower().replace("’", "'").replace("-", " "))


def name_index():
    """Folded full name -> (player id, name), for players active in the last few seasons."""
    idx = load(INDEX, []) or []
    out = {}
    for row in idx:
        pid, name, _, last = row[0], row[1], row[2], row[3]
        if last and last >= "2023-24":
            out[fold(name)] = (pid, name)
    return out


SENT_SPLIT = re.compile(r"(?<=[a-z]{3}\.)\s+(?=[A-Z])")   # not after "Jr." or an initial
TRADE_SENT = re.compile(r"\b(acquired|traded|in exchange|sent|received|three-team|four-team)\b", re.I)


def trade_text(desc):
    """Just the sentences of a transaction line that are about the trade (ESPN mixes in signings and waivers)."""
    return " ".join(x for x in re.split(SENT_SPLIT, desc or "") if TRADE_SENT.search(x))


def players_in(text, names):
    t = " " + fold(text) + " "
    hits = [(pid, nm) for key, (pid, nm) in names.items() if len(key) > 5 and f" {key} " in t]
    hits.sort(key=lambda h: t.find(" " + fold(h[1]) + " "))
    return hits


# ---------- grouping ESPN's lines into trades ----------
def group(rows, names=None):
    """rows: [date, team, description, kind] (kind == 'trade'). Returns [{date, teams, rows}] newest first."""
    items = []
    for r in rows:
        if r[3] != "trade":
            continue
        mentioned = [c for c in teams_in(trade_text(r[2]) or r[2]) if c != r[1]]
        items.append({"date": r[0], "team": r[1], "desc": r[2], "teams": [r[1]] + mentioned,
                      "who": {pid for pid, _ in players_in(trade_text(r[2]), names)} if names else set()})
    parent = list(range(len(items)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    day = lambda s: dt.date.fromisoformat(s)  # noqa: E731
    for i, a in enumerate(items):
        for j in range(i + 1, len(items)):
            b = items[j]
            if abs((day(a["date"]) - day(b["date"])).days) > 2:
                continue
            # the same deal: each side names the other, and they name the same player (or one side names none)
            if a["team"] in b["teams"] and b["team"] in a["teams"]:
                pa, pb = a.get("who") or set(), b.get("who") or set()
                if pa & pb or not pa or not pb:
                    parent[find(j)] = find(i)
    groups = {}
    for i, it in enumerate(items):
        groups.setdefault(find(i), []).append(it)
    out = []
    for g in groups.values():
        teams = []
        for it in g:
            for c in it["teams"]:
                if c not in teams:
                    teams.append(c)
        date = min(it["date"] for it in g)
        out.append({"id": f"{date}-{'-'.join(sorted(teams))}", "date": date, "teams": teams,
                    "rows": [[it["date"], it["team"], it["desc"]] for it in g]})
    out.sort(key=lambda t: t["date"], reverse=True)
    return out


# ---------- Basketball-Reference's write-up of the whole deal ----------
def bbr_trades(end_year):
    from update_stats import fetch
    status, page = fetch(f"{BBR}/leagues/NBA_{end_year}_transactions.html")
    if status != 200 or not page:
        print(f"Trades: Basketball-Reference answered {status}")
        return None
    from bs4 import BeautifulSoup
    soup = BeautifulSoup(page, "html.parser")
    out = []
    for li in soup.select("ul.page_index > li"):
        span = li.find("span")
        try:
            date = dt.datetime.strptime(span.get_text(strip=True), "%B %d, %Y").date().isoformat()
        except (AttributeError, ValueError):
            continue
        for p in li.find_all("p"):
            text = re.sub(r"\s+", " ", p.get_text(" ", strip=True)).replace(" .", ".").replace(" ,", ",")
            if re.search(r"\btraded\b", text):
                out.append([date, text])
    print(f"Trades: {len(out)} trades on Basketball-Reference")
    return out


def match_bbr(trade, bbr):
    d0 = dt.date.fromisoformat(trade["date"])
    hits = []
    for date, text in bbr or []:
        if abs((dt.date.fromisoformat(date) - d0).days) > 3:
            continue
        if all(TEAM_RE[c].search(text) for c in trade["teams"][:2]):
            hits.append(text)
    return hits


def merge_by_bbr(trades, bbr):
    """ESPN logs a 3- or 4-team deal as separate moves; Basketball-Reference's one write-up joins them back up."""
    if not bbr:
        return trades
    for date, text in bbr:
        named = set(teams_in(text))
        d0 = dt.date.fromisoformat(date)
        parts = [t for t in trades if abs((dt.date.fromisoformat(t["date"]) - d0).days) <= 3 and len(t["teams"]) >= 1
                 and set(t["teams"]) <= named and len(named) >= 2]
        if len(parts) < 2:
            continue
        keep = parts[0]
        for p in parts[1:]:
            keep["rows"] += p["rows"]
            keep["teams"] += [c for c in p["teams"] if c not in keep["teams"]]
            keep["date"] = min(keep["date"], p["date"])
            trades.remove(p)
        keep["id"] = f"{keep['date']}-{'-'.join(sorted(keep['teams']))}"
    return trades


# ---------- ESPN stories ----------
def latest_news():
    d = get_json(f"{SITE}/news?limit=100")
    out = []
    for a in (d or {}).get("articles") or []:
        link = (((a.get("links") or {}).get("web") or {}).get("href"))
        if not link or not a.get("headline"):
            continue
        img = next((i.get("url") for i in a.get("images") or [] if i.get("url")), None)
        out.append({"h": a.get("headline"), "d": a.get("description") or "", "u": link, "t": a.get("published") or "",
                    "img": img, "k": a.get("type") or ""})
    return out


def about(article, trade, names):
    text = f"{article.get('h', '')} {article.get('d', '')}"
    if not TRADE_WORDS.search(text) and "trade" not in (article.get("u") or ""):
        return False
    who = [fold(n) for _, n in names]
    ft = " " + fold(text) + " "
    if any(f" {w} " in ft for w in who):
        return True
    return len(trade["teams"]) >= 2 and all(TEAM_RE[c].search(text) for c in trade["teams"][:2])


def story_excerpt(url):
    m = re.search(r"/id/(\d+)", url or "")
    if not m:
        return None
    d = get_json(STORY.format(m.group(1)))
    h = ((d or {}).get("headlines") or [{}])[0]
    body = h.get("story") or ""
    if not body:
        return None
    paras = []
    for p in re.findall(r"<p>(.*?)</p>", body, re.S):
        t = htmlmod.unescape(re.sub(r"<[^>]+>", "", p)).strip()
        if len(t) > 40 and not t.lower().startswith(("watch", "listen", "read more", "related")):
            paras.append(t)
        if len(paras) >= 4:
            break
    return {"u": url, "h": h.get("headline") or "", "p": paras} if paras else None


# ---------- who went where ----------
FTEAM = {c: [fold(w) for w in ws] for c, ws in TEAM_WORDS.items()}


def fteams(ftext):
    """Teams named in already-folded text, in the order they appear."""
    hits = []
    for c, ws in FTEAM.items():
        for w in ws:
            m = re.search(r"\b" + re.escape(w) + r"\b", ftext)
            if m:
                hits.append((m.start(), c))
                break
    return [c for _, c in sorted(hits)]


def direction(name, trade):
    """(from, to) for one player in a trade, from Basketball-Reference's write-up or ESPN's lines (compared without
    accents or punctuation, so Schröder matches Schroder)."""
    fn = fold(name)
    others = lambda c: [t for t in trade["teams"] if t != c]  # noqa: E731
    for text in trade.get("bbr") or []:
        for clause in re.split(r";", re.sub(r"^In a \d+-team trade,?\s*", "", text)):
            fc = fold(clause)
            p = fc.find(fn)
            m = re.search(r"\btraded\b", fc)
            if p < 0 or not m:
                continue
            giver = fteams(fc[:m.start()])
            rest = fc[m.end():]
            to_m = re.search(r"\bto\b", rest)
            receiver = fteams(rest[to_m.end():]) if to_m else []
            if not giver or not receiver:
                continue
            for_m = re.search(r"\bfor\b", rest)
            cut = m.end() + for_m.start() if for_m else len(fc)
            return (giver[0], receiver[0]) if p < cut else (receiver[0], giver[0])
    for date, team, desc in trade["rows"]:
        for sent in re.split(SENT_SPLIT, desc):
            fs = fold(sent)
            p = fs.find(fn)
            if p < 0:
                continue
            before = fs[:p]
            after_teams = [c for c in fteams(fs[p:]) if c != team]
            ex = max(before.rfind(" for "), before.rfind("in exchange for"), before.rfind("sent "), before.rfind("traded "))
            acq = max(before.rfind("acquired"), before.rfind("received"))
            if acq >= 0 and acq > ex:                      # "Acquired NAME from X"
                return (after_teams[0] if after_teams else next(iter(others(team)), None), team)
            if ex >= 0:                                    # "Traded NAME to X" / "... for NAME" / "sent NAME to X"
                return (team, after_teams[0] if after_teams else next(iter(others(team)), None))
    return (None, None)


def traded_map(trades, since):
    players, teams = {}, {}
    for t in trades:
        if t["date"] < since:
            continue
        for c in t["teams"]:
            teams.setdefault(c, []).append([t["date"], t["id"], [o for o in t["teams"] if o != c]])
        for pid, nm in t["players"]:
            frm, to = direction(nm, t)
            players.setdefault(pid, []).append([t["date"], frm, to, t["id"], nm])
    for v in players.values():
        v.sort()
    return {"since": since, "players": players, "teams": teams}

# ---------- trades seen on the rosters before ESPN's transaction log lists them ----------
ROSTERS = os.path.join(HERE, "data", "rosters.json")
BBR_CODE = {"BRK": "BKN", "CHO": "CHA", "PHO": "PHX"}
CENTRAL = dt.timezone(dt.timedelta(hours=-6))


def team_rosters():
    """{espn id: [team, name, pos]} from all 30 ESPN rosters, or None if any team didn't answer (no half snapshots)."""
    out = {}
    for tid in range(1, 31):
        d = get_json(f"{SITE}/teams/{tid}/roster")
        team = tri(((d or {}).get("team") or {}).get("abbreviation"))
        ath = (d or {}).get("athletes") or []
        if not team or not ath:
            return None
        if ath and "items" in ath[0]:
            ath = [x for g in ath for x in g.get("items") or []]
        for a in ath:
            if a.get("id"):
                out[str(a["id"])] = [team, a.get("displayName") or a.get("fullName") or "", ((a.get("position") or {}).get("abbreviation") or "")]
        time.sleep(0.15)
    return out


def baseline():
    """First run only: each player's team from the site's stats (Basketball-Reference), keyed by ESPN id."""
    idmap = load(os.path.join(HERE, "data", "idmap.json"), {}) or {}
    stats = load(os.path.join(HERE, "data", "stats.json"), {}) or {}
    team = {p["id"]: BBR_CODE.get(p.get("team"), p.get("team")) for p in stats.get("players") or [] if len(str(p.get("team") or "")) == 3}
    return {e: team[b] for e, b in idmap.items() if b in team}


def roster_moves(espn_rows, fresh, now):
    """Trades that show up as players switching rosters, as ESPN-style transaction lines (one per receiving team).
    A move counts as a trade when players went both ways between the teams, or ESPN's headlines call it a trade.
    Each line is kept until ESPN's own transaction log lists the same players."""
    snap = load(ROSTERS, {}) or {}
    cur = team_rosters()
    today = now.astimezone(CENTRAL).date().isoformat()
    kept = [m for m in snap.get("moves") or [] if (now.date() - dt.date.fromisoformat(m[0])).days <= 30]
    if cur is not None:
        prev = {k: v[0] for k, v in (snap.get("players") or {}).items()} or baseline()
        moves = [(pid, cur[pid][1], cur[pid][2], prev[pid], cur[pid][0]) for pid in cur
                 if prev.get(pid) and prev[pid] != cur[pid][0] and prev[pid] in TEAM_WORDS]
        listed = {m for row in kept for m in row[4]}
        logged = " ".join(fold(r[2]) for r in espn_rows if r[3] == "trade" and (now.date() - dt.date.fromisoformat(r[0])).days <= 90)
        moves = [m for m in moves if m[0] not in listed and f" {fold(m[1])} " not in f" {logged} "]   # already in ESPN's log
        if moves:
            # connect the teams that swapped players; each connected group is one deal
            parent = {}

            def find(x):
                parent.setdefault(x, x)
                while parent[x] != x:
                    x = parent[x]
                return x
            for _, _, _, a, b in moves:
                parent[find(a)] = find(b)
            deals = {}
            for m in moves:
                deals.setdefault(find(m[3]), []).append(m)
            heads = " ".join((a.get("h") or "") + " " + (a.get("d") or "") for a in fresh if (a.get("t") or "")[:10] >= (now.date() - dt.timedelta(days=3)).isoformat())
            for ms in deals.values():
                gives = {m[3] for m in ms}
                gets = {m[4] for m in ms}
                news_says = any(re.search(r"\btrad", heads, re.I) and fold(m[1]).split(" ")[-1] in fold(heads) for m in ms)
                if not (gives & gets) and not news_says:
                    continue          # a one-way move nobody calls a trade (a waiver claim or a signing): not a trade
                for team in sorted(gets):
                    inn = [m for m in ms if m[4] == team]
                    out_ = [m for m in ms if m[3] == team]
                    who = lambda L: ", ".join(f"{m[2]} {m[1]}".strip() for m in L[:-1]) + (" and " if len(L) > 1 else "") + f"{L[-1][2]} {L[-1][1]}".strip()  # noqa: E731
                    frm = sorted({m[3] for m in inn})
                    desc = f"Acquired {who(inn)} from {' and '.join(TEAM_WORDS[f][0] for f in frm)}" + (f" in exchange for {who(out_)}" if out_ else " in a trade") + \
                        ". (Seen on the team rosters; full terms once the league's transaction log posts the deal.)"
                    kept.append([today, team, desc, "trade", [m[0] for m in inn + out_]])
            print(f"Trades: {len(moves)} roster moves; {sum(1 for m in kept if m[0] == today)} roster-based lines today")
        save(ROSTERS, {"at": now.isoformat(timespec="seconds"), "players": cur, "moves": kept})
    else:
        print("Trades: rosters not read this time")
    # once ESPN's log lists any of a line's players in a trade within 5 days, its own lines take over
    espn_named = [(r[0], fold(r[2])) for r in espn_rows if r[3] == "trade"]
    names = {k: v[1] for k, v in ((snap.get("players") or {}) | (cur or {})).items()}
    def covered(m):
        d0 = dt.date.fromisoformat(m[0])
        return any(abs((dt.date.fromisoformat(d) - d0).days) <= 5 and any(fold(names.get(pid, "#")) in txt for pid in m[4]) for d, txt in espn_named)
    return [m[:4] for m in kept if not covered(m)]


# ---------- putting it together ----------
def update(now=None):
    now = now or dt.datetime.now(dt.timezone.utc)
    end_year = now.year + (1 if now.month >= 8 else 0)
    old = load(OUT, {}) or {}
    old_by = {t["id"]: t for t in old.get("trades", [])}
    morning = load(MORNING, {}) or {}
    rows = morning.get("transactions") or []
    names = name_index()
    try:
        fresh = latest_news() + (morning.get("news") or [])
    except Exception as e:  # noqa: BLE001
        print(f"Trades: news failed ({e})")
        fresh = morning.get("news") or []
    try:
        rows = rows + roster_moves(rows, fresh, now)
    except Exception as e:  # noqa: BLE001
        print(f"Trades: roster check failed ({e})")
    trades = group(rows, names)

    # Basketball-Reference: only when a recent trade still lacks its write-up, and not more than every 3 hours
    recent = [t for t in trades if (now.date() - dt.date.fromisoformat(t["date"])).days <= 21]
    need = any(not (old_by.get(t["id"]) or {}).get("bbr") for t in recent)
    bbr = None
    last_try = old.get("bbrTry")
    if need and (not last_try or (now - dt.datetime.fromisoformat(last_try)).total_seconds() > 3 * 3600):
        try:
            bbr = bbr_trades(end_year)
        except Exception as e:  # noqa: BLE001
            print(f"Trades: Basketball-Reference failed ({e})")
        old["bbrTry"] = now.isoformat(timespec="seconds")

    if bbr is None:
        bbr = old.get("bbrAll")          # last copy fetched
    else:
        old["bbrAll"] = bbr
    trades = merge_by_bbr(trades, bbr)


    out = []
    for t in trades:
        prev = old_by.get(t["id"]) or {}
        t["bbr"] = match_bbr(t, bbr) if bbr is not None else prev.get("bbr") or []
        if not t["bbr"] and prev.get("bbr"):
            t["bbr"] = prev["bbr"]
        text = " ".join(trade_text(r[2]) for r in t["rows"]) + " " + " ".join(t["bbr"])
        found = players_in(text, names)
        t["players"] = [[pid, nm] for pid, nm in found]
        news = list(prev.get("news") or [])
        seen = {a["u"] for a in news}
        if (now.date() - dt.date.fromisoformat(t["date"])).days <= 45:   # stories about old trades aren't in today's feed
            for a in fresh:
                if a["u"] not in seen and a.get("t", "")[:10] >= t["date"] and about(a, t, found):
                    news.append({k: a.get(k) for k in ("h", "d", "u", "t", "img")})
                    seen.add(a["u"])
        news.sort(key=lambda a: a.get("t") or "", reverse=True)
        t["news"] = news[:NEWS_PER_TRADE]
        t["story"] = prev.get("story")
        if not t["story"]:
            main = next((a for a in sorted(t["news"], key=lambda a: a.get("t") or "") if "/story/" in (a.get("u") or "")), None)
            if main:
                try:
                    t["story"] = story_excerpt(main["u"])
                    time.sleep(0.4)
                except Exception as e:  # noqa: BLE001
                    print(f"Trades: story failed ({e})")
        out.append(t)
    save(OUT, {"at": now.isoformat(timespec="seconds"), "bbrTry": old.get("bbrTry"), "bbrAll": old.get("bbrAll"), "trades": out})
    since = f"{end_year - 1}-06-15"     # this season's trades: from the draft on
    save(os.path.join(HERE, "data", "traded.json"), dict(traded_map(out, since), at=now.isoformat(timespec="seconds")))
    print(f"Trades: {len(out)} this season, {sum(bool(t['bbr']) for t in out)} with the full deal from Basketball-Reference, "
          f"{sum(len(t['news']) for t in out)} stories saved")


if __name__ == "__main__":
    update()

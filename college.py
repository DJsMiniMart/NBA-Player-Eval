"""The Test Tube: a quick look at men's college basketball, from ESPN's public feeds.

Writes data/college.json:
  polls:     AP Top 25 and the Coaches Poll (rank, last week, record, points, first-place votes, others receiving votes)
  results:   the last 3 days of games with a ranked team, with upsets marked
  upcoming:  the next 7 days of games with a ranked team or a top draft prospect, biggest first
  prospects: the top 2027 draft prospects on the site's Draft Board who play college ball: season averages,
             their last game and how their last 5 compare with their season
  protv:     every game this week with a tracked prospect (for the Prospect TV guide)
  best:      the best stat lines from the latest finished night of games (from box scores)
  players:   season averages for the top few hundred players (College Pulse, Player of the Year race, Ask the Geek)
  confs:     standings for every conference
  ratings:   a simple power rating for every team (margin of victory adjusted for opponents and home court),
             with strength of schedule and wins over top-50 teams; it drives the Bubble Watch
  bubble:    a projected 76-team NCAA field: auto bids, last in, first out
  tourney:   NCAA tournament games, in March and early April only (March Madness mode)
  showcase:  the 5 biggest games of the coming Saturday, for college pick'em in The Game
  recruits:  the incoming high school class (ESPN's recruit database): rank, grade, stars, commitment; our class rankings
  portal:    transfer portal tracker: top players who have changed schools (April to October)
  nbaclass:  the latest NBA draft class: college, pick, team and NBA numbers (from the site's own data files)
  teams:     ESPN id -> name, short name, logo, color, conference (every Division I team, for the team picker)

data/college_portal.json remembers each top player's school for the portal tracker.
data/college_season.json keeps every Division I game this season (one scoreboard per day, fetched once) for the ratings.

Run by the daily update (GitHub Actions). Local testing: python college.py --samples DIR reads saved responses
(rankings.json, scoreboard_YYYYMMDD.json, teams.json, roster_<team id>.json, stats_<athlete id>.json,
gamelog_<athlete id>.json) instead of downloading them.
"""
import datetime as dt
import json
import os
import re
import sys
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
OUT = os.path.join(DATA, "college.json")
SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball"
WEB = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/mens-college-basketball"
CENTRAL = dt.timezone(dt.timedelta(hours=-6))
SAMPLES = sys.argv[sys.argv.index("--samples") + 1] if "--samples" in sys.argv else None
PROSPECTS = 30   # how many of the Draft Board's prospects to follow
SEASON_FILE = os.path.join(DATA, "college_season.json")
FIELD = 76       # NCAA tournament teams from 2027
HOME = 3.0       # home-court points in the ratings


def get(url, sample=None):
    if SAMPLES:
        path = os.path.join(SAMPLES, (sample or "") + ".json")
        try:
            with open(path, encoding="utf-8") as f:
                return json.load(f)
        except (OSError, ValueError):
            return None
    from espn_games import get_json
    return get_json(url)


def fold(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\b(jr|sr|ii|iii|iv)\b\.?", "", s)
    return re.sub(r"[^a-z]", "", s)


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


TEAMS = {}


def team_of(t):
    """Remember a team (id -> name, logo, color) and return its id."""
    tid = str(t.get("id") or "")
    if tid and tid not in TEAMS:
        logo = t.get("logo") or next((x.get("href") for x in t.get("logos") or [] if "default" in (x.get("rel") or [])), None)
        TEAMS[tid] = {"name": t.get("location") or t.get("shortDisplayName") or t.get("displayName"), "nick": t.get("name") or "",
                      "abbr": t.get("abbreviation") or "", "logo": logo or f"https://a.espncdn.com/i/teamlogos/ncaa/500/{tid}.png",
                      "color": t.get("color") or ""}
    return tid


def polls():
    d = get(f"{SITE}/rankings", "rankings") or {}
    out = []
    for r in d.get("rankings") or []:
        name = r.get("shortName") or r.get("name") or ""
        if not re.search(r"AP|Coaches", name):
            continue
        ranks = [{"rank": x.get("current"), "prev": x.get("previous") or None, "team": team_of(x.get("team") or {}),
                  "rec": x.get("recordSummary") or "", "pts": int(x.get("points") or 0), "fpv": int(x.get("firstPlaceVotes") or 0)}
                 for x in r.get("ranks") or []]
        others = [{"team": team_of(x.get("team") or {}), "pts": int(x.get("points") or 0), "rec": x.get("recordSummary") or ""}
                  for x in (r.get("others") or []) if x.get("points")]
        date = ((r.get("ranks") or [{}])[0].get("date") or "")[:10]
        out.append({"name": "AP Top 25" if "AP" in name else "Coaches Poll", "date": date, "ranks": ranks, "others": others[:10]})
    return out


def game_of(e):
    c = (e.get("competitions") or [{}])[0]
    st = (e.get("status") or c.get("status") or {}).get("type") or {}
    sides = {}
    for t in c.get("competitors") or []:
        rk = ((t.get("curatedRank") or {}).get("current"))
        rec = next((r.get("summary") for r in t.get("records") or [] if r.get("type") in ("total", None)), None) or ((t.get("records") or [{}])[0].get("summary"))
        sides[t.get("homeAway")] = {"team": team_of(t.get("team") or {}), "rank": rk if rk and rk <= 25 else None,
                                    "score": int(num(t.get("score")) or 0) if st.get("state") != "pre" else None, "rec": rec or "", "win": bool(t.get("winner"))}
    if "home" not in sides or "away" not in sides:
        return None
    tv = ", ".join(n for b in c.get("broadcasts") or [] for n in b.get("names") or [])
    O = (c.get("odds") or [{}])[0] or {}
    odds = O.get("details") or ""
    ml = lambda side: num(((O.get(f"{side}TeamOdds") or {}).get("moneyLine")))
    note = next((n.get("headline") for n in c.get("notes") or [] if n.get("headline")), "")
    return {"id": str(e.get("id")), "date": e.get("date"), "state": st.get("state"), "status": st.get("shortDetail") or "",
            "home": sides["home"], "away": sides["away"], "neutral": bool(c.get("neutralSite")), "conf": bool(c.get("conferenceCompetition")),
            "venue": ((c.get("venue") or {}).get("fullName") or ""), "tv": tv, "odds": odds, "note": note,
            "spread": num(O.get("spread")), "ou": num(O.get("overUnder")), "mlHome": ml("home"), "mlAway": ml("away")}


def games(today, prospect_teams):
    results, upcoming = [], []
    for k in range(-3, 7):
        day = today + dt.timedelta(days=k)
        d = get(f"{SITE}/scoreboard?dates={day:%Y%m%d}&groups=50&limit=400", f"scoreboard_{day:%Y%m%d}") or {}
        for e in d.get("events") or []:
            g = game_of(e)
            if not g:
                continue
            ranked = [s["rank"] for s in (g["home"], g["away"]) if s["rank"]]
            pros = [s["team"] for s in (g["home"], g["away"]) if s["team"] in prospect_teams]
            if not ranked and not pros:
                continue
            if g["state"] == "post" and k <= 0:
                w, l = (g["home"], g["away"]) if g["home"]["win"] else (g["away"], g["home"])
                g["upset"] = bool(l["rank"] and (not w["rank"] or w["rank"] - l["rank"] >= 8))
                results.append(g)
            elif g["state"] != "post" and k >= 0:
                # how big: both ranked counts most, higher ranks more, a top prospect adds a little
                g["heat"] = sum(26 - r for r in ranked) + (30 if len(ranked) == 2 else 0) + 6 * len(pros)
                upcoming.append(g)
    results.sort(key=lambda g: g["date"], reverse=True)
    protv = sorted([g for g in upcoming if any(s["team"] in prospect_teams for s in (g["home"], g["away"]))], key=lambda g: g["date"])
    upcoming.sort(key=lambda g: (-g["heat"], g["date"]))
    return results, upcoming, protv


def showcase(upcoming, today):
    """College pick'em: the 5 biggest games of the next Saturday (or today, if it's Saturday)."""
    sat = today + dt.timedelta(days=(5 - today.weekday()) % 7)
    day = lambda g: dt.datetime.fromisoformat(g["date"].replace("Z", "+00:00")).astimezone(CENTRAL).date()
    games = [g for g in upcoming if day(g) == sat and g["state"] == "pre"]
    pick = sorted(games, key=lambda g: (-g["heat"], g["date"]))[:5]   # by size only, so the 5 don't change when lines post
    return {"date": sat.isoformat(), "games": sorted(pick, key=lambda g: g["date"])} if pick else None


def prospects(team_list):
    board = (json.load(open(os.path.join(DATA, "draft2027.json"), encoding="utf-8")) or {}).get("prospects") or []
    by_loc = {}
    for x in team_list:
        t = x.get("team") or {}
        for k in (t.get("location"), t.get("shortDisplayName"), t.get("abbreviation"), t.get("nickname")):
            if k:
                by_loc.setdefault(fold(k), t)
    alias = {"uconn": "uconn", "stjohns": "stjohns", "miami": "miami"}
    rosters, out = {}, []
    for p in board[:PROSPECTS]:
        school = re.sub(r"\s*\(.*\)$", "", p.get("school") or "")
        t = by_loc.get(alias.get(fold(school), fold(school)))
        if not t:
            continue   # playing overseas or not found
        tid = team_of(t)
        if tid not in rosters:
            rosters[tid] = (get(f"{SITE}/teams/{tid}/roster", f"roster_{tid}") or {}).get("athletes") or []
        a = next((x for x in rosters[tid] if fold(x.get("displayName")) == fold(p["name"])), None) \
            or next((x for x in rosters[tid] if fold(x.get("lastName")) == fold(p["name"].split()[-1]) and fold(x.get("firstName"))[:3] == fold(p["name"])[:3]), None)
        if not a:
            continue
        aid = str(a["id"])
        st = get(f"{WEB}/athletes/{aid}/stats", f"stats_{aid}") or {}
        avg = next((c for c in st.get("categories") or [] if c.get("name") == "averages"), None)
        season = None
        if avg and avg.get("statistics"):
            row = dict(zip(avg.get("labels") or [], avg["statistics"][-1].get("stats") or []))
            season = {k: num(row.get(lab)) for k, lab in (("gp", "GP"), ("min", "MIN"), ("pts", "PTS"), ("reb", "REB"), ("ast", "AST"), ("stl", "STL"),
                                                          ("blk", "BLK"), ("tov", "TO"), ("fgp", "FG%"), ("tpp", "3P%"), ("ftp", "FT%"))}
        gl = get(f"{WEB}/athletes/{aid}/gamelog", f"gamelog_{aid}") or {}
        names, evs, logs = gl.get("names") or [], gl.get("events") or {}, []
        for stype in gl.get("seasonTypes") or []:
            for cat in stype.get("categories") or []:
                for ev in cat.get("events") or []:
                    info = evs.get(ev.get("eventId")) or {}
                    row = dict(zip(names, ev.get("stats") or []))
                    logs.append({"date": (info.get("gameDate") or "")[:10], "opp": ((info.get("opponent") or {}).get("abbreviation") or ""),
                                 "oppId": str((info.get("opponent") or {}).get("id") or ""), "at": info.get("atVs") or "", "res": info.get("gameResult") or "",
                                 "score": info.get("score") or "", "min": num(row.get("minutes")), "pts": num(row.get("points")),
                                 "reb": num(row.get("totalRebounds")), "ast": num(row.get("assists")), "fg": row.get("fieldGoalsMade-fieldGoalsAttempted") or ""})
        logs.sort(key=lambda x: x["date"])
        last5 = logs[-5:]
        l5 = round(sum(x["pts"] or 0 for x in last5) / len(last5), 1) if last5 else None
        out.append({"rank": p.get("rank"), "name": p["name"], "pos": p.get("pos"), "age": p.get("age"), "ht": p.get("ht"), "team": tid, "espn": aid,
                    "photo": (a.get("headshot") or {}).get("href") or f"https://a.espncdn.com/i/headshots/mens-college-basketball/players/full/{aid}.png",
                    "season": season, "last": logs[-1] if logs else None, "l5pts": l5, "games": logs[-5:]})
    return out


PROD = (("pts", 1), ("ast", 2), ("reb", 1), ("stl", 2), ("blk", 2), ("tov", -2))   # the site's Pulse weights


def prod(r):
    return sum((r.get(k) or 0) * w for k, w in PROD)


def best_night(today, prev, pros_by_id):
    """The best stat lines of the latest finished night, by production (the Pulse weights without dividing by minutes)."""
    for k in (0, -1, -2):
        day = today + dt.timedelta(days=k)
        d = get(f"{SITE}/scoreboard?dates={day:%Y%m%d}&groups=50&limit=400", f"scoreboard_{day:%Y%m%d}") or {}
        evs = d.get("events") or []
        done = [e for e in evs if ((e.get("status") or {}).get("type") or {}).get("state") == "post"]
        if not done or (k == 0 and len(done) < len(evs)):
            continue
        if prev and prev.get("date") == day.isoformat() and prev.get("n") == len(done):
            return prev
        lines = []
        for e in done:
            g = game_of(e)
            box = get(f"{SITE}/summary?event={e.get('id')}", f"summary_{e.get('id')}") or {}
            for side in (box.get("boxscore") or {}).get("players") or []:
                tid = team_of(side.get("team") or {})
                opp = g["away"]["team"] if g and g["home"]["team"] == tid else (g["home"]["team"] if g else "")
                me = g["home"] if g and g["home"]["team"] == tid else (g["away"] if g else {})
                st = (side.get("statistics") or [{}])[0]
                names = st.get("names") or st.get("labels") or []
                for a in st.get("athletes") or []:
                    row = dict(zip(names, a.get("stats") or []))
                    if not row or a.get("didNotPlay"):
                        continue
                    r = {k2: num(row.get(lab)) for k2, lab in (("min", "MIN"), ("pts", "PTS"), ("reb", "REB"), ("ast", "AST"), ("stl", "STL"), ("blk", "BLK"), ("tov", "TO"))}
                    if not r["min"]:
                        continue
                    ath = a.get("athlete") or {}
                    aid = str(ath.get("id") or "")
                    lines.append({"name": ath.get("displayName") or "", "id": aid, "team": tid, "opp": opp, "win": bool(me.get("win")),
                                  "score": f"{me.get('score')}-{(g['away'] if me is g['home'] else g['home']).get('score')}" if g else "",
                                  "fg": row.get("FG") or "", "tp": row.get("3PT") or "", "ft": row.get("FT") or "",
                                  **{k2: int(v) if v is not None else 0 for k2, v in r.items()},
                                  "prod": round(prod(r)), "pro": pros_by_id.get(aid)})
        lines.sort(key=lambda x: -x["prod"])
        return {"date": day.isoformat(), "n": len(done), "lines": lines[:15]}
    return prev


def players_pool(d1):
    """Season averages for the top scorers, rebounders and passers (enough for leaderboards and Ask)."""
    pool = {}
    sorts = [("offensive.avgPoints", 8), ("general.avgRebounds", 2), ("offensive.avgAssists", 2), ("defensive.avgBlocks", 1), ("defensive.avgSteals", 1)]
    for sort, pages in sorts:
        for page in range(1, pages + 1):
            d = get(f"{WEB}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=true&page={page}&limit=50&sort={sort}%3Adesc",
                    f"byathlete_{sort.split('.')[1]}_{page}" if not SAMPLES or page > 1 or sort != "offensive.avgPoints" else "byathlete") or {}
            cats = {c.get("name"): c.get("names") or [] for c in d.get("categories") or []}
            for a in d.get("athletes") or []:
                ath = a.get("athlete") or {}
                aid = str(ath.get("id") or "")
                if not aid or aid in pool:
                    continue
                row = {}
                for c in a.get("categories") or []:
                    row.update(dict(zip(cats.get(c.get("name")) or [], c.get("totals") or c.get("values") or [])))
                r = {k: num(row.get(n)) for k, n in (("gp", "gamesPlayed"), ("min", "avgMinutes"), ("pts", "avgPoints"), ("reb", "avgRebounds"), ("ast", "avgAssists"),
                                                     ("stl", "avgSteals"), ("blk", "avgBlocks"), ("tov", "avgTurnovers"), ("fgp", "fieldGoalPct"), ("tpp", "threePointFieldGoalPct"),
                                                     ("ftp", "freeThrowPct"), ("tpm", "avgThreePointFieldGoalsMade"), ("dd", "doubleDouble"),
                                                     ("fga", "avgFieldGoalsAttempted"), ("tpa", "avgThreePointFieldGoalsAttempted"), ("fta", "avgFreeThrowsAttempted"))}
                if not r["gp"] or not r["min"] or str(ath.get("teamId") or "") not in d1:
                    continue
                pool[aid] = {"id": aid, "name": ath.get("displayName") or "", "team": str(ath.get("teamId") or ""),
                             "pos": ((ath.get("position") or {}).get("abbreviation") or ""), **{k: (int(v) if k in ("gp", "dd") else round(v, 1)) if v is not None else None for k, v in r.items()}}
    return list(pool.values())


def season_games(today, d1):
    """Every finished Division I game this season, one scoreboard a day; finished days are kept and not fetched again."""
    start = dt.date(today.year if today.month >= 8 else today.year - 1, 11, 1)
    try:
        S = json.load(open(SEASON_FILE, encoding="utf-8"))
    except (OSError, ValueError):
        S = {}
    if S.get("start") != start.isoformat():
        S = {"start": start.isoformat(), "days": {}}
    day = start
    while day <= today:
        key = f"{day:%Y%m%d}"
        if key not in S["days"] or (today - day).days <= 2:
            d = get(f"{SITE}/scoreboard?dates={key}&groups=50&limit=400", f"scoreboard_{key}")
            if d is not None:
                rows = []
                for e in d.get("events") or []:
                    g = game_of(e)
                    if g and g["state"] == "post" and g["home"]["team"] in d1 and g["away"]["team"] in d1:
                        rows.append([g["id"], g["home"]["team"], g["away"]["team"], g["home"]["score"], g["away"]["score"], int(g["neutral"]), int(g["conf"])])
                S["days"][key] = rows
        day += dt.timedelta(days=1)
    if not SAMPLES:
        with open(SEASON_FILE, "w", encoding="utf-8") as f:
            json.dump(S, f, separators=(",", ":"))
    return [g for k in sorted(S["days"]) for g in S["days"][k]]


def ratings(gl):
    """A simple rating system: each team's average margin (capped at 25, home court taken out) plus its opponents' average rating."""
    games = {}
    for _, h, a, hs, as_, neutral, _c in gl:
        m = max(-25, min(25, (hs or 0) - (as_ or 0) - (0 if neutral else HOME)))
        games.setdefault(h, []).append((a, m, hs > as_))
        games.setdefault(a, []).append((h, -m, as_ > hs))
    R = {t: 0.0 for t in games}
    for _ in range(300):
        new = {t: sum(m + R[o] for o, m, _w in g) / len(g) for t, g in games.items()}
        mean = sum(new.values()) / max(1, len(new))
        R = {t: v - mean for t, v in new.items()}
    order = sorted(R, key=lambda t: -R[t])
    rank = {t: i + 1 for i, t in enumerate(order)}
    out = {}
    for t, g in games.items():
        w = sum(1 for _o, _m, x in g if x)
        out[t] = {"r": round(R[t], 1), "rk": rank[t], "w": w, "l": len(g) - w, "sos": round(sum(R[o] for o, _m, _x in g) / len(g), 1),
                  "t50": f"{sum(1 for o, _m, x in g if x and rank[o] <= 50)}-{sum(1 for o, _m, x in g if not x and rank[o] <= 50)}",
                  "bad": sum(1 for o, _m, x in g if not x and rank[o] > 150)}
    return out


def standings():
    d = get("https://site.api.espn.com/apis/v2/sports/basketball/mens-college-basketball/standings", "standings") or {}
    out = []
    for c in d.get("children") or []:
        rows = []
        for e in (c.get("standings") or {}).get("entries") or []:
            st = {x.get("type"): x for x in e.get("stats") or []}
            v = lambda k, f="displayValue": (st.get(k) or {}).get(f)
            tid = team_of(e.get("team") or {})
            TEAMS[tid]["conf"] = c.get("shortName") or c.get("abbreviation")
            rows.append({"team": tid, "w": int(num(v("wins", "value")) or 0), "l": int(num(v("losses", "value")) or 0),
                         "cw": int(num(v("vsconf_wins", "value")) or 0), "cl": int(num(v("vsconf_losses", "value")) or 0),
                         "strk": v("streak") or "", "home": v("home") or "", "road": v("road") or "", "diff": v("pointdifferential") or ""})
        pct = lambda w, l: w / (w + l) if w + l else 0
        rows.sort(key=lambda r: (-pct(r["cw"], r["cl"]), -(r["cw"] - r["cl"]), -pct(r["w"], r["l"]), -r["w"]))
        out.append({"id": c.get("abbreviation"), "name": c.get("name"), "short": c.get("shortName"), "rows": rows})
    return out


def bubble(confs, R, P):
    """A projected NCAA field: one auto bid per conference (the conference leader, by rating until league play starts),
    then the best at-large teams by a resume score (rating, record, wins over top-50 teams, bad losses)."""
    ap = {r["team"]: r["rank"] for r in (P[0]["ranks"] if P else [])}
    score = lambda t: (R[t]["r"] + 6 * ((R[t]["w"] / max(1, R[t]["w"] + R[t]["l"])) - .5)
                       + 1.2 * int(R[t]["t50"].split("-")[0]) - 1.5 * R[t]["bad"]) if t in R else -99
    auto = []
    for c in confs:
        rows = [r for r in c["rows"] if r["team"] in R]
        if not rows:
            continue
        league = any(r["cw"] + r["cl"] for r in rows)
        lead = max(rows, key=lambda r: ((r["cw"] / max(1, r["cw"] + r["cl"])) if league else 0, score(r["team"])))
        auto.append({"team": lead["team"], "conf": c["short"]})
    autos = {a["team"] for a in auto}
    at = sorted([t for t in R if t not in autos], key=lambda t: -score(t))
    n_at = FIELD - len(auto)
    field = sorted([(t, "auto") for t in autos] + [(t, "at") for t in at[:n_at]], key=lambda x: -score(x[0]))
    seeds = []
    for i, (t, how) in enumerate(field):
        seeds.append({"team": t, "seed": min(16, i // 4 + 1) if i < 64 else 16, "how": how, "score": round(score(t), 1), "ap": ap.get(t)})
    row = lambda t: {"team": t, "score": round(score(t), 1), **{k: R[t][k] for k in ("r", "rk", "w", "l", "sos", "t50", "bad")}, "ap": ap.get(t)}
    last = at[:n_at]
    return {"field": FIELD, "autos": len(auto), "seeds": seeds,
            "byes": [row(t) for t in last[-8:-4]], "lastIn": [row(t) for t in last[-4:]],
            "firstOut": [row(t) for t in at[n_at:n_at + 4]], "nextOut": [row(t) for t in at[n_at + 4:n_at + 8]]}


ROUNDS = ["Opening Round", "First Four", "1st Round", "2nd Round", "Sweet 16", "Elite 8", "Final Four", "National Championship"]


def tourney(today):
    """NCAA tournament games (mid-March to early April)."""
    if not ((today.month == 3 and today.day >= 15) or (today.month == 4 and today.day <= 10)):
        return None
    out = []
    day = dt.date(today.year, 3, 15)
    while day <= min(today + dt.timedelta(days=4), dt.date(today.year, 4, 10)):
        d = get(f"{SITE}/scoreboard?dates={day:%Y%m%d}&groups=50&limit=400", f"scoreboard_{day:%Y%m%d}") or {}
        for e in d.get("events") or []:
            c = (e.get("competitions") or [{}])[0]
            note = next((n.get("headline") for n in c.get("notes") or [] if n.get("headline")), "")
            if not re.search(r"Men's Basketball Championship", note):
                continue
            g = game_of(e)
            if not g:
                continue
            rnd = next((i for i, r in enumerate(ROUNDS) if r.lower() in note.lower()), None)
            if rnd is None and re.search(r"first four|opening", note, re.I):
                rnd = 0
            reg = re.search(r"(East|West|South|Midwest) Region", note)
            for t in c.get("competitors") or []:
                sd = num(t.get("seed"))
                g["home" if t.get("homeAway") == "home" else "away"]["seed"] = int(sd) if sd else None
            g["round"] = rnd
            g["region"] = reg.group(1) if reg else ""
            out.append(g)
        day += dt.timedelta(days=1)
    return {"games": out} if out else None


CORE = "https://sports.core.api.espn.com/v2/sports/basketball/leagues/mens-college-basketball"


def class_year(today):
    """The high school class heading to college next: the 2027 class during 2026-27, switching over each June."""
    return today.year + 1 if today.month >= 6 else today.year


def recruits(today, prev):
    """The incoming recruiting class from ESPN's recruit database (rank, grade, commitment), once a day,
    and our class rankings by school."""
    year = class_year(today)
    if prev and prev.get("fetched") == today.isoformat() and prev.get("year") == year and not SAMPLES:
        return prev
    idx = get(f"{CORE}/seasons/{year}/recruits?limit=1000", "recruits_index") or {}
    out = []
    for k, it in enumerate(idx.get("items") or []):
        ref = it.get("$ref") or ""
        r = get(ref, f"recruit_{k}") if ref else None
        if not r:
            continue
        a = r.get("athlete") or {}
        att = {x.get("name"): x.get("value") for x in r.get("attributes") or []}
        school = next((x for x in r.get("schools") or [] if ((x.get("status") or {}).get("description") or "") in ("Verbal", "Signed", "Enrolled")), None)
        tid = re.search(r"/teams/(\d+)", ((school or {}).get("team") or {}).get("$ref") or "")
        ht = a.get("height")
        home = a.get("hometown") or {}
        out.append({"id": str(a.get("id") or ""), "name": a.get("displayName") or "", "pos": ((a.get("position") or {}).get("abbreviation") or ""),
                    "ht": f"{int(ht) // 12}'{int(ht) % 12}" if ht else "", "from": ", ".join(x for x in (home.get("city"), home.get("stateAbbreviation") or home.get("country")) if x),
                    "hs": ((a.get("highSchool") or {}).get("name") or ""), "rank": int(att["rank"]) if att.get("rank") else None, "grade": r.get("grade"),
                    "stars": 5 if (r.get("grade") or 0) >= 90 else 4 if (r.get("grade") or 0) >= 80 else 3 if (r.get("grade") or 0) >= 70 else 2,
                    "status": ((school or {}).get("status") or {}).get("description") or "Uncommitted", "team": tid.group(1) if tid else None,
                    "finalists": len(r.get("schools") or [])})
    if not out:
        return prev
    # class rankings: a recruit is worth more the higher his grade (a 95 five-star ~ 8 times a 78 three-star)
    worth = lambda x: max(0.0, (x["grade"] or 70) - 70) ** 2 / 10
    by = {}
    for x in out:
        if x["team"]:
            c = by.setdefault(x["team"], {"team": x["team"], "n": 0, "pts": 0.0, "five": 0, "four": 0, "best": None})
            c["n"] += 1
            c["pts"] += worth(x)
            c["five"] += x["stars"] == 5
            c["four"] += x["stars"] == 4
            if x["rank"] and (not c["best"] or x["rank"] < c["best"]["rank"]):
                c["best"] = {"name": x["name"], "rank": x["rank"]}
    classes = sorted(by.values(), key=lambda c: -c["pts"])[:40]
    for c in classes:
        c["pts"] = round(c["pts"], 1)
    ranked = sorted([x for x in out if x["rank"] and (x["grade"] or 0) >= 70], key=lambda x: x["rank"])   # unrated recruits carry other ranks
    return {"year": year, "fetched": today.isoformat(), "total": len(out), "committed": sum(1 for x in out if x["team"]),
            "players": ranked[:150], "classes": classes}


PORTAL_FILE = os.path.join(DATA, "college_portal.json")


def portal(today, pool, R):
    """Transfer portal tracker. During the season it remembers every tracked player's school; from April to October it
    checks each one's ESPN record once a day and lists the ones who have moved to a new school."""
    try:
        P = json.load(open(PORTAL_FILE, encoding="utf-8"))
    except (OSError, ValueError):
        P = {}
    season = today.year if today.month >= 8 else today.year - 1   # the season that just ended / is running (2026 = 2026-27)
    window = 4 <= today.month <= 10 and not (today.month == 4 and today.day < 6)
    if not window:
        if P.get("season") != season:
            P = {"season": season, "base": {}, "moves": {}, "checked": None}
        for r in pool:   # keep the latest school and numbers of the best players
            if r["team"] in R and (r.get("min") or 0) >= 15:
                P["base"][r["id"]] = {"name": r["name"], "team": r["team"], "pos": r.get("pos"), "pts": r.get("pts"), "reb": r.get("reb"), "ast": r.get("ast"),
                                      "pulse": round(prod(r) / r["min"], 2) if r.get("min") else None, "gp": r.get("gp")}
    elif P.get("base") and P.get("checked") != today.isoformat():
        nxt = season + 1   # ESPN lists next season's team on the player's record once he moves
        order = sorted(P["base"].items(), key=lambda kv: -((kv[1].get("pts") or 0) + 2 * (kv[1].get("ast") or 0) + (kv[1].get("reb") or 0)))
        for aid, b in order[:300]:
            if aid in P["moves"]:
                continue
            a = get(f"{CORE}/athletes/{aid}", f"core_{aid}") or {}
            m = re.search(r"/seasons/(\d+)/teams/(\d+)", ((a.get("team") or {}).get("$ref") or ""))
            if m and int(m.group(1)) >= nxt and m.group(2) != b["team"]:
                P["moves"][aid] = dict(b, to=m.group(2), seen=today.isoformat())
        P["checked"] = today.isoformat()
    if not SAMPLES:
        with open(PORTAL_FILE, "w", encoding="utf-8") as f:
            json.dump(P, f, separators=(",", ":"))
    moves = sorted(({"id": k, **v} for k, v in (P.get("moves") or {}).items()), key=lambda x: -((x.get("pts") or 0)))
    return {"active": window, "tracked": len(P.get("base") or {}), "checked": P.get("checked"), "moves": moves[:150]}


NBA_CODE = {"BRK": "BKN", "CHO": "CHA", "PHO": "PHX"}


def nba_class():
    """The latest NBA draft class (from the site's own draft, bio and stats files): where each pick played in college
    and how he's doing in the NBA."""
    try:
        drafts = json.load(open(os.path.join(DATA, "drafts.json"), encoding="utf-8")).get("players") or {}
        bios = json.load(open(os.path.join(DATA, "bios.json"), encoding="utf-8")).get("players") or {}
        stats = {p["id"]: p for p in (json.load(open(os.path.join(DATA, "stats.json"), encoding="utf-8")).get("players") or [])}
    except (OSError, ValueError):
        return None
    year = max((v.get("year") or 0 for v in drafts.values()), default=0)
    if not year:
        return None
    out = []
    for pid, d in drafts.items():
        if d.get("year") != year:
            continue
        b, st = bios.get(pid) or {}, stats.get(pid)
        g = (st or {}).get("g") or 0
        per = lambda k: round(st[k] / g, 1) if st and g else None
        out.append({"id": pid, "name": b.get("name") or (st or {}).get("name") or pid, "pick": d.get("pick"), "round": d.get("round"),
                    "team": NBA_CODE.get(d.get("team"), d.get("team")), "now": NBA_CODE.get((st or {}).get("team"), (st or {}).get("team")), "college": b.get("college") or "",
                    "g": g, "min": per("mp"), "pts": per("pts"), "reb": per("trb"), "ast": per("ast"), "pulse": round(st["value"], 2) if st and st.get("value") is not None and g else None})
    out.sort(key=lambda x: x["pick"] or 99)
    return {"year": year, "picks": out}


def main():
    now = dt.datetime.now(CENTRAL)
    today = (now - dt.timedelta(hours=4)).date()   # before 4am counts as the night before
    team_list = ((((get(f"{SITE}/teams?limit=500", "teams") or {}).get("sports") or [{}])[0].get("leagues") or [{}])[0].get("teams")) or []
    for x in team_list:
        team_of(x.get("team") or {})
    d1 = set(TEAMS)
    try:
        prev = json.load(open(OUT, encoding="utf-8"))
    except (OSError, ValueError):
        prev = {}
    P = polls()
    pros = prospects(team_list)
    results, upcoming, protv = games(today, {p["team"] for p in pros})
    best = best_night(today, prev.get("best"), {p["espn"]: p["rank"] for p in pros})
    pool = players_pool(d1)
    confs = standings()
    R = ratings(season_games(today, d1))
    out = {"updatedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "today": today.isoformat(),
           "polls": P, "results": results[:40], "upcoming": upcoming[:40], "protv": protv[:60], "prospects": pros,
           "best": best, "players": pool, "confs": confs, "ratings": R, "bubble": bubble(confs, R, P) if R else None,
           "tourney": tourney(today), "showcase": showcase(upcoming, today), "recruits": recruits(today, prev.get("recruits")),
           "portal": portal(today, pool, R), "nbaclass": nba_class(), "teams": TEAMS}
    if not P and not results and not upcoming:
        print("College: nothing came back from ESPN; keeping the old file")
        return
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"College: {len(P)} polls, {len(results)} results, {len(upcoming)} upcoming, {len(pros)} prospects, "
          f"{len((best or {}).get('lines') or [])} best lines, {len(pool)} players, {len(confs)} conferences, {len(R)} rated teams")


if __name__ == "__main__":
    main()

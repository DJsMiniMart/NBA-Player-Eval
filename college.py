"""The Test Tube: a quick look at men's college basketball, from ESPN's public feeds.

Writes data/college.json:
  polls:     AP Top 25 and the Coaches Poll (rank, last week, record, points, first-place votes, others receiving votes)
  results:   the last 3 days of games with a ranked team, with upsets marked
  upcoming:  the next 7 days of games with a ranked team or a top draft prospect, biggest first
  prospects: the top 2027 draft prospects on the site's Draft Board who play college ball: season averages,
             their last game and how their last 5 compare with their season
  teams:     ESPN id -> name, short name, logo, color (for everything above)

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
    odds = ((c.get("odds") or [{}])[0] or {}).get("details") or ""
    note = next((n.get("headline") for n in c.get("notes") or [] if n.get("headline")), "")
    return {"id": str(e.get("id")), "date": e.get("date"), "state": st.get("state"), "status": st.get("shortDetail") or "",
            "home": sides["home"], "away": sides["away"], "neutral": bool(c.get("neutralSite")), "conf": bool(c.get("conferenceCompetition")),
            "venue": ((c.get("venue") or {}).get("fullName") or ""), "tv": tv, "odds": odds, "note": note}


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
    upcoming.sort(key=lambda g: (-g["heat"], g["date"]))
    return results, upcoming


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


def main():
    now = dt.datetime.now(CENTRAL)
    today = (now - dt.timedelta(hours=4)).date()   # before 4am counts as the night before
    team_list = ((((get(f"{SITE}/teams?limit=500", "teams") or {}).get("sports") or [{}])[0].get("leagues") or [{}])[0].get("teams")) or []
    P = polls()
    pros = prospects(team_list)
    results, upcoming = games(today, {p["team"] for p in pros})
    used = {p["team"] for p in pros} | {r["team"] for poll in P for r in poll["ranks"] + poll["others"]} | \
        {s["team"] for g in results + upcoming for s in (g["home"], g["away"])}
    out = {"updatedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "today": today.isoformat(),
           "polls": P, "results": results[:40], "upcoming": upcoming[:40], "prospects": pros,
           "teams": {k: v for k, v in TEAMS.items() if k in used}}
    if not P and not results and not upcoming:
        print("College: nothing came back from ESPN; keeping the old file")
        return
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"College: {len(P)} polls, {len(results)} results, {len(upcoming)} upcoming, {len(pros)} prospects")


if __name__ == "__main__":
    main()

/* Stats page: every team's stats (sortable, with filters), league leaders and a sortable table of every player.
   Reads data/teams/league.json (team box score of every game) and data/teams/players.json (season totals per
   player), both built every morning by build_teams.py from the game feed. */
(function(){
"use strict";
const TEAMS = (window.PlayerPage && PlayerPage.TEAMS) || {};
const EAST = ["ATL","BOS","BKN","CHA","CHI","CLE","DET","IND","MIA","MIL","NYK","ORL","PHI","TOR","WAS"];
const COLS = ["pts","fgm","fga","fg3m","fg3a","ftm","fta","oreb","dreb","ast","stl","blk","tov","pf","paint","fast","second","offTov","bench"];
const I = Object.fromEntries(COLS.map((c,i) => [c, i]));
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fold = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, "").replace(/[^a-z]/g, "");
const logo = c => TEAMS[c] ? `${teamBadge(TEAMS[c].id)}` : "";
const n0 = v => v == null || !isFinite(v) ? "—" : Math.round(v).toLocaleString();
const n1 = v => v == null || !isFinite(v) ? "—" : v.toFixed(1);
const n3 = v => v == null || !isFinite(v) ? "—" : v.toFixed(3);
const pc = v => v == null || !isFinite(v) ? "—" : (v * 100).toFixed(1);
const sg = v => v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : "") + v.toFixed(1);
const sgi = v => v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : "") + Math.round(v);
async function getJSON(p){ try{ const r = await fetch(p + "?t=" + Date.now()); return r.ok ? await r.json() : null; }catch(_){ return null; } }

let LEAGUE = null, PLAYERS = null, PLOGS = null, IDS = new Map(), REC = {};
/* filters: every game-level filter works for teams and players; the last few are players only */
const FDEF = {qtr:"all", games:"all", loc:"all", opp:"all", res:"all", when:"all", from:"", to:"", rest:"all", margin:"all", after:"all", role:"all", mins:"0", pos:"all", age:"all"};
const GAMEK = ["qtr", "games", "loc", "opp", "res", "when", "from", "to", "rest", "margin", "after", "role", "mins"], PLAYERK = ["pos", "age"];
const T = Object.assign({}, FDEF, {conf:"all", mode:"pg", sort:"pe", dir:-1});
const L = {mode:"pg"};
const P = Object.assign({}, FDEF, {q:"", team:"", qual:true, mode:"pg", sort:"pe", dir:-1});
const DIV = {Atlantic: "BOS BKN NYK PHI TOR", Central: "CHI CLE DET IND MIL", Southeast: "ATL CHA MIA ORL WAS", Northwest: "DEN MIN OKC POR UTA", Pacific: "GSW LAC LAL PHX SAC", Southwest: "DAL HOU MEM NOP SAS"};
let CTX = {}, TOP = {}, ASB = null, ST = new Map(), ROOK = new Set();
/* every team-game's situation: date, opponent, rest, finish, overtime, last game's result, and whether the
   opponent was a top-10 offense or defense going into that day */
function context(){
  CTX = {}; TOP = {};
  const games = ((LEAGUE && LEAGUE.games) || []).slice().sort((a, b) => a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0), by = {};
  games.forEach(g => [[g[2], g[3], g[4], g[5]], [g[3], g[2], g[5], g[4]]].forEach(([c, o, me, them]) => (by[c] = by[c] || []).push({gid: g[0], d: g[1], opp: o, won: me[0] > them[0], margin: Math.abs(me[0] - them[0]), ot: (g[6] || 48) > 48})));
  Object.entries(by).forEach(([c, L]) => L.forEach((x, i) => { const pv = L[i - 1]; x.rest = pv ? Math.round((new Date(x.d + "T12:00:00") - new Date(pv.d + "T12:00:00")) / 864e5) - 1 : null; x.after = pv ? (pv.won ? "w" : "l") : null; CTX[x.gid + ":" + c] = x; }));
  const acc = {}; let day = null;
  const rank = () => { const R = Object.entries(acc).filter(([, a]) => a.n >= 5).map(([c, a]) => ({c, o: a.pf / a.ps * 100, d: a.pa / a.ps * 100}));
    return {o: new Set(R.slice().sort((a, b) => b.o - a.o).slice(0, 10).map(x => x.c)), d: new Set(R.slice().sort((a, b) => a.d - b.d).slice(0, 10).map(x => x.c))}; };
  games.forEach(g => { if(g[1] !== day){ day = g[1]; TOP[day] = rank(); }
    const ps = (poss(g[4]) + poss(g[5])) / 2; [[g[2], g[4], g[5]], [g[3], g[5], g[4]]].forEach(([c, me, them]) => { const a = acc[c] = acc[c] || {n: 0, pf: 0, pa: 0, ps: 0}; a.n++; a.pf += me[0]; a.pa += them[0]; a.ps += ps; }); });
}
/* ---------- quarters: box scores by period (data/teams/qlogs.json) ---------- */
let QLOGS = null, QI = {}, QT = null, QT_F = null;
const qOk = (f, per) => f === "all" || (f === "ot" ? per >= 5 : f === "h1" ? per <= 2 : f === "h2" ? per >= 3 : f === "4ot" ? per >= 4 : per === +f);
const QNAME = {"1": "1st quarters", "2": "2nd quarters", "3": "3rd quarters", "4": "4th quarters", ot: "overtimes", h1: "1st halves", h2: "2nd halves (and OT)", "4ot": "4th quarters and OT"};
async function loadQuarters(){
  if(QLOGS) return true;
  const [q, pl] = await Promise.all([getJSON("data/teams/qlogs.json"), PLOGS ? PLOGS : getJSON("data/teams/plogs.json")]);
  if(!q || !pl) return false;
  QLOGS = q; PLOGS = pl; QI = {};
  Object.entries(q.players).forEach(([pid, rows]) => { const m = QI[pid] = new Map(); rows.forEach(r => { if(!m.has(r[0])) m.set(r[0], []); m.get(r[0]).push(r); }); });
  return true;
}
/* each team's line for the chosen quarters of each game, added up from its players (team rebounds aren't in it) */
function quarterTeams(f){
  const out = {}, G = PLOGS.games;
  Object.entries(QI).forEach(([pid, m]) => {
    const logs = (PLOGS.players[pid] || [null, []])[1], home = new Map(logs.map(x => [x[0], x[1] === 1]));
    m.forEach((rows, gi) => { if(!home.has(gi)) return; const g = G[gi], team = home.get(gi) ? g[2] : g[3], o = out[g[0]] = out[g[0]] || {pers: new Set()};
      rows.forEach(r => { o.pers.add(r[1]); if(!qOk(f, r[1])) return; const L = o[team] = o[team] || COLS.map(() => 0);
        L[I.pts] += r[3]; L[I.ast] += r[4]; L[I.dreb] += r[5]; L[I.oreb] += r[6]; L[I.stl] += r[7]; L[I.blk] += r[8]; L[I.tov] += r[9];
        L[I.fgm] += r[10]; L[I.fga] += r[11]; L[I.fg3m] += r[12]; L[I.fg3a] += r[13]; L[I.ftm] += r[14]; L[I.fta] += r[15]; }); });
  });
  Object.values(out).forEach(o => { o.min = [...o.pers].filter(p => qOk(f, p)).reduce((a, p) => a + (p >= 5 ? 5 : 12), 0); });
  return out;
}
const oppOk2 = (f, c, d) => { if(f === "all") return true; if(f === "topD" || f === "topO"){ const t = TOP[d]; return !!t && t[f === "topD" ? "d" : "o"].has(c); }
  if(f.startsWith("div:")) return DIV[f.slice(4)].split(" ").includes(c); if(f.startsWith("team:")) return c === f.slice(5); return oppOk(f, c); };
function gameOk(F, x, home, won){
  if(F.loc !== "all" && (F.loc === "home") !== home) return false;
  if(F.res !== "all" && (F.res === "w") !== won) return false;
  if(!x) return F.opp === "all" && F.when === "all" && F.rest === "all" && F.margin === "all" && F.after === "all";
  if(!oppOk2(F.opp, x.opp, x.d)) return false;
  if(F.when === "pre" && !(ASB && x.d < ASB)) return false;
  if(F.when === "post" && !(ASB && x.d >= ASB)) return false;
  if(F.when === "custom" && ((F.from && x.d < F.from) || (F.to && x.d > F.to))) return false;
  if(/^\d{4}-\d\d$/.test(F.when) && x.d.slice(0, 7) !== F.when) return false;
  if(F.rest !== "all" && !(x.rest != null && (F.rest === "b2b" ? x.rest === 0 : F.rest === "1" ? x.rest === 1 : x.rest >= 2))) return false;
  if(F.margin === "close" && x.margin > 5) return false;
  if(F.margin === "blow" && x.margin < 15) return false;
  if(F.margin === "ot" && !x.ot) return false;
  if(F.after !== "all" && x.after !== F.after) return false;
  return true;
}
/* position and age come from the season stat file (positions are that season's, e.g. PG; rookies from the rookie list) */
function playerOk(F, name){
  if(F.pos === "all" && F.age === "all") return true;
  const s = ST.get(IDS.get(fold(name))); if(!s) return false;
  const pos = String(s.pos || ""), has = t => pos.split("-").includes(t);
  const P2 = {G: has("PG") || has("SG") || has("G"), F: has("SF") || has("PF") || has("F"), C: has("C"), PG: has("PG"), SG: has("SG"), SF: has("SF"), PF: has("PF"), W: has("SG") || has("SF"), B: has("PF") || has("C")};
  if(F.pos !== "all" && !P2[F.pos]) return false;
  if(F.age === "rookie" && !ROOK.has(s.id)) return false;
  if(F.age === "u23" && !(s.age <= 23)) return false;
  if(F.age === "24" && !(s.age >= 24 && s.age <= 29)) return false;
  if(F.age === "30" && !(s.age >= 30)) return false;
  return true;
}
/* a plain-English line for what's filtered */
function describe(F, isP){
  const opp = F.opp === "good" ? "vs .500 or better teams" : F.opp === "bad" ? "vs teams below .500" : F.opp === "topD" ? "vs top-10 defenses (at the time)" : F.opp === "topO" ? "vs top-10 offenses (at the time)"
    : F.opp.startsWith("div:") ? `vs the ${F.opp.slice(4)} Division` : F.opp.startsWith("team:") ? `vs the ${(TEAMS[F.opp.slice(5)] || {}).n || F.opp.slice(5)}` : F.opp !== "all" ? `vs the ${F.opp}` : "";
  const when = F.when === "pre" ? "before the All-Star break" : F.when === "post" ? "after the All-Star break" : F.when === "custom" ? [F.from && `from ${F.from}`, F.to && `to ${F.to}`].filter(Boolean).join(" ")
    : F.when !== "all" ? new Date(F.when + "-15T12:00:00").toLocaleDateString("en-US", {month: "long", year: "numeric"}) : "";
  return [F.qtr !== "all" ? QNAME[F.qtr] : "", F.games !== "all" ? `last ${F.games} games` : "", F.loc !== "all" ? `${F.loc} games` : "", opp, F.res === "w" ? "wins" : F.res === "l" ? "losses" : "", when,
    F.rest === "b2b" ? "2nd night of back-to-backs" : F.rest === "1" ? "on 1 day of rest" : F.rest === "2" ? "on 2+ days of rest" : "",
    F.margin === "close" ? "games decided by 5 or less" : F.margin === "blow" ? "blowouts (15+)" : F.margin === "ot" ? "overtime games" : "", F.after === "w" ? "after a win" : F.after === "l" ? "after a loss" : "",
    isP && F.role === "start" ? "games he started" : isP && F.role === "bench" ? "games off the bench" : "", isP && F.mins !== "0" ? `games with ${F.mins}+ minutes` : "",
    isP && F.pos !== "all" ? {G: "guards", F: "forwards", C: "centers", PG: "point guards", SG: "shooting guards", SF: "small forwards", PF: "power forwards", W: "wings", B: "bigs"}[F.pos] : "",
    isP && F.age !== "all" ? {rookie: "rookies", u23: "age 23 or younger", "24": "age 24 to 29", "30": "age 30 or older"}[F.age] : ""].filter(Boolean);
}
/* each team's record so far, for "against .500 or better / below .500 teams" */
function records(){
  REC = {}; (LEAGUE ? LEAGUE.games : []).forEach(g => { const hw = g[4][0] > g[5][0]; [[g[2], hw], [g[3], !hw]].forEach(([c, w]) => { const r = REC[c] = REC[c] || [0, 0]; r[w ? 0 : 1]++; }); });
}
const winPct = c => { const r = REC[c]; return r && r[0] + r[1] ? r[0] / (r[0] + r[1]) : 0; };
const oppOk = (f, c) => f === "all" || (f === "good" ? winPct(c) >= .5 : f === "bad" ? winPct(c) < .5 : (f === "East") === EAST.includes(c));

/* ---------- teams ---------- */
const poss = s => s[I.fga] - s[I.oreb] + s[I.tov] + 0.44 * s[I.fta];
function teamRows(){
  const by = {};
  Object.keys(TEAMS).forEach(c => by[c] = []);
  (LEAGUE ? LEAGUE.games : []).forEach(g => {
    [[g[2], g[4], g[5], true, g[3]], [g[3], g[5], g[4], false, g[2]]].forEach(([c, me, them, home, opp]) => { if(by[c]) by[c].push({gid: g[0], d: g[1], me, them, home, opp, min:g[6] || 48, clutch: !!g[7]}); });
  });
  return Object.entries(by).filter(([c]) => T.conf === "all" || (T.conf === "East") === EAST.includes(c)).map(([c, list]) => {
    let games = list.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0).filter(g => gameOk(T, CTX[g.gid + ":" + c], g.home, g.me[0] > g.them[0]));
    if(T.games !== "all") games = games.slice(-(+T.games));
    if(T.qtr !== "all" && QT) games = games.map(g => { const q = QT[g.gid]; return q && q[c] && q[g.opp] && q.min ? Object.assign({}, g, {me: q[c], them: q[g.opp], min: q.min, clutch: false}) : null; }).filter(Boolean);
    const n = games.length;
    const t = COLS.map(() => 0), o = COLS.map(() => 0);
    let w = 0, min = 0;
    games.forEach(g => { g.me.forEach((v,i) => t[i] += v); g.them.forEach((v,i) => o[i] += v); if(g.me[0] > g.them[0]) w++; min += g.min; });
    const P2 = (poss(t) + poss(o)) / 2;
    const per = T.mode === "pg" && n ? 1 / n : T.mode === "p100" && P2 ? 100 / P2 : 1;
    const reb = t[I.oreb] + t[I.dreb];
    const cg = games.filter(g => g.clutch), cw = cg.filter(g => g.me[0] > g.them[0]).length;
    return {c, n, w, l: n - w, winp: n ? w / n : null, cw, cl: cg.length - cw, cwp: cg.length ? cw / cg.length : null,
      pts: t[I.pts]*per, opp: o[I.pts]*per, diff: (t[I.pts] - o[I.pts])*per,
      ortg: P2 ? 100*t[I.pts]/P2 : null, drtg: P2 ? 100*o[I.pts]/P2 : null, net: P2 ? 100*(t[I.pts]-o[I.pts])/P2 : null,
      pace: min ? 48*P2/min : null,
      pe: n ? (t[I.pts] + 2*t[I.ast] + reb + 2*t[I.stl] + 2*t[I.blk] - 2*t[I.tov]) / (48*n) : null,
      fgm: t[I.fgm]*per, fga: t[I.fga]*per, fgp: t[I.fga] ? t[I.fgm]/t[I.fga] : null,
      fg3m: t[I.fg3m]*per, fg3a: t[I.fg3a]*per, fg3p: t[I.fg3a] ? t[I.fg3m]/t[I.fg3a] : null,
      ftm: t[I.ftm]*per, fta: t[I.fta]*per, ftp: t[I.fta] ? t[I.ftm]/t[I.fta] : null,
      efg: t[I.fga] ? (t[I.fgm] + .5*t[I.fg3m])/t[I.fga] : null, ts: t[I.fga] ? t[I.pts]/(2*(t[I.fga] + .44*t[I.fta])) : null,
      reb: reb*per, oreb: t[I.oreb]*per, dreb: t[I.dreb]*per,
      orbp: t[I.oreb] + o[I.dreb] ? t[I.oreb]/(t[I.oreb] + o[I.dreb]) : null, drbp: t[I.dreb] + o[I.oreb] ? t[I.dreb]/(t[I.dreb] + o[I.oreb]) : null,
      ast: t[I.ast]*per, stl: t[I.stl]*per, blk: t[I.blk]*per, tov: t[I.tov]*per, tovp: poss(t) ? 100*t[I.tov]/poss(t) : null,
      pf: t[I.pf]*per, oefg: o[I.fga] ? (o[I.fgm] + .5*o[I.fg3m])/o[I.fga] : null, ofg3p: o[I.fg3a] ? o[I.fg3m]/o[I.fg3a] : null,
      oreb_allowed: (o[I.oreb] + o[I.dreb])*per,
      paint: t[I.paint]*per, fast: t[I.fast]*per, second: t[I.second]*per, offTov: t[I.offTov]*per, bench: t[I.bench]*per};
  });
}
/* key, header, format, which way is better (1 higher, -1 lower, 0 neither), tooltip */
const TCOLS = [
  ["n","GP",n0,0,"Games played"],["w","W",n0,1],["l","L",n0,-1],["winp","Win%",pc,1],
  ["cw","Clutch W",n0,1,"Wins in games that were within 5 in the last 5 minutes"],["cl","Clutch L",n0,-1,"Losses in games that were within 5 in the last 5 minutes"],["cwp","Clutch Win%",pc,1,"Win % in close games (within 5 in the last 5 minutes)"],
  ["pts","PTS",n1,1,"Points"],["opp","OPP",n1,-1,"Points allowed"],["diff","+/-",sg,1,"Point margin"],
  ["pe","Team Pulse",n3,1,"(PTS + AST×2 + REB + STL×2 + BLK×2 − TOV×2) ÷ 48, per game"],
  ["ortg","ORtg",n1,1,"Points scored per 100 possessions"],["drtg","DRtg",n1,-1,"Points allowed per 100 possessions"],["net","Net",sg,1,"Net rating"],["pace","Pace",n1,0,"Possessions per 48 minutes"],
  ["reb","REB",n1,1,"Rebounds"],["oreb","OREB",n1,1],["dreb","DREB",n1,1],["orbp","OREB%",pc,1,"Share of available offensive rebounds"],["drbp","DREB%",pc,1,"Share of available defensive rebounds"],
  ["ast","AST",n1,1],["stl","STL",n1,1],["blk","BLK",n1,1],["tov","TOV",n1,-1],["tovp","TOV%",n1,-1,"Turnovers per 100 plays"],["pf","PF",n1,-1,"Fouls"],
  ["fgm","FGM",n1,1],["fga","FGA",n1,0],["fgp","FG%",pc,1],["fg3m","3PM",n1,1],["fg3a","3PA",n1,0],["fg3p","3P%",pc,1],
  ["ftm","FTM",n1,1],["fta","FTA",n1,0],["ftp","FT%",pc,1],["efg","eFG%",pc,1,"Effective FG%"],["ts","TS%",pc,1,"True shooting %"],
  ["oefg","Opp eFG%",pc,-1],["ofg3p","Opp 3P%",pc,-1],
  ["paint","Paint",n1,1,"Points in the paint"],["fast","Fast break",n1,1],["second","2nd chance",n1,1],["offTov","Pts off TOV",n1,1],["bench","Bench",n1,1,"Bench points"],
];
const RATES = ["ortg","drtg","net","pace","tovp"];
function moreCount(x, F, isP){   // how many of the "More filters" are on, shown on the summary
  const ks = ["when", "rest", "margin", "after"].concat(isP ? ["mins", "pos", "age"] : []), n = ks.filter(k => F[k] !== FDEF[k]).length;
  $(x + "Count").textContent = n || ""; if(n) $(x + "More").open = true;
}
async function drawTeams(){
  if(T.qtr !== "all"){
    if(!QLOGS){ $('teamTable').innerHTML = `<div class="empty">Loading every quarter…</div>`; if(!(await loadQuarters())){ $('teamTable').innerHTML = `<div class="empty">Quarter-by-quarter stats aren't ready yet. They fill in with tonight's update.</div>`; return; } }
    if(QT_F !== T.qtr){ QT = quarterTeams(T.qtr); QT_F = T.qtr; }
  }
  const fl = describe(T, false), anyT = GAMEK.some(k => T[k] !== FDEF[k]);
  $('tReset').hidden = !anyT; moreCount("t", T, false);
  $('tFilterNote').hidden = !anyT; if(anyT) $('tFilterNote').textContent = `Showing ${fl.join(", ")}. Teams with no games that match are left out.${/500/.test(T.opp) ? " Records for .500 are each team's record today." : ""}${T.qtr !== "all" ? " By quarter, W and L are quarters won and lost, numbers add up the players (no team rebounds), and clutch, paint and bench columns don't apply." : ""}`;
  if(!LEAGUE || !LEAGUE.games.length){ $('teamTable').innerHTML = `<div class="empty">No games yet this season.</div>`; return; }
  const rows = teamRows().filter(r => r.n);
  const col = TCOLS.find(c => c[0] === T.sort) || TCOLS[7];
  rows.sort((a,b) => ((a[T.sort] ?? -1e9) - (b[T.sort] ?? -1e9)) * T.dir || a.c.localeCompare(b.c));
  const ext = {};
  TCOLS.forEach(([k, , , better]) => {
    if(!better) return;
    const vals = rows.map(r => r[k]).filter(v => v != null && isFinite(v));
    if(vals.length > 1) ext[k] = better > 0 ? [Math.max(...vals), Math.min(...vals)] : [Math.min(...vals), Math.max(...vals)];
  });
  const cls = (k, v) => !ext[k] || v == null ? "" : v === ext[k][0] ? "best" : v === ext[k][1] ? "worst" : "";
  $('teamTable').innerHTML = `<table><thead><tr><th class="l">#</th><th class="l stick" data-k="team">Team</th>${TCOLS.map(([k, h, , , tip]) => `<th data-k="${k}" class="${k === T.sort ? "on" : ""}"${tip ? ` title="${esc(tip)}"` : ""}>${h}${k === T.sort ? (T.dir < 0 ? " ▾" : " ▴") : ""}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr><td class="l rk">${i + 1}</td><td class="l tm stick"><a href="team.html#${r.c}"><img src="${logo(r.c)}" alt="" onerror="this.remove()">${esc(TEAMS[r.c].n)}</a></td>
      ${TCOLS.map(([k, , f]) => `<td class="${k === T.sort ? "on " : ""}${cls(k, r[k])}">${(T.mode === "tot" && f === n1 && !RATES.includes(k) ? n0 : f)(r[k])}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  $('teamTable').querySelectorAll('th[data-k]').forEach(th => th.onclick = () => {
    const k = th.dataset.k;
    if(k === "team"){ T.sort = "team"; }
    if(T.sort === k) T.dir *= -1; else { T.sort = k; const c = TCOLS.find(x => x[0] === k); T.dir = c && c[3] < 0 ? 1 : -1; }
    drawTeams();
  });
}

/* ---------- players ---------- */
const PC = Object.fromEntries(["id","name","team","g","gs","min","pts","ast","dreb","oreb","stl","blk","tov","fgm","fga","fg3m","fg3a","ftm","fta","pm","dd","td","high",
  "c_sec","c_pts","c_ast","c_reb","c_stl","c_blk","c_tov","c_fgm","c_fga","c_fg3m","c_fg3a","c_ftm","c_fta","c_pm"].map((c,i) => [c, i]));
/* the All players filters: rebuild each player's totals from just the games that match */
const pFiltered = () => GAMEK.some(k => P[k] !== FDEF[k]);
function filteredRows(){
  if(!PLOGS) return [];
  const G = PLOGS.games, out = [];
  Object.entries(PLOGS.players).forEach(([pid, [name, logs]]) => {
    let L = logs.filter(x => { const g = G[x[0]], home = x[1] === 1, me = home ? g[2] : g[3], won = home ? g[4] > g[5] : g[5] > g[4];
      return gameOk(P, CTX[g[0] + ":" + me], home, won) && (P.role === "all" || (P.role === "start") === (x[2] === 1)) && (+x[3] || 0) >= +P.mins; });
    if(P.games !== "all") L = L.slice(-(+P.games));
    if(!L.length) return;
    if(P.qtr !== "all"){   // only the chosen quarters of those games
      const m = QI[pid]; if(!m) return;
      const Lq = [];
      L.forEach(x => { const rows = (m.get(x[0]) || []).filter(r => qOk(P.qtr, r[1])); if(!rows.length) return; const v = Array(15).fill(0); rows.forEach(r => { for(let i = 0; i < 15; i++) v[i] += r[2 + i]; }); if(v[0] <= 0) return; v[0] = v[0] / 60; Lq.push([x[0], x[1], x[2], ...v]); });
      L = Lq; if(!L.length) return;
    }
    const last = L[L.length - 1], g = G[last[0]], team = last[1] === 1 ? g[2] : g[3];
    const t = Array(15).fill(0); let dd = 0, td = 0, high = 0;
    L.forEach(x => { for(let i = 0; i < 15; i++) t[i] += +x[3 + i] || 0; const cats = [x[4], x[6] + x[7], x[5], x[8], x[9]].filter(v => v >= 10).length; dd += cats >= 2; td += cats >= 3; high = Math.max(high, x[4]); });
    // [id, name, team, g, gs, min, pts, ast, dreb, oreb, stl, blk, tov, fgm, fga, fg3m, fg3a, ftm, fta, pm, dd, td, high, clutch (not split by game)]
    out.push([pid, name, team, L.length, L.filter(x => x[2] === 1).length, Math.round(t[0] * 10) / 10, ...t.slice(1, 15), dd, td, high, null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
  return out;
}
function players(useFilters){
  let src = useFilters && pFiltered() ? filteredRows() : ((PLAYERS && PLAYERS.players) || []);
  if(useFilters) src = src.filter(r => playerOk(P, r[PC.name]));
  const most = Math.max(1, ...src.map(r => r[PC.g]));
  const minG = Math.max(1, Math.ceil(most * 0.5)), frac = Math.min(1, most / 82);
  const list = src.map(r => {
    const g = r[PC.g], reb = r[PC.dreb] + r[PC.oreb], mins = r[PC.min];
    const o = {id: IDS.get(fold(r[PC.name])), name: r[PC.name], team: r[PC.team], g, gs: r[PC.gs], min: mins,
      pts: r[PC.pts], reb, oreb: r[PC.oreb], dreb: r[PC.dreb], ast: r[PC.ast], stl: r[PC.stl], blk: r[PC.blk], tov: r[PC.tov],
      fgm: r[PC.fgm], fga: r[PC.fga], fg3m: r[PC.fg3m], fg3a: r[PC.fg3a], ftm: r[PC.ftm], fta: r[PC.fta], pm: r[PC.pm],
      dd: r[PC.dd], td: r[PC.td], high: r[PC.high],
      pe: mins ? (r[PC.pts] + 2*r[PC.ast] + reb + 2*r[PC.stl] + 2*r[PC.blk] - 2*r[PC.tov]) / mins : null,
      mvrp: mins ? (r[PC.pts] + 2*r[PC.ast] + reb + 2*r[PC.stl] + 2*r[PC.blk] - 2*r[PC.tov] - (r[PC.fga] - r[PC.fgm]) - .5*(r[PC.fta] - r[PC.ftm])) / mins : null,
      fgp: r[PC.fga] ? r[PC.fgm]/r[PC.fga] : null, fg3p: r[PC.fg3a] ? r[PC.fg3m]/r[PC.fg3a] : null, ftp: r[PC.fta] ? r[PC.ftm]/r[PC.fta] : null,
      stocks: r[PC.stl] + r[PC.blk],
      cmin: (r[PC.c_sec] || 0) / 60, cpts: r[PC.c_pts] || 0, cfgm: r[PC.c_fgm] || 0, cfga: r[PC.c_fga] || 0, cpm: r[PC.c_pm] || 0,
      cfgp: r[PC.c_fga] ? r[PC.c_fgm] / r[PC.c_fga] : null};
    /* Clutch Pulse: the Pulse formula on crunch-time stats only (last 5 min of the 4th/OT, score within 5), per crunch-time minute; 0 if none */
    o.cpe = o.cmin ? ((r[PC.c_pts]||0) + 2*(r[PC.c_ast]||0) + (r[PC.c_reb]||0) + 2*(r[PC.c_stl]||0) + 2*(r[PC.c_blk]||0) - 2*(r[PC.c_tov]||0)) / o.cmin : 0;
    o.qcl = o.cmin >= CLUTCH_MIN;
    o.qual = g >= minG && mins / g >= (useFilters && P.qtr !== "all" ? (/^h/.test(P.qtr) ? 5 : 2.5) : 10);   // 10 minutes a game, scaled down for a quarter or half
    o.qfg = r[PC.fgm] >= Math.max(2, Math.ceil(300 * frac));
    o.q3 = r[PC.fg3m] >= Math.max(1, Math.ceil(82 * frac));
    o.qft = r[PC.ftm] >= Math.max(1, Math.ceil(125 * frac));
    return o;
  });
  return {list, minG, most, frac};
}
const CLUTCH_MIN = 3;   // crunch-time minutes needed for the Clutch Pulse leaders
const NOPG = ["pe","mvrp","cpe","fgp","fg3p","ftp","cfgp","dd","td","high","g","gs"];
/* per 36 minutes, or per 100 possessions while he's on the floor (his minutes x his team's pace) */
let PACE = {};
const CLUTCHK = ["cmin", "cpts", "cpm"];
const per = (p, k, mode) => {
  if(NOPG.includes(k) || mode === "tot") return p[k];
  if(mode === "pg" || CLUTCHK.includes(k) || k === "min") return p[k] / p.g;
  if(mode === "p36") return p.min ? p[k] / p.min * 36 : null;
  if(mode === "p100"){ const poss = p.min / 48 * (PACE[p.team] || 100); return poss ? p[k] / poss * 100 : null; }
  return p[k];
};
/* key, title, format per game, format total, needs (qualifier), note */
const LEADS = [
  ["pts","Points",n1,n0],["reb","Rebounds",n1,n0],["ast","Assists",n1,n0],["stl","Steals",n1,n0],["blk","Blocks",n1,n0],
  ["pm","Plus / minus",sg,v => (v > 0 ? "+" : "") + Math.round(v)],["pe","Pulse",n3,n3,"qual","per minute"],["mvrp","Pulse+",n3,n3,"qual","missed shots count"],
  ["cpe","Clutch Pulse",n3,n3,"qcl","crunch-time stats only"],["cpts","Crunch-time points",n1,n0],["cpm","Crunch-time +/-",sg,v => (v > 0 ? "+" : "") + Math.round(v)],
  ["fg3m","3-pointers made",n1,n0],["stocks","Steals + blocks",n1,n0],["oreb","Offensive rebounds",n1,n0],["min","Minutes",n1,n0],
  ["fgp","Field goal %",pc,pc,"qfg"],["fg3p","3-point %",pc,pc,"q3"],["ftp","Free throw %",pc,pc,"qft"],
  ["dd","Double-doubles",n0,n0],["td","Triple-doubles",n0,n0],["high","Most points in a game",n0,n0],["tov","Turnovers",n1,n0,null,"most"],
];
function nameCell(p){
  const nm = p.id ? `<a href="pe.html#/player/${encodeURIComponent(p.id)}">${esc(p.name)}</a>` : esc(p.name);
  return `${nm}<small>${esc(TEAMS[p.team] ? TEAMS[p.team].n : p.team)} · ${p.g} G</small>`;
}
function drawLeaders(){
  const {list, minG, most, frac} = players(false);
  if(!list.length){ $('leadBody').innerHTML = `<div class="empty">No games yet this season.</div>`; return; }
  $('qualNote').textContent = `Per-game leaders need at least ${minG} game${minG === 1 ? "" : "s"} (half the most anyone has played, ${most}) and 10 minutes a game. Shooting percentages need a minimum number of makes that grows through the season (field goals ${Math.max(2, Math.ceil(300 * frac))}, threes ${Math.max(1, Math.ceil(82 * frac))}, free throws ${Math.max(1, Math.ceil(125 * frac))}).`;
  const mode = L.mode;
  $('leadBody').innerHTML = LEADS.map(([k, title, fpg, ftot, need, note]) => {
    const totalsOnly = ["dd","td","high"].includes(k), rateOnly = ["pe","mvrp","cpe","fgp","fg3p","ftp"].includes(k);
    const m = totalsOnly ? "tot" : rateOnly ? "pg" : mode;
    const pool = list.filter(p => (need ? p[need] : (m === "pg" ? p.qual : true)) && per(p, k, m) != null);
    const top = pool.sort((a,b) => per(b, k, m) - per(a, k, m) || b.g - a.g).slice(0, 10).filter(p => per(p, k, m) > 0 || k === "pm");
    const fmt = m === "pg" ? fpg : ftot;
    const sub = note || (rateOnly ? "" : m === "pg" ? "per game" : "total");
    return `<div class="card lead"><h3><span>${title}</span><small>${esc(sub)}</small></h3>
      ${top.length ? `<ol>${top.map((p, i) => `<li><span class="n">${i + 1}</span><span class="who">${nameCell(p)}</span><span class="v">${fmt(per(p, k, m))}</span></li>`).join("")}</ol>` : `<div class="empty" style="padding:16px">No qualified players yet.</div>`}</div>`;
  }).join("");
}
/* ---------- team leaders: the same cards as the player leaders, ranking all 30 teams ----------
   To add or drop a category, edit this list: [key from teamRows(), title, format, 1 = higher is better / -1 = lower is better, note].
   Whole season, per game (rates and percentages as they are). */
const TLEADS = [
  ["winp", "Win %", pc, 1, "record"],
  ["net", "Net rating", sg, 1, "per 100 possessions"],
  ["ortg", "Offense", n1, 1, "points per 100 possessions"],
  ["drtg", "Defense", n1, -1, "allowed per 100 · lowest"],
  ["pts", "Points", n1, 1, "per game"],
  ["opp", "Points allowed", n1, -1, "per game · fewest"],
  ["diff", "Point margin", sg, 1, "per game"],
  ["pe", "Team Pulse", n3, 1, "per 48 minutes"],
  ["pace", "Pace", n1, 1, "possessions per 48 · fastest"],
  ["reb", "Rebounds", n1, 1, "per game"],
  ["orbp", "Offensive rebound %", pc, 1, "of available boards"],
  ["ast", "Assists", n1, 1, "per game"],
  ["tov", "Turnovers", n1, -1, "per game · fewest"],
  ["stl", "Steals", n1, 1, "per game"],
  ["blk", "Blocks", n1, 1, "per game"],
  ["fg3m", "3-pointers made", n1, 1, "per game"],
  ["fg3p", "3-point %", pc, 1, ""],
  ["fgp", "Field goal %", pc, 1, ""],
  ["ts", "True shooting %", pc, 1, ""],
  ["ftp", "Free throw %", pc, 1, ""],
  ["ofg3p", "Opponent 3-point %", pc, -1, "lowest"],
  ["oefg", "Opponent eFG%", pc, -1, "lowest"],
  ["paint", "Points in the paint", n1, 1, "per game"],
  ["fast", "Fast-break points", n1, 1, "per game"],
  ["offTov", "Points off turnovers", n1, 1, "per game"],
  ["bench", "Bench points", n1, 1, "per game"],
  ["cwp", "Clutch win %", pc, 1, "games within 5 in the last 5 min"],
];
const TL = {all: false};
function drawTeamLeaders(){
  const el = $('tleadBody');
  if(!el) return;
  if(!LEAGUE || !LEAGUE.games.length){ el.innerHTML = `<div class="empty">No games yet this season.</div>`; return; }
  const keep = {...T}; Object.assign(T, FDEF, {conf: "all", mode: "pg"});
  const rows = teamRows().filter(r => r.n);
  Object.assign(T, keep);
  const show = TL.all ? 30 : 10;
  el.innerHTML = TLEADS.map(([k, title, f, better, note]) => {
    const list = rows.filter(r => r[k] != null && isFinite(r[k])).sort((a, b) => (b[k] - a[k]) * better || b.winp - a.winp);
    return `<div class="card lead"><h3><span>${esc(title)}</span><small>${esc(note || "")}</small></h3>
      <ol>${list.slice(0, show).map((r, i) => `<li><span class="n">${i + 1}</span><span class="who tlw"><img src="${logo(r.c)}" alt="" onerror="this.remove()"><span><a href="team.html#${r.c}">${esc(TEAMS[r.c].n)}</a><small>${r.w}-${r.l}</small></span></span><span class="v">${f(r[k])}</span></li>`).join("")}</ol></div>`;
  }).join("");
}

const PCOLS = [["g","GP",n0,0],["gs","GS",n0,0],["min","MIN",n1,1],["pts","PTS",n1,1],["reb","REB",n1,1],["oreb","OREB",n1,1],["dreb","DREB",n1,1],
  ["ast","AST",n1,1],["stl","STL",n1,1],["blk","BLK",n1,1],["tov","TOV",n1,-1],["fgm","FGM",n1,1],["fga","FGA",n1,0],["fgp","FG%",pc,1],
  ["fg3m","3PM",n1,1],["fg3a","3PA",n1,0],["fg3p","3P%",pc,1],["ftm","FTM",n1,1],["fta","FTA",n1,0],["ftp","FT%",pc,1],
  ["pm","+/-",sg,1],["dd","DD",n0,1],["td","TD",n0,1],["high","High",n0,1],["pe","Pulse",n3,1],["mvrp","Pulse+",n3,1],["cpe","Clutch Pulse",n3,1],
  ["cmin","Clutch MIN",n1,1],["cpts","Clutch PTS",n1,1],["cfgp","Clutch FG%",pc,1],["cpm","Clutch +/-",sg,1]];
const CLUTCH_COLS = ["cpe", "cmin", "cpts", "cfgp", "cpm"];
async function drawPlayers(){
  const on = pFiltered(), anyP = on || PLAYERK.some(k => P[k] !== FDEF[k]);
  $('pReset').hidden = !anyP; moreCount("p", P, true);
  if(P.qtr !== "all" && !QLOGS){ $('playerTable').innerHTML = `<div class="empty">Loading every quarter…</div>`; if(!(await loadQuarters())){ $('playerTable').innerHTML = `<div class="empty">Quarter-by-quarter stats aren't ready yet. They fill in with tonight's update.</div>`; return; } }
  if(on && !PLOGS){ $('playerTable').innerHTML = `<div class="empty">Loading every game…</div>`; PLOGS = await getJSON("data/teams/plogs.json"); if(!PLOGS){ $('playerTable').innerHTML = `<div class="empty">Couldn't load the game-by-game stats. Try again in a minute.</div>`; return; } }
  const fl = describe(P, true);
  const mnote = P.mode === "p36" ? "Per 36 = his numbers for every 36 minutes he plays (minutes stay per game)." : P.mode === "p100" ? "Per 100 poss = his numbers for every 100 possessions his team plays while he's on the floor, estimated from his minutes and his team's pace (minutes stay per game)." : "";
  $('pFilterNote').hidden = !anyP && !mnote; $('pFilterNote').textContent = [anyP ? `Showing ${fl.join(", ")}.${on ? " Clutch columns are for the whole season only." : ""}${/500/.test(P.opp) ? " Records for .500 are each team's record today." : ""}` : "", mnote].filter(Boolean).join(" ");
  const {list} = players(true);
  const q = fold(P.q);
  let rows = list.filter(p => (!P.qual || p.qual) && (!P.team || p.team === P.team) && (!q || fold(p.name).includes(q)));
  rows.sort((a,b) => P.sort === "name" ? a.name.localeCompare(b.name) * -P.dir : ((per(a, P.sort, P.mode) ?? -1e9) - (per(b, P.sort, P.mode) ?? -1e9)) * P.dir);
  const fmtTot = (k, f) => P.mode === "tot" && f === n1 && !["min"].includes(k) ? n0 : f;
  $('playerTable').innerHTML = rows.length ? `<table><thead><tr><th class="l">#</th><th class="l stick" data-k="name">Player</th><th class="l" data-k="team">Team</th>
    ${PCOLS.map(([k, h]) => `<th data-k="${k}" class="${k === P.sort ? "on" : ""}">${h}${k === P.sort ? (P.dir < 0 ? " ▾" : " ▴") : ""}</th>`).join("")}</tr></thead>
    <tbody>${rows.slice(0, 600).map((p, i) => `<tr><td class="l rk">${i + 1}</td><td class="l stick">${p.id ? `<a href="pe.html#/player/${encodeURIComponent(p.id)}">${esc(p.name)}</a>` : esc(p.name)}</td><td class="l"><a href="team.html#${p.team}">${esc(p.team)}</a></td>
      ${PCOLS.map(([k, , f]) => { const v = per(p, k, P.mode); return `<td class="${k === P.sort ? "on " : ""}${k === "pm" ? (v >= 0 ? "pos" : "neg") : ""}">${on && CLUTCH_COLS.includes(k) ? "—" : fmtTot(k, f)(v)}</td>`; }).join("")}</tr>`).join("")}</tbody></table>`
    : `<div class="empty">No players match.${P.qual ? " Try turning off “Only qualified players”." : ""}</div>`;
  $('playerTable').querySelectorAll('th[data-k]').forEach(th => th.onclick = () => {
    const k = th.dataset.k; if(k === "team") return;
    if(P.sort === k) P.dir *= -1; else { P.sort = k; const c = PCOLS.find(x => x[0] === k); P.dir = k === "name" ? -1 : c && c[3] < 0 ? 1 : -1; }
    drawPlayers();
  });
}

/* ---------- On/Off: the team's numbers with each player on the floor vs on the bench, from every five-man stretch ---------- */
const O = {team: "", with: "", without: "", games: "all", loc: "all"}, TFILE = {};
async function drawOnOff(){
  const code = O.team; if(!code) return;
  if(!TFILE[code]){ $('onoffTable').innerHTML = `<div class="empty">Loading…</div>`; TFILE[code] = await getJSON(`data/teams/${code}.json`); }
  const F = TFILE[code];
  if(!F || !F.stints || !F.stints.length){ $('onoffSum').innerHTML = ""; $('onoffTable').innerHTML = `<div class="empty">No lineup data for this team yet.</div>`; return; }
  const names = F.names || {};
  // which games: the team's games, newest last, then home/away and last N
  const info = {}; ((LEAGUE && LEAGUE.games) || []).forEach(g => { if(g[2] === code || g[3] === code) info[g[0]] = {d: g[1], home: g[2] === code}; });
  let gids = Object.keys(info).filter(gid => O.loc === "all" || (O.loc === "home") === info[gid].home).sort((a, b) => info[a].d < info[b].d ? -1 : info[a].d > info[b].d ? 1 : 0);
  if(O.games !== "all") gids = gids.slice(-(+O.games));
  const keep = new Set(gids);
  let S = F.stints.filter(x => keep.has(x[0]));
  // who's played the most, for the menus
  const secs = {}; F.stints.forEach(x => x[1].split(",").forEach(pid => secs[pid] = (secs[pid] || 0) + x[2]));
  const roster = Object.keys(secs).sort((a, b) => secs[b] - secs[a]);
  const opts = sel => `<option value="">Anyone</option>${roster.map(pid => `<option value="${pid}"${pid === sel ? " selected" : ""}>${esc(names[pid] || pid)}</option>`).join("")}`;
  $('oWith').innerHTML = opts(O.with); $('oWithout').innerHTML = opts(O.without);
  if(O.with) S = S.filter(x => x[1].split(",").includes(O.with));
  if(O.without) S = S.filter(x => !x[1].split(",").includes(O.without));
  const tot = S.reduce((a, x) => { a.s += x[2]; a.pf += x[3]; a.pa += x[4]; a.pof += x[5]; a.poa += x[6]; return a; }, {s: 0, pf: 0, pa: 0, pof: 0, poa: 0});
  const rt = (pts, ps) => ps ? 100 * pts / ps : null;
  const tn = TEAMS[code] ? TEAMS[code].n : code, cond = [O.with && `with ${names[O.with]}`, O.without && `without ${names[O.without]}`].filter(Boolean).join(" and ");
  $('onoffSum').innerHTML = tot.s ? `<p class="note" style="margin:0 0 8px"><b>${esc(tn)}</b>${cond ? " " + esc(cond) + " on the floor" : ""}${O.games !== "all" ? `, last ${O.games} games` : ""}${O.loc !== "all" ? `, ${O.loc}` : ""}:</p>
    <div class="oo-sum"><div><span>Minutes</span><b>${n0(tot.s / 60)}</b></div><div><span>+/-</span><b>${sgi(tot.pf - tot.pa)}</b></div><div><span>ORtg</span><b>${n1(rt(tot.pf, tot.pof))}</b></div><div><span>DRtg</span><b>${n1(rt(tot.pa, tot.poa))}</b></div><div><span>Net</span><b>${sg(rt(tot.pf, tot.pof) - rt(tot.pa, tot.poa))}</b></div></div>` : "";
  if(!tot.s){ $('onoffTable').innerHTML = `<div class="empty">No minutes match.${O.with && O.without ? " Those two may never have been on the floor that way." : ""}</div>`; return; }
  const rows = roster.filter(pid => pid !== O.with && pid !== O.without).map(pid => {
    const on = {s: 0, pf: 0, pa: 0, pof: 0, poa: 0}, off = {s: 0, pf: 0, pa: 0, pof: 0, poa: 0};
    S.forEach(x => { const o = x[1].split(",").includes(pid) ? on : off; o.s += x[2]; o.pf += x[3]; o.pa += x[4]; o.pof += x[5]; o.poa += x[6]; });
    const netOn = on.pof && on.poa ? rt(on.pf, on.pof) - rt(on.pa, on.poa) : null, netOff = off.pof && off.poa ? rt(off.pf, off.pof) - rt(off.pa, off.poa) : null;
    return {pid, name: names[pid] || pid, min: on.s / 60, pm: on.pf - on.pa, ortg: rt(on.pf, on.pof), drtg: rt(on.pa, on.poa), netOn, minOff: off.s / 60, netOff, diff: netOn != null && netOff != null ? netOn - netOff : null};
  }).filter(r => r.min > 0).sort((a, b) => b.min - a.min);
  const link = r => { const id = IDS.get(fold(r.name)); return id ? `<a href="pe.html#/player/${encodeURIComponent(id)}">${esc(r.name)}</a>` : esc(r.name); };
  const cls = v => v == null ? "" : v >= 0 ? "pos" : "neg";
  $('onoffTable').innerHTML = `<table><thead><tr><th class="l stick">Player</th><th title="Net on minus net off: how much better the team is with him out there">On − Off</th><th title="Minutes on the floor">MIN on</th><th title="Net rating with him on">Net on</th><th title="Net rating with him off">Net off</th><th title="Team +/- with him on the floor">+/- on</th><th title="Team points per 100 possessions with him on">ORtg on</th><th title="Opponent points per 100 possessions with him on">DRtg on</th><th title="Minutes with him on the bench">MIN off</th></tr></thead>
    <tbody>${rows.map(r => `<tr class="${r.min < 30 ? "thin" : ""}"><td class="l stick">${link(r)}</td><td class="${cls(r.diff)}"><b>${r.diff == null ? "—" : sg(r.diff)}</b></td><td>${n0(r.min)}</td><td class="${cls(r.netOn)}">${r.netOn == null ? "—" : sg(r.netOn)}</td><td class="${cls(r.netOff)}">${r.netOff == null ? "—" : sg(r.netOff)}</td><td class="${cls(r.pm)}">${sgi(r.pm)}</td><td>${n1(r.ortg)}</td><td>${n1(r.drtg)}</td><td>${n0(r.minOff)}</td></tr>`).join("")}</tbody></table>
    <p class="note" style="margin:8px 10px">Ratings are per 100 possessions (possessions estimated from shots, free throws, turnovers and offensive rebounds). Faded rows have under 30 minutes, too few to read much into.</p>`;
}
function seg(id, obj, draw){
  $(id).querySelectorAll('button').forEach(b => b.onclick = () => {
    obj.mode = b.dataset.m; $(id).querySelectorAll('button').forEach(x => x.classList.toggle("on", x === b)); draw();
  });
}
async function init(){
  const [lg, pl, st] = await Promise.all([getJSON("data/teams/league.json"), getJSON("data/teams/players.json"), getJSON("data/stats.json")]);
  LEAGUE = lg; PLAYERS = pl; records(); context();
  ((st && st.players) || []).forEach(p => ST.set(p.id, p));
  getJSON("data/rookies.json").then(r => { ROOK = new Set((r && r.ids) || []); if(P.age === "rookie") drawPlayers(); });
  { const keep = {...T}; Object.assign(T, {games: "all", loc: "all", opp: "all", res: "all", conf: "all", mode: "pg"}); teamRows().forEach(r => { if(r.pace) PACE[r.c] = r.pace; }); Object.assign(T, keep); }
  ((st && st.players) || []).forEach(p => IDS.set(fold(p.name), p.id));
  const games = LEAGUE ? LEAGUE.games.length : 0;
  $('meta').textContent = `${(LEAGUE && LEAGUE.season) || ""} season · ${games} game${games === 1 ? "" : "s"} played` + (LEAGUE && LEAGUE.at ? ` · updated ${new Date(LEAGUE.at).toLocaleString("en-US", {month:"short", day:"numeric", hour:"numeric", minute:"2-digit"})}` : "");
  $('pTeam').innerHTML += Object.keys(TEAMS).sort((a,b) => TEAMS[a].n.localeCompare(TEAMS[b].n)).map(c => `<option value="${c}">${esc(TEAMS[c].n)}</option>`).join("");
  $('tConf').onchange = e => { T.conf = e.target.value; drawTeams(); };
  // the Against and When menus, filled in from the teams and the season's months (the All-Star break comes from the schedule)
  const sched = await getJSON("data/schedule.json");
  { const ds = [...new Set(((sched && sched.games) || []).map(g => String(g[1]).slice(0, 10)))].sort(); let best = 0;
    for(let i = 1; i < ds.length; i++){ const m = ds[i].slice(5, 7); if(m !== "02" && m !== "03" && !(m === "01" && ds[i] > ds[i].slice(0, 8) + "25")) continue; const gap = (new Date(ds[i]) - new Date(ds[i - 1])) / 864e5; if(gap > best){ best = gap; ASB = ds[i]; } } }
  const months = [...new Set(((LEAGUE && LEAGUE.games) || []).map(g => g[1].slice(0, 7)))].sort();
  const whenOpts = `<option value="all">Whole season</option>${months.map(m => `<option value="${m}">${new Date(m + "-15T12:00:00").toLocaleDateString("en-US", {month: "long"})}</option>`).join("")}<option value="pre">Before the All-Star break</option><option value="post">After the All-Star break</option><option value="custom">Pick dates…</option>`;
  const teamsByName = Object.keys(TEAMS).sort((a, b) => TEAMS[a].n.localeCompare(TEAMS[b].n));
  const oppOpts = `<option value="all">Everyone</option><optgroup label="By record"><option value="good">.500 or better teams</option><option value="bad">Below .500 teams</option></optgroup>
    <optgroup label="By strength (at the time of the game)"><option value="topD">Top-10 defenses</option><option value="topO">Top-10 offenses</option></optgroup>
    <optgroup label="Conference"><option value="East">East teams</option><option value="West">West teams</option></optgroup>
    <optgroup label="Division">${Object.keys(DIV).map(d => `<option value="div:${d}">${d}</option>`).join("")}</optgroup>
    <optgroup label="Team">${teamsByName.map(c => `<option value="team:${c}">${esc(TEAMS[c].n)}</option>`).join("")}</optgroup>`;
  ["t", "p"].forEach(x => { $(x + "When").innerHTML = whenOpts; $(x + "Opp").innerHTML = oppOpts; });
  const wire = (x, F, draw) => {
    [["Qtr", "qtr"], ["Games", "games"], ["Loc", "loc"], ["Opp", "opp"], ["Res", "res"], ["When", "when"], ["From", "from"], ["To", "to"], ["Rest", "rest"], ["Margin", "margin"], ["After", "after"], ["Role", "role"], ["Mins", "mins"], ["Pos", "pos"], ["Age", "age"]]
      .forEach(([id, k]) => { const el = $(x + id); if(el) el.onchange = e => { F[k] = e.target.value; if(k === "when") $(x + "Dates").hidden = F.when !== "custom"; draw(); }; });
    $(x + "Reset").onclick = () => { Object.keys(FDEF).forEach(k => { F[k] = FDEF[k]; }); [["Qtr", "qtr"], ["Games", "games"], ["Loc", "loc"], ["Opp", "opp"], ["Res", "res"], ["When", "when"], ["From", "from"], ["To", "to"], ["Rest", "rest"], ["Margin", "margin"], ["After", "after"], ["Role", "role"], ["Mins", "mins"], ["Pos", "pos"], ["Age", "age"]].forEach(([id, k]) => { const el = $(x + id); if(el) el.value = FDEF[k]; }); $(x + "Dates").hidden = true; draw(); };
  };
  wire("t", T, drawTeams); wire("p", P, drawPlayers);
  // keep each filter's label with its menu (so they wrap as pairs on phones)
  document.querySelectorAll(".ctl label[for]").forEach(l => { const el = $(l.htmlFor); if(!el || el.tagName !== "SELECT" || l.parentElement.classList.contains("fi")) return; const w = document.createElement("span"); w.className = "fi"; l.before(w); w.append(l, el); if(el.id.endsWith("When")){ const d = $(el.id.replace("When", "Dates")); if(d) w.after(d); } });
  seg('tMode', T, drawTeams); seg('lMode', L, drawLeaders); seg('pMode', P, drawPlayers);
  document.querySelectorAll('#tlShow button').forEach(b => b.onclick = () => { TL.all = b.dataset.m === "all"; document.querySelectorAll('#tlShow button').forEach(x => x.classList.toggle("on", x === b)); drawTeamLeaders(); });
  $('pQ').oninput = e => { P.q = e.target.value; drawPlayers(); };
  $('pTeam').onchange = e => { P.team = e.target.value; drawPlayers(); };
  $('pQual').onchange = e => { P.qual = e.target.checked; drawPlayers(); };
  $('oTeam').innerHTML = teamsByName.map(c => `<option value="${c}">${esc(TEAMS[c].n)}</option>`).join(""); O.team = teamsByName[0];
  $('oTeam').onchange = e => { O.team = e.target.value; O.with = O.without = ""; drawOnOff(); };
  $('oWith').onchange = e => { O.with = e.target.value; drawOnOff(); };
  $('oWithout').onchange = e => { O.without = e.target.value; drawOnOff(); };
  $('oGames').onchange = e => { O.games = e.target.value; drawOnOff(); };
  $('oLoc').onchange = e => { O.loc = e.target.value; drawOnOff(); };
  drawTeams(); drawLeaders(); drawTeamLeaders(); drawPlayers(); drawOnOff();
  topScroll('teamTable'); topScroll('playerTable'); pinHead('teamTable'); pinHead('playerTable'); pinHead('onoffTable');
}
/* the table header stays pinned under the menu while you scroll the page past the table (a fixed copy of the
   real header, sized to match its columns and kept in step when the table scrolls sideways) */
function pinHead(id){
  const box = $(id); if(!box) return;
  const fh = document.createElement("div"); fh.className = "fhead"; fh.setAttribute("aria-hidden", "true"); document.body.appendChild(fh);
  let src = null;
  const top = () => { let y = 0; document.querySelectorAll(".sitenav, .jt").forEach(el => { const r = el.getBoundingClientRect(); if(getComputedStyle(el).position === "sticky" || getComputedStyle(el).position === "fixed") y = Math.max(y, r.bottom); }); return Math.max(0, y); };
  const build = () => {
    const t = box.querySelector("table"), th = t && t.tHead; src = th;
    if(!th){ fh.innerHTML = ""; fh.style.display = "none"; return; }
    fh.innerHTML = `<table><thead>${th.rows[0].outerHTML}</thead></table>`;
    fh.querySelectorAll("th").forEach((c, i) => c.onclick = () => { const real = th.rows[0].cells[i]; if(real) real.click(); });
    size();
  };
  const size = () => {
    if(!src) return; const t = box.querySelector("table"); const ft = fh.querySelector("table"); if(!t || !ft) return;
    ft.style.width = t.offsetWidth + "px";
    const a = src.rows[0].cells, b = ft.rows[0].cells;
    for(let i = 0; i < a.length && i < b.length; i++){ const w = a[i].getBoundingClientRect().width + "px"; b[i].style.width = w; b[i].style.minWidth = w; b[i].style.maxWidth = w; }
    place();
  };
  const place = () => {
    const t = box.querySelector("table"); if(!src || !t){ fh.style.display = "none"; return; }
    const y = top(), r = box.getBoundingClientRect(), h = src.getBoundingClientRect().height;
    const show = src.getBoundingClientRect().top < y && r.bottom > y + h + 30;
    fh.style.display = show ? "block" : "none"; if(!show) return;
    fh.style.top = y + "px"; fh.style.left = r.left + "px"; fh.style.width = box.clientWidth + "px";
    const ft = fh.querySelector("table"); ft.style.transform = `translateX(${-box.scrollLeft}px)`;
    const st = ft.querySelector("th.stick"); if(st) st.style.transform = `translateX(${Math.max(0, box.scrollLeft - st.offsetLeft)}px)`;
  };
  new MutationObserver(build).observe(box, {childList: true});
  window.addEventListener("scroll", place, {passive: true}); box.addEventListener("scroll", place, {passive: true});
  window.addEventListener("resize", size); if(window.ResizeObserver) new ResizeObserver(size).observe(box);
  build();
}
/* a scroll bar above a wide table, always visible (phones and Macs hide the normal one), kept in step with the table */
function topScroll(id){
  const box = $(id); if(!box || box.dataset.topScroll) return;
  box.dataset.topScroll = "1";
  const bar = document.createElement("div"); bar.className = "tw-top"; bar.setAttribute("role", "scrollbar"); bar.setAttribute("aria-controls", id); bar.setAttribute("aria-orientation", "horizontal");
  const thumb = document.createElement("div"); thumb.className = "tw-thumb"; bar.appendChild(thumb);
  box.parentNode.insertBefore(bar, box);
  const room = () => Math.max(0, box.scrollWidth - box.clientWidth);
  const paint = () => {
    const r = room();
    bar.style.display = r > 1 ? "" : "none";
    const w = Math.max(40, bar.clientWidth * box.clientWidth / Math.max(1, box.scrollWidth));
    thumb.style.width = w + "px";
    thumb.style.transform = `translateX(${r ? (bar.clientWidth - w) * box.scrollLeft / r : 0}px)`;
  };
  box.addEventListener("scroll", paint, {passive: true});
  let drag = null;
  const move = e => { if(!drag) return; const w = thumb.offsetWidth, span = Math.max(1, bar.clientWidth - w);
    box.scrollLeft = drag.left + (e.clientX - drag.x) * room() / span; };
  thumb.addEventListener("pointerdown", e => { drag = {x: e.clientX, left: box.scrollLeft}; thumb.setPointerCapture(e.pointerId); e.preventDefault(); });
  thumb.addEventListener("pointermove", move);
  thumb.addEventListener("pointerup", () => { drag = null; });
  thumb.addEventListener("pointercancel", () => { drag = null; });
  bar.addEventListener("pointerdown", e => { if(e.target !== bar) return; const rect = bar.getBoundingClientRect(), w = thumb.offsetWidth;
    box.scrollLeft = (e.clientX - rect.left - w / 2) / Math.max(1, bar.clientWidth - w) * room(); });
  new MutationObserver(paint).observe(box, {childList: true, subtree: true});
  if(window.ResizeObserver) new ResizeObserver(paint).observe(box);
  window.addEventListener("resize", paint);
  paint();
}
init();
})();

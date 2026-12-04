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
async function getJSON(p){ try{ const r = await fetch(p + "?t=" + Date.now()); return r.ok ? await r.json() : null; }catch(_){ return null; } }

let LEAGUE = null, PLAYERS = null, PLOGS = null, IDS = new Map(), REC = {};
const T = {games:"all", loc:"all", opp:"all", res:"all", conf:"all", mode:"pg", sort:"pe", dir:-1};
const L = {mode:"pg"};
const P = {q:"", team:"", qual:true, mode:"pg", sort:"pe", dir:-1, games:"all", loc:"all", opp:"all", res:"all", role:"all"};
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
    [[g[2], g[4], g[5], true, g[3]], [g[3], g[5], g[4], false, g[2]]].forEach(([c, me, them, home, opp]) => { if(by[c]) by[c].push({me, them, home, opp, min:g[6] || 48, clutch: !!g[7]}); });
  });
  return Object.entries(by).filter(([c]) => T.conf === "all" || (T.conf === "East") === EAST.includes(c)).map(([c, list]) => {
    let games = list.filter(g => (T.loc === "all" || (T.loc === "home") === g.home) && oppOk(T.opp, g.opp) && (T.res === "all" || (T.res === "w") === (g.me[0] > g.them[0])));
    if(T.games !== "all") games = games.slice(-(+T.games));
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
function drawTeams(){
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
const pFiltered = () => ["games", "loc", "opp", "res", "role"].some(k => P[k] !== "all");
function filteredRows(){
  if(!PLOGS) return [];
  const G = PLOGS.games, out = [];
  Object.entries(PLOGS.players).forEach(([pid, [name, logs]]) => {
    let L = logs.filter(x => { const g = G[x[0]], home = x[1] === 1, me = home ? g[2] : g[3], opp = home ? g[3] : g[2], won = home ? g[4] > g[5] : g[5] > g[4];
      return (P.loc === "all" || (P.loc === "home") === home) && oppOk(P.opp, opp) && (P.res === "all" || (P.res === "w") === won) && (P.role === "all" || (P.role === "start") === (x[2] === 1)); });
    if(P.games !== "all") L = L.slice(-(+P.games));
    if(!L.length) return;
    const last = L[L.length - 1], g = G[last[0]], team = last[1] === 1 ? g[2] : g[3];
    const t = Array(15).fill(0); let dd = 0, td = 0, high = 0;
    L.forEach(x => { for(let i = 0; i < 15; i++) t[i] += +x[3 + i] || 0; const cats = [x[4], x[6] + x[7], x[5], x[8], x[9]].filter(v => v >= 10).length; dd += cats >= 2; td += cats >= 3; high = Math.max(high, x[4]); });
    // [id, name, team, g, gs, min, pts, ast, dreb, oreb, stl, blk, tov, fgm, fga, fg3m, fg3a, ftm, fta, pm, dd, td, high, clutch (not split by game)]
    out.push([pid, name, team, L.length, L.filter(x => x[2] === 1).length, Math.round(t[0] * 10) / 10, ...t.slice(1, 15), dd, td, high, null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
  return out;
}
function players(useFilters){
  const src = useFilters && pFiltered() ? filteredRows() : ((PLAYERS && PLAYERS.players) || []);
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
    o.qual = g >= minG && mins / g >= 10;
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
  const keep = {...T}; Object.assign(T, {games: "all", loc: "all", opp: "all", res: "all", conf: "all", mode: "pg"});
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
  const on = pFiltered();
  $('pReset').hidden = !on;
  if(on && !PLOGS){ $('playerTable').innerHTML = `<div class="empty">Loading every game…</div>`; PLOGS = await getJSON("data/teams/plogs.json"); if(!PLOGS){ $('playerTable').innerHTML = `<div class="empty">Couldn't load the game-by-game stats. Try again in a minute.</div>`; return; } }
  const fl = [P.games !== "all" ? `last ${P.games} games` : "", P.loc !== "all" ? `${P.loc} games` : "", P.opp === "good" ? "vs .500 or better teams" : P.opp === "bad" ? "vs teams below .500" : P.opp !== "all" ? `vs the ${P.opp}` : "",
    P.res === "w" ? "wins" : P.res === "l" ? "losses" : "", P.role === "start" ? "games he started" : P.role === "bench" ? "games off the bench" : ""].filter(Boolean);
  const mnote = P.mode === "p36" ? "Per 36 = his numbers for every 36 minutes he plays (minutes stay per game)." : P.mode === "p100" ? "Per 100 poss = his numbers for every 100 possessions his team plays while he's on the floor, estimated from his minutes and his team's pace (minutes stay per game)." : "";
  $('pFilterNote').hidden = !on && !mnote; $('pFilterNote').textContent = [on ? `Showing ${fl.join(", ")}. Clutch columns are for the whole season only. Records for .500 are each team's record today.` : "", mnote].filter(Boolean).join(" ");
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

function seg(id, obj, draw){
  $(id).querySelectorAll('button').forEach(b => b.onclick = () => {
    obj.mode = b.dataset.m; $(id).querySelectorAll('button').forEach(x => x.classList.toggle("on", x === b)); draw();
  });
}
async function init(){
  const [lg, pl, st] = await Promise.all([getJSON("data/teams/league.json"), getJSON("data/teams/players.json"), getJSON("data/stats.json")]);
  LEAGUE = lg; PLAYERS = pl; records();
  { const keep = {...T}; Object.assign(T, {games: "all", loc: "all", opp: "all", res: "all", conf: "all", mode: "pg"}); teamRows().forEach(r => { if(r.pace) PACE[r.c] = r.pace; }); Object.assign(T, keep); }
  ((st && st.players) || []).forEach(p => IDS.set(fold(p.name), p.id));
  const games = LEAGUE ? LEAGUE.games.length : 0;
  $('meta').textContent = `${(LEAGUE && LEAGUE.season) || ""} season · ${games} game${games === 1 ? "" : "s"} played` + (LEAGUE && LEAGUE.at ? ` · updated ${new Date(LEAGUE.at).toLocaleString("en-US", {month:"short", day:"numeric", hour:"numeric", minute:"2-digit"})}` : "");
  $('pTeam').innerHTML += Object.keys(TEAMS).sort((a,b) => TEAMS[a].n.localeCompare(TEAMS[b].n)).map(c => `<option value="${c}">${esc(TEAMS[c].n)}</option>`).join("");
  $('tGames').onchange = e => { T.games = e.target.value; drawTeams(); };
  $('tLoc').onchange = e => { T.loc = e.target.value; drawTeams(); };
  $('tConf').onchange = e => { T.conf = e.target.value; drawTeams(); };
  $('tOpp').onchange = e => { T.opp = e.target.value; drawTeams(); };
  $('tRes').onchange = e => { T.res = e.target.value; drawTeams(); };
  [["pGames", "games"], ["pLoc", "loc"], ["pOpp", "opp"], ["pRes", "res"], ["pRole", "role"]].forEach(([id, k]) => $(id).onchange = e => { P[k] = e.target.value; drawPlayers(); });
  $('pReset').onclick = () => { ["games", "loc", "opp", "res", "role"].forEach(k => P[k] = "all"); ["pGames", "pLoc", "pOpp", "pRes", "pRole"].forEach(id => $(id).value = "all"); drawPlayers(); };
  seg('tMode', T, drawTeams); seg('lMode', L, drawLeaders); seg('pMode', P, drawPlayers);
  document.querySelectorAll('#tlShow button').forEach(b => b.onclick = () => { TL.all = b.dataset.m === "all"; document.querySelectorAll('#tlShow button').forEach(x => x.classList.toggle("on", x === b)); drawTeamLeaders(); });
  $('pQ').oninput = e => { P.q = e.target.value; drawPlayers(); };
  $('pTeam').onchange = e => { P.team = e.target.value; drawPlayers(); };
  $('pQual').onchange = e => { P.qual = e.target.checked; drawPlayers(); };
  drawTeams(); drawLeaders(); drawTeamLeaders(); drawPlayers();
  topScroll('teamTable'); topScroll('playerTable'); pinHead('teamTable'); pinHead('playerTable');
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

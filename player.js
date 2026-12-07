/* Player page: opened by double-clicking a player on the leaderboard (address: #/player/<id>).
   Reads data/players/<id>.json, built every morning by build_players.py. */
(function(){
"use strict";

/* NBA team code -> logo id, name, primary + secondary color. Edit colors here if you like. */
const TEAMS = {
  ATL:{id:1610612737,n:"Atlanta Hawks",c1:"#C8102E",c2:"#FDB927"},
  BOS:{id:1610612738,n:"Boston Celtics",c1:"#007A33",c2:"#BA9653"},
  BKN:{id:1610612751,n:"Brooklyn Nets",c1:"#000000",c2:"#A1A1A4"},
  CHA:{id:1610612766,n:"Charlotte Hornets",c1:"#1D1160",c2:"#00788C"},
  CHI:{id:1610612741,n:"Chicago Bulls",c1:"#CE1141",c2:"#000000"},
  CLE:{id:1610612739,n:"Cleveland Cavaliers",c1:"#860038",c2:"#FDBB30"},
  DAL:{id:1610612742,n:"Dallas Mavericks",c1:"#00538C",c2:"#B8C4CA"},
  DEN:{id:1610612743,n:"Denver Nuggets",c1:"#0E2240",c2:"#FEC524"},
  DET:{id:1610612765,n:"Detroit Pistons",c1:"#C8102E",c2:"#1D42BA"},
  GSW:{id:1610612744,n:"Golden State Warriors",c1:"#1D428A",c2:"#FFC72C"},
  HOU:{id:1610612745,n:"Houston Rockets",c1:"#CE1141",c2:"#C4CED4"},
  IND:{id:1610612754,n:"Indiana Pacers",c1:"#002D62",c2:"#FDBB30"},
  LAC:{id:1610612746,n:"LA Clippers",c1:"#C8102E",c2:"#1D428A"},
  LAL:{id:1610612747,n:"Los Angeles Lakers",c1:"#552583",c2:"#FDB927"},
  MEM:{id:1610612763,n:"Memphis Grizzlies",c1:"#12173F",c2:"#5D76A9"},
  MIA:{id:1610612748,n:"Miami Heat",c1:"#98002E",c2:"#F9A01B"},
  MIL:{id:1610612749,n:"Milwaukee Bucks",c1:"#00471B",c2:"#EEE1C6"},
  MIN:{id:1610612750,n:"Minnesota Timberwolves",c1:"#0C2340",c2:"#78BE20"},
  NOP:{id:1610612740,n:"New Orleans Pelicans",c1:"#0C2340",c2:"#C8102E"},
  NYK:{id:1610612752,n:"New York Knicks",c1:"#006BB6",c2:"#F58426"},
  OKC:{id:1610612760,n:"Oklahoma City Thunder",c1:"#007AC1",c2:"#EF3B24"},
  ORL:{id:1610612753,n:"Orlando Magic",c1:"#0077C0",c2:"#C4CED4"},
  PHI:{id:1610612755,n:"Philadelphia 76ers",c1:"#006BB6",c2:"#ED174C"},
  PHX:{id:1610612756,n:"Phoenix Suns",c1:"#1D1160",c2:"#E56020"},
  POR:{id:1610612757,n:"Portland Trail Blazers",c1:"#E03A3E",c2:"#000000"},
  SAC:{id:1610612758,n:"Sacramento Kings",c1:"#5A2D81",c2:"#63727A"},
  SAS:{id:1610612759,n:"San Antonio Spurs",c1:"#000000",c2:"#C4CED4"},
  TOR:{id:1610612761,n:"Toronto Raptors",c1:"#CE1141",c2:"#000000"},
  UTA:{id:1610612762,n:"Utah Jazz",c1:"#3E2680",c2:"#000000"},
  WAS:{id:1610612764,n:"Washington Wizards",c1:"#002B5C",c2:"#E31837"},
};
const DEFAULT_TEAM = {id:null, n:"", c1:"#1D428A", c2:"#C8102E"};
/* Retired players get the league's own colors */
const NBA_SCHEME = {id:null, n:"NBA", c1:"#1D428A", c2:"#C8102E", league:true};
const NBA_LOGO = "img/icon-64.png";   // retired players: the site emblem
/* Basketball-Reference team codes. f = today's franchise (for colors); same = still the same team
   name, so today's logo is right for it. Older names get a colored badge instead of a logo. */
const BBR_TEAMS = {
  BRK:{f:"BKN",same:true}, NJN:{f:"BKN",n:"New Jersey Nets"}, NYN:{f:"BKN",n:"New York Nets"},
  CHO:{f:"CHA",same:true}, CHA:{f:"CHA",n:"Charlotte Bobcats"}, CHH:{f:"CHA",n:"Charlotte Hornets (1988-2002)"},
  NOH:{f:"NOP",n:"New Orleans Hornets"}, NOK:{f:"NOP",n:"New Orleans/Oklahoma City Hornets"},
  PHO:{f:"PHX",same:true}, SEA:{f:"OKC",n:"Seattle SuperSonics"}, VAN:{f:"MEM",n:"Vancouver Grizzlies"},
  WSB:{f:"WAS",n:"Washington Bullets"}, CAP:{f:"WAS",n:"Capital Bullets"}, KCK:{f:"SAC",n:"Kansas City Kings"},
  KCO:{f:"SAC",n:"Kansas City-Omaha Kings"}, SDC:{f:"LAC",n:"San Diego Clippers"}, BUF:{f:"LAC",n:"Buffalo Braves"},
  NOJ:{f:"UTA",n:"New Orleans Jazz"}, SDR:{f:"HOU",n:"San Diego Rockets"},
};
function teamInfo(code){
  const b = BBR_TEAMS[code];
  const f = b ? b.f : code, t = TEAMS[f];
  if(!t) return {code, n:code, c1:"#1D428A", c2:"#C8102E", logo:null};
  const same = !b || b.same;
  return {code, n: same ? t.n : b.n, c1:t.c1, c2:t.c2, logo: same ? `${teamBadge(t.id)}` : null, franchise:t.n};
}
/* Every team in the player's career, in order, with the seasons they were there */
function careerTeams(){
  const out = [];
  for(const s of (REC.seasons || [])){
    for(const code of String(s.team || "").split(/\s*\u2192\s*|\s*→\s*/).filter(c => c && !/^(TOT|\dTM)$/.test(c))){
      const last = out[out.length-1];
      if(last && last.code === code){ last.to = s.season; continue; }
      out.push({code, from:s.season, to:s.season});
    }
  }
  return out;
}
const ZONE_ORDER = ["Restricted Area","In The Paint (Non-RA)","Mid-Range","Left Corner 3","Right Corner 3","Above the Break 3","Backcourt"];
const ZONE_SHORT = {"Restricted Area":"At the rim","In The Paint (Non-RA)":"Paint (non-rim)","Mid-Range":"Mid-range",
  "Left Corner 3":"Left corner 3","Right Corner 3":"Right corner 3","Above the Break 3":"Above-the-break 3","Backcourt":"Backcourt"};
const MIN_TOP_GAME_MINUTES = 20;

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = v => (typeof v === "number" && isFinite(v)) ? v : null;
const f1 = v => v == null ? "—" : (Math.round(v*10)/10).toFixed(1);
const f3 = v => v == null ? "—" : v.toFixed(3);
const pct = (m, a) => a ? (100*m/a).toFixed(1) + "%" : "—";
const per = (t, g) => (num(t) != null && g) ? t/g : null;
/* Pulse: ((PTS + AST*2 + REB + STL*2 + BLK*2) - TOV*2) / minutes */
const rebOf = s => s.trb != null ? s.trb : (s.drb || 0) + (s.orb || 0);
const evalOf = s => s.mp ? (s.pts + 2*s.ast + rebOf(s) + 2*s.stl + 2*s.blk - 2*(s.tov || 0)) / s.mp : null;
const PARTS = [["pts","Points",1],["ast","Assists ×2",2],["trb","Rebounds",1],["stl","Steals ×2",2],["blk","Blocks ×2",2],["tov","Turnovers (×2, subtracted)",-2]];
const POS_NAMES = {PG:"point guards",SG:"shooting guards",SF:"small forwards",PF:"power forwards",C:"centers",G:"guards",F:"forwards"};

let REC = null, SEL = null, EL = null, LOGS_ALL = {}, SPLIT = {};
let PVIEW = (() => { try{ return localStorage.getItem("pp.view") === "career" ? "career" : "season"; }catch(_){ return "season"; } })(), CURV = "season";

function lum(hex){
  const c = hex.replace("#","").match(/../g).map(h => parseInt(h,16)/255).map(v => v <= .03928 ? v/12.92 : Math.pow((v+.055)/1.055, 2.4));
  return .2126*c[0] + .7152*c[1] + .0722*c[2];
}
function contrast(a, b){ const x = lum(a), y = lum(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); }
function dark(){ return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches; }

function teamOf(code){ return TEAMS[code] || DEFAULT_TEAM; }
function ageFrom(born){
  if(!born || !/^\d{4}-\d{2}-\d{2}$/.test(born)) return null;
  const b = new Date(born + "T00:00:00"), n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if(n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return a;
}
function height(h){ const m = String(h||"").match(/^(\d+)-(\d+)$/); return m ? `${m[1]}'${m[2]}"` : (h || "—"); }
function ordinal(n){ const s = ["th","st","nd","rd"], v = n % 100; return n + (s[(v-20)%10] || s[v] || s[0]); }
function curEndYear(){ const n = new Date(); return n.getMonth() >= 7 ? n.getFullYear() + 1 : n.getFullYear(); }
function lastSeason(){ const s = REC.seasons || []; return s[s.length-1]; }
function isRetired(){
  const last = lastSeason(); if(!last || last.current) return false;
  return +last.season.slice(0,4) + 1 < curEndYear() - 1;   // hasn't played this season or last
}
function shortDate(d){ const t = new Date(d + "T12:00:00"); return isNaN(t) ? d : t.toLocaleDateString([], {month:"short", day:"numeric", year:"numeric"}); }

async function getJSON(path){
  try{ const r = await fetch(path + "?t=" + Date.now()); if(!r.ok) return null; return await r.json(); }catch(_){ return null; }
}

/* ---------- game-by-game data for the chosen season (or every season combined) ---------- */
function gamesFor(sel){
  const g = REC.games || {};
  if(sel !== "career") return g[sel] || null;
  const out = {logs:[], zones:{}, cells:{}, hz:{}, hzSeasons:0, assists:[], assistedBy:[], assisted:{}, steals:{on:0,off:0,oth:0}, blocks:{rim:0,paint:0,mid:0,three:0}};
  const at = new Map(), af = new Map();
  for(const s of Object.keys(g).sort()){
    const x = g[s];
    x.logs.forEach(l => out.logs.push(l));
    for(const [z,[a,m]] of Object.entries(x.zones||{})){ const t = out.zones[z] || (out.zones[z] = [0,0]); t[0]+=a; t[1]+=m; }
    if((REC.leagueHz||{})[s] && x.hz && Object.keys(x.hz).length){ out.hzSeasons++; for(const [z,[a,m]] of Object.entries(x.hz)){ const t = out.hz[z] || (out.hz[z] = [0,0]); t[0]+=a; t[1]+=m; } }
    for(const [c,[a,m]] of Object.entries(x.cells||{})){ const t = out.cells[c] || (out.cells[c] = [0,0]); t[0]+=a; t[1]+=m; }
    (x.assists||[]).forEach(([id,name,n]) => { const t = at.get(id) || {id,name,n:0}; t.n += n; t.name = name; at.set(id, t); });
    (x.assistedBy||[]).forEach(([id,name,n]) => { const t = af.get(id) || {id,name,n:0}; t.n += n; t.name = name; af.set(id, t); });
    for(const [z,[a,u]] of Object.entries(x.assisted||{})){ const t = out.assisted[z] || (out.assisted[z] = [0,0]); t[0]+=a; t[1]+=u; }
    for(const k in out.steals) out.steals[k] += (x.steals||{})[k] || 0;
    for(const k in out.blocks) out.blocks[k] += (x.blocks||{})[k] || 0;
  }
  out.assists = [...at.values()].sort((a,b)=>b.n-a.n).slice(0,8).map(t=>[t.id,t.name,t.n]);
  out.assistedBy = [...af.values()].sort((a,b)=>b.n-a.n).slice(0,8).map(t=>[t.id,t.name,t.n]);
  return out;
}
function leagueFor(sel){
  const L = REC.league || {};
  if(sel !== "career") return L[sel] || {};
  const out = {};
  for(const s of Object.values(L)) for(const [z,[a,m]] of Object.entries(s)){ const t = out[z] || (out[z]=[0,0]); t[0]+=a; t[1]+=m; }
  return out;
}
/* league hot-zone totals for the same seasons the player's zones cover */
function leagueHzFor(sel){
  const L = REC.leagueHz || {};
  if(sel !== "career") return L[sel] || {};
  const out = {};
  for(const [s, zones] of Object.entries(L)){
    const x = (REC.games || {})[s];
    if(!x || !x.hz || !Object.keys(x.hz).length) continue;
    for(const [z,[a,m]] of Object.entries(zones)){ const t = out[z] || (out[z]=[0,0]); t[0]+=a; t[1]+=m; }
  }
  return out;
}
function logObjs(logs){
  const cols = REC.logCols || [];
  return logs.map(r => Object.fromEntries(cols.map((c,i)=>[c, r[i]])));
}

/* ---------- pieces ---------- */
function heroHtml(team){
  const b = REC.bio || {}, seasons = REC.seasons || [];
  const last = seasons[seasons.length-1];
  const age = ageFrom(b.born);
  const retired = isRetired();
  const career = careerTotals().value;
  const facts = [b.pos || (last && last.pos), b.ht ? height(b.ht) : null, b.wt ? b.wt + " lb" : null, age != null ? `Age ${age}` : null].filter(Boolean).join(" · ");
  return `
  <div class="pp-hero"><div class="pp-hero-in">
    <button class="pp-back" id="ppBack">← ${window.PE_BACK === "#/players" ? "Back to players" : "Back to leaderboard"}</button>
    <div class="pp-top">
      <div class="pp-logo">${team.league ? `<img src="${NBA_LOGO}" alt="NBA logo" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:'NBA',style:'color:#1D428A;font-size:26px'}))">`
        : team.id ? `<img src="${teamBadge(team.id)}" alt="${esc(team.n)} logo" onerror="this.style.display='none'">` : ""}</div>
      <div>
        <div id="ppAwards">${awardsHtml(REC.id)}</div>
        <h1 class="pp-name">${esc(REC.name)}${!retired && window.HotStart ? HotStart.chip(REC.id) : ""}</h1>
        ${!retired && window.Injuries ? injuryLine() : ""}
        <div class="pp-teamline">${retired ? `Retired · played ${esc(seasons[0].season)} to ${esc(last.season)} · ${careerTeams().length} team${careerTeams().length===1?"":"s"}` : esc(team.n || "")}${facts ? " · " + esc(facts) : ""}</div>
      </div>
      <div class="pp-eval">
        <div class="k">Pulse · ${esc(last ? last.season : "")}</div>
        <div class="v">${f3(last ? last.value : null)}</div>
        <div class="s">Career ${f3(career)}</div>
        <button class="pp-back" id="ppCompare" style="margin-top:8px">Compare with another player</button>
        <button class="pp-back" id="ppRot" style="margin-top:8px"></button>
        ${cardBuyBtn()}
      </div>
    </div>
  </div></div>`;
}

function injuryLine(){
  const e = Injuries.find(REC.team, REC.name);
  if(!e || /^active$/i.test(e.status || "")) return "";
  const what = [e.side, e.type, e.detail].filter(Boolean).join(" "), wh = Injuries.when(e);
  return `<a class="pp-inj" href="#" data-inj="${esc(REC.team)}|${esc(REC.name)}" title="${esc(e.note || e.long || "")}">🩹 <b>${esc(e.status)}</b>${what ? " · " + esc(what) : ""}${wh ? " · " + esc(wh) : ""} <span>Injury details →</span></a>`;
}
function bioCard(){
  const b = REC.bio || {}, d = REC.draft;
  const age = ageFrom(b.born);
  const born = b.born && /^\d{4}-\d{2}-\d{2}$/.test(b.born) ? new Date(b.born+"T12:00:00").toLocaleDateString([], {month:"long", day:"numeric", year:"numeric"}) : (b.born || null);
  const draft = d ? `${d.year} · ${ordinal(d.round)} round · ${ordinal(d.pick)} pick${d.team ? " (" + esc(d.team) + ")" : ""}` : (b.from ? "Undrafted" : "—");
  const rows = [["Age", age != null ? `${age}${born ? ` (born ${born})` : ""}` : "—"], ["Height", height(b.ht)], ["Weight", b.wt ? b.wt + " lb" : "—"],
    ["Position", b.pos || "—"], ["College", b.college ? {html: `${esc(b.college)} <a class="pp-college" href="https://www.sports-reference.com/cbb/search/search.fcgi?search=${encodeURIComponent(REC.name)}" target="_blank" rel="noopener" title="${esc(REC.name)}'s college stats at Sports-Reference (opens in a new tab)">College stats ↗</a>`} : "—"], ["Draft", draft], ["NBA seasons", b.from ? `${b.from - 1}-${String(b.from).slice(2)} to ${b.to - 1}-${String(b.to).slice(2)}` : "—"]];
  return `<div class="pp-card c6"><h3>Player bio</h3><dl class="pp-kv">${rows.map(([k,v])=>`<dt>${k}</dt><dd>${v && v.html ? v.html : esc(v)}</dd>`).join("")}</dl></div>`;
}

function teamsCard(){
  const list = careerTeams();
  if(!list.length) return "";
  const yrs = t => t.from === t.to ? t.from : `${t.from} to ${t.to}`;
  return `<div class="pp-card c12"><h3>${isRetired() ? "Teams played for" : "Career teams"} <small>${list.length} stop${list.length===1?"":"s"}, in order</small></h3>
    <div class="pp-teams">${list.map(t => { const i = teamInfo(t.code); return `<div class="pp-team" style="--c1:${i.c1};--c2:${i.c2}">
      <div class="pp-team-logo">${i.logo ? `<img src="${i.logo}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'${esc(t.code)}'}))">` : `<span>${esc(t.code)}</span>`}</div>
      <div><div class="pp-team-n">${esc(i.n)}</div><div class="pp-team-y">${esc(yrs(t))}${i.franchise && i.franchise !== i.n ? ` · now the ${esc(i.franchise)}` : ""}</div></div></div>`; }).join("")}</div></div>`;
}

function earningsCard(){
  const e = REC.earnings;
  let body;
  if(!e || !e.seasons || !e.seasons.length){
    body = `<div class="pp-empty">No salary records found for this player yet. Past salaries are filled in over the first few morning updates; Basketball-Reference's records are thin before the mid-1980s.</div>`;
  } else {
    const rows = e.seasons.slice().reverse();
    body = `<div class="pp-earn">${money(e.total)}</div>
      <div class="sub" style="margin:0 0 10px">NBA salary over ${e.seasons.length} season${e.seasons.length===1?"":"s"} on record</div>
      <div class="tablewrap" style="max-height:260px;overflow-y:auto"><div class="tablewrap"><table class="pp-tbl"><thead><tr><th class="l">Season</th><th class="l">Team</th><th>Salary</th></tr></thead><tbody>
      ${rows.map(([s,t,a])=>`<tr><td class="l">${esc(s)}</td><td class="l">${esc(t)}</td><td>${money(a)}</td></tr>`).join("")}</tbody></table></div></div>
      ${e.missing && e.missing.length ? `<div class="pp-note">No salary on record for ${e.missing.length} season${e.missing.length===1?"":"s"} (${esc(e.missing.slice(0,6).join(", "))}${e.missing.length>6?", …":""}), so the real total is higher.</div>` : ""}`;
  }
  return `<div class="pp-card c6"><h3>Total career earnings <small>playing salary, not adjusted for inflation</small></h3>${body}</div>`;
}

function contractCard(){
  const c = REC.contract;
  let body;
  if(!c || !c.years || !c.years.length){
    body = `<div class="pp-empty">${isRetired() ? `Not on an NBA contract — last played in ${esc(lastSeason().season)}.` : "No contract listed right now (free agent, two-way, or not yet posted)."}</div>`;
  } else {
    const CR = window.CAP_RULES, y0 = CR ? +String(CR.season).slice(0, 4) : null;
    const capFor = s => { if(!CR) return null; const y = +String(s).slice(0, 4); return y >= y0 ? CR.cap * Math.pow(1.07, y - y0) : null; };
    const capPct = (s, amt) => { const cap = capFor(s), n = +String(amt).replace(/[^\d]/g, ""); return cap && n ? (100 * n / cap).toFixed(1) + "%" + (+String(s).slice(0, 4) > y0 ? "*" : "") : "—"; };
    const est = c.years.some(([s]) => +String(s).slice(0, 4) > y0);
    body = `<div class="tablewrap"><table class="pp-tbl"><thead><tr><th class="l">Season</th><th>Salary</th><th title="Share of that season's salary cap">% of cap</th><th class="l">Note</th></tr></thead><tbody>
      ${c.years.map(([s,amt,opt],i)=>`<tr${i===0?' class="cur"':""}><td class="l">${esc(s)}</td><td>${esc(amt)}</td><td>${capPct(s, amt)}</td><td class="l">${esc(opt ? opt[0].toUpperCase()+opt.slice(1) : "")}</td></tr>`).join("")}
      </tbody></table></div>
      ${CR ? `<div class="pp-note">% of cap: share of the ${esc(CR.season)} salary cap (${money(CR.cap)}). A max contract starts at 25%, 30% or 35% depending on years of service.${est ? " *Later seasons use an estimated cap growing 7% a year; the real figure is set each July." : ""}</div>` : ""}
      ${c.guaranteed ? `<div class="pp-note">Guaranteed money remaining: <b>${esc(c.guaranteed)}</b>${c.team ? " · " + esc(c.team) : ""}</div>` : ""}`;
  }
  const e = REC.earnings;
  const sofar = e && e.total ? `<div class="pp-note">Career earnings through last season: <b>${money(e.total)}</b>${e.missing && e.missing.length ? " (some seasons missing)" : ""}</div>` : "";
  return `<div class="pp-card c6"><h3>Contract <small>from Basketball-Reference</small></h3>${body}${sofar}</div>`;
}

/* ---------- league context for this season: stat ranks and the value tracker (stats.json, contracts.json, schedule.json) ---------- */
let LG = null, lgP = null;
function leagueData(){
  return lgP || (lgP = Promise.all([getJSON("data/stats.json"), getJSON("data/contracts.json"), getJSON("data/schedule.json"), getJSON("data/teams/league.json")]).then(([st, ct, sc, lgf]) => {
    const tg = {}; ((sc && sc.games) || []).forEach(g => { if(g[4] === 3){ tg[g[2]] = (tg[g[2]] || 0) + 1; tg[g[3]] = (tg[g[3]] || 0) + 1; } });
    LG = {players: (st && st.players) || [], season: st && st.season, contracts: (ct && ct.players) || {}, teamG: tg, sched: (sc && sc.games) || [], league: (lgf && lgf.games) || []}; return LG;
  }).catch(() => null));
}
const NBA_OF = {BRK: "BKN", CHO: "CHA", PHO: "PHX"};
const RANKED = [["MIN", p => p.mp / p.g], ["PTS", p => p.pts / p.g], ["REB", p => p.trb / p.g], ["AST", p => p.ast / p.g], ["STL", p => p.stl / p.g], ["BLK", p => p.blk / p.g],
  ["FG%", p => p.fga / p.g >= 3 ? p.fg / p.fga : null], ["3P%", p => p.fg3a / p.g >= 1.5 ? p.fg3 / p.fg3a : null], ["FT%", p => p.fta / p.g >= 1.5 ? p.ft / p.fta : null], ["Pulse", p => p.value]];
/* where he ranks in each stat: among qualified players (the Pulse ranking's games and minutes bar), and among his position */
function statRanks(line){
  if(!LG || !line) return null;
  const me = LG.players.find(p => p.id === REC.id); if(!me || !me.g) return null;
  const q = line.qual || [5, 15], ok = p => p.g >= q[0] && p.mp / p.g >= q[1];
  const pool = LG.players.filter(p => p.g && (ok(p) || p === me));
  const out = {qualified: ok(me), pos: me.pos};
  RANKED.forEach(([k, f]) => {
    const v = f(me); if(v == null || isNaN(v)) return;
    const vals = pool.map(p => [p, f(p)]).filter(x => x[1] != null && !isNaN(x[1]));
    const better = list => list.filter(x => x[1] > v).length + 1;
    const posL = vals.filter(x => x[0].pos === me.pos);
    out[k] = [better(vals), vals.length, better(posL), posL.length];
  });
  return out;
}
const TIERS_V = [[0, 3e6, "a minimum-contract"], [3e6, 10e6, "a bench"], [10e6, 25e6, "a rotation"], [25e6, 40e6, "a starter"], [40e6, 1e12, "a max"]];
const tierName = v => (TIERS_V.find(t => v >= t[0] && v < t[1]) || TIERS_V[0])[2];
const salNum = y => y ? +String(y[1]).replace(/[^\d]/g, "") || 0 : 0;
const med = a => { if(!a.length) return 0; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const prodOf = p => (p.pts || 0) + 2 * (p.ast || 0) + (p.trb || 0) + 2 * (p.stl || 0) + 2 * (p.blk || 0) - 2 * (p.tov || 0);
/* Value tracker: what the league pays for production like his this season (same method as the Pulse$ board):
   the median salary of the 15 qualified players whose production per team game is closest to his. */
function valueInfo(){
  if(!LG || !LG.players.length) return null;
  const season = LG.season, salOf = id => { const c = LG.contracts[id]; return salNum(c && (c.years || []).find(r => r[0] === season)); };
  const most = Math.max(1, ...LG.players.map(p => p.g || 0)), minG = Math.max(1, Math.ceil(most / 2));
  const rows = LG.players.filter(p => p.g && p.mp).map(p => { const tg = Math.max(p.g, LG.teamG[NBA_OF[p.team] || p.team] || 0);
    return {p, sal: salOf(p.id), pace: prodOf(p) / tg, q: p.g >= minG && p.mp / p.g >= 10}; });
  const pool = rows.filter(r => r.q && r.sal);
  const me = rows.find(r => r.p.id === REC.id);
  if(!me || pool.length < 30) return {me, minG, none: true};
  const like = pace => med(pool.filter(r => r.p.id !== REC.id).sort((a, b) => Math.abs(a.pace - pace) - Math.abs(b.pace - pace)).slice(0, 15).map(r => r.sal));
  const out = {me, minG, sal: me.sal || salNum(REC.contract && REC.contract.years && REC.contract.years[0]), like: like(me.pace), pace: me.pace, pool};
  // last 10 games: his production per game in them, priced the same way
  const L = ((REC.games || {})[currentLabel()] || {}).logs || [];
  if(L.length >= 10 && L.length > me.p.g * 0.6){ const t = L.slice(-10), pr = t.reduce((a, l) => a + (+l[5] || 0) + 2 * (+l[6] || 0) + ((+l[7] || 0) + (+l[8] || 0)) + 2 * (+l[9] || 0) + 2 * (+l[10] || 0) - 2 * (+l[11] || 0), 0) / 10;
    out.l10 = {pace: pr, like: like(pr)}; }
  const sorted = pool.slice().sort((a, b) => b.pace - a.pace); out.rank = sorted.findIndex(r => r.p.id === REC.id) + 1; out.of = sorted.length;
  return out;
}
function valueCard(){
  const v = valueInfo();
  if(!v) return "";
  const M = n => "$" + (n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : Math.round(n / 1e3) + "K");
  if(v.none || !v.me || !v.me.q) return `<div class="pp-card c12" id="ppValue"><h3>Value tracker <small>what contract level he's playing at</small></h3><div class="pp-empty">${v.me ? `Needs ${v.minG}+ games and 10+ minutes a game to price his play (he's at ${v.me.p.g} game${v.me.p.g === 1 ? "" : "s"}, ${f1(v.me.p.mp / v.me.p.g)} minutes).` : "Shows up once he plays this season."}</div></div>`;
  const sal = v.sal, like = v.like, d = like - sal, top = Math.max(60e6, sal, like) * 1.05, pc = x => Math.min(100, x / top * 100).toFixed(1);
  const verdict = !sal ? `Playing like ${tierName(like)} player.` : Math.abs(d) < Math.max(2e6, sal * 0.1) ? "Playing right at his contract." : d > 0 ? `Outplaying his contract by ${M(d)}.` : `Playing ${M(-d)} below his contract.`;
  const ticks = [[3e6, "Min"], [10e6, "$10M"], [25e6, "$25M"], [40e6, "$40M"], [CAP_PCT_MAX(), "Max"]].filter(t => t[0] < top);
  return `<div class="pp-card c12" id="ppValue"><h3>Value tracker <small>what contract level he's playing at this season</small></h3>
    <div class="pp-vt">
      <div class="pp-vt-big"><span>Playing like</span><b>${M(like)}</b><em>${esc(tierName(like))} player</em></div>
      <div class="pp-vt-big"><span>Paid</span><b>${sal ? M(sal) : "—"}</b><em>${sal ? esc(tierName(sal)) + " contract" : "no salary listed"}</em></div>
      <div class="pp-vt-big ${!sal ? "" : d >= 0 ? "up" : "down"}"><span>Difference</span><b>${sal ? (d >= 0 ? "+" : "−") + M(Math.abs(d)) : "—"}</b><em>${esc(verdict)}</em></div>
    </div>
    <div class="pp-vbar" aria-hidden="true"><i class="paid" style="left:${pc(sal)}%" title="Paid"></i><i class="like" style="left:${pc(like)}%" title="Playing like"></i>
      <span class="fill ${d >= 0 ? "up" : "down"}" style="left:${Math.min(pc(sal), pc(like))}%;width:${Math.abs(pc(like) - pc(sal))}%"></span>
      ${ticks.map(t => `<s style="left:${pc(t[0])}%">${t[1]}</s>`).join("")}</div>
    <div class="pp-vkey"><span><i class="paid"></i>Paid</span><span><i class="like"></i>Playing like</span>${v.l10 ? `<span>Last 10 games: playing like <b>${M(v.l10.like)}</b></span>` : ""}<span>Production #${v.rank} of ${v.of} qualified</span></div>
    <div class="pp-note">"Playing like" is what the league actually pays for his level of play this season: the median salary of the 15 qualified players whose production per team game (PTS + AST×2 + REB + STL×2 + BLK×2 − TOV×2, missed games count as zero) is closest to his. A max player having a rough year can price out at $20M; a cheap player having a breakout can price out at $30M. Same method as the Pulse$ board. Early in the season it swings a lot.</div></div>`;
}
const CAP_PCT_MAX = () => window.CAP_RULES ? CAP_RULES.cap * 0.30 : 49.5e6;

function statLineCard(s, title, sub, extra, rk){
  if(!s) return `<div class="pp-card c12"><h3>${esc(title)}</h3><div class="pp-empty">No games played yet.</div></div>`;
  const g = s.g || 0, trb = s.trb != null ? s.trb : (s.drb||0)+(s.orb||0);
  const items = [["G", g], ["MIN", f1(per(s.mp,g))], ["PTS", f1(per(s.pts,g))], ["REB", f1(per(trb,g))], ["AST", f1(per(s.ast,g))],
    ["STL", f1(per(s.stl,g))], ["BLK", f1(per(s.blk,g))], ["TOV", s.tov != null ? f1(per(s.tov,g)) : "—"],
    ["FG%", s.fga != null ? pct(s.fg, s.fga) : "—"], ["3P%", s.fg3a != null ? pct(s.fg3, s.fg3a) : "—"], ["FT%", s.fta != null ? pct(s.ft, s.fta) : "—"]];
  const R = k => { const r = rk && rk[k]; if(!r || (r[0] > 25 && r[2] > 10)) return "";   // only notable ranks: top 25 in the NBA, top 10 at his position
    return `<div class="pp-rk" title="${ordinal(r[0])} of ${r[1]} in the NBA · ${ordinal(r[2])} of ${r[3]} ${esc(POS_NAMES[rk.pos] || rk.pos)}">${r[0] <= 25 ? `<span>#${r[0]} NBA</span>` : ""}${r[2] <= 10 ? `<span>#${r[2]} ${esc(rk.pos)}</span>` : ""}</div>`; };
  return `<div class="pp-card c12"><h3>${esc(title)} <small>${esc(sub || "per game")}</small></h3>
    <div class="pp-line">${items.map(([k,v])=>`<div class="pp-stat"><div class="k">${k}</div><div class="v">${v}</div>${R(k)}</div>`).join("")}
    <div class="pp-stat hl"><div class="k">Pulse</div><div class="v">${f3(s.value)}</div>${R("Pulse")}</div></div>
    ${rk ? `<div class="pp-note" style="margin-top:8px">Ranks shown when he's top 25 in the NBA (among the ${rk.MIN ? rk.MIN[1] : ""} players who qualify for the Pulse ranking${rk.qualified ? "" : "; he doesn't yet, so his are unofficial"}) or top 10 among ${esc(POS_NAMES[rk.pos] || rk.pos)}. Shooting ranks need 3+ shots, 1.5+ threes or 1.5+ free throws a game.</div>` : ""}${extra || ""}</div>`;
}
/* Career totals across every season (percentages only when every season has the shooting numbers) */
function careerTotals(list){
  const seasons = list || REC.seasons || [];
  const T = {g:0,mp:0,pts:0,ast:0,drb:0,orb:0,trb:0,stl:0,blk:0,tov:0,fg:0,fga:0,fg3:0,fg3a:0,ft:0,fta:0}, have = {};
  seasons.forEach(s => { for(const k in T){ if(s[k] != null){ T[k] += s[k]; have[k] = (have[k]||0) + 1; } } if(s.trb == null) T.trb += (s.drb||0)+(s.orb||0); });
  const out = Object.assign({}, T, {team:"", value: evalOf(T), seasons: seasons.length});
  out.tovSum = T.tov;
  ["tov","fga","fg3a","fta"].forEach(k => { if(have[k] !== seasons.length) out[k] = null; });
  if(seasons.some(x => x.noTov)) out.tov = null;   // no turnover records before 1977-78
  return out;
}
const money = n => "$" + Math.round(n).toLocaleString();

/* Pulse+: Pulse that also charges missed shots (−1 per missed field goal, −0.5 per missed free throw) */
function mvrPlus(s){
  if(!s || !s.mp || s.fga == null) return null;
  const trb = s.trb != null ? s.trb : (s.drb||0) + (s.orb||0);
  return ((s.pts||0) + 2*(s.ast||0) + trb + 2*(s.stl||0) + 2*(s.blk||0) - 2*(s.noTov ? 0 : (s.tov||0)) - ((s.fga||0) - (s.fg||0)) - .5*((s.fta||0) - (s.ft||0))) / s.mp;
}
function careerCard(list, title, withRank, sub){
  const seasons = (list || []).slice().reverse();
  if(!seasons.length) return "";
  const row = (s, cls, label) => { const g = s.g || 0, trb = s.trb != null ? s.trb : (s.drb||0)+(s.orb||0); return `<tr class="${cls||""}">
    <td class="l">${esc(label || s.season)}</td><td class="l">${esc(s.team || "")}</td><td>${g}</td><td>${f1(per(s.mp,g))}</td><td>${f1(per(s.pts,g))}</td><td>${f1(per(trb,g))}</td>
    <td>${f1(per(s.ast,g))}</td><td>${f1(per(s.stl,g))}</td><td>${f1(per(s.blk,g))}</td><td>${s.tov!=null && !s.noTov?f1(per(s.tov,g)):"—"}</td>
    <td>${s.fga!=null?pct(s.fg,s.fga):"—"}</td><td>${s.fg3a!=null?pct(s.fg3,s.fg3a):"—"}</td><td>${s.fta!=null?pct(s.ft,s.fta):"—"}</td><td class="ev">${f3(s.value)}${s.noTov?"*":""}</td><td>${mvrPlus(s) != null ? f3(mvrPlus(s)) : "—"}</td>${withRank ? `<td>${s.rank ? ordinal(s.rank[0]) : "—"}</td>` : ""}</tr>`; };
  const career = careerTotals(list);
  const anyNoTov = seasons.some(x => x.noTov);
  return `<div class="pp-card c12"><h3>${esc(title)} <small>${esc(sub || "per game")}</small></h3>
    <div class="tablewrap"><table class="pp-tbl"><thead><tr><th class="l">Season</th><th class="l">Team</th><th>G</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>TOV</th><th>FG%</th><th>3P%</th><th>FT%</th><th>Pulse</th><th title="Pulse+: Pulse that also charges missed shots (−1 per missed field goal, −0.5 per missed free throw)">Pulse+</th>${withRank ? "<th>Rank</th>" : ""}</tr></thead>
    <tbody>${seasons.map(s => row(s, s.current ? "cur" : "")).join("")}${row(career, "career", "Career")}</tbody></table></div>
    <div class="pp-note">Pulse on the career row is worked out from career totals, not an average of seasons.${withRank ? " Rank = where they finished in Pulse among qualified players that season." : ""}${anyNoTov ? " *The NBA didn't track turnovers before 1977-78, so nothing is subtracted for those seasons." : ""}</div></div>`;
}

function zoneOfCell(bx, by){
  const across = bx*2 + 1, fb = by*2 + 1, d = Math.hypot(fb - 5.25, across - 25);
  if((across < 3 || across > 47) && fb < 14) return "corner";
  if(d >= 23.75) return "Above the Break 3";
  if(d < 4) return "Restricted Area";
  if(across >= 17 && across <= 33 && fb < 19) return "In The Paint (Non-RA)";
  return "Mid-Range";
}
function leaguePct(L, z){
  if(z === "corner"){ const a = (L["Left Corner 3"]||[0,0]), b = (L["Right Corner 3"]||[0,0]); return (a[0]+b[0]) ? (a[1]+b[1])/(a[0]+b[0]) : null; }
  const t = L[z]; return t && t[0] ? t[1]/t[0] : null;
}
function heat(diff){
  const t = Math.max(-1, Math.min(1, (diff || 0) / 0.12));
  const lerp = (a,b,u) => Math.round(a + (b-a)*u);
  const grey = [163,163,163], hot = [220,38,38], cold = [37,99,235];
  const c = t >= 0 ? grey.map((v,i)=>lerp(v, hot[i], t)) : grey.map((v,i)=>lerp(v, cold[i], -t));
  return `rgb(${c.join(",")})`;
}
function courtSvg(cells, L){
  const entries = Object.entries(cells || {});
  const max = Math.max(1, ...entries.map(([,v])=>v[0]));
  const dots = entries.map(([k,[a,m]]) => {
    const [bx, by] = k.split(",").map(Number);
    if(by > 23) return "";
    const lp = leaguePct(L, zoneOfCell(bx, by));
    const r = Math.max(2.2, 9.5 * Math.sqrt(a / max));
    return `<circle cx="${bx*20+10}" cy="${by*20+10}" r="${r.toFixed(1)}" fill="${heat(lp != null && a ? m/a - lp : 0)}" opacity=".92"><title>${m}/${a} made (${pct(m,a)})${lp!=null?` · league ${(lp*100).toFixed(1)}%`:""}</title></circle>`;
  }).join("");
  return `<svg class="pp-court" viewBox="-6 -6 512 482" role="img" aria-label="Shot chart">
    <rect class="floor" x="0" y="0" width="500" height="470" rx="4"/>
    <g class="ln">
      <rect x="0" y="0" width="500" height="470"/>
      <rect x="170" y="0" width="160" height="190"/>
      <circle cx="250" cy="190" r="60"/>
      <path d="M210 52.5 A40 40 0 0 0 290 52.5"/>
      <line x1="220" y1="40" x2="280" y2="40"/>
      <circle cx="250" cy="52.5" r="7.5"/>
      <path d="M30 0 L30 142 A237.5 237.5 0 0 0 470 142 L470 0"/>
      <path d="M190 470 A60 60 0 0 1 310 470"/>
    </g>
    ${dots}
  </svg>`;
}

function shootingCard(G, L, sel){
  const LZ = leagueHzFor(sel);
  if(G && window.ZoneChart && ZoneChart.has(G.hz) && ZoneChart.has(LZ)){
    const n = Object.values(G.hz).reduce((t,[a])=>t+a, 0);
    const seasons = Object.keys(REC.games || {}).length;
    const partial = sel === "career" && G.hzSeasons < seasons;
    const estNote = "";
    return `<div class="pp-card c7"><h3>Shot zones <small>${n.toLocaleString()} shots · hot = above league average, cold = below</small></h3>
      ${ZoneChart.html(G.hz, LZ, {label: "Shot zones for " + (REC.name || "this player"), who: "his"})}
      <div class="pp-note">The corner three runs from the baseline up to the break in the three-point line. League averages are for the same season${sel === "career" ? "s" : ""}.${partial ? ` Covers ${G.hzSeasons} of ${seasons} seasons.` : ""}${estNote}</div></div>`;
  }
  if(!G || !Object.keys(G.zones||{}).length) return `<div class="pp-card c7"><h3>Shooting chart</h3><div class="pp-empty">No shot data for this selection.</div></div>`;
  const total = Object.values(G.zones).reduce((t,[a])=>t+a, 0);
  const zones = ZONE_ORDER.filter(z => G.zones[z]).concat(Object.keys(G.zones).filter(z => !ZONE_ORDER.includes(z)));
  const rows = zones.map(z => { const [a,m] = G.zones[z]; const lp = L[z] && L[z][0] ? L[z][1]/L[z][0] : null; const d = lp != null && a ? m/a - lp : null;
    return `<tr><td class="l"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${heat(d)};margin-right:6px"></span>${esc(ZONE_SHORT[z] || z)}</td><td>${m}-${a}</td><td><b>${pct(m,a)}</b></td><td>${lp!=null?(lp*100).toFixed(1)+"%":"—"}</td><td>${pct(a,total)}</td></tr>`; }).join("");
  return `<div class="pp-card c7"><h3>Shooting chart <small>${total.toLocaleString()} shots · dot size = attempts</small></h3>
    ${courtSvg(G.cells, L)}
    <div class="pp-legend"><span>Colder than league</span><span class="grad"></span><span>Hotter</span></div>
    <div class="tablewrap" style="margin-top:12px"><table class="pp-zt"><thead><tr><th class="l">Zone</th><th>FGM-FGA</th><th>FG%</th><th>League</th><th>Of shots</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}

function assistsCard(G){
  const list = (G && G.assists) || [];
  const max = Math.max(1, ...list.map(x=>x[2]));
  const total = list.reduce((t,x)=>t+x[2],0);
  return `<div class="pp-card"><h3>Assists to <small>made shots they set up</small></h3>
    ${list.length ? `<div class="pp-bars">${list.slice(0,6).map(([id,name,n]) => `<div class="pp-barrow"><a href="#/player/${encodeURIComponent(id)}">${esc(name)}</a>
      <div class="pp-track"><div class="pp-fill" style="width:${(100*n/max).toFixed(1)}%"></div></div><div class="n">${n}</div></div>`).join("")}</div>
      <div class="pp-note">Top teammate gets ${pct(list[0][2], total)} of these assists.</div>` : `<div class="pp-empty">No assists recorded for this selection.</div>`}</div>`;
}

function splitBar(parts){
  const total = parts.reduce((t,p)=>t+p.n, 0);
  if(!total) return "";
  return `<div class="pp-split">${parts.filter(p=>p.n).map(p => `<div style="flex:${p.n};background:${p.c}" title="${esc(p.label)}: ${p.n}">${p.n/total >= .12 ? Math.round(100*p.n/total) + "%" : ""}</div>`).join("")}</div>`;
}
function legendRows(parts){
  const total = parts.reduce((t,p)=>t+p.n, 0);
  return `<div class="pp-bars">${parts.map(p => `<div class="pp-barrow" style="grid-template-columns:minmax(120px,1fr) auto"><span><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${p.c};margin-right:7px"></span>${esc(p.label)}</span><div class="n">${p.n} <span style="color:var(--dim);font-weight:500">(${pct(p.n,total)})</span></div></div>`).join("")}</div>`;
}
function stealsCard(G, team, cls){
  const s = (G && G.steals) || {on:0,off:0,oth:0};
  const parts = [{label:"On-ball (strips, poke-aways)", n:s.on, c:team.c1}, {label:"Off-ball (passing lanes)", n:s.off, c:team.c2}, {label:"Other / unclear", n:s.oth, c:"#9ca3af"}];
  const total = s.on + s.off + s.oth;
  return `<div class="pp-card ${cls||"c6"}"><h3>Where the steals come from <small>${total} steals</small></h3>
    ${total ? splitBar(parts) + legendRows(parts) : `<div class="pp-empty">No steals recorded for this selection.</div>`}
    <div class="pp-note">Estimate: the NBA doesn't log on-ball vs. off-ball. A steal off a <i>bad pass</i> is counted off-ball (jumping a lane); off a <i>lost ball</i>, on-ball (taking it from the handler).</div></div>`;
}
function blocksCard(G, team, cls){
  const b = (G && G.blocks) || {rim:0,paint:0,mid:0,three:0};
  const total = b.rim + b.paint + b.mid + b.three;
  const parts = [{label:"At the rim", n:b.rim, c:team.c1}, {label:"Paint floaters & hooks", n:b.paint, c:"#8b5cf6"}, {label:"Mid-range jumpers", n:b.mid, c:team.c2}, {label:"Three-point jumpers", n:b.three, c:"#9ca3af"}];
  return `<div class="pp-card ${cls||"c6"}"><h3>Where the blocks happen <small>${total} blocks</small></h3>
    ${total ? `<div class="sub" style="margin:0 0 4px"><b>${pct(b.rim + b.paint, total)}</b> at the rim or in the paint · <b>${pct(b.mid + b.three, total)}</b> on jump shots</div>` + splitBar(parts) + legendRows(parts) : `<div class="pp-empty">No blocks recorded for this selection.</div>`}
    <div class="pp-note">Based on where the blocked shot was taken. Whether it was their own man or a help-side rotation isn't in the NBA's public data.</div></div>`;
}

function statText(g){
  return [`${g.pts} PTS`, `${g.drb + g.orb} REB`, `${g.ast} AST`, g.stl ? `${g.stl} STL` : "", g.blk ? `${g.blk} BLK` : "", `${g.fgm}-${g.fga} FG`].filter(Boolean).join(" · ");
}
function top5Card(G){
  const logs = logObjs((G && G.logs) || []).filter(g => g.min >= MIN_TOP_GAME_MINUTES && g.eval != null).sort((a,b)=>b.eval-a.eval).slice(0,5);
  return `<div class="pp-card"><h3>Top 5 Pulse games <small>${MIN_TOP_GAME_MINUTES}+ minutes</small></h3>
    ${logs.length ? `<div class="pp-top5">${logs.map((g,i)=>`<div class="pp-game"><div class="r">${i+1}</div>
      <div><div class="l">${g.home ? "vs" : "@"} ${esc(g.opp)} · ${esc(g.res)} · ${Math.round(g.min)} min</div><div class="d">${esc(shortDate(g.date))} · ${statText(g)}</div></div>
      <div class="e">${f3(g.eval)}</div></div>`).join("")}</div>` : `<div class="pp-empty">No games with ${MIN_TOP_GAME_MINUTES}+ minutes in this selection.</div>`}</div>`;
}

function gameLogCard(G, key){
  const logs = logObjs((G && G.logs) || []).sort((a,b)=>String(b.date).localeCompare(String(a.date)) || String(b.gid).localeCompare(String(a.gid)));
  const all = !!LOGS_ALL[key];
  const shown = all ? logs : logs.slice(0, 20);
  return `<div class="pp-card c12"${key === CURV ? ' id="pj-log"' : ""}><h3>Game log <small>${logs.length} game${logs.length===1?"":"s"} · newest first</small></h3>
    ${logs.length ? `<div class="tablewrap"><table class="pp-tbl"><thead><tr><th class="l">Date</th><th class="l">Opp</th><th class="l">Result</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>TOV</th><th>FG</th><th>3P</th><th>FT</th><th>+/-</th><th>Pulse</th></tr></thead><tbody>
      ${shown.map(g => `<tr><td class="l">${esc(shortDate(g.date))}</td><td class="l">${g.home ? "vs" : "@"} ${esc(g.opp)}</td><td class="l ${g.res === "W" ? "w" : "lo"}">${esc(g.res)}</td>
        <td>${Math.round(g.min)}</td><td>${g.pts}</td><td>${g.drb + g.orb}</td><td>${g.ast}</td><td>${g.stl}</td><td>${g.blk}</td><td>${g.tov}</td>
        <td>${g.fgm}-${g.fga}</td><td>${g.f3m}-${g.f3a}</td><td>${g.ftm}-${g.fta}</td><td>${g.pm > 0 ? "+" : ""}${g.pm}</td><td class="ev">${f3(g.eval)}</td></tr>`).join("")}
      </tbody></table></div>${logs.length > 20 ? `<div class="pp-more"><button data-logmore="${key}">${all ? "Show the last 20" : `Show all ${logs.length} games`}</button></div>` : ""}`
      : `<div class="pp-empty">No games for this selection.</div>`}</div>`;
}

/* ---------- rank, drivers, form, splits, highs, passing, on/off, similar ---------- */
function rankChips(line, isCareer){
  if(isCareer){
    const ranked = (REC.seasons || []).filter(x => x.rank);
    if(!ranked.length) return `<div class="pp-chips"><span class="pp-chip mute">Never qualified for a Pulse ranking</span></div>`;
    const best = ranked.slice().sort((a,b)=>a.rank[0]-b.rank[0] || b.value-a.value)[0];
    const top10 = ranked.filter(x => x.rank[0] <= 10).length;
    return `<div class="pp-chips"><span class="pp-chip hl">Best finish: ${ordinal(best.rank[0])} in ${esc(best.season)}</span>
      <span class="pp-chip">Top 10 in ${top10} season${top10===1?"":"s"}</span>
      <span class="pp-chip">Ranked in ${ranked.length} of ${(REC.seasons||[]).length} seasons</span></div>`;
  }
  if(!line) return "";
  if(!line.rank){
    const q = line.qual || [5, 15];
    return `<div class="pp-chips"><span class="pp-chip mute">Not ranked yet: needs ${q[0]}+ games and ${q[1]}+ minutes a game to qualify</span></div>`;
  }
  const [r, n, pr, pn, pos] = line.rank;
  const top = Math.max(1, Math.ceil(100 * r / n));
  return `<div class="pp-chips"><span class="pp-chip hl">${ordinal(r)} in Pulse ${line.current ? "this season" : "in " + esc(line.season)} <small>of ${n} qualified</small></span>
    <span class="pp-chip">${top <= 50 ? `Top ${top}% of qualified players` : `Better than ${Math.round(100 * (n - r) / n)}% of qualified players`}</span>
    <span class="pp-chip">${ordinal(pr)} among ${esc(POS_NAMES[pos] || pos)} <small>of ${pn}</small></span></div>`;
}

const sgn3 = v => { const t = v.toFixed(3); return t === "-0.000" ? "0.000" : (v > 0 && t !== "0.000" ? "+" + t : t); };
function driversCard(tot, lg, title, sub){
  if(!tot || !tot.mp || !lg) return `<div class="pp-card c6"><h3>${esc(title)}</h3><div class="pp-empty">Not enough minutes yet.</div></div>`;
  const rows = PARTS.map(([k,label,w]) => { const amt = k === "tov" ? (tot.tovSum ?? tot.tov ?? 0) : (tot[k] || 0);
    const me = w * amt / tot.mp, avg = w * (lg[k] || 0); return {k, label, me, avg, d: me - avg}; });
  const lgTotal = rows.reduce((t,r)=>t+r.avg,0), meTotal = rows.reduce((t,r)=>t+r.me,0);
  const max = Math.max(...rows.map(r => Math.max(Math.abs(r.me), Math.abs(r.avg))), .01);
  const best = rows.slice().sort((a,b)=>b.d-a.d)[0], worst = rows.slice().sort((a,b)=>a.d-b.d)[0];
  return `<div class="pp-card c6"><h3>${esc(title)} <small>${esc(sub)}</small></h3>
    <div class="sub" style="margin:0 0 10px">Biggest edge: <b>${esc(best.label.replace(/ ×\d| \(.*\)/,""))}</b> (${sgn3(best.d)} vs. average)${worst.d < 0 ? ` · Weakest: <b>${esc(worst.label.replace(/ ×\d| \(.*\)/,""))}</b> (${sgn3(worst.d)})` : ""}</div>
    <div class="tablewrap"><table class="pp-tbl pp-drv"><thead><tr><th class="l">Piece</th><th class="l"></th><th>Them</th><th>Avg</th><th>+/−</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td class="l">${esc(r.label)}</td><td class="l" style="width:38%"><div class="pp-dbar"><div class="me" style="width:${(100*Math.abs(r.me)/max).toFixed(1)}%"></div><div class="avg" style="left:${(100*Math.abs(r.avg)/max).toFixed(1)}%"></div></div></td>
      <td>${r.me.toFixed(3)}</td><td>${r.avg.toFixed(3)}</td><td class="${+r.d.toFixed(3) > 0 ? "w" : +r.d.toFixed(3) < 0 ? "lo" : ""}">${sgn3(r.d)}</td></tr>`).join("")}
    <tr class="career"><td class="l">Pulse</td><td></td><td>${meTotal.toFixed(3)}</td><td>${lgTotal.toFixed(3)}</td><td class="${meTotal>=lgTotal?"w":"lo"}">${sgn3(meTotal-lgTotal)}</td></tr>
    </tbody></table></div>
    <div class="pp-note">Each piece of the formula per minute played, next to the league-wide average (the dark tick). They add up to Pulse.</div></div>`;
}
/* Pulse every season of the career, as bars; best season in gold, dashed line = career Pulse */
function peTrendCard(seasons, career){
  const list = (seasons || []).filter(x => x.value != null && (x.mp || 0) >= 100);
  if(list.length < 2) return `<div class="pp-card c6"><h3>Pulse by season</h3><div class="pp-empty">Needs at least two seasons.</div></div>`;
  const W = 560, H = 230, padL = 34, padB = 34, padT = 14, iw = W - padL - 8, ih = H - padT - padB;
  const vals = list.map(x => x.value).concat(career != null ? [career] : []);
  const hi = Math.max(...vals) * 1.08, lo = Math.min(0, Math.min(...vals));
  const y = v => padT + ih - (v - lo) / (hi - lo) * ih;
  const bw = iw / list.length, best = list.reduce((a, b) => b.value > a.value ? b : a);
  const step = hi > 1.6 ? .5 : hi > .8 ? .25 : .1, ticks = [];
  for(let v = 0; v < hi; v += step) ticks.push(+v.toFixed(2));
  const every = Math.ceil(list.length / 12);
  const bars = list.map((x, i) => {
    const h = Math.max(1, y(lo) - y(x.value)), cx = padL + i * bw;
    return `<g><title>${esc(x.season)} · ${esc(x.team || "")} · ${f3(x.value)} Pulse in ${x.g} games</title>
      <rect x="${(cx + bw * .14).toFixed(1)}" y="${y(x.value).toFixed(1)}" width="${(bw * .72).toFixed(1)}" height="${h.toFixed(1)}" rx="2" class="${x === best ? "best" : x.current ? "now" : ""}"></rect>
      ${i % every === 0 || x === best ? `<text x="${(cx + bw / 2).toFixed(1)}" y="${H - padB + 14}" text-anchor="middle">${esc("'" + x.season.slice(-2))}</text>` : ""}</g>`;
  }).join("");
  const line = career != null ? `<line x1="${padL}" x2="${W - 8}" y1="${y(career).toFixed(1)}" y2="${y(career).toFixed(1)}" class="avg"></line>` : "";
  return `<div class="pp-card c6"><h3>Pulse by season <small>${list.length} seasons · 100+ minutes</small></h3>
    <div class="sub" style="margin:0 0 6px">Best: <b>${f3(best.value)}</b> in ${esc(best.season)}${best.team ? ` (${esc(best.team)})` : ""}${career != null ? ` · Career: <b style="color:var(--nba-red,#C8102E)">${f3(career)}</b> (dashed line)` : ""}</div>
    <svg class="pp-trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="Pulse by season">
      ${ticks.map(v => `<line x1="${padL}" x2="${W - 8}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="grid"></line><text x="${padL - 5}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end">${v.toFixed(1)}</text>`).join("")}
      ${bars}${line}</svg>
    <div class="pp-note">Gold = best season. Hover a bar for the team and games. The dashed line is their whole-career Pulse.</div></div>`;
}
function careerLeague(list){
  let mp = 0; const out = {};
  (list || []).forEach(s => { if(!s.lg || !s.mp) return; mp += s.mp; PARTS.forEach(([k]) => out[k] = (out[k]||0) + s.lg[k] * s.mp); });
  if(!mp) return null;
  PARTS.forEach(([k]) => out[k] /= mp);
  return out;
}

function sumEval(games){
  const t = games.reduce((t,g)=>{ t.mp+=g.min; t.pts+=g.pts; t.ast+=g.ast; t.stl+=g.stl; t.drb+=g.drb; t.orb+=g.orb; t.blk+=g.blk; t.tov+=g.tov; return t; }, {mp:0,pts:0,ast:0,stl:0,drb:0,orb:0,blk:0,tov:0});
  return evalOf(t);
}
function sparkline(vals, ref){
  if(vals.length < 2) return "";
  const W = 300, H = 70, lo = Math.min(...vals, ref ?? Infinity) - .05, hi = Math.max(...vals, ref ?? -Infinity) + .05;
  const x = i => (i / (vals.length - 1)) * W, y = v => H - ((v - lo) / (hi - lo)) * H;
  return `<svg class="pp-spark" viewBox="-4 -4 ${W+8} ${H+8}" preserveAspectRatio="none">
    ${ref != null ? `<line x1="0" x2="${W}" y1="${y(ref).toFixed(1)}" y2="${y(ref).toFixed(1)}" class="ref"/>` : ""}
    <polyline points="${vals.map((v,i)=>`${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}" class="line"/>
    ${vals.map((v,i)=>`<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" class="dot"><title>${v.toFixed(3)}</title></circle>`).join("")}</svg>`;
}
function formCard(G, seasonValue){
  const logs = logObjs((G && G.logs) || []).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  if(logs.length < 3) return `<div class="pp-card c6"><h3>Recent form</h3><div class="pp-empty">Needs a few more games.</div></div>`;
  const l5 = sumEval(logs.slice(-5)), l10 = sumEval(logs.slice(-10)), base = seasonValue ?? sumEval(logs);
  const tag = l10 >= base * 1.08 ? ["hot","Heating up"] : l10 <= base * 0.92 ? ["cold","Cooling off"] : ["even","Steady"];
  const last = logs.slice(-15).map(g => g.eval).filter(v => v != null);
  return `<div class="pp-card c6"><h3>Recent form <span class="pp-tag ${tag[0]}">${tag[1]}</span></h3>
    <div class="pp-line" style="grid-template-columns:repeat(3,1fr)">
      <div class="pp-stat"><div class="k">Last 5</div><div class="v">${f3(l5)}</div></div>
      <div class="pp-stat"><div class="k">Last 10</div><div class="v">${f3(l10)}</div></div>
      <div class="pp-stat hl"><div class="k">Season</div><div class="v">${f3(base)}</div></div></div>
    <div class="sub" style="margin:12px 0 4px">Pulse, last ${last.length} games (line = season)</div>${sparkline(last, base)}
    <div class="pp-note">"Heating up" = last 10 games at least 8% above the season number; "cooling off" = 8% below.</div></div>`;
}

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function splitsCard(G, key){
  const logs = logObjs((G && G.logs) || []);
  if(!logs.length) return "";
  const type = SPLIT[key] || "place";
  const groups = new Map();
  const add = (k, g) => { if(!groups.has(k)) groups.set(k, []); groups.get(k).push(g); };
  logs.forEach(g => {
    if(type === "place") add(g.home ? "Home" : "Away", g);
    else if(type === "result") add(g.res === "W" ? "Wins" : "Losses", g);
    else if(type === "role") add(g.start ? "Starter" : "Off the bench", g);
    else if(type === "month"){ const d = new Date(g.date + "T12:00:00"); add(isNaN(d) ? "?" : `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`, g); }
    else add(g.opp, g);
  });
  let keys = [...groups.keys()];
  if(type === "month") keys.sort();
  else if(type === "opp") keys.sort((a,b)=>groups.get(b).length - groups.get(a).length || a.localeCompare(b));
  const label = k => type === "month" && /^\d{4}-\d{2}$/.test(k) ? `${MONTHS[+k.slice(5)-1]} ${k.slice(0,4)}` : (type === "opp" ? "vs " + k : k);
  const row = k => { const gs = groups.get(k), n = gs.length, S = f => gs.reduce((t,g)=>t+(g[f]||0),0);
    return `<tr><td class="l">${esc(label(k))}</td><td>${n}</td><td>${f1(S("min")/n)}</td><td>${f1(S("pts")/n)}</td><td>${f1((S("drb")+S("orb"))/n)}</td><td>${f1(S("ast")/n)}</td><td>${f1(S("stl")/n)}</td><td>${f1(S("blk")/n)}</td><td>${f1(S("tov")/n)}</td><td>${pct(S("fgm"),S("fga"))}</td><td>${pct(S("f3m"),S("f3a"))}</td><td class="ev">${f3(sumEval(gs))}</td></tr>`; };
  const opts = [["place","Home / away"],["result","Wins / losses"],["role","Starter / bench"],["month","By month"],["opp","By opponent"]];
  return `<div class="pp-card c12"${key === CURV ? ' id="pj-splits"' : ""}><h3>Splits <small>per game</small></h3>
    <div class="pp-tabs">${opts.map(([v,t])=>`<button data-split="${key}" data-v="${v}" class="${v===type?"on":""}">${t}</button>`).join("")}</div>
    <div class="tablewrap"${type==="opp"?' style="max-height:380px;overflow-y:auto"':""}><div class="tablewrap"><table class="pp-tbl"><thead><tr><th class="l">Split</th><th>G</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>TOV</th><th>FG%</th><th>3P%</th><th>Pulse</th></tr></thead>
    <tbody>${keys.map(row).join("")}</tbody></table></div></div></div>`;
}

function highsCard(G, title, sub, cls){
  const logs = logObjs((G && G.logs) || []);
  if(!logs.length) return `<div class="pp-card ${cls||"c6"}"><h3>${esc(title)}</h3><div class="pp-empty">No games yet.</div></div>`;
  const items = [["Points", g => g.pts], ["Rebounds", g => g.drb + g.orb], ["Assists", g => g.ast], ["Steals", g => g.stl], ["Blocks", g => g.blk], ["3-pointers made", g => g.f3m]];
  const best = f => logs.reduce((b,g) => (f(g) > f(b) || (f(g) === f(b) && g.date > b.date)) ? g : b, logs[0]);
  const ten = g => [g.pts, g.drb + g.orb, g.ast, g.stl, g.blk].filter(v => v >= 10).length;
  const dd = logs.filter(g => ten(g) >= 2).length, td = logs.filter(g => ten(g) >= 3).length;
  const ev = logs.filter(g => g.min >= MIN_TOP_GAME_MINUTES && g.eval != null).sort((a,b)=>b.eval-a.eval)[0];
  const when = g => `${esc(shortDate(g.date))} ${g.home ? "vs" : "@"} ${esc(g.opp)}`;
  return `<div class="pp-card ${cls||"c6"}"><h3>${esc(title)} <small>${esc(sub)}</small></h3>
    <div class="tablewrap"><table class="pp-tbl"><tbody>${items.map(([k,f]) => { const g = best(f); return `<tr><td class="l">${k}</td><td><b>${f(g)}</b></td><td class="l" style="color:var(--dim)">${when(g)}</td></tr>`; }).join("")}
    ${ev ? `<tr><td class="l">Pulse (${MIN_TOP_GAME_MINUTES}+ min)</td><td class="ev">${f3(ev.eval)}</td><td class="l" style="color:var(--dim)">${when(ev)}</td></tr>` : ""}
    <tr class="career"><td class="l">Double-doubles / triple-doubles</td><td>${dd} / ${td}</td><td></td></tr></tbody></table></div></div>`;
}

function assistedCard(G){
  const ua = (G && G.assisted) || {};
  const zones = ZONE_ORDER.filter(z => ua[z]);
  const tot = zones.reduce((t,z)=>[t[0]+ua[z][0], t[1]+ua[z][1]], [0,0]);
  const made = tot[0] + tot[1];
  if(!made) return `<div class="pp-card"><h3>Assisted vs. unassisted</h3><div class="pp-empty">No made shots in this selection.</div></div>`;
  const two = zones.filter(z => !/3$/.test(z) && z !== "Backcourt").reduce((t,z)=>[t[0]+ua[z][0], t[1]+ua[z][1]], [0,0]);
  const three = zones.filter(z => /3$/.test(z) || z === "Backcourt").reduce((t,z)=>[t[0]+ua[z][0], t[1]+ua[z][1]], [0,0]);
  return `<div class="pp-card"><h3>Assisted vs. unassisted <small>${made} made shots</small></h3>
    <div class="pp-split"><div style="flex:${tot[0]};background:var(--tc1)">${tot[0]/made>=.15?`${Math.round(100*tot[0]/made)}% assisted`:""}</div><div style="flex:${tot[1]};background:var(--tc2);color:#111">${tot[1]/made>=.15?`${Math.round(100*tot[1]/made)}% on their own`:""}</div></div>
    <div class="tablewrap"><table class="pp-tbl"><thead><tr><th class="l">Makes</th><th>Assisted</th><th>Own</th><th>% assisted</th></tr></thead><tbody>
      <tr><td class="l">2-pointers</td><td>${two[0]}</td><td>${two[1]}</td><td>${pct(two[0], two[0]+two[1])}</td></tr>
      <tr><td class="l">3-pointers</td><td>${three[0]}</td><td>${three[1]}</td><td>${pct(three[0], three[0]+three[1])}</td></tr>
      ${zones.map(z => `<tr><td class="l" style="color:var(--dim)">· ${esc(ZONE_SHORT[z]||z)}</td><td>${ua[z][0]}</td><td>${ua[z][1]}</td><td>${pct(ua[z][0], ua[z][0]+ua[z][1])}</td></tr>`).join("")}
    </tbody></table></div></div>`;
}
function passList(list, title, sub, empty){
  const max = Math.max(1, ...list.map(x=>x[2])), total = list.reduce((t,x)=>t+x[2],0);
  return `<div class="pp-card"><h3>${title} <small>${sub}</small></h3>
    ${list.length ? `<div class="pp-bars">${list.slice(0,6).map(([id,name,n]) => `<div class="pp-barrow"><a href="#/player/${encodeURIComponent(id)}">${esc(name)}</a>
      <div class="pp-track"><div class="pp-fill" style="width:${(100*n/max).toFixed(1)}%"></div></div><div class="n">${n}</div></div>`).join("")}</div>
      <div class="pp-note">Top name accounts for ${pct(list[0][2], total)} of these.</div>` : `<div class="pp-empty">${empty}</div>`}</div>`;
}

function onOffCard(G, cls){
  const logs = logObjs((G && G.logs) || []).filter(g => g.tm != null && g.gm);
  if(!logs.length) return `<div class="pp-card ${cls||"c6"}"><h3>On/off impact</h3><div class="pp-empty">Not available for this selection yet.</div></div>`;
  const onMin = logs.reduce((t,g)=>t+g.min,0), onPm = logs.reduce((t,g)=>t+g.pm,0);
  const offMin = logs.reduce((t,g)=>t+Math.max(0, g.gm - g.min),0), offPm = logs.reduce((t,g)=>t+(g.tm - g.pm),0);
  const on = onMin ? 48*onPm/onMin : null, off = offMin >= 10 ? 48*offPm/offMin : null, sw = on != null && off != null ? on - off : null;
  const sign = v => v == null ? "—" : (v > 0 ? "+" : "") + v.toFixed(1);
  return `<div class="pp-card ${cls||"c6"}"><h3>On/off impact <small>${logs.length} games</small></h3>
    <div class="pp-line" style="grid-template-columns:repeat(3,1fr)">
      <div class="pp-stat"><div class="k">On the floor</div><div class="v ${on>=0?"pos":"neg"}">${sign(on)}</div></div>
      <div class="pp-stat"><div class="k">On the bench</div><div class="v ${off>=0?"pos":"neg"}">${sign(off)}</div></div>
      <div class="pp-stat hl"><div class="k">Swing</div><div class="v">${sign(sw)}</div></div></div>
    <div class="pp-note">Team point differential per 48 minutes with them on the floor vs. off it, from each game's plus-minus. A bigger swing means the team is much better with them out there.</div></div>`;
}

function similarCard(title, sub, list, kind){
  return `<div class="pp-card c6"><h3>${esc(title)} <small>${esc(sub)}</small></h3>
    ${list && list.length ? `<div class="pp-sims">${list.map(r => `<a class="pp-sim" href="#/player/${encodeURIComponent(r[0])}">
      <span class="nm">${esc(r[1])}</span><span class="tm">${esc(r[2] || "")}</span><span class="sc">${r[3]}% match</span>
      <span class="cmp" data-cmp="${esc(r[0])}" title="Compare side by side">Compare</span></a>`).join("")}</div>
      <div class="pp-note">${kind === "season" ? "Players this season whose mix of scoring, passing, rebounding, defense and turnovers per minute is closest." : "Careers with the closest mix of Pulse pieces, each season measured against its own league so eras compare fairly."}</div>`
      : `<div class="pp-empty">${kind === "season" ? "Shows up once they've played a couple hundred minutes this season." : "Needs at least 1,500 career minutes."}</div>`}</div>`;
}

function playoffsBlock(){
  const list = REC.playoffs || [];
  if(!list.length) return `<div class="pp-grid"><div class="pp-card c12"><h3>Playoffs</h3><div class="pp-empty">No playoff games on record.</div></div></div>`;
  const t = careerTotals(list);
  const series = list.length;
  return `<div class="pp-grid">${statLineCard(t, "Playoff career stat line", "per game, every playoff run",
      `<div class="pp-note">${series} playoff run${series===1?"":"s"} · ${t.g} games · ${Math.round(t.pts).toLocaleString()} points. Pulse worked out from playoff totals.</div>`)}</div>
    <div class="pp-gap"></div><div class="pp-grid">${careerCard(list, "Playoffs, season by season", false, "per game · playoffs")}</div>`;
}

/* ---------- The Holo Vault: buy this player's card (price = 4.5x card value; same formula as rotation.html) ---------- */
function cardBuyBtn(){
  if(!LG || !REC || isRetired()) return "";
  const P = LG.players, st = P.find(p => p.id === REC.id); if(!st || !st.g || !st.mp) return "";
  const f = p => p && p.g ? ((p.pts || 0) + 2 * (p.ast || 0) + (p.trb || 0) + 2 * (p.stl || 0) + 2 * (p.blk || 0) - 2 * (p.tov || 0)) / p.g : 0;
  const most = Math.max(1, ...P.map(p => p.g || 0)), MING = Math.max(1, Math.ceil(most / 2));
  const Q = P.filter(p => p.g >= MING && p.mp / p.g >= 15).map(f); if(!Q.length) return "";
  const early = !(st.g >= MING && st.mp / st.g >= 15), med = Q.slice().sort((a, b) => a - b)[Q.length >> 1];
  const v = early ? (f(st) * st.g + med * 5) / (st.g + 5) : f(st), pc = Q.filter(x => x < v).length / Q.length;
  const value = Math.max(5, Math.round(5 + 0.5 * Math.exp(6.75 * Math.pow(pc, 2.5)))), price = Math.max(50, Math.round(value * 4.5));
  return `<a class="pp-back" href="rotation.html#buy=${encodeURIComponent(REC.id)}" style="margin-top:8px;display:inline-block;text-decoration:none" title="Buy his card in The Holo Vault">🃏 Buy his card · ${price.toLocaleString()} pts</a>`;
}

/* ---------- stat filters: the same game filters as the team page, applied to his game logs ---------- */
const FDIV = {Atlantic:["BOS","BKN","NYK","PHI","TOR"], Central:["CHI","CLE","DET","IND","MIL"], Southeast:["ATL","CHA","MIA","ORL","WAS"],
  Northwest:["DEN","MIN","OKC","POR","UTA"], Pacific:["GSW","LAC","LAL","PHX","SAC"], Southwest:["DAL","HOU","MEM","NOP","SAS"]};
const FDIV_OF = {}, FCONF_OF = {};
Object.entries(FDIV).forEach(([d, l]) => l.forEach(t => { FDIV_OF[t] = d; FCONF_OF[t] = ["Atlantic", "Central", "Southeast"].includes(d) ? "East" : "West"; }));
const nbaCode = c => ({BRK: "BKN", CHO: "CHA", PHO: "PHX", NJN: "BKN", SEA: "OKC", NOH: "NOP", NOK: "NOP", CHH: "CHA", VAN: "MEM"})[c] || c;
const PF = {};   // filters per section: PF[key] = {games, loc, opp, res, conf, rest, month, close, role}
const PF0 = () => ({qtr: "all", games: "all", loc: "all", opp: "all", res: "all", conf: "all", rest: "all", month: "all", from: "", to: "", close: "all", after: "all", mins: "all", role: "all"});
const pfOn = F => { const d = PF0(); return Object.keys(d).some(k => (F[k] ?? d[k]) !== d[k]); };
/* ---------- quarters: his box score by period this season (data/teams/qlogs.json, keyed by ESPN id) ---------- */
let QP = null, QPstate = "";   // QP: game id -> [[period, sec, pts, ast, dreb, oreb, stl, blk, tov, fgm, fga, 3pm, 3pa, ftm, fta, +/-], ...]
function loadQuarters(){
  if(QPstate) return; QPstate = "loading";
  Promise.all([getJSON("data/idmap.json"), getJSON("data/teams/qlogs.json")]).then(async ([im, q]) => {
    const espn = Object.entries((im && (im.map || im)) || {}).find(([e, b]) => b === REC.id);
    let gids = q && q.gids; if(q && !gids){ const pl = await getJSON("data/teams/plogs.json"); gids = pl && pl.games.map(g => g[0]); }
    QP = {}; ((espn && q && q.players[espn[0]]) || []).forEach(r => { const gid = gids[r[0]]; (QP[gid] = QP[gid] || []).push(r.slice(1)); });
    QPstate = "ready"; render();
  }).catch(() => { QPstate = "failed"; render(); });
}
const qOkP = (f, per) => f === "all" || (f === "ot" ? per >= 5 : f === "h1" ? per <= 2 : f === "h2" ? per >= 3 : f === "4ot" ? per >= 4 : per === +f);
let SCHINFO = null;
function schedInfo(){
  if(SCHINFO || !LG || !LG.sched.length) return SCHINFO;
  const rec = {}, dates = {}, byGid = {};
  LG.sched.forEach(g => { byGid[g[0]] = g; const d = String(g[1]).slice(0, 10); [g[2], g[3]].forEach(t => (dates[t] = dates[t] || []).push(d));
    if(g[4] === 3){ const hw = g[5] > g[6]; [[g[2], hw], [g[3], !hw]].forEach(([t, w]) => { const r = rec[t] = rec[t] || {w: 0, l: 0}; w ? r.w++ : r.l++; }); } });
  Object.values(dates).forEach(l => l.sort());
  // each team's results in order (for "after a win / loss"), the All-Star break, and who was top-10 in offense/defense each day
  const res = {}; LG.sched.filter(g => g[4] === 3).sort((a, b) => String(a[1]).localeCompare(String(b[1]))).forEach(g => { const d = String(g[1]).slice(0, 10), hw = g[5] > g[6]; (res[g[2]] = res[g[2]] || []).push([d, hw]); (res[g[3]] = res[g[3]] || []).push([d, !hw]); });
  const ds = [...new Set(LG.sched.map(g => String(g[1]).slice(0, 10)))].sort(); let asb = null, best = 0;
  for(let i = 1; i < ds.length; i++){ const m = ds[i].slice(5, 7); if(!["02", "03"].includes(m) && !(m === "01" && ds[i].slice(8) > "25")) continue; const gap = (new Date(ds[i]) - new Date(ds[i - 1])) / 864e5; if(gap > best){ best = gap; asb = ds[i]; } }
  const top = {}, acc = {}; let day = null;
  const possL = l => l[2] - l[7] + l[12] + 0.44 * l[6];
  (LG.league || []).slice().sort((a, b) => a[1] < b[1] ? -1 : 1).forEach(g => {
    if(g[1] !== day){ day = g[1]; const R = Object.entries(acc).filter(([, a]) => a.n >= 5).map(([c, a]) => ({c, o: a.pf / a.ps, d: a.pa / a.ps}));
      top[day] = {o: new Set(R.slice().sort((a, b) => b.o - a.o).slice(0, 10).map(x => x.c)), d: new Set(R.slice().sort((a, b) => a.d - b.d).slice(0, 10).map(x => x.c))}; }
    const ps = (possL(g[4]) + possL(g[5])) / 2; [[g[2], g[4], g[5]], [g[3], g[5], g[4]]].forEach(([c, me, them]) => { const a = acc[c] = acc[c] || {n: 0, pf: 0, pa: 0, ps: 0}; a.n++; a.pf += me[0]; a.pa += them[0]; a.ps += ps; });
  });
  return (SCHINFO = {rec, dates, byGid, res, asb, top});
}
function filterLogs(rows, key, sel){
  const F = PF[key] || PF0(), cols = REC.logCols || [], ix = Object.fromEntries(cols.map((c, i) => [c, i]));
  const cur = sel === "season" || sel === currentLabel(), S = cur ? schedInfo() : null;
  const days = d => new Date(d + "T00:00:00Z").getTime() / 864e5;
  const list = rows.slice().sort((a, b) => String(a[ix.date]).localeCompare(String(b[ix.date])));
  const out0 = list.filter((r, i) => {
    const opp = nbaCode(r[ix.opp]), home = !!r[ix.home], win = r[ix.res] === "W", d = String(r[ix.date]).slice(0, 10);
    let rest = 9;
    const sg = S && S.byGid[r[ix.gid]], team = sg ? (home ? sg[2] : sg[3]) : null;
    if(team && S.dates[team]){ const prev = S.dates[team].filter(x => x < d).pop(); if(prev) rest = Math.round(days(d) - days(prev)) - 1; }
    else if(i){ rest = Math.round(days(d) - days(String(list[i - 1][ix.date]).slice(0, 10))) - 1; }
    const oppRec = S && S.rec[opp], oppPct = oppRec && oppRec.w + oppRec.l ? oppRec.w / (oppRec.w + oppRec.l) : null, margin = Math.abs(+r[ix.tm] || 0);
    // the game before this one: his team's last result (or his own last game in older seasons)
    let prevWin = null; if(team && S.res[team]){ const pv = S.res[team].filter(x => x[0] < d).pop(); if(pv) prevWin = pv[1]; } else if(i){ prevWin = list[i - 1][ix.res] === "W"; }
    const tp = S && S.top[d];
    const oppOk = F.opp === "all" || (F.opp === "above" ? oppPct != null && oppPct > .5 : F.opp === "below" ? oppPct != null && oppPct <= .5
      : F.opp === "topD" ? !!tp && tp.d.has(opp) : F.opp === "topO" ? !!tp && tp.o.has(opp) : F.opp.startsWith("team:") ? opp === F.opp.slice(5) : true);
    const whenOk = F.month === "all" || (F.month === "pre" ? S && S.asb && d < S.asb : F.month === "post" ? S && S.asb && d >= S.asb
      : F.month === "custom" ? (!F.from || d >= F.from) && (!F.to || d <= F.to) : d.slice(0, 7) === F.month);
    return (F.loc === "all" || (F.loc === "home") === home) && (F.res === "all" || (F.res === "w") === win) && oppOk &&
      (F.conf === "all" || (F.conf === "div" ? team && FDIV_OF[opp] === FDIV_OF[team] : F.conf.startsWith("dv:") ? FDIV_OF[opp] === F.conf.slice(3) : FCONF_OF[opp] === F.conf)) &&
      (F.rest === "all" || (F.rest === "b2b" ? rest === 0 : F.rest === "1" ? rest === 1 : rest >= 2 && rest < 9)) && whenOk &&
      (F.close === "all" || (F.close === "close" ? margin <= 5 : F.close === "ot" ? (+r[ix.gm] || 48) > 48 : margin >= 15)) &&
      (F.after === "all" || (prevWin != null && (F.after === "w") === prevWin)) &&
      (F.mins === "all" || (+r[ix.min] || 0) >= +F.mins) &&
      (F.role === "all" || (F.role === "start") === !!r[ix.start]);
  });
  let out = F.games === "all" ? out0 : out0.slice(-(+F.games));
  if(cur && F.qtr && F.qtr !== "all"){   // only the chosen quarters of those games
    if(QPstate !== "ready"){ loadQuarters(); return []; }
    out = out.map(r => { const rows = (QP[r[ix.gid]] || []).filter(q => qOkP(F.qtr, q[0])); if(!rows.length) return null;
      const v = Array(15).fill(0); rows.forEach(q => { for(let k = 0; k < 15; k++) v[k] += q[1 + k]; }); if(v[0] <= 0) return null;
      const n = r.slice(), set = (c, x) => { if(ix[c] != null) n[ix[c]] = x; };
      set("min", Math.round(v[0] / 6) / 10); set("pts", v[1]); set("ast", v[2]); set("drb", v[3]); set("orb", v[4]); set("stl", v[5]); set("blk", v[6]); set("tov", v[7]);
      set("fgm", v[8]); set("fga", v[9]); set("f3m", v[10]); set("f3a", v[11]); set("ftm", v[12]); set("fta", v[13]); set("pm", v[14]);
      if(ix.eval != null){ const m = v[0] / 60; n[ix.eval] = m ? Math.round((v[1] + 2 * v[2] + v[3] + v[4] + 2 * v[5] + 2 * v[6] - 2 * v[7]) / m * 1000) / 1000 : 0; }
      return n; }).filter(Boolean);
  }
  return out;
}
function filterCard(allRows, rows, key, sel){
  const F = PF[key] || (PF[key] = PF0()), cur = sel === "season" || sel === currentLabel();
  const months = [...new Set(logObjs(allRows).map(g => String(g.date).slice(0, 7)))].sort();
  const mName = m => `${MONTHS[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
  const opt = (id, label, opts) => `<div class="pp-fsel"><label for="pf-${key}-${id}">${label}</label><select id="pf-${key}-${id}" data-pf="${key}" data-k="${id}">${opts.map(([v, t]) => `<option value="${v}"${F[id] === v ? " selected" : ""}>${t}</option>`).join("")}</select></div>`;
  const any = pfOn(F);
  const S0 = cur ? schedInfo() : null, teamsAll = Object.keys(FDIV_OF).sort((a, b) => ((TEAMS[a] || {}).n || a).localeCompare((TEAMS[b] || {}).n || b));
  const optG = (id, label, groups) => `<div class="pp-fsel"><label for="pf-${key}-${id}">${label}</label><select id="pf-${key}-${id}" data-pf="${key}" data-k="${id}">${groups.map(([g, opts]) => (g ? `<optgroup label="${g}">` : "") + opts.map(([v, t]) => `<option value="${v}"${F[id] === v ? " selected" : ""}>${t}</option>`).join("") + (g ? "</optgroup>" : "")).join("")}</select></div>`;
  const gs = logObjs(rows), n = gs.length, S = f => gs.reduce((t, g) => t + (+g[f] || 0), 0), w = gs.filter(g => g.res === "W").length;
  const line = n ? [["G", n], ["MIN", f1(S("min") / n)], ["PTS", f1(S("pts") / n)], ["REB", f1((S("drb") + S("orb")) / n)], ["AST", f1(S("ast") / n)], ["STL", f1(S("stl") / n)], ["BLK", f1(S("blk") / n)], ["TOV", f1(S("tov") / n)],
    ["FG%", pct(S("fgm"), S("fga"))], ["3P%", pct(S("f3m"), S("f3a"))], ["FT%", pct(S("ftm"), S("fta"))]] : [];
  return `<div class="pp-card c12 pp-filters"><h3>Filter stats <small>${any ? "filtered: this stat line, best games, highs, splits and the game log" : "same filters as the team page"}</small></h3>
    <div class="pp-fgrid">${[
      cur ? opt("qtr", "Quarter", [["all", "Whole game"], ["1", "1st quarter"], ["2", "2nd quarter"], ["3", "3rd quarter"], ["4", "4th quarter"], ["ot", "Overtime"], ["h1", "1st half"], ["h2", "2nd half (and OT)"], ["4ot", "4th quarter + OT"]]) : "",
      opt("games", "Games", [["all", cur ? "Whole season" : "All games"], ["5", "Last 5"], ["10", "Last 10"], ["15", "Last 15"], ["20", "Last 20"], ["30", "Last 30"]]),
      opt("loc", "Home / away", [["all", "All"], ["home", "Home"], ["away", "Away"]]),
      optG("opp", "Opponent", [["", [["all", "All"]]], cur ? ["By record", [["above", "Above .500"], ["below", ".500 or below"]]] : ["", []], cur ? ["By strength (at the time)", [["topD", "Top-10 defenses"], ["topO", "Top-10 offenses"]]] : ["", []],
        ["Team", teamsAll.map(c => ["team:" + c, (TEAMS[c] || {}).n || c])]]),
      opt("res", "Result", [["all", "All"], ["w", "Wins"], ["l", "Losses"]]),
      optG("conf", "Opp. conference", [["", [["all", "All"], ["East", "East"], ["West", "West"], ["div", "Own division"]]], ["Division", Object.keys(FDIV).map(d => ["dv:" + d, d])]]),
      opt("rest", "Rest", [["all", "All"], ["b2b", "Back-to-backs"], ["1", "1 day of rest"], ["2", "2+ days of rest"]]),
      opt("month", "When", [["all", "All"]].concat(months.map(m => [m, mName(m)])).concat(cur && S0 && S0.asb ? [["pre", "Before All-Star break"], ["post", "After All-Star break"]] : []).concat([["custom", "Pick dates…"]])),
      F.month === "custom" ? `<div class="pp-fsel"><label for="pf-${key}-from">From</label><input type="date" id="pf-${key}-from" data-pf="${key}" data-k="from" value="${F.from || ""}"></div><div class="pp-fsel"><label for="pf-${key}-to">To</label><input type="date" id="pf-${key}-to" data-pf="${key}" data-k="to" value="${F.to || ""}"></div>` : "",
      opt("close", "Game type", [["all", "All"], ["close", "Close (≤5 pts)"], ["blowout", "Blowouts (15+)"], ["ot", "Overtime"]]),
      opt("after", "After", [["all", "Any game"], ["w", "After a win"], ["l", "After a loss"]]),
      opt("mins", "Minutes", [["all", "Any"], ["20", "20+ min games"], ["30", "30+ min games"], ["35", "35+ min games"]]),
      opt("role", "Role", [["all", "All"], ["start", "Started"], ["bench", "Off the bench"]])].join("")}</div>
    <div class="pp-fsum"><span>${cur && F.qtr !== "all" && QPstate === "loading" ? "Loading quarters… " : ""}<b>${n}</b> game${n === 1 ? "" : "s"} match${n ? ` · his team ${w}-${n - w}` : ""}${cur && F.qtr !== "all" && QPstate === "ready" ? " · quarter numbers only" : ""}</span>${any ? `<button data-pfclear="${key}">Clear filters</button>` : ""}</div>
    ${n ? `<div class="pp-line">${line.map(([k, v]) => `<div class="pp-stat"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("")}<div class="pp-stat hl"><div class="k">Pulse</div><div class="v">${f3(sumEval(gs))}</div></div></div>` : `<div class="pp-empty">No games match these filters.</div>`}
    ${any ? `<div class="pp-note">The shooting chart, passing, steals and blocks count every game in this selection; they can't be split by game.</div>` : ""}${cur ? "" : `<div class="pp-note">Quarter, opponent record and top-10 filters are for this season only. Rest and "after" are counted from his own games.</div>`}</div>`;
}

/* ---------- page ---------- */
function gameBoxes(G, L, team, key, withOnOff, sel){
  const c = withOnOff ? "c6" : "c4", all = (G && G.logs) || [], Gf = Object.assign({}, G, {logs: filterLogs(all, key, sel)});
  return `<div class="pp-grid">${filterCard(all, Gf.logs, key, sel)}</div><div class="pp-gap"></div><div class="pp-grid">${shootingCard(G, L, sel)}<div class="c5 pp-col">${passList((G&&G.assists)||[], "Assists to", "made shots they set up", "No assists recorded for this selection.")}${passList((G&&G.assistedBy)||[], "Assisted by", "who sets them up", "No assisted makes recorded for this selection.")}</div>
    <div class="c6 pp-col">${assistedCard(G)}</div><div class="c6 pp-col">${top5Card(Gf)}</div>
    ${highsCard(Gf, key === "season" ? "Season highs" : "Career highs", key === "season" ? "single game, this season" : "single game, since " + ((Object.keys(REC.games||{}).sort()[0]) || ""), c)}${withOnOff ? onOffCard(G) : ""}
    ${stealsCard(G, team, c)}${blocksCard(G, team, c)}
    ${splitsCard(Gf, key)}${gameLogCard(Gf, key)}</div>`;
}
/* ---------- Pulse insights (insights.py; each one was tested on past seasons before it went on the page) ---------- */
const pctS = v => v == null ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(Math.round(v * 100)) + "%";
const mShort = n => n == null ? "—" : "$" + (n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : Math.round(n / 1e3) + "K");
function insightTile(k, v, sub, hl){ return `<div class="pp-stat${hl ? " hl" : ""}"><div class="k">${k}</div><div class="v">${v}</div>${sub ? `<div class="pp-isub">${sub}</div>` : ""}</div>`; }
function hotCard(I){
  const h = I.hot;
  if(!h) return `<div class="pp-card c6"><h3>Hot start check</h3><div class="pp-empty">Needs 3+ games this season and 500+ minutes last season.</div></div>`;
  const b = window.HotStart && HotStart.info(REC.id);
  const verdict = {jump:"The jump is big enough to be real.", drop:"The drop is big enough to be real.",
    cool:"A hot start, but most of it usually fades this early.", bounce:"A slow start, but most of it usually comes back this early.",
    steady:"Right about where he was last season."}[h.badge];
  return `<div class="pp-card c6"><h3>Hot start check ${b ? HotStart.chip(REC.id) : ""}</h3>
    <div class="pp-line" style="grid-template-columns:repeat(3,1fr)">${insightTile("This season", f3(h.early), pctS(h.raw) + " vs last")}${insightTile("Last season", f3(h.prior))}${insightTile("Expect", f3(h.proj), pctS(h.projPct) + " the rest of the way", true)}</div>
    <div class="pp-note"><b>${verdict}</b> After ${h.games} games (${h.mins} minutes), this season counts for ${Math.round(h.weight * 100)}% of the forecast and last season for the rest. That mix (minutes ÷ (minutes + 600)) is what best predicted the rest of the season in 20+ past seasons. The weight on this season grows every game: it's about half by 600 minutes, roughly 20 games for a starter.</div></div>`;
}
function winsCard(I){
  const w = I.wins, r = I.races || {};
  if(!w) return `<div class="pp-card c6"><h3>Pulse Wins</h3><div class="pp-empty">Shows up once he plays this season.</div></div>`;
  const race = [["mvp","MVP"],["roy","Rookie of the Year"],["smoy","Sixth Man"]].filter(([k]) => r[k]).map(([k,t]) => `<a class="pp-racechip" href="pe.html#races">#${r[k]} in the ${t} race</a>`).join(" ");
  return `<div class="pp-card c6"><h3>Pulse Wins <small>wins added above a replacement player</small></h3>
    <div class="pp-line" style="grid-template-columns:repeat(3,1fr)">${insightTile("So far", f1(w.pw), `#${w.rank} in the NBA`, true)}${insightTile("Pace for 82", f1(w.per82), `${w.games} of ${w.teamGames} team games`)}${insightTile(w.last ? "Last season" : "Last season", w.last ? f1(w.last[1]) : "—", w.last ? `${w.last[2]} games` : "")}</div>
    ${race ? `<div style="margin-top:10px">${race}</div>` : ""}
    <div class="pp-note">His Pulse production above the league rate for his minutes, plus his share (by minutes) of how well his team defends, turned into wins. Replacement level is a 20-win team. Team totals track real wins closely (tested on 21 seasons). Pulse only sees defense through steals, blocks and the team's defense, so great individual defenders are undersold.</div></div>`;
}
function projCard(I){
  const p = I.proj;
  if(!p) return "";
  const rows = p.rows.map(([s, age, v, err], i) => `<tr><td class="l">${esc(s)}</td><td>${age}</td><td class="ev">${f3(v)}</td><td style="color:var(--dim)">${f3(v - err)}–${f3(v + err)}</td><td class="l" style="color:var(--dim)">${i === 2 ? "lower" : i === 1 ? "medium" : "highest"}</td></tr>`).join("");
  const money = (p.money || []).filter(m => m[1]).map(([s, sal, like, opt]) => { const d = like == null ? null : like - sal;
    return `<tr><td class="l">${esc(s)}${opt ? ` <small style="color:var(--dim)">${esc(opt)}</small>` : ""}</td><td>${mShort(sal)}</td><td>${mShort(like)}</td><td class="${d == null ? "" : d >= 0 ? "pp-up" : "pp-down"}">${d == null ? "—" : (d >= 0 ? "+" : "−") + mShort(Math.abs(d)).slice(1)}</td></tr>`; }).join("");
  return `<div class="pp-card c12"><h3>Where he's headed <small>aging curve, from ${esc(p.from[0])} (age ${p.from[1]}, Pulse ${f3(p.from[2])})</small></h3>
    <div class="pp-grid2"><div class="tablewrap"><table class="pp-tbl"><thead><tr><th class="l">Season</th><th>Age</th><th>Projected Pulse</th><th>Likely range</th><th class="l">Confidence</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${money ? `<div class="tablewrap"><table class="pp-tbl"><thead><tr><th class="l">Contract year</th><th>Paid</th><th>Plays like</th><th>Value</th></tr></thead><tbody>${money}</tbody></table></div>` : `<div class="pp-empty">No contract years on file past this season.</div>`}</div>
    <div class="pp-note">Built from every season since 1979-80: how Pulse typically changes from one season to the next at each age (young players climb, about +5% a year at 19–21; it slips about 3–6% a year after 30), starting from his last two seasons. Tested on every season since 2016-17, it beat "he'll be the same as last year" one, two and three seasons out (average miss ${f3(p.rows[0][3])}, ${f3(p.rows[1][3])} and ${f3(p.rows[2][3])} Pulse); the range is that average miss either way.
      "Plays like" is what the league pays today for a player producing what we project (Pulse × his ${f1(p.mpg)} minutes a game), using the same method as Pulse$. Future salary caps will rise, so later years lean in the player's favor.</div></div>`;
}
function consCard(I){
  const C = I.cons || {}, cur = currentLabel(), lab = C[cur] && C[cur].games >= 20 ? cur : Object.keys(C).sort().reverse().find(k => C[k].games >= 10) || Object.keys(C)[0];
  const c = lab && C[lab];
  if(!c) return `<div class="pp-card c6"><h3>Consistency</h3><div class="pp-empty">Needs 5+ games with 15+ minutes.</div></div>`;
  const tag = c.steadier == null ? "" : c.steadier >= 67 ? `<span class="pp-tag even">Steady</span>` : c.steadier <= 33 ? `<span class="pp-tag hot">Boom or bust</span>` : `<span class="pp-tag">Average swing</span>`;
  return `<div class="pp-card c6"><h3>Consistency ${tag} <small>${esc(lab)} · ${c.games} games with 15+ min</small></h3>
    <div class="pp-line" style="grid-template-columns:repeat(3,1fr)">${insightTile("Off night", f3(c.floor), "1 in 4 games below")}${insightTile("Typical", f3(c.typical), "middle game", true)}${insightTile("Big night", f3(c.ceiling), "1 in 10 games above")}</div>
    <div class="pp-note">${c.steadier != null ? `Steadier from game to game than <b>${c.steadier}%</b> of players with 20+ such games. ` : ""}Consistency is a real trait: it carries over from one season to the next (tested on 10 seasons). Steady players are safer bets for fantasy and player props; boom-or-bust players win you some nights and lose you others.${lab !== cur ? ` Showing ${esc(lab)} until he has 20 games this season.` : ""}</div></div>`;
}
function vsCard(I){
  const v = I.vs;
  if(!v) return `<div class="pp-card c6"><h3>Against good defenses</h3><div class="pp-empty">Needs 5+ games against both the 10 best and 10 worst defenses (this season and last).</div></div>`;
  const drop = v.ratio - 1, lg = v.league != null ? v.league - 1 : null;
  return `<div class="pp-card c6"><h3>Against good defenses <small>this season and last</small></h3>
    <div class="pp-line" style="grid-template-columns:repeat(3,1fr)">${insightTile("Vs top-10 D", f3(v.top), v.gTop + " games")}${insightTile("Vs bottom-10 D", f3(v.bot), v.gBot + " games")}${insightTile("Difference", pctS(drop), lg != null ? "league typical " + pctS(lg) : "", true)}</div>
    <div class="pp-note">Nearly everyone produces less against good defenses (the typical player: ${pctS(lg)}). ${lg != null ? (Math.abs(drop - lg) < .05 ? "His drop is about normal." : drop < lg ? "His drop has been bigger than normal." : "He's held up better than most.") : ""} One caution: in our tests, a player's gap one season told us almost nothing about the next (the year-to-year link was zero), so read this as what's happened, not who he is.</div></div>`;
}
function matesCard(I){
  const M = I.mates || {}, lab = Object.keys(M).sort().reverse().find(k => M[k].rows.length);
  if(!lab) return `<div class="pp-card c12"><h3>Teammates</h3><div class="pp-empty">Shows up once a regular teammate has missed 4+ games he played in.</div></div>`;
  const m = M[lab];
  const rows = m.rows.map(([id, name, gw, gwo, rw, ro, d]) => `<tr><td class="l"><a href="#/player/${encodeURIComponent(id)}">${esc(name)}</a></td><td>${gw}</td><td>${f3(rw)}</td><td>${gwo}</td><td>${f3(ro)}</td><td class="${d >= .02 ? "pp-up" : d <= -.02 ? "pp-down" : ""}">${pctS(d)}</td></tr>`).join("");
  return `<div class="pp-card c12"><h3>Teammates <small>${esc(m.team)} · ${esc(lab)} · his Pulse with and without each regular</small></h3>
    <div class="tablewrap"><table class="pp-tbl"><thead><tr><th class="l">Teammate</th><th>Games with</th><th>His Pulse with</th><th>Games without</th><th>His Pulse without</th><th>When he sits</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="pp-note">"When he sits" is how ${esc(REC.name.split(" ").slice(-1)[0])}'s Pulse changes in games that teammate missed, pulled toward no change when there are only a few such games (8 games' worth). Positive means he does more without that teammate (more shots and touches); negative means he's better with him. Only teammates averaging 15+ minutes who missed 4+ games count, and the other players out those nights aren't separated, so small numbers here are noise.</div></div>`;
}
/* injury storylines: on the report now, and earlier stints this season (data/injury_log.json); each opens InjuryPop */
function injuryStories(){
  if(!window.Injuries || !REC.team) return [];
  const e = Injuries.find(REC.team, REC.name), cur = e && !/^active$/i.test(e.status || "") ? e : null;
  const st = Injuries.stints(REC.name, e && e.id), md = Injuries.md, what = x => [x.side, x.type, x.detail].filter(Boolean).join(" ") || "an injury";
  const out = [], key = `${REC.team}|${REC.name}`, open = st.find(s => !s.cleared);
  const today = new Date().toISOString().slice(0, 10), dd = (a, b) => Math.max(0, Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5));
  if(cur){ const wh = Injuries.when(cur), since = (open && open.first) || cur.date, n = since ? dd(since, today) : null;
    out.push(["inj", "🩹", `${cur.status}: ${what(cur)}${since ? `, on the injury report since ${md(since)}${n ? ` (${n} day${n === 1 ? "" : "s"})` : ""}` : ""}.${wh ? " " + wh + "." : ""}${cur.note ? " " + cur.note : ""}`, key]); }
  st.filter(s => s.cleared).slice(0, 3).forEach(s => out.push(["injback", "✅", `Back from ${what(s)}: on the report ${md(s.first)} to ${md(s.cleared)} (${dd(s.first, s.cleared)} days).`, key]));
  return out;
}
function storiesCard(){
  const inj = injuryStories(), st = inj.concat((REC.insights && REC.insights.stories) || []);
  if(!st.length) return "";
  return `<div class="pp-card c12"><h3>Storylines <small>what's going on with him this season</small></h3>
    <ul class="pp-stories">${st.map(([k, icon, t, ik]) => ik ? `<li class="k-${esc(k)} pp-injst" role="button" tabindex="0" data-inj="${esc(ik)}" title="Tap for the full injury details"><span>${icon}</span><div>${esc(t)} <b class="pp-injmore">Injury details →</b></div></li>` : `<li class="k-${esc(k)}"><span>${icon}</span><div>${esc(t)}</div></li>`).join("")}</ul>
    <div class="pp-note">Built every morning from his contract, minutes, starts, game log, career totals and schedule; injury lines come from ESPN's report, checked hourly (tap one for the details). "Usual Pulse" is his expected level from the hot-start check (this season blended with last).</div></div>`;
}
function clipsCard(){
  const C = (REC.insights && REC.insights.clips) || [];
  const yt = `https://www.youtube.com/results?search_query=${encodeURIComponent(REC.name + " highlights")}`;
  const items = C.map(([gid, date, opp, home, head, url, thumb, sec]) => ({h: head, u: url, t: thumb, s: sec, sub: `${shortDate(date)} ${home ? "vs" : "@"} ${opp}`}));
  return `<div class="pp-card c12"><h3>Highlights <small>${items.length ? `${items.length} clip${items.length === 1 ? "" : "s"} this season · open on ESPN` : "this season"}</small></h3>
    ${items.length && window.Clips ? Clips.strip(items) : `<div class="pp-empty" style="margin-bottom:8px">No ESPN clips with him in the title yet this season.</div>`}
    <a class="pp-yt" href="${esc(yt)}" target="_blank" rel="noopener">▶ More ${esc(REC.name)} highlights on YouTube →</a></div>`;
}
function insightsHtml(){
  const I = REC.insights;
  if(!I) return "";
  return sectionHead("Pulse insights", "What his Pulse says about where he stands, where he's headed and what he's worth. Each one was tested on past seasons before it went on the page.", "pj-insights")
    + `<div class="pp-grid">${hotCard(I)}${winsCard(I)}${projCard(I)}${consCard(I)}${vsCard(I)}${matesCard(I)}</div><div class="pp-gap"></div>`;
}
function sectionHead(title, sub, id){
  return `<div class="pp-section"${id ? ` id="${id}"` : ""}><h2>${title}</h2>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;
}
function currentLabel(){
  const cur = (REC.seasons || []).find(x => x.current);
  if(cur) return cur.season;
  const y = curEndYear(); return `${y-1}-${String(y).slice(2)}`;
}

function render(){
  const retired = isRetired();
  const team = retired ? NBA_SCHEME : teamOf(REC.team);
  const panel = dark() ? "#121b2e" : "#ffffff";
  EL.style.setProperty("--tc1", team.c1);
  EL.style.setProperty("--tc2", team.c2);
  EL.style.setProperty("--tcbar", contrast(team.c1, panel) >= 1.8 ? team.c1 : team.c2);
  const gs = Object.keys(REC.games || {}).sort().reverse();

  // ---- this season (active players only)
  CURV = retired ? "career" : PVIEW;
  let seasonHtml = "";
  if(!retired){
    const label = currentLabel();
    const cur = (REC.seasons || []).find(x => x.current) || null;
    const G = (REC.games || {})[label] || null;
    const curPO = (REC.playoffs || []).find(x => x.season === label);
    const sim = REC.similarSeason;
    seasonHtml = sectionHead(`${esc(label)} season`, "This season only. Updated every morning.", "pj-season")
      + `<div class="pp-grid">${statLineCard(cur, `${label} stat line`, "this season, per game", rankChips(cur), statRanks(cur))}</div><div class="pp-gap"></div>`
      + (valueCard() ? `<div class="pp-grid">${valueCard()}</div><div class="pp-gap"></div>` : "")
      + (storiesCard() ? `<div class="pp-grid">${storiesCard()}</div><div class="pp-gap"></div>` : "")
      + `<div class="pp-grid">${clipsCard()}</div><div class="pp-gap"></div>`
      + tradeHtml()
      + insightsHtml()
      + (pairsCard() ? `<div class="pp-grid">${pairsCard()}</div><div class="pp-gap"></div>` : "")
      + `<div class="pp-grid">${driversCard(cur, cur && cur.lg, "What drives their Pulse", "this season, per minute")}${G ? formCard(G, cur && cur.value) : `<div class="pp-card c6"><h3>Recent form</h3><div class="pp-empty">Shows up after a few games.</div></div>`}
        ${similarCard("Most similar players this season", sim ? sim.season : "", sim && sim.list.map(r => [r[0], r[1], r[2] + " · " + f3(r[4]), r[3]]), "season")}${onOffCard(G)}${clutchCard()}</div><div class="pp-gap"></div>`
      + (curPO ? `<div class="pp-grid">${statLineCard(curPO, `${label} playoffs`, "per game, this postseason")}</div><div class="pp-gap"></div>` : "")
      + (G ? `<div id="pj-games"></div>` + gameBoxes(G, leagueFor(label), team, "season", false, label) : `<div class="final-note">No games yet this season. The shooting chart, passing, steals, blocks, splits, highs and game log fill in once ${esc(REC.name.split(" ")[0])} plays.</div>`);
  }

  // ---- career
  if(SEL == null || (SEL !== "career" && !gs.includes(SEL))) SEL = gs.length ? "career" : null;
  const ct = careerTotals();
  const span = (REC.seasons || []).length ? `${REC.seasons[0].season} to ${REC.seasons[REC.seasons.length-1].season}` : "";
  const extra = rankChips(null, true) + `<div class="pp-note">${ct.seasons} season${ct.seasons===1?"":"s"}${span ? " (" + esc(span) + ")" : ""} · career totals: ${Math.round(ct.pts).toLocaleString()} points, ${Math.round(ct.trb).toLocaleString()} rebounds, ${Math.round(ct.ast).toLocaleString()} assists, ${Math.round(ct.stl).toLocaleString()} steals, ${Math.round(ct.blk).toLocaleString()} blocks. Pulse is worked out from career totals.</div>`;
  let gameCareer;
  if(gs.length){
    const G = gamesFor(SEL), L = leagueFor(SEL);
    const oldest = gs[gs.length-1];
    const pick = `<div class="pp-seasonpick"><label class="sub" for="ppSeason" style="font-weight:600">Show:</label>
      <select id="ppSeason"><option value="career"${SEL==="career"?" selected":""}>Whole career${gs.length > 1 ? ` (${esc(oldest)} on)` : ""}</option>${gs.map(s=>`<option value="${esc(s)}"${s===SEL?" selected":""}>${esc(s)} only</option>`).join("")}</select>
      <span class="sub">${(REC.seasons||[]).length && REC.seasons[0].season < oldest ? `Game-by-game records start in ${esc(oldest)}, the NBA feed's oldest season for this player.` : ""}</span></div>`;
    gameCareer = pick + gameBoxes(G, L, team, "career", true, SEL);
  } else {
    gameCareer = `<div class="final-note">Shot-by-shot and game-by-game data isn't available for this player's seasons, so there's no shooting chart, passing, splits, highs, on/off or game log. The NBA's public game feed only goes back so far.</div>`;
  }
  const careerHtml = sectionHead(retired ? "Career" : "Career to date", retired ? "Every season of their NBA career." : "Every season so far, including this one.", "pj-career")
    + `<div class="pp-grid">${statLineCard(ct, "Career stat line", "per game, whole career", extra)}</div><div class="pp-gap"></div>`
    + `<div class="pp-grid">${retired ? driversCard(ct, careerLeague(REC.seasons), "What drives their Pulse", "whole career, per minute") : peTrendCard(REC.seasons, ct.value)}${similarCard("Most similar careers", "all-time", REC.similarCareer && REC.similarCareer.map(r => [r[0], r[1], r[2], r[3]]), "career")}</div><div class="pp-gap"></div>`
    + `<div id="pj-games"></div>` + gameCareer + `<div class="pp-gap"></div><div class="pp-grid" id="pj-seasons">${careerCard(REC.seasons, "Season by season", true, "per game · regular season")}</div>`
    + sectionHead("Playoffs", "Every postseason run.", "pj-playoffs") + playoffsBlock();

  const showSeason = !retired && CURV === "season";
  const JUMPS = [["pj-season", "This season"], ["pj-trade", "Before & after trade"], ["pj-insights", "Pulse insights"], ["pj-career", "Career"], ["pj-games", "Shooting & passing"],
    ["pj-splits", "Splits"], ["pj-log", "Game log"], ["pj-seasons", "Season by season"], ["pj-playoffs", "Playoffs"]];
  EL.innerHTML = heroHtml(team) + `<nav class="pp-jumps" id="ppJumps"><div class="pp-jumps-in"></div></nav><div class="pp-body">
    <div class="pp-grid">${bioCard()}${retired ? earningsCard() : contractCard()}${teamsCard()}</div>
    ${showSeason ? seasonHtml : careerHtml}
    ${retired ? "" : `<div class="pp-switchbar"><button class="pp-back" data-pview="${showSeason ? "career" : "season"}">${showSeason ? "See his career →" : "← Back to this season"}</button></div>`}
  </div>`;
  document.title = `${REC.name} · Full Court Geek Press`;
  const jin = EL.querySelector("#ppJumps .pp-jumps-in"), have = JUMPS.filter(([id]) => EL.querySelector("#" + id));
  jin.innerHTML = (retired ? "" : `<span class="pp-seg" role="tablist" aria-label="Show"><button role="tab" data-pview="season" class="${showSeason ? "on" : ""}" aria-selected="${showSeason}">This season</button><button role="tab" data-pview="career" class="${showSeason ? "" : "on"}" aria-selected="${!showSeason}">Career</button></span>`)
    + have.map(([id, t]) => `<a href="#" data-jump="${id}">${t}</a>`).join("");
  EL.querySelectorAll("[data-pview]").forEach(b => b.onclick = () => { if(PVIEW === b.dataset.pview) return; PVIEW = b.dataset.pview; try{ localStorage.setItem("pp.view", PVIEW); }catch(_){}
    const top = EL.querySelector("#ppJumps"); render(); const j = EL.querySelector("#ppJumps"); if(j && j.getBoundingClientRect().top < 0) window.scrollTo({top: j.getBoundingClientRect().top + window.scrollY - 60}); });
  jin.querySelectorAll("[data-jump]").forEach(a => a.onclick = e => { e.preventDefault(); const el = EL.querySelector("#" + a.dataset.jump);
    if(el) window.scrollTo({top: el.getBoundingClientRect().top + window.scrollY - 112, behavior: "smooth"}); });
  const mark = () => { if(!EL.isConnected || EL.hidden) return; let cur = have[0] && have[0][0];
    have.forEach(([id]) => { const el = EL.querySelector("#" + id); if(el && el.getBoundingClientRect().top < 130) cur = id; });
    jin.querySelectorAll("[data-jump]").forEach(a => a.classList.toggle("on", a.dataset.jump === cur)); };
  window.removeEventListener("scroll", window.__ppMark || (() => {})); window.__ppMark = mark;
  window.addEventListener("scroll", mark, {passive: true}); mark();
  if(window.Ticker){ if(retired) Ticker.hide(); else Ticker.show(REC.team, {player: REC.name}); }
  EL.querySelector("#ppBack").onclick = () => { location.hash = window.PE_BACK || ""; };
  EL.querySelector("#ppCompare").onclick = () => { location.hash = "#/compare/" + encodeURIComponent(REC.id); };
  { const b = EL.querySelector("#ppRot"), K = "fcgp.rotation", get = () => { try{ return JSON.parse(localStorage.getItem(K) || "[]") || []; }catch(_){ return []; } };
    const paint = () => { const on = get().includes(REC.id); b.textContent = on ? "★ In my Rotation" : "☆ Add to my Rotation"; b.title = on ? "Tap to remove him from your Rotation" : "Follow him on The Rotation page"; };
    paint();
    b.onclick = () => { let l = get(); const on = l.includes(REC.id);
      if(on) l = l.filter(x => x !== REC.id); else if(l.length >= 10){ if(window.fcToast) fcToast("Your Rotation is full (10 players)"); return; } else l.push(REC.id);
      try{ localStorage.setItem(K, JSON.stringify(l)); }catch(_){} paint(); if(window.fcToast) fcToast(on ? "Removed from your Rotation" : "Added to your Rotation · see it in The Holo Vault"); }; }
  EL.querySelectorAll("[data-cmp]").forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); location.hash = `#/compare/${encodeURIComponent(REC.id)}/${encodeURIComponent(b.dataset.cmp)}`; });
  bindPairs();
  EL.querySelectorAll("[data-trsel]").forEach(b => b.onclick = () => { TRSEL = +b.dataset.trsel; const y = window.scrollY; render(); window.scrollTo(0, y); });
  const sel = EL.querySelector("#ppSeason"); if(sel) sel.onchange = () => { SEL = sel.value; LOGS_ALL.career = false; render(); };
  EL.querySelectorAll("[data-logmore]").forEach(b => b.onclick = () => { LOGS_ALL[b.dataset.logmore] = !LOGS_ALL[b.dataset.logmore]; render(); });
  EL.querySelectorAll("[data-pf]").forEach(s => s.onchange = () => { const k = s.dataset.pf; PF[k] = PF[k] || PF0(); PF[k][s.dataset.k] = s.value; const y = window.scrollY; render(); window.scrollTo(0, y); });
  EL.querySelectorAll("[data-pfclear]").forEach(b => b.onclick = () => { PF[b.dataset.pfclear] = PF0(); const y = window.scrollY; render(); window.scrollTo(0, y); });
  EL.querySelectorAll("[data-split]").forEach(b => b.onclick = () => { SPLIT[b.dataset.split] = b.dataset.v; const y = window.scrollY; render(); window.scrollTo(0, y); });
}

/* ---------- before & after the trade (data/traded.json via window.Traded; game logs from the player file) ---------- */
let TRSEL = 0;
function tradeHtml(){
  const list = window.Traded && Traded.player(REC.id);
  if(!list || !list.length) return "";
  if(TRSEL >= list.length) TRSEL = 0;
  const e = list[list.length - 1 - TRSEL];
  const [date, from, to] = e;
  const label = currentLabel(), prev = (() => { const y = +label.slice(0, 4) - 1; return `${y}-${String((y + 1) % 100).padStart(2, "0")}`; })();
  const cur = ((REC.games || {})[label] || {}).logs || [], old = ((REC.games || {})[prev] || {}).logs || [];
  const inSeason = cur.some(l => l[1] < date);
  const nextTrade = list.find(x => x[0] > date);
  const before = inSeason ? cur.filter(l => l[1] < date && (!list.find(x => x[0] < date) || l[1] >= list.filter(x => x[0] < date).slice(-1)[0][0])) : old;
  const after = cur.filter(l => l[1] >= date && (!nextTrade || l[1] < nextTrade[0]));
  const T = (window.PlayerPage && PlayerPage.TEAMS) || {};
  const tn = c => (T[c] && T[c].n) || c || "?";
  const agg = L => {
    const s = {g: L.length, min: 0, pts: 0, ast: 0, reb: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, f3m: 0, f3a: 0, ftm: 0, fta: 0, pm: 0, w: 0, mar: 0};
    L.forEach(l => { s.min += l[4]; s.pts += l[5]; s.ast += l[6]; s.reb += l[7] + l[8]; s.stl += l[9]; s.blk += l[10]; s.tov += l[11];
      s.fgm += l[12]; s.fga += l[13]; s.f3m += l[14]; s.f3a += l[15]; s.ftm += l[16]; s.fta += l[17]; s.pm += l[18] || 0; s.w += l[19] === "W"; s.mar += l[21] || 0; });
    s.pulse = s.min ? (s.pts + 2 * s.ast + s.reb + 2 * s.stl + 2 * s.blk - 2 * s.tov) / s.min : null;
    return s;
  };
  const B = agg(before), A = agg(after);
  const pg = (s, k) => s.g ? s[k] / s.g : null;
  const pc = (m, a) => a ? m / a : null;
  const ROWS = [
    ["Games", s => s.g, v => v, 0], ["Minutes", s => pg(s, "min"), v => v.toFixed(1), 1], ["Points", s => pg(s, "pts"), v => v.toFixed(1), 1],
    ["Rebounds", s => pg(s, "reb"), v => v.toFixed(1), 1], ["Assists", s => pg(s, "ast"), v => v.toFixed(1), 1], ["Steals", s => pg(s, "stl"), v => v.toFixed(1), 1],
    ["Blocks", s => pg(s, "blk"), v => v.toFixed(1), 1], ["Turnovers", s => pg(s, "tov"), v => v.toFixed(1), -1],
    ["FG%", s => pc(s.fgm, s.fga), v => (v * 100).toFixed(1), 1], ["3P%", s => pc(s.f3m, s.f3a), v => (v * 100).toFixed(1), 1], ["FT%", s => pc(s.ftm, s.fta), v => (v * 100).toFixed(1), 1],
    ["+/- per game", s => pg(s, "pm"), v => (v > 0 ? "+" : "") + v.toFixed(1), 1], ["Pulse", s => s.pulse, v => v.toFixed(3), 1],
  ];
  const row = ([name, f, fmt, good]) => {
    const b = B.g ? f(B) : null, a = A.g ? f(A) : null;
    const d = b != null && a != null && name !== "Games" ? a - b : null;
    const scale = /%/.test(name) ? 100 : 1;
    const cls = d == null || Math.abs(d * scale) < (name === "Pulse" ? 0.03 : 0.3) ? "" : (d * good > 0 ? "w" : "lo");
    return `<tr><td class="l">${name}</td><td>${b == null ? "—" : fmt(b)}</td><td>${a == null ? "—" : fmt(a)}</td>
      <td class="${cls}">${d == null ? "" : (d > 0 ? "▲ " : d < 0 ? "▼ " : "") + (name === "Pulse" ? Math.abs(d).toFixed(3) : Math.abs(d * scale).toFixed(1))}</td></tr>`;
  };
  const rec = s => s.g ? `${s.w}-${s.g - s.w} in his games · ${(s.mar / s.g > 0 ? "+" : "") + (s.mar / s.g).toFixed(1)} avg margin` : "—";
  const md = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", {month: "short", day: "numeric", year: "numeric", timeZone: "UTC"});
  const lastTeam = (() => { const r = (REC.seasons || []).filter(x => x.season === prev); const t = r.map(x => x.team).filter(x => x && x !== "TOT");
    return t.map(c => ({BRK: "BKN", CHO: "CHA", PHO: "PHX"})[c] || c).map(c => (T[c] && T[c].n.split(" ").slice(-1)[0]) || c).join(", "); })();
  const beforeLbl = inSeason ? `With ${esc(tn(from))} (this season)` : `${esc(prev)}${lastTeam ? ` (${esc(lastTeam)})` : ""}`;
  const pick = list.length > 1 ? `<div class="pk-chips" style="margin:0 0 10px">${list.slice().reverse().map((x, i) => `<button class="pk-chip${i === TRSEL ? " on" : ""}" data-trsel="${i}">${md(x[0])}: ${esc(x[1] || "?")} → ${esc(x[2] || "?")}</button>`).join("")}</div>` : "";
  return sectionHead("Before &amp; after the trade", `Traded ${md(date)} from the ${esc(tn(from))} to the ${esc(tn(to))}. ${inSeason ? "This season's games before the trade vs. after it." : `An offseason trade, so "before" is his ${esc(prev)} season and "after" is this season.`}`, "pj-trade")
    + `<div class="pp-grid"><div class="pp-card c12" id="ppTrade"><h3>Before &amp; after <small>per game</small></h3>${pick}
      <div class="tablewrap"><table class="pp-tbl"><thead><tr><th class="l"></th><th>${beforeLbl}</th><th>With ${esc(tn(to))}${nextTrade ? ` (until ${md(nextTrade[0])})` : ""}</th><th>Change</th></tr></thead>
      <tbody>${ROWS.map(row).join("")}<tr><td class="l">Team in his games</td><td>${rec(B)}</td><td>${rec(A)}</td><td></td></tr></tbody></table></div>
      <div class="pp-note">${A.g ? "" : `He hasn't played for ${esc(tn(to))} yet; the "after" column fills in once he does. `}${A.g && A.g < 5 ? "Only a few games since the trade, so the after column will move a lot. " : ""}Green ▲ / red ▼ = better / worse after the trade (fewer turnovers counts as better). Pulse = (PTS + AST×2 + REB + STL×2 + BLK×2 − TOV×2) ÷ MIN.</div></div></div><div class="pp-gap"></div>`;
}

/* ---------- on the floor together: two-man pairings from the team's lineup stints (data/teams/<code>.json) ---------- */
const TEAMFILE = {};
let PAIRPICK = [], PAIRFOR = null;
function pairAgg(rows){
  const a = {secs: 0, pf: 0, pa: 0, pof: 0, poa: 0, games: new Set()};
  rows.forEach(s => { a.secs += s[2]; a.pf += s[3]; a.pa += s[4]; a.pof += s[5]; a.poa += s[6]; a.games.add(s[0]); });
  a.min = a.secs / 60; a.ortg = a.pof ? a.pf / a.pof * 100 : null; a.drtg = a.poa ? a.pa / a.poa * 100 : null;
  a.net = a.ortg != null && a.drtg != null ? a.ortg - a.drtg : null;
  return a;
}
function bindPairs(){
  const box = EL && EL.querySelector("#ppPairs");
  if(!box) return;
  const redraw = () => { const y = window.scrollY; box.outerHTML = pairsCard(); bindPairs(); window.scrollTo(0, y); };
  box.querySelectorAll("[data-pk]").forEach(b => b.onclick = () => { const id = b.dataset.pk;
    PAIRPICK = PAIRPICK.includes(id) ? PAIRPICK.filter(x => x !== id) : PAIRPICK.concat(id); redraw(); });
  const c = box.querySelector("#pkClear"); if(c) c.onclick = e => { e.preventDefault(); PAIRPICK = []; redraw(); };
}
async function loadTeamFile(code){
  if(!(code in TEAMFILE)) TEAMFILE[code] = await getJSON(`data/teams/${code}.json`);
  return TEAMFILE[code];
}
function pairsCard(){
  const box = `<div class="pp-card c12" id="ppPairs">`, head = `<h3>On the floor together <small>this season · how the team does with him and each teammate on the court</small></h3>`;
  const me = REC && REC.nbaId != null ? String(REC.nbaId) : null, code = REC && REC.team;
  if(!me || !code) return "";
  if(!(code in TEAMFILE)) return box + head + `<div class="pp-empty">Loading…</div></div>`;
  const T = TEAMFILE[code];
  const z = () => [0, 0, 0, 0, 0];   // seconds, points for, points against, possessions for, possessions against
  const add = (a, s) => { a[0] += s[2]; a[1] += s[3]; a[2] += s[4]; a[3] += s[5]; a[4] += s[6]; };
  const W = {}, MO = {}, TO = {}, ME = z();
  for(const s of (T && T.stints) || []){
    const ids = s[1].split(","), on = ids.includes(me);
    if(on) add(ME, s);
    for(const id of ids){
      if(id === me) continue;
      if(on) add(W[id] || (W[id] = z()), s); else add(TO[id] || (TO[id] = z()), s);
    }
  }
  if(!ME[0]) return box + head + `<div class="pp-empty">Shows up once ${esc(REC.name.split(" ")[0])} has played for ${esc(code)} this season.</div></div>`;
  const net = a => a[3] && a[4] ? a[1] / a[3] * 100 - a[2] / a[4] * 100 : null;   // offensive rating minus defensive rating, as on the team page
  const minus = (a, b) => a.map((v, i) => v - (b ? b[i] : 0));
  const rows = Object.entries(W).filter(([, a]) => a[0] >= 20 * 60).map(([id, a]) => {
    const without = minus(ME, a), tw = TO[id] || z();
    return {id, name: (T.names || {})[id] || id, tog: a, wo: without, tw, n: net(a), nwo: net(without), ntw: net(tw)};
  }).sort((a, b) => b.tog[0] - a.tog[0]);
  if(!rows.length) return box + head + `<div class="pp-empty">Shows up once he's logged 20+ minutes next to a teammate.</div></div>`;
  const fmt = v => v == null ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
  const cls = v => v == null ? "" : v >= 5 ? "w" : v <= -5 ? "lo" : "";
  const mn = a => Math.round(a[0] / 60);
  const big = rows.filter(r => r.tog[0] >= 60 * 60 && r.n != null);
  const best = big.slice().sort((a, b) => b.n - a.n)[0], worst = big.slice().sort((a, b) => a.n - b.n)[0];
  const link = r => window.playerLink ? playerLink(r.name, code) : esc(r.name);
  const chips = best && worst && best !== worst ? `<div class="pp-note" style="margin:0 0 8px;font-size:12.5px">Best pairing: <b>${link(best)}</b> (${fmt(best.n)} per 100 in ${mn(best.tog)} min) · Weakest pairing: <b>${link(worst)}</b> (${fmt(worst.n)} per 100 in ${mn(worst.tog)} min)</div>` : "";
  if(PAIRFOR !== REC.id){ PAIRFOR = REC.id; PAIRPICK = []; }
  const mates = Object.entries(W).sort((a, b) => b[1][0] - a[1][0]);
  PAIRPICK = PAIRPICK.filter(id => W[id]);
  const short = id => { const n = ((T.names || {})[id] || id).split(" "); return n.length > 1 ? n.slice(1).join(" ") : n[0]; };
  const meShort = REC.name.split(" ").slice(-1)[0];
  let cmp = "";
  if(PAIRPICK.length){
    const st = (T.stints || []).map(s => [s[0], s[1].split(","), s[2], s[3], s[4], s[5], s[6]]);
    const allOn = ids => PAIRPICK.every(p => ids.includes(p));
    const A = pairAgg(st.filter(s => s[1].includes(me) && allOn(s[1])));
    const B = pairAgg(st.filter(s => s[1].includes(me) && !allOn(s[1])));
    const C = pairAgg(st.filter(s => !s[1].includes(me) && allOn(s[1])));
    const sg = v => v == null ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
    const f1 = v => v == null ? "—" : v.toFixed(1);
    const group = PAIRPICK.map(short).join(" + ");
    const tile = (title, a) => `<div class="pk-box"><h4>${esc(title)}</h4>${a.secs ? `<div class="pk-nums">
        <div><span>Min</span><b>${Math.round(a.min)}</b></div><div><span>Off rtg</span><b>${f1(a.ortg)}</b></div>
        <div><span>Def rtg</span><b>${f1(a.drtg)}</b></div><div><span>Net</span><b class="${a.net >= 0 ? "pos" : "neg"}">${sg(a.net)}</b></div></div>
        <div class="pp-note" style="margin-top:6px">${a.games.size} game${a.games.size === 1 ? "" : "s"} · ${a.pf}-${a.pa} points</div>` : `<div class="pp-empty" style="padding:10px 0">No minutes.</div>`}</div>`;
    cmp = `<div class="pk-cmp">${tile(`${meShort} + ${group} together`, A)}${tile(`${meShort} without ${PAIRPICK.length > 1 ? "all of them" : short(PAIRPICK[0])}`, B)}${tile(`${group} without ${meShort}`, C)}</div>
      ${A.secs && A.min < 30 ? `<div class="pp-note" style="margin:0 0 10px">Small sample: under 30 minutes together, so these can swing a lot.</div>` : ""}`;
  }
  const picker = `<div class="pk"><div class="pp-note" style="margin:0 0 6px">Pick one or more teammates to see how they play with ${esc(meShort)}${PAIRPICK.length ? ` · ${PAIRPICK.length} picked · <a href="#" id="pkClear">clear</a>` : ""}</div>
    <div class="pk-chips">${mates.map(([id, a]) => `<button class="pk-chip${PAIRPICK.includes(id) ? " on" : ""}" data-pk="${esc(id)}">${esc((T.names || {})[id] || id)}<small>${Math.round(a[0] / 60)} min</small></button>`).join("")}</div></div>`;
  return box + head + picker + cmp + chips + `<div class="tablewrap"><table class="pp-tbl"><thead><tr><th class="l" rowspan="2" style="vertical-align:bottom">Teammate</th><th colspan="3" style="text-align:center;border-bottom:1px solid var(--line)">Together</th>
      <th colspan="2" style="text-align:center;border-bottom:1px solid var(--line)">Him, teammate sits</th><th colspan="2" style="text-align:center;border-bottom:1px solid var(--line)">Teammate, he sits</th></tr>
      <tr><th>Min</th><th>+/-</th><th>Net</th><th>Min</th><th>Net</th><th>Min</th><th>Net</th></tr></thead><tbody>${rows.slice(0, 12).map(r => `<tr>
      <td class="l">${link(r)}</td><td>${mn(r.tog)}</td><td>${fmt(r.tog[1] - r.tog[2]).replace(".0", "")}</td><td class="${cls(r.n)}">${fmt(r.n)}</td>
      <td>${mn(r.wo)}</td><td class="${cls(r.nwo)}">${fmt(r.nwo)}</td><td>${mn(r.tw)}</td><td class="${cls(r.ntw)}">${fmt(r.ntw)}</td></tr>`).join("")}</tbody></table></div>
    <div class="pp-note">Net = points scored minus points allowed per 100 possessions while those players are on the court (green +5 or better, red −5 or worse). "Him, teammate sits" is ${esc(REC.name.split(" ").slice(-1)[0])} on the floor with that teammate on the bench; "Teammate, he sits" is the reverse. Teammates with 20+ minutes together, most minutes first. ${esc(code)} games only; early in the season a few good or bad stretches swing these a lot. For three-, four- and five-man groups, use Lineups on the <a href="team.html#${esc(code)}">team page</a>.</div></div>`;
}

/* ---------- crunch time: last 5 minutes of the 4th quarter or overtime, score within 5 ---------- */
let SEASONP = null;
async function loadSeasonPlayers(){
  if(SEASONP) return SEASONP;
  const d = await getJSON("data/teams/players.json");
  SEASONP = {cols: (d && d.cols) || [], rows: (d && d.players) || [], moments: (d && d.moments) || {}};
  return SEASONP;
}
const foldName = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, "").replace(/[^a-z]/g, "");
function clutchCard(){
  const box = `<div class="pp-card c12" id="ppClutch">`;
  if(!SEASONP) return box + `<h3>Crunch time</h3><div class="pp-empty">Loading…</div></div>`;
  const C = Object.fromEntries(SEASONP.cols.map((c, i) => [c, i]));
  const r = SEASONP.rows.find(x => foldName(x[C.name]) === foldName(REC.name));
  if(!r) return box + `<h3>Crunch time <small>last 5 minutes of the 4th or OT, score within 5</small></h3><div class="pp-empty">No games yet this season.</div></div>`;
  const v = k => r[C[k]] || 0;
  const mins = v("min"), cmin = v("c_sec") / 60;
  const base = mins ? (v("pts") + 2*v("ast") + (v("dreb") + v("oreb")) + 2*v("stl") + 2*v("blk") - 2*v("tov")) / mins : null;
  /* Clutch Pulse: the Pulse formula on crunch-time stats only, per crunch-time minute (0 with no crunch-time minutes) */
  const cpe = cmin ? (v("c_pts") + 2*v("c_ast") + v("c_reb") + 2*v("c_stl") + 2*v("c_blk") - 2*v("c_tov")) / cmin : 0;
  const moments = (SEASONP.moments[r[C.id]] || []).slice().reverse();
  const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const per = (n, d) => d ? `${n}-${d}` : "—";
  const stat = (k, l) => `<div class="pp-cstat"><span>${l}</span><b>${k}</b></div>`;
  return box + `<h3>Crunch time <small>last 5 minutes of the 4th or overtime with the score within 5 · this season</small></h3>
    ${cmin ? `<div class="pp-cgrid">
      <div class="pp-cpe"><div><span>Pulse</span><b>${f3(base)}</b></div><div class="hot"><span>Clutch Pulse</span><b>${f3(cpe)}</b></div>
        <div class="pp-note" style="margin:6px 0 0">Pulse covers all his minutes; Clutch Pulse uses only his crunch-time stats and minutes. ${cpe > base ? "He's been better in crunch time." : cpe < base ? "He's been less productive in crunch time." : ""}</div></div>
      <div class="pp-cstats">${stat(cmin.toFixed(1), "Minutes")}${stat(v("c_pts"), "Points")}${stat(per(v("c_fgm"), v("c_fga")), "FG")}${stat(per(v("c_fg3m"), v("c_fg3a")), "3P")}${stat(per(v("c_ftm"), v("c_fta")), "FT")}
        ${stat(v("c_ast"), "Assists")}${stat(v("c_reb"), "Rebounds")}${stat(v("c_stl"), "Steals")}${stat(v("c_blk"), "Blocks")}${stat(v("c_tov"), "Turnovers")}${stat((v("c_pm") > 0 ? "+" : "") + v("c_pm"), "+/-")}</div>
    </div>
    ${moments.length ? `<h4 class="pp-subh">Go-ahead and tying baskets</h4><ul class="pp-moments">${moments.slice(0, 8).map(m => `<li><b class="${m[5] === "go-ahead" ? "w" : ""}">${m[5] === "go-ahead" ? "Go-ahead" : "Tying"}</b>
      <span>${esc(new Date(m[1] + "T12:00:00Z").toLocaleDateString("en-US", {month:"short", day:"numeric"}))} vs ${esc(m[2])} · ${m[3] > 4 ? "OT" + (m[3] > 5 ? m[3] - 4 : "") : "Q4"} ${clock(m[4])} left</span>
      <span class="t">${esc(m[6])}</span><span class="sc">${m[7]}-${m[8]}</span></li>`).join("")}</ul>` : ""}`
    : `<div class="pp-empty">No crunch-time minutes yet this season.</div>`}</div>`;
}

/* ---------- awards and championships next to the name ---------- */
let AWARDS = null;
async function loadAwards(){
  if(AWARDS) return AWARDS;
  const d = await getJSON("data/player_awards.json");
  return AWARDS = (d && d.players) || {};
}
const AWARD_ROWS = [["title","Champion"],["mvp","MVP"],["fmvp","Finals MVP"],["dpoy","Defensive Player of the Year"],["roy","Rookie of the Year"],
  ["smoy","Sixth Man of the Year"],["mip","Most Improved"],["clutch_poy","Clutch Player"],["all_nba|1st","All-NBA 1st"],["all_nba|2nd","All-NBA 2nd"],
  ["all_nba|3rd","All-NBA 3rd"],["all_defense|1st","All-Defensive 1st"],["all_defense|2nd","All-Defensive 2nd"],["all_rookie|1st","All-Rookie 1st"],["all_rookie|2nd","All-Rookie 2nd"],["all_star","All-Star"],["all_star_mvp","All-Star MVP"],
  ["ecf_mvp","East Finals MVP"],["wcf_mvp","West Finals MVP"],["ist_mvp","NBA Cup MVP"],["cpoy","Comeback Player"],["player_of_the_seeding_games","Player of the Seeding Games"],
  ["hustle","Hustle Award"],["sportsmanship","Sportsmanship Award"],["tmoy","Teammate of the Year"],["citizenship","Citizenship Award"],["social_justice","Social Justice Champion"]];
const ICON_TROPHY = `<svg viewBox="0 0 16 18" aria-hidden="true"><path fill="#f5c542" d="M4 1h8v5.2c0 2.3-1.6 4.2-3.3 4.6V13h2.3l.8 2H4.2l.8-2h2.3v-2.2C5.6 10.4 4 8.5 4 6.2z"/><path fill="none" stroke="#f5c542" stroke-width="1.2" d="M4 2.5H1.8v1.6c0 1.6 1 2.8 2.4 3M12 2.5h2.2v1.6c0 1.6-1 2.8-2.4 3"/><rect x="3.2" y="15.6" width="9.6" height="1.6" rx=".4" fill="#d9a72e"/></svg>`;
const ICON_STAR = `<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="#f5c542" d="M8 1l2.1 4.4 4.9.7-3.5 3.4.8 4.8L8 12l-4.3 2.3.8-4.8L1 6.1l4.9-.7z"/></svg>`;
const ICON_TEAM = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="#f5c542" stroke-width="1.6"/><path fill="#f5c542" d="M8 4.2l1.1 2.3 2.5.4-1.8 1.8.4 2.5L8 10l-2.2 1.2.4-2.5-1.8-1.8 2.5-.4z"/></svg>`;
function awardsHtml(id){
  const a = AWARDS && AWARDS[id];
  if(!a) return "";
  const years = {};
  (a.titles || []).forEach(([y]) => (years.title = years.title || []).push(y));
  (a.awards || []).forEach(([y, key, tier]) => { const k = tier ? `${key}|${tier}` : key; (years[k] = years[k] || []).push(y); });
  const season = y => `${y - 1}-${String(y).slice(2)}`;
  const chips = AWARD_ROWS.filter(([k]) => years[k]).map(([k, label]) => {
    const ys = years[k].sort((x, y) => x - y), n = ys.length;
    const icon = k === "title" ? ICON_TROPHY : k.includes("|") || k === "all_star" ? ICON_TEAM : ICON_STAR;
    const shown = n <= 5 ? ys.join(", ") : `${ys[0]}–${ys[n - 1]}`;   // long runs: first and last year (all of them on hover)
    return `<span class="pp-award${k === "title" || k === "mvp" || k === "fmvp" ? " big" : ""}" title="${esc(label)}: ${ys.map(season).join(", ")}">${icon}<b>${n > 1 ? n + "× " : ""}${esc(label)}</b><small>${shown}</small></span>`;
  });
  return chips.length ? `<div class="pp-awards">${chips.join("")}</div>` : "";
}

async function show(id, el){
  EL = el;
  loadAwards().then(() => { const box = EL.querySelector("#ppAwards"); if(box && REC && REC.id === id) box.innerHTML = awardsHtml(id); });
  loadSeasonPlayers().then(() => { const box = EL.querySelector("#ppClutch"); if(box && REC && REC.id === id) box.outerHTML = clutchCard(); });
  if(!REC || REC.id !== id){
    el.innerHTML = `<div class="pp-loading">Loading player…</div>`;
    const rec = await getJSON("data/players/" + encodeURIComponent(id) + ".json");
    if(!rec){
      el.innerHTML = `<div class="pp-body"><button id="ppBack2">← ${window.PE_BACK === "#/players" ? "Back to players" : "Back to leaderboard"}</button><div class="pp-loading">There's no page for this player yet. Player pages are built during the morning update.</div></div>`;
      el.querySelector("#ppBack2").onclick = () => { location.hash = window.PE_BACK || ""; };
      return;
    }
    REC = rec; SEL = null; LOGS_ALL = {}; TRSEL = 0;
  }
  if(REC && REC.team) loadTeamFile(REC.team).then(() => { const box = EL.querySelector("#ppPairs"); if(box && REC && REC.id === id) box.outerHTML = pairsCard(); bindPairs(); });
  if(window.HotStart) await HotStart.ready;
  if(window.Injuries) await Promise.all([Injuries.ready, Injuries.logReady()]);
  if(window.Traded) await Traded.ready;
  await leagueData();
  render();
}

/* ---------- side-by-side comparison: #/compare/<id>/<id> ---------- */
let INDEX = null;
const recCache = {};
async function loadRec(id){
  if(!id) return null;
  if(recCache[id]) return recCache[id];
  const r = await getJSON("data/players/" + encodeURIComponent(id) + ".json");
  if(r) recCache[id] = r;
  return r;
}
function withRec(rec, fn){ const keep = REC; REC = rec; try{ return fn(); } finally { REC = keep; } }
function summary(rec){
  return withRec(rec, () => {
    const retired = isRetired(), seasons = rec.seasons || [];
    const latest = seasons.find(x => x.current) || seasons[seasons.length-1] || {};
    const ct = careerTotals(), po = careerTotals(rec.playoffs || []);
    const ranked = seasons.filter(x => x.rank).sort((a,b)=>a.rank[0]-b.rank[0]);
    const bestSeason = seasons.filter(x => x.rank || (x.mp||0) >= 500).sort((a,b)=>b.value-a.value)[0];
    const G = Object.keys(rec.games || {}).length ? gamesFor("career") : null;
    const logs = logObjs((G && G.logs) || []);
    const hi = f => logs.length ? Math.max(...logs.map(f)) : null;
    const on = logs.filter(g => g.tm != null && g.gm);
    const onMin = on.reduce((t,g)=>t+g.min,0), offMin = on.reduce((t,g)=>t+Math.max(0,g.gm-g.min),0);
    const swing = onMin && offMin >= 10 ? 48*on.reduce((t,g)=>t+g.pm,0)/onMin - 48*on.reduce((t,g)=>t+(g.tm-g.pm),0)/offMin : null;
    const lg = careerLeague(seasons);
    const drv = {}; PARTS.forEach(([k,,w]) => { const amt = k === "tov" ? (ct.tovSum ?? 0) : (ct[k]||0); drv[k] = ct.mp ? w*amt/ct.mp : null; });
    const team = retired ? NBA_SCHEME : teamOf(rec.team);
    return {rec, retired, team, latest, ct, po, ranked, bestSeason, logs, hi, swing, drv, lg,
      span: seasons.length ? `${seasons[0].season} to ${seasons[seasons.length-1].season}` : ""};
  });
}
function cmpRows(A, B){
  const g = (t, k) => t.g ? (t[k] ?? null) / t.g : null;
  const reb = t => t.g ? ((t.trb ?? ((t.drb||0)+(t.orb||0))) / t.g) : null;
  const P = (m, a) => (a ? m/a : null);
  return [
    ["Pulse", null],
    [`Latest season`, s => s.latest.value, f3, 1, s => s.latest.season ? ` <small>${esc(s.latest.season)}</small>` : ""],
    ["Latest season rank", s => s.latest.rank ? s.latest.rank[0] : null, v => ordinal(v), -1],
    ["Career Pulse", s => s.ct.value, f3, 1],
    ["Best season", s => s.bestSeason ? s.bestSeason.value : null, f3, 1, s => s.bestSeason ? ` <small>${esc(s.bestSeason.season)}</small>` : ""],
    ["Best finish", s => s.ranked.length ? s.ranked[0].rank[0] : null, v => ordinal(v), -1],
    ["Top-10 seasons", s => s.ranked.filter(x => x.rank[0] <= 10).length, v => v, 1],
    ["Career, per game", null],
    ["Seasons", s => s.ct.seasons, v => v, 1],
    ["Games", s => s.ct.g, v => v.toLocaleString(), 1],
    ["Minutes", s => g(s.ct, "mp"), f1, 1],
    ["Points", s => g(s.ct, "pts"), f1, 1],
    ["Rebounds", s => reb(s.ct), f1, 1],
    ["Assists", s => g(s.ct, "ast"), f1, 1],
    ["Steals", s => g(s.ct, "stl"), f1, 1],
    ["Blocks", s => g(s.ct, "blk"), f1, 1],
    ["Turnovers", s => s.ct.tov != null ? g(s.ct, "tov") : null, f1, -1],
    ["FG%", s => s.ct.fga ? P(s.ct.fg, s.ct.fga) : null, v => (100*v).toFixed(1) + "%", 1],
    ["3P%", s => s.ct.fg3a ? P(s.ct.fg3, s.ct.fg3a) : null, v => (100*v).toFixed(1) + "%", 1],
    ["FT%", s => s.ct.fta ? P(s.ct.ft, s.ct.fta) : null, v => (100*v).toFixed(1) + "%", 1],
    ["What drives Pulse (per minute)", null],
    ...PARTS.map(([k,label,w]) => [label, s => s.drv[k], f3, 1]),
    ["Playoffs", null],
    ["Playoff games", s => s.po.g || 0, v => v, 1],
    ["Playoff Pulse", s => s.po.g ? s.po.value : null, f3, 1],
    ["Playoff points per game", s => g(s.po, "pts"), f1, 1],
    ["Game by game", null],
    ["Career-high points", s => s.hi(x => x.pts), v => v, 1],
    ["Career-high rebounds", s => s.hi(x => x.drb + x.orb), v => v, 1],
    ["Career-high assists", s => s.hi(x => x.ast), v => v, 1],
    ["On/off swing (per 48)", s => s.swing, v => (v > 0 ? "+" : "") + v.toFixed(1), 1],
    ["Money", null],
    ["Career earnings on record", s => s.rec.earnings ? s.rec.earnings.total : null, money, 1],
  ];
}
function cmpHead(S){
  if(!S) return `<div class="cmp-p" style="background:var(--row);color:var(--dim)">Pick a player above</div>`;
  const t = S.team;
  const logo = t.league ? NBA_LOGO : (t.id ? `${teamBadge(t.id)}` : null);
  return `<a class="cmp-p" href="#/player/${encodeURIComponent(S.rec.id)}" style="background:${t.c1};text-decoration:none">
    <div class="lg">${logo ? `<img src="${logo}" alt="" onerror="this.style.display='none'">` : ""}</div>
    <div style="min-width:0"><div class="nm">${esc(S.rec.name)}</div><div class="tm">${S.retired ? "Retired" : esc(t.n)} · ${esc(S.span)}</div></div></a>`;
}
async function compare(idA, idB, el){
  EL = el;
  el.innerHTML = `<div class="pp-loading">Loading…</div>`;
  if(!INDEX) INDEX = await getJSON("data/players/index.json") || [];
  const [ra, rb] = await Promise.all([loadRec(idA), loadRec(idB)]);
  const A = ra ? summary(ra) : null, B = rb ? summary(rb) : null;
  const label = r => `${r[1]} (${r[2]} to ${r[3]})`;
  const nameOf = id => { const r = INDEX.find(x => x[0] === id); return r ? label(r) : ""; };
  el.style.setProperty("--tc1", "#1D428A"); el.style.setProperty("--tc2", "#C8102E"); el.style.setProperty("--tcbar", "#1D428A");
  let rows = "";
  if(A && B){
    rows = cmpRows(A, B).map(([lab, get, fmt, better, extra]) => {
      if(!get) return `<tr class="grp"><td colspan="3">${esc(lab)}</td></tr>`;
      const a = get(A), b = get(B);
      const has = v => v != null && isFinite(v);
      let wa = false, wb = false;
      if(has(a) && has(b) && fmt(a) !== fmt(b)){ if((a > b) === (better > 0)) wa = true; else wb = true; }
      return `<tr><td class="a ${wa?"win":""}">${has(a) ? fmt(a) : "—"}${extra ? extra(A) : ""}</td><td class="lab">${esc(lab)}</td><td class="b ${wb?"win":""}">${has(b) ? fmt(b) : "—"}${extra ? extra(B) : ""}</td></tr>`;
    }).join("");
  }
  el.innerHTML = `<div class="pp-hero"><div class="pp-hero-in"><button class="pp-back" id="ppBack">← ${window.PE_BACK === "#/players" ? "Back to players" : "Back to leaderboard"}</button>
      <h1 class="pp-name" style="margin-top:14px">Compare players</h1><div class="pp-teamline">Side by side. Green marks the better number in each row.</div></div></div>
    <div class="pp-body">
      <datalist id="cmpList">${INDEX.map(r => `<option value="${esc(label(r))}">`).join("")}</datalist>
      <div class="cmp-pick">
        <input id="cmpA" list="cmpList" placeholder="Type a player's name…" value="${esc(nameOf(idA))}">
        <input id="cmpB" list="cmpList" placeholder="Type a second player's name…" value="${esc(nameOf(idB))}">
      </div>
      <div class="cmp-head">${cmpHead(A)}${cmpHead(B)}</div>
      ${A && B ? `<div class="pp-card"><div class="tablewrap"><table class="cmp-tbl"><tbody>${rows}</tbody></table></div>
        <div class="pp-note">Career numbers are regular season. "Game by game" rows only cover the seasons the NBA's game feed has for each player.</div></div>`
        : `<div class="final-note">Pick ${A ? "a second" : "two"} player${A ? "" : "s"} to compare.</div>`}
    </div>`;
  document.title = "Compare players";
  el.querySelector("#ppBack").onclick = () => { location.hash = window.PE_BACK || ""; };
  const go = () => {
    const find = v => { const r = INDEX.find(x => label(x) === v) || INDEX.find(x => x[1].toLowerCase() === v.trim().toLowerCase()); return r ? r[0] : null; };
    const a = find(el.querySelector("#cmpA").value) || idA, b = find(el.querySelector("#cmpB").value) || idB;
    const h = "#/compare/" + [a, b].filter(Boolean).map(encodeURIComponent).join("/");
    if(location.hash !== h) location.hash = h;
  };
  el.querySelector("#cmpA").onchange = go;
  el.querySelector("#cmpB").onchange = go;
}

window.PlayerPage = {show, compare, TEAMS};
})();

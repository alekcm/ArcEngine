import { loadScripts } from '/home/user/ArcEngine/tests/browser-scripts.mjs';
const FILES=['js/eu/EUData.js','js/eu/EUGeography.js','js/eu/EUIcons.js','js/eu/EURulesData.js','js/eu/EUPlayers.js','js/eu/EUBudget.js','js/eu/EUTrade.js','js/eu/EUEffects.js','js/eu/EURebels.js','js/eu/EUNpr.js','js/eu/EUSiege.js','js/eu/EUColonies.js','js/eu/EUState.js','js/eu/EUBotTarget.js','js/eu/EUBotDiplo.js','js/eu/EUBotCuria.js','js/eu/EUBotNaval.js','js/eu/EUBotAdmin.js','js/eu/EUBot.js','js/eu/EURules.js','js/eu/EUView.js'];
const env=loadScripts(FILES); const R=env.get('EURules'), State=env.get('EUState'), D=env.get('EU_DATA');
const st=State.create({seed:5});
for (let i=0;i<6;i++) st.seats.push({seat:i,name:'P'+i,realm:null,ready:false,host:i===0,connected:true});
for (const [i,rid] of [[0,'ottomans'],[1,'france'],[2,'castile'],[3,'england'],[4,'austria'],[5,'poland']]) { R.apply(st,{t:'pickRealm',realm:rid},{seat:i}); R.apply(st,{t:'setReady',ready:true},{seat:i}); }
R.apply(st,{t:'start'},{seat:0});
const sc=D.scenarios.scenarios.find(s=>s.id==='S2-01');
const ids=new Set(); for (const d of sc.eventDecks) if (d.age===1) for (const k of ['first','second']) for (const id of d[k]) ids.add(id);
const census=new Map();
let cards=0, clean=0;
const detail = process.argv[2]||'';
for (const c of D.events.cards) {
  if (!ids.has(c.id)) continue;
  cards++;
  for (const opt of (c.options||[]).map(o=>o.key||o.choice)) {
    const copy=structuredClone(st);
    const out=R.eventPlay(copy, c, opt, 0);
    const sec=R.secondary(copy, c, opt==='A'?0:0, {});
    if (!out.refused.length && !sec.refused.length) { clean++; continue; }
    for (const r of out.refused) {
      const key=(r.why||'').replace(/«[^»]*»/g,'«…»').slice(0,44);
      if (!census.has(key)) census.set(key, []);
      census.get(key).push(c.id+opt+' | '+String(r.sentence||'').slice(0,130));
    }
    for (const r of sec.refused) {
      const key='§16.5 '+r.symbol;
      if (!census.has(key)) census.set(key, []);
      census.get(key).push(c.id+' | '+r.why);
    }
  }
}
console.log('cards', cards, 'clean', clean);
const rows=[...census.entries()].sort((a,b)=>b[1].length-a[1].length);
for (const [k,v] of rows) {
  console.log(String(v.length).padStart(4), k);
  if (detail && k.includes(detail)) for (const line of [...new Set(v)].slice(0,6)) console.log('      ', line);
}

'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const G=require('../src/model'), City=require('../src/city');
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const f={mode:0,ids:[0]},g=G.make(),city=City.generate(g);
function trial(seed){
  const grid=G.make({seed});
  return [grid,City.generate(grid),G.run(grid,f)].map(hash);
}
const a=trial(4286),b=trial(4286),d=trial(4287);
assert.deepEqual(a,b);a.forEach((v,i)=>assert.notEqual(v,d[i]));
console.log('PASS deterministic grid / city / cascade',a,'alternate',d);
const init=G.solve(g),seq=G.run(g,f),end=seq.at(-1);
assert.equal(init.dark.length,0);assert.ok(Math.max(...init.ratio)<1);
console.log('PASS baseline peak %',Math.max(...init.ratio)*100);
assert.equal(seq.length,9);assert.equal(end.dark.length,8);
assert.ok(end.frac>.25&&end.frac<.60);
assert.ok(end.ratio.every(x=>x<=1+1e-9)&&!end.capped);
seq.forEach((s,k)=>{
  assert.ok(s.log.includes('停电')&&s.log.includes('L-'));
  if(k){
    assert.ok(seq[k-1].ratio[s.trip]>1&&s.time>=seq[k-1].time);
    assert.match(s.log,/过载 [0-9.]+% · 保护跳闸/);
    assert.equal(s.open.length,k+1);
  }
});
console.log('PASS L-01',seq.length-1,'trips, fraction',end.frac,'islands',end.islands,'score',G.score(seq),G.advice(g,f,seq));
const isolated=G.solve(g,g.edges.flatMap(({a,b},i)=>[0,9,15].some(n=>a===n||b===n)?[i]:[]));
assert.equal(isolated.dark.length,17);
assert.ok(isolated.dark.every(i=>!g.nodes[i].gen));
assert.equal(isolated.pop,g.nodes.reduce((n,v)=>n+(v.gen?0:v.pop),0));
assert.ok(isolated.flow.every(v=>Math.abs(v)<1e-6));
assert.throws(()=>G.linear([[1,2,3],[2,4,6]]),/未收敛/);
assert.throws(()=>G.solve({...g,edges:[{a:0,b:1,x:NaN,cap:1}]}),/未收敛/);
assert.equal(G.run(g,f,1).at(-1).capped,true);
console.log('PASS source-free islands, singular matrix, invalid data, step limit');
const restored=G.repair(g,end);
assert.deepEqual(restored.at(-1).flow,init.flow);
assert.equal(restored.length,end.open.length);
assert.equal(city.buildings.length,2880);
for(const s of [init,...seq,...restored]){
  const lamps=City.windows(city,s);
  assert.equal(lamps.filter(Boolean).length,(20-s.dark.length)*144);
  city.buildings.forEach((b,i)=>assert.equal(lamps[i],!s.dark.includes(b.id)));
}
console.log('PASS 2880 buildings / state, restoration exact');
for(const [name,,seed,mode] of G.presets){
  const grid=G.make({seed}),test=G.run(grid,{mode,gen:0,ids:[0]});
  console.log(name,grid.edges.length,'lines, trips',test.length-1,'outage %',test.at(-1).frac*100);
}
for(let seed=1;seed<=20;seed++)for(const mesh of [0,10,50,100]){
  const grid=G.make({seed,mesh}),start=G.solve(grid);
  assert.equal(start.islands,1);assert.ok(start.ratio.every(x=>x<1));
  // Nodal power conservation at all buses, including the slack.
  const total=key=>grid.nodes.reduce((a,n)=>a+n[key],0);
  grid.nodes.forEach((n,i)=>{
    const exportMW=grid.edges.reduce((x,e,k)=>x+start.flow[k]*((e.a===i)-(e.b===i)),0);
    assert.ok(Math.abs(exportMW+n.load-total('load')*n.gen/total('gen'))<1e-6);
  });
  for(let mode=0;mode<5;mode++){
    const states=G.run(grid,{mode,ids:[0,1],gen:0}), first=states[0];
    if(mode<2)assert.equal(first.open.length,mode+1);
    if(mode===2)assert.equal(first.down,0);
    if(mode===3)assert.equal(first.factor,1.3);
    if(mode===4)assert.ok(first.open.length>=3&&first.open.length<=5);
    assert.ok(states.at(-1).ratio.every(x=>x<=1+1e-9));
    assert.deepEqual(G.repair(grid,states.at(-1)).at(-1).flow,start.flow);
  }
}
console.log('PASS 80 baseline networks and 400 fault/recovery runs');

'use strict';
const Grid = (() => {
  const places = '北港 云丘 松林 观星 东湾 西岭 江畔 中央 新城 海角 青山 长桥 星湖 科苑 临海 南站 河口 白塔 明珠 南港'.split(' ');
  const presets = [
    ['滨江新城','晚高峰',4286,3], ['山城','台风夜',7631,4],
    ['平原网格','机组跳闸',2359,2], ['老城肌理','老化断线',9167,0]
  ];
  const modes = ['单线断线','双线断线','机组跳闸','负荷峰值','台风过境'];
  const sum = xs => xs.reduce((a,b)=>a+b,0);
  const line = i => 'L-'+String(i+1).padStart(2,'0');
  function rng(seed) {
    let s=seed>>>0;
    return () => {
      s=(Math.imul(1664525,s)+1013904223)>>>0;
      return s/4294967296;
    };
  }
  function components(n,edges,open) {
    const adj=Array.from({length:n},()=>[]);
    edges.forEach(({a,b},i)=>{if(!open.includes(i)){adj[a].push(b);adj[b].push(a)}});
    const seen=new Set(), groups=[];
    for(let i=0;i<n;i++) if(!seen.has(i)){
      const g=[i];seen.add(i);
      for(const u of g) for(const v of adj[u]) if(!seen.has(v)){seen.add(v);g.push(v)}
      groups.push(g);
    }
    return groups;
  }

  // Reduced Laplacian, partial pivoting and residual check. Last column is RHS.
  function linear(input) {
    const a=input.map(r=>r.slice()), n=a.length;
    for(let k=0;k<n;k++){
      let p=k;
      for(let j=k+1;j<n;j++) if(Math.abs(a[j][k])>Math.abs(a[p][k])) p=j;
      [a[k],a[p]]=[a[p],a[k]];
      if(!(Math.abs(a[k][k])>1e-10)) throw Error('直流潮流未收敛，矩阵奇异');
      for(let i=k+1;i<n;i++){
        const m=a[i][k]/a[k][k];
        for(let j=k;j<=n;j++) a[i][j]-=m*a[k][j];
      }
    }
    const x=[];
    for(let i=n-1;i>=0;i--){
      let y=a[i][n];
      for(let j=i+1;j<n;j++) y-=a[i][j]*x[j];
      x[i]=y/a[i][i];
    }
    if(input.some(r=>!(Math.abs(sum(x.map((v,j)=>v*r[j]))-r[n])<1e-6)))
      throw Error('直流潮流未收敛，残差超限');
    return x;
  }
  function solve(grid, open=[], down=-1, factor=1) {
    const {nodes,edges}=grid,n=nodes.length;
    const groups=components(n,edges,open), angle=Array(n).fill(0), dark=[];
    if(edges.some(e=>!(e.x>0 && Number.isFinite(e.x)))) throw Error('直流潮流未收敛，电抗无效');
    for(const g of groups){
      const weight=i=>i===down?0:nodes[i].gen;
      const total=sum(g.map(weight));
      if(!total){dark.push(...g);continue}
      const demand=sum(g.map(i=>nodes[i].load))*factor;
      const free=g.slice(1), m=free.length;
      const A=free.map(i=>[...Array(m).fill(0),demand*weight(i)/total-nodes[i].load*factor]);
      edges.forEach(({a,b,x},k)=>{
        if(open.includes(k))return;
        const u=free.indexOf(a),v=free.indexOf(b);
        if(u>=0) A[u][u]+=1/x;
        if(v>=0) A[v][v]+=1/x;
        if(u>=0&&v>=0){A[u][v]-=1/x;A[v][u]-=1/x}
      });
      linear(A).forEach((v,i)=>angle[free[i]]=v);
    }
    const flow=edges.map(({a,b,x},i)=>open.includes(i)?0:(angle[a]-angle[b])/x);
    const ratio=flow.map((v,i)=>Math.abs(v)/edges[i].cap);
    const pop=sum(dark.map(i=>nodes[i].pop)), frac=pop/sum(nodes.map(o=>o.pop));
    return {open:open.slice(),down,factor,flow,ratio,dark,pop,frac,islands:groups.length};
  }
  function make({seed=4286,scene=0,size=12,mesh=10,load=100}={}) {
    const rand=rng(seed), nodes=[],edges=[];
    for(let i=0;i<20;i++) {
      const mw= Math.round((38+rand()*56)*(size/12)**2);
      nodes.push({name:places[i],base:mw,load:mw,pop:Math.round(mw*(750+rand()*380)),
        gen:[0,9,15].includes(i)?90+Math.floor(rand()*30):0,
        dx:rand()-.5,dy:rand()-.5});
    }
    const add=(a,b,extra=false)=>edges.push({a,b,extra,x:(.08+.06*rand())*(Math.abs(b-a)%5>1?1.25:1),cap:1});
    const ring=[0,1,2,3,4,9,14,19,18,17,16,15,10,5];
    ring.forEach((v,i)=>add(v,ring[(i+1)%ring.length]));
    [6,7,8,13,12,11].forEach((v,i,a)=>add(v,a[(i+1)%6]));
    const shuffle=a=>{for(let i=a.length-1;i;i--){let j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
    const ties=shuffle([[1,6],[2,7],[3,8],[5,6],[8,9],[10,11],[13,14],[11,16],[12,17],[13,18]]);
    const links=shuffle([[0,6],[1,7],[2,8],[4,8],[5,11],[6,12],[7,13],[9,13],[10,16],[11,17],[12,18],[13,19]]);
    const extra=Math.round(mesh*.20);
    for(const [a,b] of [...ties,...links].slice(0,2+extra))add(a,b,edges.length>=22);
    const grid={nodes,edges,seed,scene,size,mesh,load};
    const normal=solve(grid);
    edges.forEach((e,i)=>{
      const margin=(.68+.49*rand())*mesh/100;
      e.cap=Math.ceil(Math.max((26+rand()*24+mesh*mesh*.005)*(size/12)**2,Math.abs(normal.flow[i])*(1.035+rand()*.25+margin)));
    });
    nodes.forEach(n=>n.load=n.base*load/100);
    return grid;
  }
  function storm(g) {
    const r=rng(g.seed+1729), ids=[Math.floor(r()*g.edges.length)], count=3+Math.floor(r()*3);
    while(ids.length<count){
      const ends=ids.flatMap(i=>[g.edges[i].a,g.edges[i].b]);
      const pool=g.edges.map((e,i)=>!ids.includes(i)&&(ends.includes(e.a)||ends.includes(e.b))?i:-1).filter(i=>i>=0);
      ids.push(pool[Math.floor(r()*pool.length)]);
    }
    return ids;
  }
  function change(g,prev,s){
    const diff=s.dark.filter(i=>!prev.dark.includes(i)), light=prev.dark.filter(i=>!s.dark.includes(i));
    return (diff.length?' · 停电 +'+diff.length+' 区 '+diff.map(i=>g.nodes[i].name).join('、'):'')+
      (light.length?' · 复电 '+light.length+' 区':'')+(!diff.length&&!light.length?' · 停电范围不变':'');
  }
  function run(g,f,limit=g.edges.length+1) {
    let open=[],down=-1,factor=1;
    const start=solve(g), steps=[], heat=g.edges.map(()=>0);
    if(f.mode<2) open=f.ids.slice(0,f.mode+1);
    if(f.mode===2) down=f.gen;
    if(f.mode===3) factor=1.3;
    if(f.mode===4) open=storm(g);
    let s=solve(g,open,down,factor);
    s.log=modes[f.mode]+' · '+(down>=0?g.nodes[down].name+'电厂':factor>1?'负荷 ×1.3':open.map(line).join(' / '))+change(g,start,s);
    s.time=0;s.trip=-1;
    steps.push(s);
    // Integrate inverse-time relay exposure between successive events.
    while(s.dark.length<g.nodes.length){
      const rates=s.ratio.map(v=>Math.max(0,v*v-1-1e-9));
      const times=rates.map((v,i)=>v?(1-heat[i])/v:Infinity);
      const dt=Math.min(...times);
      if(!Number.isFinite(dt))break;
      if(steps.length>=limit){s.capped=true;break}
      const k=times.indexOf(dt);
      rates.forEach((r,i)=>heat[i]=r?Math.min(1,heat[i]+dt*r):0);
      open.push(k);
      const prev=s;s=solve(g,open,down,factor);
      s.time=prev.time+dt;s.trip=k;
      s.log=line(k)+' 过载 '+((prev.ratio[k]-1)*100).toFixed(1)+'% · 保护跳闸'+change(g,prev,s);
      steps.push(s);
    }
    return steps;
  }
  function repair(g,s) {
    const list=[],open=s.open.slice();
    do {
      const k=open.pop(), prev=s;
      s=solve(g,open);
      s.log=(k===undefined?'恢复常态运行':line(k)+' 抢修合闸')+change(g,prev,s);
      list.push(s);
    } while(open.length);
    return list;
  }
  function score(steps) {
    const s=steps.at(-1);
    return Math.max(0,Math.round(100-80*s.frac-2*(steps.length-1)-3*(s.islands-1)));
  }
  function advice(g,f,steps) {
    let best=score(steps),note='保持备用联络，试着调高冗余度后复演。';
    for(const e of steps.slice(1)){
      const edges=g.edges.slice(), k=e.trip;
      edges[k]={...edges[k],cap:edges[k].cap*2};
      const alt=run({...g,edges},f), val=score(alt);
      if(val>best){best=val;note='将 '+line(k)+' 容量翻倍，复算可达 '+val+' 分。'}
    }
    return note;
  }
  return {rng,line,make,solve,run,score,advice,repair,presets,modes,linear};
})();
if(typeof module!=='undefined') module.exports=Grid;

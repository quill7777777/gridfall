'use strict';
const $=id=>document.getElementById(id);
const icons={
  layers:'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
  share:'M8 11l8-5 M8 13l8 5 M8 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M22 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M22 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  blocks:'M3 21V9h7v12 M10 21V3h10v18 M14 7h2 M14 11h2 M14 15h2 M6 13h1 M2 21h20',
  users:'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M2 21c0-8 16-8 16 0 M17 5q6 3 0 6 M19 15q4 1 3 6',
  bolt:'M14 2 4 14h7l-1 8 10-13h-7z',steps:'M2 19h6v-6h6V7h7 M16 3h5v5',
  pulse:'M1 12h5l3-9 5 18 3-9h6',sliders:'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h5m4 0h9M8 4h4v4H8zM14 10h4v4h-4zM8 16h4v4H8z',
  list:'M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13',
  copy:'M8 8h12v13H8z M4 16V3h11',fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  refresh:'M20 7a9 9 0 1 0 1 8 M20 2v6h-6',
  wire:'M2 17h5l4-7m2 4 4-7h5M8 4l2 2M14 18l2 2',
  double:'M2 9h5l4-6m2 6h9M2 16h9m2 5 4-6h5',
  plant:'M3 21h18V10l-6 4v-4l-6 4-1-11H5z M8 18h1m4 0h1m3 0h1',
  storm:'M2 9h13a3 3 0 1 0-3-3 M2 13h17a3 3 0 1 0 0-6 M5 17h8a2.5 2.5 0 1 1-2.5 2.5'
};
const svg=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>';
document.querySelectorAll('i[data-icon]').forEach(el=>el.innerHTML=svg(el.dataset.icon));
const params=new URLSearchParams(location.search);
function num(name,def,min,max){
  const v=Number(params.get(name));return params.has(name)&&Number.isInteger(v)&&v>=min&&v<=max?v:def;
}
const cfg={scene:num('scene',0,0,3),seed:num('seed',4286,1,999999),size:num('size',12,10,16),mesh:num('mesh',10,0,100),load:num('load',100,70,130)};
let g,s,f={mode:num('mode',0,0,4),ids:[num('a',0,0,41),num('b',1,0,41)],gen:num('gen',0,0,19)};
let phase='ready',historySteps=[],timer,toastTimer,round=0,logLines=[];
const map=gridMap(pick);
function toast(msg){
  clearTimeout(toastTimer);$('toast').hidden=false;$('toast').textContent=msg;toastTimer=setTimeout(()=>$('toast').hidden=true,3000);
}
function log(message,type=''){
  const key=String(logLines.length).padStart(2,'0');
  const item=document.createElement('div');item.className=type;
  item.innerHTML='<span>'+key+'</span>'+message;
  $('log').append(item);$('log').scrollTop=$('log').scrollHeight;
  logLines.push(key+'  '+message);
}
function selected(){return f.mode<2?f.ids.slice(0,f.mode+1):[]}
function pick(i){
  if(phase!=='ready')return;
  if(f.mode!==1){f.mode=0;f.ids=[i,(i+1)%g.edges.length]}
  else if(f.ids[1]!==i) f.ids=[i,f.ids[0]===i?f.ids[1]:f.ids[0]];
  else f.ids.reverse();
  $('scene').value='';render();
}
function detail(){
  const el=$('detail'),i=f.ids[0],e=g.edges[i];
  if(f.mode<2){
    const rate=s.ratio[i]*100,col=map.color(i);
    el.innerHTML='<div class="row"><strong>'+selected().map(Grid.line).join(' + ')+'</strong><span>'+g.nodes[e.a].name+' — '+g.nodes[e.b].name+'</span></div>'+
      '<div class="data"><span>'+Math.abs(s.flow[i]).toFixed(1)+' / '+e.cap+' MW</span><b style="color:'+col+'">'+(s.open.includes(i)?'已断开':rate.toFixed(1)+'%')+'</b></div>'+
      '<div class="bar"><div style="width:'+Math.min(100,rate)+'%;background:'+col+'"></div></div>'+
      (f.mode===1?'<small>显示首条数据 · 依次点选两条线</small>':'');
  }else if(f.mode===2){
    el.innerHTML='选择机组　<select aria-label="发电厂" id="unit">'+g.nodes.map((n,i)=>n.gen?'<option value="'+i+'">'+n.name+'电厂</option>':'').join('')+'</select><br>设备失效后，其余电源分担负荷。';
    $('unit').value=f.gen;$('unit').disabled=phase!=='ready';$('unit').onchange=()=>f.gen=+$('unit').value;
  }else el.innerHTML=f.mode===3?'晚高峰 · 全网负荷 × 1.3<br><br>观察负荷突增引发的线路过载。':'台风过境 · 相邻线路断开<br><br>由种子决定连续受损的 3–5 条线路。';
}
function render(){
  const busy=phase==='running'||phase==='repair',ready=phase==='ready',done=phase==='done';
  const overloaded=s.ratio.filter(v=>v>1+1e-9).length;
  $('kind').textContent=['N − 1','N − 2','GEN','× 1.30','3 – 5'][f.mode];
  $('count').textContent=s.dark.length;$('people').textContent=(s.frac*100).toFixed(1);
  $('trips').textContent=historySteps.slice(1,round+1).filter(e=>s.open.includes(e.trip)).length;
  $('round').textContent=round;
  $('hz').textContent=(s.frac===1?0:50-1.4*s.frac-.08*overloaded).toFixed(2);
  const warning=s.dark.length||overloaded;
  $('hz').style.color=$('status').style.color=warning?'#ff8867':'';
  $('status').textContent=ready?(overloaded?'初态过载':'运行稳定'):done?(s.capped?'达到步数上限':s.frac===1?'全网停电':'级联结束'):phase==='repair'?'抢修中':'级联中 · '+overloaded+' 条过载';
  $('seed').textContent='SEED '+cfg.seed+'  /  '+map.city.buildings.length+' 栋';
  $('go').innerHTML=svg(ready?'bolt':'refresh')+ (ready?['切断这条线','双线同时断开','模拟机组跳闸','触发负荷峰值','模拟台风过境'][f.mode]:done?'抢修恢复':phase==='repair'?'逐线合闸中…':'级联模拟中…');
  $('go').className=done?'repair':'';$('go').disabled=busy;
  $('scene').disabled=$('new').disabled=busy;
  document.querySelectorAll('#modes button').forEach((b,i)=>{b.className=i===f.mode?'on':'';b.disabled=!ready});
  document.querySelectorAll('input').forEach(b=>b.disabled=busy);
  map.update(s,selected());detail();
}
function reset(){
  clearTimeout(timer);phase='ready';round=0;historySteps=[];logLines=[];
  $('result').hidden=true;$('log').innerHTML='';
  $('scene').options[0].textContent=Grid.presets[cfg.scene][0]+' · 自由模拟';
  $('scene').value=cfg.seed===Grid.presets[cfg.scene][2]&&f.mode===Grid.presets[cfg.scene][3]?String(cfg.scene):'';
  g=Grid.make(cfg);
  if(f.ids[0]>=g.edges.length)f.ids[0]=0;
  if(f.ids[1]>=g.edges.length||f.ids[0]===f.ids[1])f.ids[1]=(f.ids[0]+1)%g.edges.length;
  if(!g.nodes[f.gen].gen)f.gen=0;
  s=Grid.solve(g);map.set(g);
  log('电网就绪 · 20 个街区 / '+g.edges.length+' 条线路','ok');
  log('直流潮流收敛 · 最大负载 '+(Math.max(...s.ratio)*100).toFixed(1)+'%');
  log('点选地图线路，或选择故障类型。');
  render();
}
function start(){
  if(phase!=='ready')return;
  historySteps=Grid.run(g,f);phase='running';let k=0;
  function next(){
    round=k;s=historySteps[k++];log(s.log,'warn');
    if(k===historySteps.length){
      phase='done';const score=Grid.score(historySteps);
      log((s.capped?'步数上限':'模拟结束')+' · '+s.islands+' 个电气岛 · 韧性 '+score+' 分','ok');
      $('result').hidden=false;
      $('result').innerHTML='<button aria-label="收起评分">×</button>韧性评分　<b>'+score+'</b> / 100<br>停电 '+(s.frac*100).toFixed(1)+'%（估算） · '+round+' 步 · '+s.islands+' 个电气岛<hr style="border:0;border-top:1px solid #34475a">'+Grid.advice(g,f,historySteps);
      $('result').firstChild.onclick=()=>$('result').hidden=true;
    }else timer=setTimeout(next,Math.round(570+330*Math.min(1,historySteps[k].time-s.time)));
    render();
  }
  next();
}
function restore(){
  const queue=Grid.repair(g,s);phase='repair';$('result').hidden=true;
  log('故障已排除 · 逆序合闸');
  function next(){
    s=queue.shift();log(s.log,'ok');
    if(queue.length)timer=setTimeout(next,440);
    else{phase='ready';round=0;historySteps=[];log('抢修完成 · 已复电 '+(20-s.dark.length)+' 区','ok')}
    render();
  }
  render();timer=setTimeout(next,400);
}
function safe(fn){
  try{fn()}catch(error){clearTimeout(timer);log(error.message,'warn');toast(error.message);console.error(error)}
}
$('go').onclick=()=>safe(()=>phase==='done'?restore():start());
$('scene').innerHTML='<option value="">滨江新城 · 自由模拟</option>'+Grid.presets.map(([n,d],i)=>'<option value="'+i+'">'+n+' · '+d+'</option>').join('');
$('scene').onchange=()=>{
  const i=$('scene').value===''?cfg.scene:+$('scene').value,p=Grid.presets[i];
  Object.assign(cfg,{seed:p[2],scene:i,size:12,mesh:10,load:100});
  f={mode:$('scene').value===''?0:p[3],ids:[0,1],gen:0};
  inputs();safe(reset);
};
$('new').onclick=()=>{cfg.seed=1+Math.floor(Math.random()*999999);safe(reset)};
['单线','双线','机组','峰值','台风'].forEach((label,i)=>{
  const el=document.createElement('button');el.innerHTML=svg(['wire','double','plant','pulse','storm'][i])+label;
  el.title=Grid.modes[i];el.onclick=()=>{f.mode=i;$('scene').value='';render()};$('modes').append(el);
});
function inputs(){
  $('ranges').innerHTML='';
  for(const [key,name,min,max] of [['size','城市规模',10,16],['mesh','冗余度',0,100],['load','负荷水平',70,130]]){
    const label=document.createElement('label');
    label.innerHTML=name+'<input type="range" id="'+key+'" min="'+min+'" max="'+max+'" value="'+cfg[key]+'"><output></output>';
    $('ranges').append(label);const el=$(key);
    el.oninput=()=>{
      const pct=(el.value-min)/(max-min)*100;
      el.style.background='linear-gradient(to right,#4ae7c4 '+pct+'%,#314258 '+pct+'%)';
      label.lastChild.value=key==='size'?20*el.value**2:el.value+'%';
    };
    el.oninput();el.onchange=()=>{cfg[key]=+el.value;safe(reset)};
  }
}
async function copy(text){
  try{await navigator.clipboard.writeText(text);toast('已复制到剪贴板')}
  catch{prompt('请手动复制',text)}
}
function shareURL(){
  const q=new URLSearchParams({...cfg,mode:f.mode,a:f.ids[0],b:f.ids[1],gen:f.gen,play:1});
  return location.href.split(/[?#]/)[0]+'?'+q;
}
$('share').onclick=()=>copy(shareURL());
$('copy').onclick=()=>copy('Gridfall · '+shareURL()+'\n'+logLines.join('\n'));
$('shot').onclick=()=>{
  const out=document.createElement('canvas'),base=$('base');out.width=base.width;out.height=base.height+68;
  const c=out.getContext('2d');c.fillStyle='#0b1420';c.fillRect(0,0,out.width,out.height);
  c.drawImage(base,0,68);c.drawImage($('net'),0,68);
  c.fillStyle='#68ffdc';c.font='bold 18px sans-serif';c.fillText('GRIDFALL  /  '+Grid.presets[cfg.scene][0]+'   #'+cfg.seed+'   '+$('status').textContent,16,25,out.width-32);
  c.fillStyle='white';c.font='16px sans-serif';c.fillText('停电 '+s.dark.length+'/20 区　人口 '+$('people').textContent+'% (估算)　跳闸 '+$('trips').textContent+' 条　级联 '+round+' 步　'+$('hz').textContent+' Hz (示意)',16,51,out.width-32);
  const a=document.createElement('a');a.href=out.toDataURL();a.download='gridfall-'+cfg.seed+'.png';a.click();
};
inputs();safe(reset);if(params.get('play')==='1')setTimeout(()=>safe(start),450);

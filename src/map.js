'use strict';
function gridMap(onPick) {
  const base=document.querySelector('#base'),net=document.querySelector('#net'),tip=document.querySelector('#tip');
  const b=base.getContext('2d'), c=net.getContext('2d');
  const terrain=document.createElement('canvas'), tower=document.createElement('canvas');
  const small=matchMedia('(max-width:700px)').matches;
  const res=small?1:1.65;
  terrain.width=tower.width=1200*res;terrain.height=tower.height=820*res;
  const t=terrain.getContext('2d');
  t.scale(res,res);
  let city,g,s,ids=[],paths=[],scale=1,ox=0,oy=0,visible=true,renderer,mask,drag,hover=-1;
  let w,h,dpr,sx,sy,frames=0,last=0;
  function set(grid){
    if(g&&g.seed===grid.seed&&g.scene===grid.scene&&g.size===grid.size){g=grid;repath();return}
    renderer?.dispose();
    g=grid;city=City.generate(g);mask=null;scale=1;ox=oy=0;hover=-1;
    const next=document.createElement('canvas');
    next.width=tower.width;next.height=tower.height;
    renderer=City.renderer(next,city);
    if(renderer) {
      const draw=renderer;renderer=state=>{draw(state);t.drawImage(next,0,0,1200,820)};
      renderer.dispose=draw.dispose;
    }
    repath();
  }
  function repath(){
    hover=-1;
    paths=g.edges.map(({a,b})=>{
      const [x,y]=city.centers[a],[u,v]=city.centers[b],rise=Math.min(40,Math.hypot(u-x,v-y)*.19);
      return f=>[x+(u-x)*f,y+(v-y)*f-4*rise*f*(1-f)];
    });
  }
  function update(state,selected){
    s=state;ids=selected;
    if(s.dark.join()!==mask){
      mask=s.dark.join();City.ground(t,g,city,s);
      if(renderer)renderer(s);else City.fallback(t,city,s);
      const vignette=t.createRadialGradient(600,410,130,600,410,673);
      vignette.addColorStop(0,'#030d1c05');vignette.addColorStop(.68,'#030b1822');vignette.addColorStop(1,'#020914cf');
      t.fillStyle=vignette;t.fillRect(0,0,1200,820);
    }
    draw();
  }
  function resize(){
    w=base.clientWidth;h=base.clientHeight;
    dpr=small?Math.min(devicePixelRatio,1.8):Math.min(devicePixelRatio,1.45);
    for(const el of [base,net]) {el.width=w*dpr;el.height=h*dpr}
    draw();
  }
  function pos([x,y]){
    return [w/2+ox+(x-600)*sx,h/2+oy+(y-410)*sy];
  }
  function color(i){
    return s.open.includes(i)?'#8690a0':s.dark.includes(g.edges[i].a)?'#48586b':s.ratio[i]>1?'#ff5349':s.ratio[i]>=.8?'#ffc24d':'#39f7bd';
  }
  function dot(ctx,x,y,r,fill,outline,lw=1.5){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
    if(outline){ctx.lineWidth=lw;ctx.strokeStyle=outline;ctx.stroke()}
  }
  function tag(text,x,y,accent){
    b.font='bold 12px monospace';b.textAlign='center';b.textBaseline='middle';
    const width=b.measureText(text).width+16;
    b.fillStyle='#081522f5';b.strokeStyle=accent;b.lineWidth=1;
    b.beginPath();b.roundRect(x-width/2,y-11,width,22,5);b.fill();b.stroke();
    b.fillStyle=accent;b.fillText(text,x,y+1);
  }
  function draw(){
    if(!s||!w)return;
    tip.hidden=true;
    sx=w/1200*scale;sy=h/820*scale;
    const radius=small?6:Math.min(10,Math.max(7,w/125));
    b.setTransform(dpr,0,0,dpr,0,0);c.setTransform(dpr,0,0,dpr,0,0);
    c.clearRect(0,0,w,h);
    b.fillStyle='#06101f';b.fillRect(0,0,w,h);
    b.drawImage(terrain,...pos([0,0]),1200*sx,820*sy);
    if(!visible)return;
    b.lineCap='round';
    paths.forEach((p,i)=>{
      const sel=ids.includes(i)||i===hover,off=s.open.includes(i),col=color(i);
      const [x,y]=pos(p(0)),[u,v]=pos(p(1)),[m,n]=pos(p(.5));
      b.beginPath();b.moveTo(x,y);b.quadraticCurveTo(m,n*2-(y+v)/2,u,v);
      b.lineWidth=sel?8:5;b.strokeStyle='#010816ad';b.stroke();
      b.setLineDash(off?[5,7]:[]);
      b.shadowColor=col;b.shadowBlur=off?0:sel?13:6;
      b.strokeStyle=sel&&!off?'#eafcff':col;b.lineWidth=sel?4:small?1.65:2.35;b.stroke();
      b.shadowBlur=0;b.setLineDash([]);
      if(off){dot(b,m,n,8,'#321820','#ff705e');b.fillStyle='#ff9f93';b.font='bold 15px sans-serif';b.textAlign='center';b.textBaseline='middle';b.fillText('×',m,n+.5)}
    });
    city.centers.forEach((p,i)=>{
      const [x,y]=pos(p),gen=g.nodes[i].gen>0,dead=s.dark.includes(i),down=s.down===i;
      const col=dead?'#67738b':down?'#ff6249':gen?'#ffbf54':'#84fff3';
      b.shadowColor=col;b.shadowBlur=dead?0:10;
      if(gen){
        dot(b,x,y,radius+8,'#101826d9',col,1.6);
        dot(b,x,y,radius+4,col);
        b.shadowBlur=0;b.fillStyle='#231803';b.beginPath();
        for(const [u,v] of [[3,-10],[-6,1],[0,1],[-3,10],[6,-2],[1,-2]])b.lineTo(x+u,y+v);
        b.fill();
      }else{
        dot(b,x,y,radius,'#0b2232',col,2);
        b.shadowBlur=0;dot(b,x,y,radius*.44,dead?'#334053':'#eaffff');
      }
      if(dead){b.strokeStyle='#ff866f';b.lineWidth=2;b.beginPath();b.moveTo(x-5,y+5);b.lineTo(x+5,y-5);b.stroke()}
    });
    for(const i of [...new Set([...ids,hover])])if(paths[i]){
      const [x,y]=pos(paths[i](.5));tag(Grid.line(i),x,small&&y<65?y+18:y-17,i===hover?'#fff':'#abfff0');
    }
  }
  function animate(now){
    requestAnimationFrame(animate);
    if(!s||!visible||!w||(small&&now-last<32))return;
    frames++;last=now;c.clearRect(0,0,w,h);
    paths.forEach((p,i)=>{
      if(s.open.includes(i)||Math.abs(s.flow[i])<.01)return;
      const f=(now*.00032+i*.157)%1;
      const [x,y]=pos(p(s.flow[i]<0?1-f:f));
      dot(c,x,y,small?1.5:2.25,'white',color(i),1);
      if(s.ratio[i]>1){
        c.globalAlpha=.45+.4*Math.sin(now/160);
        dot(c,...pos(p(.5)),7,'#ff3322','#ffeecc');c.globalAlpha=1;
      }
    });
  }
  function hit(e,click=false){
    if(!visible||!s)return;
    const {left,top}=net.getBoundingClientRect(),x=e.clientX-left,y=e.clientY-top;
    function dist(p){const [u,v]=pos(p);return Math.hypot(u-x,v-y)}
    let near=small?16:12,index=-1;
    const node=city.centers.findIndex(p=>dist(p)<(small?13:16));
    if(node===-1)paths.forEach((p,i)=>{
      for(let k=1;k<40;k++){
        const d=dist(p(k/40));if(d<near){near=d;index=i}
      }
    });
    if(hover!==index){hover=index;draw()}
    net.style.cursor=node>=0||index>=0?'pointer':'grab';
    if(index>=0&&click)onPick(index);
    if(node>=0){
      const n=g.nodes[node];
      tip.innerHTML='<b>'+n.name+(n.gen?'电厂':'变电站')+'</b> · '+(s.dark.includes(node)?'停电':'供电')+'<br>需求 '+(n.load*s.factor).toFixed(1)+' MW · 估算 '+(n.pop/1e4).toFixed(2)+' 万人';
    }else if(index>=0&&!click&&!small) {
      tip.textContent=Grid.line(index)+'　'+Math.abs(s.flow[index]).toFixed(1)+' / '+g.edges[index].cap+' MW　'+(s.ratio[index]*100).toFixed(1)+'%';
    }else {tip.hidden=true;return}
    tip.hidden=false;tip.style.left=Math.max(4,Math.min(w-tip.offsetWidth-4,x+13))+'px';tip.style.top=Math.max(3,y-tip.offsetHeight-16)+'px';
  }
  net.onpointerdown=e=>{net.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,ox,oy,false]};
  net.onpointermove=e=>{
    if(!drag){hit(e);return}
    const dx=e.clientX-drag[0],dy=e.clientY-drag[1];
    if(Math.hypot(dx,dy)>5||drag[4]){
      drag[4]=true;ox=drag[2]+dx;oy=drag[3]+dy;draw();
    }
  };
  net.onpointerup=e=>{if(drag&&!drag[4])hit(e,true);drag=null};
  net.onpointercancel=()=>drag=null;
  net.onpointerleave=()=>{hover=-1;tip.hidden=true;draw()};
  document.querySelector('#layer').onclick=()=>{visible=!visible;draw()};
  document.querySelector('#plus').onclick=()=>{scale=Math.min(3,scale*1.25);draw()};
  document.querySelector('#minus').onclick=()=>{scale=Math.max(.75,scale/1.25);draw()};
  document.querySelector('#reset').onclick=()=>{scale=1;ox=oy=0;visible=true;draw()};
  new ResizeObserver(resize).observe(base);requestAnimationFrame(animate);
  return {set,update,get frames(){return frames},get webgl(){return !!renderer},get city(){return city},position:i=>pos(paths[i](.5)),color};
}

// A specimen is drawn in a 314 px square. All axes grow from their base
// along a parameterised path. Side shoots attach to points on that path.
import { clamp } from './watercolor-state.js';

const pi = Math.PI, turn = 2*pi;
const root = [157,280];
function ease(t, from=0, to=1) {
  const u = clamp((t-from)/(to-from));
  return u*u*(3-2*u);
}
function local(c, [x,y], angle, fn) {
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  fn();
  c.restore();
}
function wash(c, a,b,colors) {
  const g = c.createLinearGradient(a,0,b,0);
  colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color));
  return g;
}
function oval(c,x,y,w,h,color,angle=0) {
  c.beginPath();
  c.ellipse(x,y,w,h,angle,0,turn);
  c.fillStyle = color;
  c.fill();
}
function stroke(c,path,width,color) {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke(path);
}
function line(c,a,b,width,color) {
  const p = new Path2D();
  p.moveTo(...a);
  p.lineTo(...b);
  stroke(c,p,width,color);
}
function grow(c, point, reach, width, color='#65782d') {
  const path = new Path2D();
  for (let i=0;i<=32;i++) path.lineTo(...point(reach*i/32));
  stroke(c,path,width,color);
  if (width>2) {
    c.save();
    c.translate(-width*.2,0);
    stroke(c,path,width*.31,'#fdf2949c');
    c.restore();
  }
  return point(reach);
}
function stem(c,start,dx,dy,bend,reach,width,color) {
  const point = u => [start[0]+dx*u + bend*Math.sin(pi*u),start[1]-dy*u];
  return grow(c,point,reach,width,color);
}

// Pigment collects along the rim and midrib, with broken highlights
// between the secondary veins. Local coordinates run from base to tip.
const blades = {
  lance: 'M0 0Q-1 -.5 .12 -1 Q.9 -.62 0 0',
  wide: 'M0 0C-.2 -.29 -1.72 -.42 .19 -1 C.51 -.77 1.25 -.46 0 0',
  tooth: 'M0 0L-.15 -.21L-.6 -.16L-.3 -.36L-.81 -.29L-.38 -.53L-.92 -.43L-.48 -.69L-.72 -.6Q-.54 -.87 .12 -1L.8 -.65L.37 -.73L.86 -.46L.31 -.56L.66 -.28L.23 -.38L.54 -.18L.13 -.22Z',
  round: 'M0 0Q-.87 -.18 -.66 -.45Q-.96 -.69 -.47 -.78Q-.55 -1 .02 -.99Q.6 -1 .49 -.8Q.97 -.78 .7 -.51Q.89 -.25 0 0',
  fan: 'M0 0Q-.4 -.41 -1 -.64Q-.86 -.89 -.64 -.82L-.46 -.67L-.55 -.91Q-.37 -1 -.11 -.96L0 -.68L.1 -.96Q.39 -1 .54 -.91L.44 -.67L.65 -.83Q.95 -.87 1 -.63Z',
};
const outlines = Object.fromEntries(Object.entries(blades).map(([k,d]) => [k,new Path2D(d)]));
const green = ['#485f27','#9aaa41','#647f23','#bcc65c','#456322'];
const sage = ['#314e38','#789266','#516937','#aac583','#436344'];

const lime = ['#68801c','#bdce4d','#96ac2a','#d2dc62','#657b21'];
function leaf(c, pos, angle, length, width, age, shape='lance', colors=green) {
  if (age<=.01) return;
  const h = length*Math.sqrt(age), w = width*age;
  local(c,pos,angle,()=>{
    const path = new Path2D();
    path.addPath(outlines[shape],new DOMMatrix().scale(w,h));
    c.fillStyle = wash(c,-w*.75,w*.75,colors);
    c.fill(path);
    stroke(c,path,.81,colors[0]+'96');
    c.clip(path);
    const spread = shape==='fan';
    line(c,[0,0],[0,-h],1.35,'#f4e398a3');
    for (let i=0;i<13;i++) {
      const u = (i+1)/15, dir = i%2 ? 1 : -1;
      line(c,[0,spread ? 0 : -h*u],[w*dir*(spread ? u : .82),-h*(spread ? 1 : u+.18)],.86,'#fae9ab7b');
      oval(c,w*Math.cos(i*23)*.56,-h*u,w*.15,h*.06,i%2 ? '#ffffce20' : '#382e371e',.25);
    }
  });
}

// Painted flower parts, in pixels of the original plates. Keep the centre
// and petal radius separate from the stem and the timing of anthesis.
const heads = {
  10:[756,704,103,'M644 627H867V735L803 757L773 752L762 780H644Z','#cd3c22',6],
  11:[1041,710,31,'M1010 708L1023 690L1035 681L1049 679L1066 695L1067 721L1057 739H1021Z','#638ece',5],
  12:[122,1001,77,'M14 932H200V998L184 1038L133 1069L80 1064L32 1045Z','#fff7da',17],
  14:[775,978,53,'M723 932H836L826 999L791 1028L753 1026L721 992Z','#df6796',12],
  17:[523,106,93,'M423 0H633L618 128L577 136L579 170L543 198L465 192L432 147Z','#794499',5],
  18:[843,86,73,'M767 20H905L920 82L903 115L857 115L839 136H770Z','#e5a112',26],
  19:[1238,69,84,'M1142 1H1321V81L1262 117L1207 120L1144 101Z','#435bc2',14],
  24:[151,754,29,'M119 724H177V768L160 781H123Z','#df78aa',5],
  25:[549,813,91,'M475 734L545 724L636 743L655 818L641 846L584 854L559 845L526 889L524 835L482 816L469 786Z','#5f8bd4',5]
};
function pigment(c,image,kind) {
  if (kind<16) c.drawImage(image,kind%4*314,kind<12?628:932);
  else c.drawImage(image,kind%4*360,[0,351,710][Math.floor((kind-16)/4)],360,360);
}
// Each blade has a petiole, orientation and outline on the specimen plate.
// It lengthens first, then opens across the vein as its own node matures.
const foliage = {
  14:[699,1060,-.69,71,'M699 1061Q656 1050 641 1029Q637 985 673 997Q723 1002 699 1061Z'],
  16:[168,325,-.37,276,'M168 326L128 258Q29 208 63 70L108 102L143 138L138 166L150 174L160 243Z'],
  17:[501,228,-1.23,108,'M501 230Q460 224 421 229L390 213Q401 161 464 174Q498 187 501 230Z'],
  18:[897,322,.58,202,'M897 324L908 239L935 216L939 191L958 196L1008 151L993 203L972 228L978 230L939 267Z'],
  24:[119,843,-.41,76,'M120 843L77 809L89 773Q110 790 163 792L155 815Z'],
  25:[460,841,-2.85,100,'M460 841Q464 818 489 831Q510 852 479 877Q443 900 432 931Q430 903 409 874Q396 819 460 841Z'],
  26:[873,795,-2.63,68,'M872 791L880 808L870 831L861 825L837 854L825 821L796 819L821 799L829 778L851 779Z']
};
function paintedLeaf(c,image,id,pos,angle,length,k,mirror,fold=0) {
  if (k<=.01) return;
  const [x,y,axis,h,outline] = foliage[id];
  local(c,pos,angle,()=>{
    const ratio=length/h;
    c.scale((mirror?-1:1)*ratio*k*(1-.57*fold),ratio*Math.sqrt(k)*(1-.16*fold));
    c.rotate(-axis);
    c.translate(-x,-y);
    c.clip(new Path2D(outline));
    pigment(c,image,id);
  });
}
// Spent flower anatomy: centre width and height, hanging ray length,
// petal half-width, shedding interval (zero keeps the petals attached),
// and the dark and light pigments in the remaining folds.
const spent = {
  10:[.15,.23,.61,.27,2,'#882c1c','#ea7339'], // poppy capsule, crumpled silk
  11:[.17,.18,.51,.25,3,'#62506a','#aea2c5'],
  12:[.28,.2,.76,.098,4,'#ac804a','#fff3ca'], // long white rays
  14:[.4,.46,.38,.13,0,'#713336','#ec9d83'],
  17:[.15,.12,.83,.38,3,'#512d58','#b17896'],
  18:[.27,.37,.36,.073,0,'#8d4f21','#dfa833'],
  19:[.23,.3,.64,.108,5,'#483252','#8c80b4'],
  24:[.12,.16,.63,.18,2,'#995069','#efb7b9'],
  25:[.12,.22,.99,.2,0,'#53446d','#a296c9'] // twisted trumpet
};

function droopingBloom(c,id,[x,y],r,wilt,tilt) {
  const [cw,ch,len,width,shed,dark,light] = spent[id];
  const n = heads[id][5];
  const fold = ease(wilt,.08,.87);
  const cone = id===14 || id===18;
  c.save();
  c.globalAlpha = ease(wilt,.08,.5);
  for(let i=0;i<n;i++) {
    const side = 2*i/(n-1)-1;
    const phase = .5+.5*Math.sin(7.3*i+id);
    const fall = shed && i%shed===0 ? ease(wilt,.34+phase*.33,.53+phase*.37) : 0;
    const dx = r*side*(cone?cw:.19);
    const dy = cone ? r*ch*(.36-.32*Math.cos(side*1.4)) : r*.04;
    const angle = side*(id===25?.22:1.22)*(1.44-fold*.49)+tilt*.24;
    const landing = Math.max(32,Math.min(280,x+dx+r*(side*.4+.32*Math.sin(fall*8+i))));
    const px = (x+dx)*(1-fall)+landing*fall;
    const py = y+dy+(279+phase*10-y-dy)*fall*fall;
    local(c,[px,py],angle+fall*(i%2?1:-1)*4.3,()=>{
      const h = len*r*(.67+phase*.43)*(1-fall*.69)*(cone?1.57:1);
      const w = width*r*(.72+phase*.38)*(1-.31*fold);
      const curl = (phase-.5)*w*1.6;
      const petal = new Path2D();
      petal.moveTo(0,0);
      petal.bezierCurveTo(-w,h*.21,-w+curl,h*.83,curl-w*.44,h);
      petal.lineTo(curl,h*(id===19?.65:.93));
      petal.quadraticCurveTo(curl+w*.67,h*1.14,curl+w*.81,h*.8);
      petal.bezierCurveTo(curl+w,h*.53,w*.23,h*.28,0,0);
      c.fillStyle=wash(c,-w,w,[dark,light,dark,light]);
      c.fill(petal);
      stroke(c,petal,.67,dark+'a0');
      const vein = new Path2D();
      vein.moveTo(0,0);
      vein.quadraticCurveTo(-w*.33,h*.46,curl,h*.93);
      stroke(c,vein,.87,'#ffe9bbac');
    });
  }
  local(c,[x,y],tilt*.48,()=>{
    const w = r*cw, h = r*ch;
    oval(c,0,0,w,h,wash(c,-w,w,['#624221','#b28b46','#93602a','#5c3c20']));
    if (id===10) {
      oval(c,0,-h*.88,w*1.09,h*.22,'#5d4126');
      for(let i=-2;i<=2;i++) line(c,[i*w*.38,-h*.84],[i*w*.29,h*.63],1,'#e4c580aa');
    } else {
      for(let i=0;i<39;i++) {
        const d = Math.sqrt(i/39);
        oval(c,Math.sin(i*2.4)*d*w,Math.cos(i*2.4)*d*h,1,1.45,i%3?'#4e291d99':'#f3ce84c9');
      }
    }
  });
  c.restore();
}

function bloom(c,image,kind,pos,r,age,tilt=0,wilt=0) {
  if (age<=0) return;
  const [cx,cy,radius,outline,color,n] = heads[kind];
  const swell = ease(age,0,.46), open = ease(age,.34,1);
  local(c,pos,tilt,()=>{
    if (wilt) {
      const fold = ease(wilt,.04,.68);
      c.scale(1-fold*(kind===25?.85:.61),1-fold*.83);
      c.globalAlpha = 1-ease(wilt,.22,.63);
    }
    const bud = r*(.1+.27*swell)*ease(age,0,.2)*(1-ease(open,.3,.78));
    const height = bud*(1.48-.85*open);
    oval(c,0,-height*.6,bud*.77,height,wash(c,-bud,bud,['#546525','#b4bb5c','#68782e']));
    if (age>.16) {
      const w=bud*.74*ease(age,.16,.4);
      oval(c,0,-height,w,height*.74,wash(c,-w,w,[color,'#f9c790',color,color]));
      line(c,[-w*.15,-height*1.62],[w*.39,-height*.5],.8,'#79503480');
    }
    for (const d of [-1,1]) leaf(c,[0,3],d*(.28+open*.95),height*1.42,bud*.47,1-open*.99);
    if (!open) return;
    c.translate(0,-height*.78*(1-open));
    c.scale(r/radius,r/radius);
    c.translate(-cx,-cy);
    const mask = new Path2D(outline);
    c.clip(mask);
    if (open >= .999) return pigment(c,image,kind);
    if (open>.84) {
      c.save();
      c.globalAlpha*=ease(open,.84,1);
      pigment(c,image,kind);
      c.restore();
    }
    // Each petal turns away from the folded bud on a separate schedule.
    const petals = new Path2D();
    for (let j=0;j<n;j++) {
      const a = turn*j/n - pi*.5;
      const delay = .22*(.5+.5*Math.cos(j*13.7));
      const k = ease(open,delay,.94+delay*.26);
      const length = radius*(.12 + k*1.17);
      const w = pi/n*(1.02+.34*k);
      petals.moveTo(cx,cy);
      const arc = (v,d) => [cx+Math.cos(a+v*w)*length*d,cy+Math.sin(a+v*w)*length*d];
      petals.bezierCurveTo(...arc(-1.35,.55),...arc(-.88,1.05),...arc(0,1));
      petals.bezierCurveTo(...arc(.88,1.05),...arc(1.35,.55),cx,cy);
      petals.closePath();
    }
    c.clip(petals);
    pigment(c,image,kind);
  });
  if (wilt) droopingBloom(c,kind,pos,r*(.33+.67*open)*swell,wilt,tilt);
}

function shoot(c,t,id,bias) {
  const grass=id>=20 && id<=23;
  const k = ease(t,0,.12);
  if (t>.37) return;
  c.save();
  c.globalAlpha = 1-ease(t,.16,.37);
  oval(c,157,270+6*k,14,8,wash(c,145,169,['#765227','#e0bd80','#8f622e']),-.45);
  line(c,[149,270+6*k],[160,266+6*k],1.6,'#fff1bdbd');
  const tip = stem(c,root,bias*7,19+(id*7)%18,-4,k,3.5);
  for (const d of [-1,1]) {
    const narrow=grass||id===16||id===19;
    const angle=d*(narrow ? .21 : .67+(id%5)*.11)*k+bias*.13;
    const blade=narrow?'lance':id===17||id===14?'round':'wide';
    const colors=id===24?['#694349','#bc828e','#764264']:id%2?lime:green;
    leaf(c,tip,angle,narrow?38:24,narrow?6:12,k,blade,colors);
  }
  c.restore();
}

function wildflower(c,image,id,t,front,bias,wilt) {
  const pansy=id===17, poppy=id===10, blue=id===19;
  const shape = blue ? 'lance' : poppy ? 'tooth' : 'wide';
  const colors = blue || poppy ? sage : green;
  if (!front) {
    for (let i=0;i<(pansy?7:9);i++) {
      const k = ease(t,.046+i*.032,.39+i*.05), side=i%2?1:-1;
      const tilt=side*(1.34-.133*i+.15*Math.cos(i*3.9+bias))*(.38+.62*k)+side*wilt*(.38+i*.089);
      const p=stem(c,root,side*(54-i*5),34+i*3,side*7,k,2.6);
      if(pansy) paintedLeaf(c,image,id,p,tilt,83-i*1.5,k,side>0,wilt);
      else leaf(c,p,tilt+.19*Math.cos(i*4),51+i*3,blue?9:13,k,shape,colors);
    }
  }
  const stems = {
    10:[[-21,193,26,79,.07,.47],[79,145,9,29,.3,.77]],
    12:[[-44,202,18,62,.12,.39],[60,134,-5,46,.24,.54],[36,186,-5,33,.34,.72]],
    17:[[-20,182,5,79,.1,.38],[75,121,-12,45,.26,.63]],
    19:[[-4,204,8,66,.09,.41],[77,157,-21,39,.28,.69]]
  };
  stems[id].forEach(([dx,h,bend,r,start,flower],i)=>{
    if ((i===0)!==front || t<=start) return;
    const reach=ease(t,start,flower+.22);
    const age=clamp((t-flower)/(i===0 ? .49:i===1 ? .42:.46));
    const nod = (poppy ? 1.42 : .35)*(1-ease(age,.09,.68));
    const fall = ease(wilt,i*.09,.91);
    const side = dx>0 ? 1 : -1;
    const droop = poppy ? 76 : blue ? 52 : pansy ? 61 : 41;
    const path = u => [157+(dx+bias*13)*u+bend*Math.sin(u*pi)+nod*20*u**6+side*fall*droop*.72*u**4,
      280-h*u+nod*31*u**7+fall*droop*u**6];
    const head=grow(c,path,reach,poppy?4.2:3.4,blue?'#637448':'#69772c');
    if (!pansy) for (let j=1;j<6;j++) {
      const u=.12*j, k=ease(reach,u,u+.31);
      leaf(c,path(u),(j%2?1:-1)*(.3+k*.61+fall*(.84+j*.08)),71-j*7,blue?9:poppy?14:7,k,shape,colors);
    }
    bloom(c,image,id,head,r,age,nod+(i ? .28:-.08)+side*fall,fall);
  });
}

function forget(c,image,t,front,bias,wilt) {
  const dir=front?1:-1;
  const reach=ease(t,front ? .14:.06,front ? .74:.6);
  const path=u=>[157+dir*(13*u+32*u*u+41*wilt*u**4)+bias*21*u,280-u*(front?174:214)+wilt*86*u**5];
  grow(c,path,reach,3.5);
  for(let i=0;i<6;i++){
    const u=.08+i*.1,k=ease(reach,u,u+.25);
    leaf(c,path(u),(i%2?1:-1)*(.32+.86*k+(.46+i*.19)*wilt),73-i*5,22-i*1.6,k,'wide',sage);
  }
  for(let i=0;i<4;i++) {
    const u=.61+i*.116, a=.36+i*.083+(front ? .11:0);
    const k=ease(t,a,a+.23);
    if (!k || reach<u) continue;
    const dry=ease(wilt,.07*i,.8+.06*i);
    const p=stem(c,path(u),i%2?-26:32,32+i*3-43*dry,i%2?6:-4,k*ease(reach,u,u+.04),2.1);
    bloom(c,image,11,p,28-i*1.3,clamp((t-a-.05)/.31),i*.86,dry);
  }
}

function lily(c,image,t,front,bias,wilt) {
  if (!front) {
    for (const side of [-1,1]) {
      const k=ease(t,side<0 ? .04:.13,side<0 ? .64:.76);
      paintedLeaf(c,image,16,root,side*(.14+.38*k+.41*wilt),side<0?224:200,k,side>0,wilt);
    }
    return;
  }
  const axis=u=>[153-23*Math.sin(u*pi)+u**3*(91+bias*11)-wilt*18*u**7,280-276*u+55*u**7+wilt*143*u**4];
  const reach=ease(t,.2,.68);
  grow(c,axis,reach,4.5);
  for(let i=0;i<7;i++) {
    const u=.51+.079*i;
    if(reach<u) continue;
    const age=ease(t,.39+i*.055,.69+i*.051);
    const d=i%2?1:-1;
    const [x,y]=axis(u);
    const hook=v=>[x+(i<4?d*21:6)*Math.sin(v*pi*.55),y-8*Math.sin(pi*v)+v*v*(17+i%2*5)];
    const tip=grow(c,hook,age,2.4);
    const open=ease(age,.33,1);
    const dry = ease(wilt,i*.049,.82+i*.03);
    const fall = i%3===1 ? ease(dry,.53,.84) : 0;
    const bell = [tip[0]+d*fall*24,tip[1]+(278-tip[1])*fall*fall];
    if (age>0) local(c,bell,-d*(.12+.39*dry+fall*1.42),()=>{
      const size=(1.1-i*.068)*Math.sqrt(age);
      c.scale(size*(.36+.64*open)*(1-.49*dry),size*(1-.23*dry));
      oval(c,0,8,11,12,'#a2ad60');
      if(!open)return;
      c.globalAlpha=ease(open,0,.46);
      c.translate(-156,-140);
      c.clip(new Path2D('M135 163L145 144L154 138L166 142L174 163L161 170L145 169Z'));
      pigment(c,image,16);
    });
  }
}

function dandelion(c,image,t,front,bias,wilt) {
  if (!front) {
    for (let j=0;j<10;j++) {
      const k=ease(t,.05+j*.023,.46+j*.036);
      const a=(j%2?-1:1)*(.33+(.99-j*.105)*k);
      paintedLeaf(c,image,18,root,a+(j%2?-1:1)*(.17+j*.053)*wilt,111+j*5+9*Math.sin(j*23),k,j%2,wilt);
    }
    const k=ease(t,.12,.59);
    const p=stem(c,root,-48+bias*19-28*wilt,193-74*wilt,8+23*wilt,k,6,'#97a13d');
    bloom(c,image,18,p,63,ease(t,.43,.86),-.18-.8*wilt,wilt);
    return;
  }
  const p=stem(c,root,54+23*wilt,210-43*wilt,-13-18*wilt,ease(t,.31,.8),5,'#948f44');
  const ripe=ease(t,.73,1);
  if (ripe<.3) bloom(c,image,18,p,36*(1-ease(ripe,0,.3)),ease(t,.55,.73)*.32,.23);
  if (ripe) local(c,p,0,()=>{
    c.globalAlpha=ease(ripe,0,.21);
    oval(c,0,0,10,9,'#8b5b32');
    for(let i=0;i<94;i++){
      const a=i*2.4, len=(24+31*Math.abs(Math.sin(i*17)))*ease(ripe,0,.61+.38*Math.cos(i)**2);
      const drift = i%11 ? ease(wilt,.12+i*.006,.39+i*.006) : 0;
      if (drift===1) continue;
      c.globalAlpha=ease(ripe,0,.21)*(1-drift);
      const x=len*Math.sin(a)-drift*(84+i%7*14), y=len*Math.cos(a)-drift*(30+18*Math.sin(a));
      line(c,[x-len*Math.sin(a),y-len*Math.cos(a)],[x,y],1.1,'#a48f699c');
      for (let j=-2;j<=2;j++) {
        const b=a+j*.68;
        line(c,[x,y],[x+Math.sin(b)*ripe*8,y+Math.cos(b)*ripe*8],1.1,'#c6b698cc');
      }
    }
    c.globalAlpha=.82*ripe*(1-ease(wilt,.07,.68));
    c.translate(-968,-66);
    c.clip(new Path2D('M909 72Q916 -12 984 9Q1042 20 1028 96Q1008 140 940 118Z'));
    pigment(c,image,18);
  });
}

function trefoil(c,image,id,t,front,bias,wilt) {
  const purple=id===24;
  if(!front) {
    for(let j=0;j<5;j++) {
      const side=j%2?1:-1;
      const reach=ease(t,.06+j*.067,.39+j*.105);
      const fold = ease(wilt,j*.06,.84+.04*j);
      const p=stem(c,root,side*(86-j*19+fold*16)+bias*13,97+j*17-fold*(42+3*j),side*(17-26*fold),reach,3,purple?'#8c4d55':'#758132');
      for(let i=-1;i<=1;i++){
        const unfold=ease(reach,.25+.14*Math.abs(i),1);
        const tilt=side*.26+i*(.18+1.88*unfold)+.25*Math.sin(j*7+bias*3);
        const closed = (i||side)*(purple?2.79:2.32)+i*.22+side*.17;
        paintedLeaf(c,image,id,p,tilt+(closed-tilt)*fold,61-j*3,unfold,i===1,fold);
      }
    }
  } else {
    const top=stem(c,root,17-51*wilt,216-71*wilt,-12+43*wilt,ease(t,.27,.8),3.2,purple?'#94545c':'#66702f');
    if (!purple) bloom(c,image,id,top,48,ease(t,.61,1),-.88*wilt,wilt);
    else for(let j=-1;j<=1;j++) {
      const p=stem(c,top,j*52,(j?16:35)-34*wilt,j*7,ease(t,.67,.87),1.9,'#a56369');
      bloom(c,image,id,p,26,ease(t,.7+j*.05,.95+j*.05),j*.26,wilt);
    }
  }
}

function climb(c,image,id,t,front,bias,wilt) {
  const glory=id===25;
  const reach=ease(t,.03,.93);
  const path=u=>[157+Math.sin(u*11.2)*44*u+u*19*bias+wilt*73*u**6,
    280-u*(glory?191:251)+wilt*(glory?118:154)*u**4];
  if(!front) grow(c,path,reach,4,glory?'#657431':'#77623d');
  for(let i=0;i<10;i++) {
    if((i%2===1)!==front) continue;
    const u=.08+.092*i;
    if(reach<=u)continue;
    const side=i%2?1:-1;
    const k=ease(t,.04+.079*i,.34+.069*i);
    const age=k*ease(reach,u,u+.09);
    const node=path(u);
    const dry=ease(wilt,(i%4)*.08,.76+(i%5)*.06);
    const tip=stem(c,node,side*(39-i),21-29*dry,side*6,age,2.3);
    const angle=side*(.62+age*(1.32+.28*Math.cos(i*47)));
    const fall = !glory && i%4===2 ? ease(dry,.5,.83) : 0;
    const droop = dry*Math.min(1,-.26+i*.4);
    const pos = [tip[0]+side*fall*22,tip[1]+(249-tip[1])*fall*fall];
    paintedLeaf(c,image,id,pos,angle+side*(droop-fall*1.55),78-3.7*i,age,side>0,dry);
    if(i%3===1) {
      const tendril=v=>[tip[0]+side*(34*v+Math.cos(12*v)*14-14),tip[1]-v*(49-dry*82)-Math.sin(12*v)*14];
      grow(c,tendril,age,1.65,'#8d983c');
    }
  }
  if(glory && front) {
    for (const [u,side,r,start] of [[.54,1,42,.55],[.89,-1,68,.71]]) {
      if (reach<=u) continue;
      const k=ease(t,start,start+.17);
      const tip=stem(c,path(u),side*43,30-wilt*27,-side*11,k,3);
      bloom(c,image,id,tip,r,ease(t,start+.07,start+.29),side*(.31+wilt),wilt);
    }
  }
}

function maidenhair(c,t,front,bias,wilt) {
  for(let j=0;j<5;j++){
    if ((j%2===1)!==front)continue;
    const s=[-1,1,1,-1,1][j];
    const start=[.05,.17,.27,.33,.42][j];
    const k=ease(t,start,start+.53);
    const fold=ease(wilt,.04*j,.84+.04*j);
    const point=u=>[157+s*(j*4*u+(j*18+19)*u*u+fold*(48*u*u-61*u**7))+u*12*bias,
      280-u*(250-j*23)+u**5*(36+j*4)+fold*(128-j*14)*u**3];
    const tip=grow(c,point,k,2.8,'#453c28');
    for(let i=1;i<=9;i++) {
      const u=.33+.071*i, age=ease(k,u,u+.16);
      if(!age)continue;
      const d=i%2?-1:1;
      const p=stem(c,point(u),d*(47-i*2),31-i*1.4-fold*37,0,age,1.55,'#574a31');
      leaf(c,p,d*(.2+age*.86+fold*1.62),36-i*.63,29-17*fold,age,'fan',i%2?lime:green);
      leaf(c,p,d*(.32+fold*1.88),26,16-7*fold,age,'fan',lime);
    }
    const curl=8*Math.sin(pi*k)+fold*9;
    if (curl>0) grow(c,v=>[tip[0]+curl*(1-(1-v)*Math.cos(v*9)),tip[1]-curl*(1-v)*Math.sin(v*9)],1,3,'#819330');
    leaf(c,tip,s*(1.1+fold*1.72),34,32-21*fold,ease(k,.81,1),'fan',lime);
  }
}

// A blade is a tapering ribbon. Its tip falls as the blade gains length.
function ribbon(c,x,y,dx,h,drop,w,k,colors) {
  if(k<=0)return;
  const path=new Path2D();
  const edge=(u,d)=>[x+dx*u*u*k+d*w*(1-u*u)*Math.sqrt(k),y-h*k*u+drop*k*k*u**3];
  for(let i=0;i<=18;i++)path.lineTo(...edge(i/18,1));
  for(let i=18;i>=0;i--)path.lineTo(...edge(i/18,-1));
  path.closePath();
  const g=c.createLinearGradient(x,y,x+dx*k,y-h*k);
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
  c.fillStyle=g;
  c.fill(path);
  stroke(c,path,.64,colors[0]+'84');
  grow(c,u=>edge(u,.4),1,.8,'#fcf7ae88');
}

function inflorescence(c,id,base,side,age,index,dry) {
  if(!age)return;
  if(id===20) {
    const arc=u=>[base[0]+side*(35*u+(51-64*dry)*u*u),base[1]-(106-115*dry)*u+85*u*u];
    grow(c,arc,age,3,'#75822d');
    for (let i=0;i<76;i++) {
      const u=i/76;
      if (u>=age) break;
      const a=Math.atan2(-106+115*dry+170*u,side*(35+(102-128*dry)*u));
      const d=i%2?-1:1, size=(.36+.64*Math.sin(pi*u)**.53)*ease(age,u,u+.15)*(1-dry*(i%4?.26:.8));
      local(c,arc(u),a,()=>{
        oval(c,0,d*4*size,7*size,5.7*size,['#76862b','#b1b342','#6f7925','#d4cb65'][i%4],d*.42);
        for(let j=0;j<4;j++) line(c,[0,0],[size*(7+j*3),size*d*(11+Math.cos(i*3+j)*4)],.93,'#a09735c2');
      });
    }
  } else if(id===21) {
    const plume=u=>[base[0]+side*(9*u+u*u*(46+11*dry)),base[1]-125*u+u*u*(15+106*dry)];
    grow(c,plume,age,2.8,'#b17e50');
    for(let i=0;i<116;i++){
      const u=i/116;
      if (u>=age) break;
      const [x,y]=plume(u);
      const d=i%2?-1:1;
      const k=ease(age,u,u+.24)*(.37+.63*Math.sin(pi*u)**.75);
      const rose=['#a66c60','#d7927e','#f5c1a7','#ffeadd','#e4aa9f'];
      const straw=['#977342','#cd9b69','#e9bd8a','#ffedcc','#d3a170'];
      for(let j=0;j<6;j++) {
        const curve=new Path2D();
        curve.moveTo(x,y);
        const dx=k*(side*9+d*(19+Math.sin(i*13.72+j)*13));
        const dy=k*(25+j*5+Math.sin(i*7.93)*10)*(1-dry*(.63+u*.95));
        curve.bezierCurveTo(x+d*3*k,y-dy*.59,x+dx*.91,y-dy*.76,x+dx,y-dy);
        stroke(c,curve,j<2?4:1.15,(index?rose:straw)[(i+j)%5]+'91');
        if (j>1) {
          const tip=new Path2D();
          tip.moveTo(x,y);
          tip.quadraticCurveTo(x+dx*.68,y-dy*1.18,x+dx*1.24,y-dy*1.14);
          stroke(c,tip,.62,index?'#e49894ad':'#d4a577a8');
        }
      }
    }
  } else if(id===22) {
    const tilt=(side||-1)*dry*1.85;
    const axis=u=>[base[0]+u*(side*34*Math.cos(tilt)+78*Math.sin(tilt)),
      base[1]+u*(side*34*Math.sin(tilt)-78*Math.cos(tilt))];
    grow(c,axis,age,2.4,'#a57c30');
    for(let i=0;i<19;i++) {
      const u=i/20;
      const k=ease(age,u,u+.21)*(1-dry*(i%4?.12:.92));
      if(k<=0)continue;
      const d=i%2?1:-1;
      local(c,axis(u),tilt+side*.36+d*(.49-.22*u),()=>{
        c.scale(k,k);
        oval(c,0,-9,5.5,12,wash(c,-6,6,['#85662c','#e6be63','#f8e3a1','#a67525']));
        line(c,[0,-4],[d*2,-45+4*Math.cos(i)],.88,'#ac8b43');
        line(c,[-3,0],[0,-19],1.1,'#91712b');
      });
    }
  } else {
    for(let j=0;j<11;j++) {
      const k=ease(age,j*.053,.45+j*.055);
      const dx=side*(j*2+9)+34*Math.sin(j*17.17+index);
      const spike=u=>[base[0]+dx*u,base[1]-(j*5+38)*u+u*u*(14+dry*(j*4+71))];
      grow(c,spike,k,1,'#8f9058');
      for(let i=1;i<=6;i++){
        const u=.44+i*.08;
        if(u<k) oval(c,...spike(u),2.3,4,i%2?'#aba767':'#d2b57b',dx*.012);
      }
    }
  }
}

function grass(c,id,t,front,bias,wilt) {
  const f=id-20, count=[17,39,14,58][f];
  const colors=[['#57622a','#96a23d','#c4c757'],['#4b603a','#809043','#c4b96e'],
    ['#6a692e','#b8a34d','#dcc889'],['#36564d','#649788','#b4bc88']][f];
  for(let i=0;i<count;i++) {
    if ((i%3===0)!==front) continue;
    const d=Math.sin(i*13.92+bias);
    const k=ease(t,.018+.32*i/count,.42+.42*i/count);
    const h=[191,175,179,198][f]*(.68+.48*Math.cos(i*37.29)**2);
    const dry=ease(wilt,.22*(1-Math.abs(d)),.76+(i%5)*.06);
    const drop=.17+.59*d*d;
    const curl=drop+dry*(.79+.17*Math.sin(i*7)-drop);
    ribbon(c,157+d*18,280,117*d+dry*12*Math.sin(i),h*(1-.27*dry),h*curl*(1-.27*dry),
      [6,3.2,6.8,2.1][f]*(1-dry*.28),k,colors);
  }
  const sides=[[.4,1,-1],[-1,1],[0,-1,1],[-1,.2,.8,-.44,1]][f];
  sides.forEach((s,i)=>{
    if ((i===1)!==front) return;
    const start=.12+i*.058, k=ease(t,start,[.72,.67,.68,.6][f]+i*.056);
    const dx=s*[42,37,55,72][f]+bias*14;
    const h=[214,145,151,178][f]-i*(f===0?33:14);
    const dry=ease(wilt,.065*i,.8+.05*i);
    const bow=[44,22,-18,36][f]*s*dry;
    const path=u=>[157+dx*u-dx*.29*Math.sin(pi*u)+bow*u**3,
      280-h*u+dry*[55,39,26,71][f]*u**4];
    const tip=grow(c,path,k,[4.2,3.3,3.8,1.6][f],colors[1]);
    inflorescence(c,id,tip,s,ease(t,[.46,.39,.51,.43][f]+.06*i,.88+.12*i/(sides.length-1)),i,dry);
  });
}

export function drawMeadow(c,image,id,progress,bias,front,wilt=0) {
  // Preserve the user's maturity time. Only the pace inside it varies.
  const exponent={10:1.04,11:.94,12:.88,14:.84,16:1.06,17:.93,18:.95,19:1.09,
    20:.86,21:1.1,22:.98,23:.82,24:.92,25:1.02,26:.88,27:.91}[id];
  const t=progress**exponent;
  if (!front) shoot(c,t,id,bias);
  if (id===11) forget(c,image,t,front,bias,wilt);
  else if (id===14 || id===24) trefoil(c,image,id,t,front,bias,wilt);
  else if (id===16) lily(c,image,t,front,bias,wilt);
  else if (id===18) dandelion(c,image,t,front,bias,wilt);
  else if (id>=20 && id<=23) grass(c,id,t,front,bias,wilt);
  else if (id===25 || id===26) climb(c,image,id,t,front,bias,wilt);
  else if (id===27) maidenhair(c,t,front,bias,wilt);
  else wildflower(c,image,id,t,front,bias,wilt);
}

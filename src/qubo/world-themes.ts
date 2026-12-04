export const WORLD_THEMES = [
  { id: 1, name: 'Cosmic Abyss', colors: ['#08051f','#34205f','#f18bd5'] },
  { id: 2, name: 'Mushroom Kingdom', colors: ['#102d38','#286b61','#b5df8b'] },
  { id: 3, name: 'Squid Game', colors: ['#090d18','#243c3b','#f05a91'] },
  { id: 4, name: 'Squid Game — Triangle Guard', colors: ['#0d111b','#1b2636','#34445a'] },
  { id: 5, name: 'Squid Game — Circle Guard', colors: ['#24364a','#3a536d','#5a7895'] },
  { id: 6, name: 'Stranger Things', colors: ['#100b1b','#54202b','#d94b3d'] },
  { id: 7, name: 'Game of Thrones', colors: ['#101b2a','#344b60','#b8c5ce'] },
  { id: 8, name: 'Money Heist', colors: ['#250d16','#70212c','#d84b3f'] },
  { id: 9, name: 'The Walking Dead', colors: ['#171b19','#45483c','#a99a70'] },
  { id: 10, name: 'Wednesday', colors: ['#100f1c','#30253f','#8a6da8'] },
  { id: 11, name: 'Breaking Bad', colors: ['#252a18','#68733a','#d2ad54'] },
  { id: 12, name: 'The Mandalorian', colors: ['#101b24','#405765','#b1a58a'] },
  { id: 13, name: 'Peaky Blinders', colors: ['#17191b','#41484a','#9a8061'] },
  { id: 14, name: 'Alice in Borderland', colors: ['#071c29','#17465a','#e34c68'] },
  { id: 15, name: 'Jellyfish Sky', colors: ['#151344','#4e4b91','#e5a9ee'] },
  { id: 16, name: 'Magnetic Desert', colors: ['#3b1f37','#a45a4d','#f2ca78'] },
  { id: 17, name: 'Mirror Maze', colors: ['#101d35','#52708a','#c5f5ee'] },
  { id: 18, name: 'Floating Library', colors: ['#1e1937','#68517c','#e5c28a'] },
  { id: 19, name: 'Candy Orbit', colors: ['#54265d','#b45c9e','#ffc6d9'] },
  { id: 20, name: 'Ancient Colossus', colors: ['#242c35','#666b62','#d6b77d'] },
  { id: 21, name: 'Bioluminescent Swamp', colors: ['#061f26','#164b48','#77dca2'] },
] as const;

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
function path(ctx: Ctx, points: number[][], fill: string) {
  ctx.fillStyle = fill; ctx.beginPath();
  points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath(); ctx.fill();
}
function glowDot(ctx: Ctx,x:number,y:number,r:number,color:string) {
  ctx.save();ctx.fillStyle=color;ctx.shadowColor=color;ctx.shadowBlur=18;
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.restore();
}
function stars(ctx:Ctx,w:number,h:number,t:number,count=55,color='#fff') {
  for(let i=0;i<count;i++){const x=(i*67.7)%w,y=(i*97.3)%h;ctx.globalAlpha=.35+.55*(.5+.5*Math.sin(t*1.3+i));ctx.fillStyle=i%7===0?'#b8f8ff':color;ctx.beginPath();ctx.arc(x,y,.7+(i%4)*.35,0,TAU);ctx.fill();}
  ctx.globalAlpha=1;
}
function hill(ctx:Ctx,w:number,y:number,amp:number,color:string,t:number,phase=0) {
  ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(0,y);
  for(let x=0;x<=w;x+=8)ctx.lineTo(x,y+Math.sin(x*.018+phase+t*.22)*amp+Math.sin(x*.041+phase)*amp*.3);
  ctx.lineTo(w,500);ctx.lineTo(0,500);ctx.closePath();ctx.fill();
}
export function drawWorldTheme(ctx: Ctx,w:number,h:number,time:number,id:number) {
  const theme=WORLD_THEMES[id-1]; if(!theme)return;
  const g=ctx.createLinearGradient(0,0,0,h);
  g.addColorStop(0,theme.colors[0]);g.addColorStop(.58,theme.colors[1]);g.addColorStop(1,theme.colors[2]);
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  if (id === 3) {
    // Squid Game-inspired playground: pastel stairway, pink guards, and geometric symbols.
    const haze=ctx.createRadialGradient(180,155,8,180,155,230);
    haze.addColorStop(0,'rgba(255,87,155,.22)');haze.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=haze;ctx.fillRect(0,0,w,h);
    // Distant stacked pastel playground blocks.
    const blocks=[['#e9a4bb',-18,248,112,178],['#f0c77e',76,216,105,210],['#9b8acb',222,235,156,190]];
    blocks.forEach(([color,x,y,bw,bh])=>{ctx.fillStyle=String(color);ctx.fillRect(Number(x),Number(y),Number(bw),Number(bh));ctx.fillStyle='rgba(255,255,255,.13)';ctx.fillRect(Number(x)+8,Number(y)+8,Number(bw)-16,8);});
    // Long candy-colored stairway receding into the distance.
    ctx.save();ctx.translate(180,300);ctx.rotate(-.08);
    for(let i=0;i<8;i++){const y=i*17;ctx.fillStyle=i%2?'#e7a5bc':'#f1c987';ctx.fillRect(-120+i*8,y,240-i*16,13);ctx.fillStyle='rgba(20,18,35,.28)';ctx.fillRect(-120+i*8,y+11,240-i*16,3);}
    ctx.restore();
    // Guard silhouettes in pink uniforms with black geometric masks.
    for(let i=0;i<3;i++){const x=48+i*132+(i===1?10:0),y=170+(i%2)*18;
      ctx.fillStyle='#ed4b83';ctx.fillRect(x-13,y+24,26,63);ctx.fillStyle='#53647a';ctx.beginPath();ctx.arc(x,y+12,15,0,TAU);ctx.fill();
      ctx.fillStyle='#10121b';ctx.fillRect(x-10,y+5,20,13);
      ctx.strokeStyle='#f7d8e5';ctx.lineWidth=2;ctx.strokeRect(x-5,y+8,10,7);
      ctx.fillStyle='#10121b';ctx.beginPath();if(i===0){ctx.arc(x,y+12,5,0,TAU);}else if(i===1){ctx.moveTo(x,y+6);ctx.lineTo(x-6,y+17);ctx.lineTo(x+6,y+17);ctx.closePath();}else{ctx.fillRect(x-5,y+7,10,10);}ctx.fill();
    }
    // Floating circle, triangle and square emblems.
    ctx.save();ctx.globalAlpha=.9;ctx.strokeStyle='#ff9bbb';ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(180,82,17,0,TAU);ctx.stroke();
    ctx.beginPath();ctx.moveTo(132,128);ctx.lineTo(151,94);ctx.lineTo(170,128);ctx.closePath();ctx.stroke();
    ctx.strokeRect(203,97,30,30);ctx.restore();
    // Tiny overhead lights.
    for(let i=0;i<7;i++){const x=22+i*53;ctx.strokeStyle='rgba(255,225,236,.45)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,35);ctx.stroke();glowDot(ctx,x,38,3,'#ffd9e7');}
    ctx.restore();
    return;
  }
  ctx.save();
  switch(id) {
    case 1: { // a giant black-hole lens bending star streams
      const neb=ctx.createRadialGradient(180,185,12,180,185,180);neb.addColorStop(0,'#090817');neb.addColorStop(.38,'rgba(91,44,150,.7)');neb.addColorStop(1,'rgba(20,8,50,0)');
      ctx.fillStyle=neb;ctx.fillRect(0,0,w,h);ctx.save();ctx.translate(180,175);ctx.rotate(time*.08);
      for(let k=0;k<4;k++){ctx.strokeStyle=['#ff9bdf','#8beaff','#c6a0ff','#ffe4a8'][k];ctx.lineWidth=2+k;ctx.beginPath();ctx.ellipse(0,0,75+k*20,24+k*8,k*.3,0,TAU);ctx.stroke();}
      ctx.fillStyle='#02020b';ctx.beginPath();ctx.arc(0,0,34,0,TAU);ctx.fill();ctx.restore();stars(ctx,w,h,time,95);
      break;
    }
    case 2: { // enormous spotted caps and curled stems
      for(let i=0;i<7;i++){const x=22+i*54,base=355+(i%3)*15,cap=75+(i%3)*14;
        ctx.fillStyle='#e7d8b7';ctx.fillRect(x-5,base-cap,10,cap);
        ctx.fillStyle=['#e95e77','#f2a64e','#a78be8'][i%3];ctx.beginPath();ctx.ellipse(x,base-cap,25+(i%2)*8,13,0,Math.PI,TAU);ctx.quadraticCurveTo(x+24,base-cap+17,x,base-cap+12);ctx.quadraticCurveTo(x-24,base-cap+17,x-25,base-cap);ctx.fill();
        for(let d=0;d<5;d++)glowDot(ctx,x-15+d*7,base-cap-4+(d%2)*3,2,'#fff0c8');
      }hill(ctx,w,375,12,'#123c3b',time);
      break;
    }
    case 3: { // alien lava ocean with drifting obsidian plates and geysers
      ctx.fillStyle='#111b28';ctx.fillRect(0,0,w,h);
      const orb=ctx.createRadialGradient(180,275,28,180,275,190);
      orb.addColorStop(0,'#ffd77a');orb.addColorStop(.28,'#f47735');orb.addColorStop(.62,'#8e3c35');orb.addColorStop(1,'#17202b');
      ctx.fillStyle=orb;ctx.beginPath();ctx.ellipse(180,310,230,135,0,Math.PI,TAU);ctx.fill();
      ctx.save();ctx.translate(180,310);ctx.rotate(-.08);
      for(let i=0;i<7;i++){const x=-190+i*63,y=-25+(i%3)*17;
        path(ctx,[[x-27,y],[x-8,y-25-(i%2)*12],[x+24,y-18],[x+37,y+5],[x+8,y+18],[x-22,y+12]],i%2?'#253442':'#35404a');
        ctx.strokeStyle='#ffb34e';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-8,y+7);ctx.lineTo(x+2,y-8);ctx.lineTo(x+15,y-2);ctx.stroke();
      }ctx.restore();
      for(let i=0;i<4;i++){const x=42+i*91,phase=time*1.6+i;
        ctx.strokeStyle='rgba(255,185,91,.9)';ctx.lineWidth=4;ctx.shadowColor='#ff7138';ctx.shadowBlur=16;
        ctx.beginPath();ctx.moveTo(x,290);ctx.bezierCurveTo(x-18,235+Math.sin(phase)*12,x+20,205,x+Math.sin(phase)*13,155);ctx.stroke();
        glowDot(ctx,x+Math.sin(phase)*13,150,4,'#ffe7a0');
      }
      ctx.shadowBlur=0;stars(ctx,w,h,time,38,'#f7d8b0');break;
    }
    case 4: { // triangle-guard playground: warm coral staircases and angular arena walls
      ctx.fillStyle='#101522';ctx.fillRect(0,0,w,h);
      const glow=ctx.createRadialGradient(180,170,8,180,170,220);
      glow.addColorStop(0,'rgba(125,145,170,.08)');glow.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
      for(let i=0;i<6;i++){
        const x=-25+i*72, y=115+(i%2)*35;
        path(ctx,[[x,350],[x+22,y],[x+48,y+28],[x+70,350]],i%2?'#29364a':'#3b4a60');
        ctx.fillStyle='rgba(255,220,190,.18)';ctx.fillRect(x+23,y+42,5,170);
      }
      ctx.save();ctx.translate(180,270);ctx.rotate(-.12);
      for(let i=0;i<9;i++){
        ctx.fillStyle=i%2?'#46566d':'#303d53';
        ctx.fillRect(-130+i*9,i*17,260-i*18,13);
        ctx.fillStyle='rgba(35,10,27,.35)';ctx.fillRect(-130+i*9,i*17+11,260-i*18,3);
      }
      ctx.restore();
      // Single-triangle insignia and angular guard silhouettes.
      ctx.strokeStyle='#71829a';ctx.lineWidth=4;
      for(let i=0;i<3;i++){const x=65+i*112;ctx.beginPath();ctx.moveTo(x,65);ctx.lineTo(x-17,96);ctx.lineTo(x+17,96);ctx.closePath();ctx.stroke();}
      for(let i=0;i<5;i++){const x=22+i*78;ctx.fillStyle='#3b4b63';ctx.fillRect(x,325,24,76);ctx.fillStyle='#11121a';ctx.beginPath();ctx.arc(x+12,315,14,0,TAU);ctx.fill();ctx.strokeStyle='#8998ad';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+12,308);ctx.lineTo(x+4,322);ctx.lineTo(x+20,322);ctx.closePath();ctx.stroke();}
      for(let i=0;i<12;i++)glowDot(ctx,(i*59)%w,(i*83+time*5)%h,1.8,'#667b96');
      break;
    }
    case 5: { // circle-guard arena: brighter slate-blue corridors, round portals and soft cyan lights
      ctx.fillStyle='#24364a';ctx.fillRect(0,0,w,h);
      const pool=ctx.createRadialGradient(180,205,12,180,205,230);
      pool.addColorStop(0,'rgba(165,198,225,.19)');pool.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=pool;ctx.fillRect(0,0,w,h);
      for(let i=0;i<5;i++){
        const x=35+i*78,y=145+(i%2)*72;
        ctx.strokeStyle=i%2?'#4c6882':'#587792';ctx.lineWidth=12;
        ctx.beginPath();ctx.arc(x,y,34+(i%2)*9,0,TAU);ctx.stroke();
        ctx.strokeStyle='rgba(190,210,229,.38)';ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(x,y,34+(i%2)*9,0,TAU);ctx.stroke();
      }
      // Layered circular arena platforms and luminous round guard marks.
      for(let i=0;i<4;i++){
        const y=295+i*29;
        ctx.fillStyle=i%2?'#354f69':'#405e79';
        ctx.beginPath();ctx.ellipse(180,y,190-i*24,25,0,0,TAU);ctx.fill();
        ctx.strokeStyle='#8ba7c2';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(180,y,190-i*24,25,0,0,TAU);ctx.stroke();
      }
      for(let i=0;i<7;i++){
        const x=25+i*52;
        ctx.fillStyle='#f06a98';ctx.beginPath();ctx.arc(x,78+(i%2)*18,8,0,TAU);ctx.fill();
        ctx.strokeStyle='#bfd0e1';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,78+(i%2)*18,14,0,TAU);ctx.stroke();
      }
      for(let i=0;i<18;i++)glowDot(ctx,(i*47)%w,(i*71+time*7)%h,2,'#c0d8ee');
      break;
    }
    case 6: { // Stranger Things: a stormy red rift, dark pines and a strange parallel-world glow
          const rift=ctx.createRadialGradient(180,205,8,180,205,205);
          rift.addColorStop(0,'rgba(230,55,48,.42)');rift.addColorStop(1,'rgba(12,7,18,0)');
          ctx.fillStyle=rift;ctx.fillRect(0,0,w,h);
          for(let i=0;i<13;i++){const x=i*31-8,hh=90+(i*47)%150;ctx.fillStyle=i%2?'#171a25':'#20202a';ctx.beginPath();ctx.moveTo(x-17,390);ctx.lineTo(x,390-hh);ctx.lineTo(x+17,390);ctx.fill();}
          ctx.strokeStyle='#c7433d';ctx.lineWidth=3;ctx.shadowColor='#e43e38';ctx.shadowBlur=18;
          ctx.beginPath();ctx.moveTo(180,0);for(let y=0;y<=390;y+=18)ctx.lineTo(180+Math.sin(y*.045+time)*42,y);ctx.stroke();ctx.shadowBlur=0;
          for(let i=0;i<7;i++){const x=28+i*51;ctx.strokeStyle='rgba(236,82,70,.7)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,25);ctx.lineTo(x,62);ctx.stroke();glowDot(ctx,x,66,3,'#ff7463');}
          stars(ctx,w,h,time,30,'#f3c6b7');break;
        }
    case 7: { // Game of Thrones: distant ice wall, rugged castles and a cold northern sky
          const moon=ctx.createRadialGradient(285,85,5,285,85,60);moon.addColorStop(0,'#e6edf0');moon.addColorStop(1,'rgba(190,215,230,0)');
          ctx.fillStyle=moon;ctx.fillRect(0,0,w,h);
          path(ctx,[[0,270],[35,185],[72,245],[118,135],[155,255],[210,160],[255,245],[310,175],[360,260],[360,420],[0,420]],'#26394a');
          ctx.fillStyle='#8296a4';ctx.fillRect(0,295,w,105);
          for(let i=0;i<6;i++){const x=18+i*61,hh=75+(i%3)*27;ctx.fillStyle='#172633';ctx.fillRect(x,300-hh,43,hh);ctx.fillRect(x-5,295-hh,53,9);for(let j=0;j<3;j++)ctx.fillRect(x+5+j*15,286-hh,7,12);}
          ctx.strokeStyle='rgba(221,238,245,.75)';ctx.lineWidth=2;for(let i=0;i<28;i++){const x=(i*47+time*8)%w,y=(i*71+time*13)%h;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-5,y+12);ctx.stroke();}
          break;
        }
    case 8: { // Money Heist: red-lit vault corridor, bank columns and a theatrical mask motif
          ctx.fillStyle='rgba(210,35,48,.18)';ctx.fillRect(0,0,w,h);
          for(let i=0;i<6;i++){const x=18+i*65;ctx.fillStyle=i%2?'#4b2029':'#642630';ctx.fillRect(x,95,42,270);ctx.fillStyle='#a94a4b';ctx.fillRect(x+7,105,5,245);}
          ctx.fillStyle='#160f17';ctx.fillRect(0,325,w,95);
          ctx.strokeStyle='#ef6258';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(0,325);ctx.lineTo(w,325);ctx.stroke();
          ctx.save();ctx.translate(180,185);ctx.fillStyle='#d9c6a9';ctx.beginPath();ctx.ellipse(0,0,43,57,0,0,TAU);ctx.fill();
          ctx.fillStyle='#211a1b';ctx.beginPath();ctx.ellipse(-15,-8,7,11,0,0,TAU);ctx.ellipse(15,-8,7,11,0,0,TAU);ctx.fill();
          ctx.strokeStyle='#6b3434';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-15,25);ctx.quadraticCurveTo(0,34,15,25);ctx.stroke();ctx.restore();
          for(let i=0;i<5;i++){ctx.fillStyle='rgba(255,83,75,.22)';ctx.fillRect(i*82,0,22,h);}
          break;
        }
    case 9: { // The Walking Dead: abandoned city skyline, cracked road and drifting ash
          ctx.fillStyle='#252a26';ctx.fillRect(0,0,w,h);
          for(let i=0;i<9;i++){const x=i*43-5,hh=90+(i*59)%170;ctx.fillStyle=i%2?'#353b36':'#41443c';ctx.fillRect(x,285-hh,35,hh);ctx.fillStyle='#171d1a';for(let y=300-hh;y<280;y+=24)for(let xx=x+7;xx<x+30;xx+=13)ctx.fillRect(xx,y,5,9);}
          ctx.fillStyle='#202522';ctx.beginPath();ctx.moveTo(0,420);ctx.lineTo(125,300);ctx.lineTo(235,300);ctx.lineTo(w,420);ctx.fill();
          ctx.strokeStyle='#8c8a75';ctx.lineWidth=3;ctx.setLineDash([18,16]);ctx.beginPath();ctx.moveTo(180,330);ctx.lineTo(180,420);ctx.stroke();ctx.setLineDash([]);
          for(let i=0;i<28;i++){const x=(i*61+Math.sin(time+i)*13)%w,y=(i*79+time*6)%h;glowDot(ctx,x,y,1.3,'#c2b89a');}
          break;
        }
    case 10: { // Wednesday: gothic academy, violet moon and pointed iron gates
          const moon=ctx.createRadialGradient(180,110,5,180,110,95);moon.addColorStop(0,'rgba(190,166,220,.45)');moon.addColorStop(1,'rgba(70,48,90,0)');
          ctx.fillStyle=moon;ctx.fillRect(0,0,w,h);
          for(let i=0;i<7;i++){const x=10+i*55,hh=120+(i%3)*45;ctx.fillStyle='#201a2c';ctx.fillRect(x,340-hh,38,hh);path(ctx,[[x-5,340-hh],[x+19,300-hh],[x+43,340-hh]],'#34283f');}
          ctx.strokeStyle='#8f78a9';ctx.lineWidth=3;for(let i=0;i<9;i++){const x=15+i*42;ctx.beginPath();ctx.moveTo(x,250);ctx.lineTo(x,390);ctx.stroke();path(ctx,[[x-6,250],[x,232],[x+6,250]],'#8f78a9');}
          ctx.fillStyle='#171320';ctx.fillRect(0,390,w,30);stars(ctx,w,h,time,45,'#d7c6ec');break;
        }
    case 11: { // Breaking Bad: desert mesa, distant industrial tanks and a hazy chemical glow
          const sun=ctx.createRadialGradient(280,155,8,280,155,115);sun.addColorStop(0,'rgba(225,187,86,.48)');sun.addColorStop(1,'rgba(120,115,48,0)');
          ctx.fillStyle=sun;ctx.fillRect(0,0,w,h);
          hill(ctx,w,270,24,'#555b38',time,.8);hill(ctx,w,320,18,'#39432d',time,2);
          for(let i=0;i<5;i++){const x=22+i*78,y=250+(i%2)*18;ctx.fillStyle='#8b9360';ctx.fillRect(x,y,30,95);ctx.beginPath();ctx.ellipse(x+15,y,15,6,0,0,TAU);ctx.fill();ctx.strokeStyle='#c4b56d';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+15,y+10);ctx.lineTo(x+15,y+82);ctx.stroke();}
          ctx.strokeStyle='rgba(224,195,103,.5)';ctx.lineWidth=2;for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(0,365+i*9);ctx.lineTo(w,365+i*9);ctx.stroke();}
          break;
        }
    case 12: { // The Mandalorian: twin suns over a desert planet and a distant starship silhouette
          for(let i=0;i<2;i++){const x=250+i*55,y=100+i*24;const sun=ctx.createRadialGradient(x,y,4,x,y,60);sun.addColorStop(0,'#f4d7a1');sun.addColorStop(1,'rgba(210,155,95,0)');ctx.fillStyle=sun;ctx.fillRect(x-65,y-65,130,130);}
          hill(ctx,w,280,20,'#655b4b',time,.4);hill(ctx,w,335,15,'#343c40',time,2);
          ctx.fillStyle='#171f26';ctx.beginPath();ctx.moveTo(75,175);ctx.lineTo(145,162);ctx.lineTo(180,145);ctx.lineTo(215,162);ctx.lineTo(285,175);ctx.lineTo(250,187);ctx.lineTo(110,187);ctx.closePath();ctx.fill();
          ctx.fillRect(169,135,22,18);ctx.strokeStyle='#9caeb2';ctx.lineWidth=2;ctx.stroke();
          for(let i=0;i<20;i++)glowDot(ctx,(i*67)%w,(i*83)%210,1.2,'#d7e1df');break;
        }
    case 13: { // Peaky Blinders: foggy industrial Birmingham rooftops, brick chimneys and gas lamps
          ctx.fillStyle='rgba(190,195,188,.12)';ctx.fillRect(0,0,w,h);
          for(let i=0;i<10;i++){const x=i*38-4,hh=100+(i*37)%120;ctx.fillStyle=i%2?'#30383a':'#3c4140';ctx.fillRect(x,320-hh,34,hh);ctx.fillStyle='#20282a';ctx.fillRect(x+5,300-hh,8,28);ctx.fillRect(x+22,290-hh,7,34);}
          ctx.strokeStyle='#a28c6b';ctx.lineWidth=3;for(let i=0;i<4;i++){const x=45+i*92;ctx.beginPath();ctx.moveTo(x,190);ctx.lineTo(x,330);ctx.stroke();glowDot(ctx,x,198,5,'#e5c58b');}
          hill(ctx,w,360,7,'#222b2e',time);
          for(let i=0;i<18;i++){const x=(i*59+time*3)%w,y=(i*47)%h;ctx.fillStyle='rgba(215,220,215,.12)';ctx.beginPath();ctx.arc(x,y,8+(i%3)*4,0,TAU);ctx.fill();}
          break;
        }
    case 14: { // Alice in Borderland: deserted neon Tokyo crossing and a giant glowing playing card
          ctx.fillStyle='#071824';ctx.fillRect(0,0,w,h);
          for(let i=0;i<8;i++){const x=i*49-8,hh=110+(i*43)%150;ctx.fillStyle=i%2?'#123246':'#1a3b4d';ctx.fillRect(x,300-hh,39,hh);for(let y=310-hh;y<290;y+=22)ctx.fillStyle='#64a7b3',ctx.fillRect(x+8,y,5,8);}
          ctx.strokeStyle='rgba(91,204,218,.65)';ctx.lineWidth=7;for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(0,330+i*13);ctx.lineTo(w,330+i*13);ctx.stroke();}
          ctx.save();ctx.translate(180,175);ctx.rotate(-.08);ctx.fillStyle='#d9e3df';ctx.fillRect(-28,-43,56,86);ctx.fillStyle='#d84c68';ctx.font='bold 30px sans-serif';ctx.fillText('♥',-14,12);ctx.restore();
          for(let i=0;i<12;i++)glowDot(ctx,(i*71+time*8)%w,(i*53)%260,2,'#83eaf0');break;
        }
    case 15: { // giant jellyfish with trailing luminous tentacles
      for(let i=0;i<6;i++){const x=28+i*61,y=120+(i%3)*60,r=20+(i%3)*8;ctx.save();ctx.shadowColor='#a9eaff';ctx.shadowBlur=20;ctx.fillStyle=i%2?'rgba(130,178,255,.65)':'rgba(242,151,255,.62)';ctx.beginPath();ctx.arc(x,y,r,Math.PI,TAU);ctx.lineTo(x+r,y+5);ctx.quadraticCurveTo(x,y+18,x-r,y+5);ctx.fill();ctx.strokeStyle='#d6d5ff';ctx.lineWidth=2;for(let k=0;k<4;k++){ctx.beginPath();ctx.moveTo(x-r/2+k*r/3,y+4);ctx.bezierCurveTo(x-r+k*5,y+65,x+r,y+65,x-r/2+k*r/3+Math.sin(time+k)*10,y+100);ctx.stroke();}ctx.restore();}
      stars(ctx,w,h,time,35);break;
    }
    case 16: { // wind-carved dunes crossed by levitating iron shards
      for(let l=0;l<4;l++)hill(ctx,w,265+l*35,14+l*5,['#dca46e','#bd795d','#87566a','#533b58'][l],time,l*2);
      for(let i=0;i<9;i++){const x=(i*51+time*7)%w,y=120+(i*43)%190;ctx.save();ctx.translate(x,y);ctx.rotate(time*.25+i);path(ctx,[[0,-24],[7,-5],[0,25],[-7,-5]],'#b8c9d1');ctx.restore();}
      break;
    }
    case 17: { // repeated reflective glass corridors and floor reflections
      for(let i=0;i<7;i++){const x=i*58-20;path(ctx,[[180,70],[x,0],[x+35,0],[180,70]],'rgba(188,241,245,.25)');ctx.strokeStyle='#c9f8f2';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(180,360);ctx.stroke();ctx.beginPath();ctx.moveTo(x+35,0);ctx.lineTo(180,360);ctx.stroke();}
      ctx.fillStyle='rgba(180,240,240,.12)';ctx.fillRect(0,355,w,65);for(let i=0;i<10;i++){ctx.strokeStyle='rgba(220,255,250,.35)';ctx.beginPath();ctx.moveTo(i*40,360);ctx.lineTo(180+(i-5)*65,420);ctx.stroke();}break;
    }
    case 18: { // floating books and a grand arched library
      ctx.strokeStyle='#e8ca91';ctx.lineWidth=8;ctx.beginPath();ctx.arc(180,210,110,Math.PI,TAU);ctx.lineTo(290,380);ctx.moveTo(70,210);ctx.lineTo(70,380);ctx.stroke();
      for(let i=0;i<8;i++){const x=(i*57+time*7)%w,y=80+(i*61)%250;ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(time+i)*.18);ctx.fillStyle=i%2?'#bd8a55':'#7c6eae';ctx.fillRect(-17,-12,34,24);ctx.fillStyle='#f4dba4';ctx.fillRect(-12,-8,24,2);ctx.restore();}break;
    }
    case 19: { // candy-colored orbiting planets and lollipop stems
      ctx.save();ctx.translate(180,190);for(let i=0;i<5;i++){ctx.rotate(TAU/5+time*.04);ctx.fillStyle=['#ff8fc8','#8ee8ed','#ffe18e','#b9a1ff','#a6ec9a'][i];ctx.beginPath();ctx.arc(100,0,19,0,TAU);ctx.fill();ctx.strokeStyle='rgba(255,255,255,.7)';ctx.beginPath();ctx.moveTo(100,18);ctx.lineTo(110,55);ctx.stroke();}ctx.fillStyle='#ffe0ef';ctx.beginPath();ctx.arc(0,0,42,0,TAU);ctx.fill();ctx.restore();stars(ctx,w,h,time,24,'#ffe9fa');break;
    }
    case 20: { // ancient giant stone face emerging from ruins
      for(let i=0;i<7;i++){const x=i*57-5,hh=60+(i*37)%95;ctx.fillStyle='#777b70';ctx.fillRect(x,355-hh,42,hh+65);ctx.fillStyle='#b6a77e';ctx.fillRect(x-4,350-hh,50,8);}
      ctx.fillStyle='#a59b83';ctx.beginPath();ctx.ellipse(180,205,74,112,0,0,TAU);ctx.fill();ctx.fillStyle='#343b3c';ctx.beginPath();ctx.ellipse(150,185,12,7,0,0,TAU);ctx.ellipse(210,185,12,7,0,0,TAU);ctx.fill();ctx.strokeStyle='#45413a';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(150,245);ctx.quadraticCurveTo(180,265,210,245);ctx.stroke();break;
    }
    case 21: { // glowing swamp pools, twisted roots and fireflies
      for(let i=0;i<8;i++){const x=i*52-20;ctx.strokeStyle='#315d4c';ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+35,110,x-35,230,x+15,420);ctx.stroke();ctx.fillStyle='#387d5d';ctx.beginPath();ctx.ellipse(x+18,160,25,9,Math.sin(time+i),0,TAU);ctx.fill();}
      hill(ctx,w,340,15,'#123d3b',time);ctx.fillStyle='rgba(53,255,190,.35)';for(let i=0;i<5;i++){ctx.beginPath();ctx.ellipse(i*82+25,380,34,8,0,0,TAU);ctx.fill();}
      for(let i=0;i<32;i++)glowDot(ctx,(i*73+Math.sin(time+i)*14)%w,(i*53-time*(3+i%3)+500)%h,1.5+(i%2),'#a6ff9c');break;
    }
  }
  ctx.restore();
  const vignette=ctx.createLinearGradient(0,h*.55,0,h);vignette.addColorStop(0,'rgba(0,0,0,0)');vignette.addColorStop(1,'rgba(0,0,0,.2)');ctx.fillStyle=vignette;ctx.fillRect(0,0,w,h);
}

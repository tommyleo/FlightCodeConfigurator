(()=>{
  const canvas=document.getElementById("quadModel"),ctx=canvas.getContext("2d");
  /* Neutral/reset view: almost directly behind, with only a small elevation. */
  const cameraYaw=0,cameraElevation=.16,cameraDistance=6.4,focal=6.8;
  let lastQuaternion=[1,0,0,0];

  const project=(p,w,h,q)=>{
    let [x,y,z]=FlightCodeQuadMath.rotateSceneVector(p,q),c=Math.cos(cameraYaw),s=Math.sin(cameraYaw);
    [x,y]=[c*x-s*y,s*x+c*y];
    c=Math.cos(cameraElevation);s=Math.sin(cameraElevation);
    const vy=c*y+s*z,vz=-s*y+c*z,scale=focal/(cameraDistance+vy);
    const unit=Math.min(w,h)*.18;
    return {x:w/2+x*unit*scale,y:h*.53-vz*unit*scale,depth:vy,scale};
  };
  const face=(points,fill,stroke="#78919c",width=1)=>({points,fill,stroke,width});
  const prism=(outline,z0,z1,fill,top)=>{
    const faces=[];
    faces.push(face(outline.map(([x,y])=>[x,y,z1]),top||fill));
    for(let i=0;i<outline.length;i++){
      const a=outline[i],b=outline[(i+1)%outline.length];
      faces.push(face([[a[0],a[1],z0],[b[0],b[1],z0],[b[0],b[1],z1],[a[0],a[1],z1]],fill));
    }
    return faces;
  };
  const shell=(outline,crown,z0,z1,z2,[side,bevel,top,rim])=>{
    const bottom=outline.map(([x,y])=>[x,y,z0]);
    const shoulder=outline.map(([x,y])=>[x,y,z1]);
    const deck=crown.map(([x,y])=>[x,y,z2]);
    const faces=[
      face(bottom.slice().reverse(),side,rim,.8),
      face(deck,top,rim,.8)
    ];
    for(let i=0;i<outline.length;i++){
      const j=(i+1)%outline.length;
      faces.push(face([bottom[i],bottom[j],shoulder[j],shoulder[i]],side,side,.6));
      faces.push(face([shoulder[i],shoulder[j],deck[j],deck[i]],bevel,bevel,.6));
    }
    return faces.map(surface=>({...surface,cullBack:true}));
  };
  const arm=(x,y)=>{
    const axis=Math.atan2(y,x);
    const arc=(cx,cy,r,start)=>Array.from({length:9},(_,i)=>{
      const angle=axis+start+Math.PI*i/8;
      return [cx+r*Math.cos(angle),cy+r*Math.sin(angle)];
    });
    const outline=inset=>[
      ...arc(x,y,.23-inset,-Math.PI/2),
      ...arc(0,0,.24-inset,Math.PI/2)
    ];
    return shell(outline(0),outline(.055),-.12,.015,.12,
      ["#132b36","#355762","#567d89","#85a9b3"]);
  };
  const roundedOutline=(outline,cut)=>outline.flatMap(([x,y],i)=>{
    const previous=outline[(i+outline.length-1)%outline.length];
    const next=outline[(i+1)%outline.length];
    return Array.from({length:5},(_,step)=>{
      const t=step/4;
      return [
        x+cut*((1-t)**2*(previous[0]-x)+t*t*(next[0]-x)),
        y+cut*((1-t)**2*(previous[1]-y)+t*t*(next[1]-y))
      ];
    });
  });
  const cylinder=(cx,cy,z0,z1,r,segments=14)=>{
    const ring=Array.from({length:segments},(_,i)=>[cx+Math.cos(i*Math.PI*2/segments)*r,cy+Math.sin(i*Math.PI*2/segments)*r]);
    return prism(ring,z0,z1,"#e7eef0","#ffffff");
  };
  const blade=(cx,cy,z,angle,color)=>{
    const length=.74,width=.11,outline=color==="#49df8b"?"#a2ffca":"#fff3a8";
    const half=[[.04,-.18],[.2,-.48],[.64,-1],[.88,-.82],[1,-.24],[.97,.12],[.82,.48],[.36,.42],[.08,.2]];
    const transform=(points,rotation)=>{
      const c=Math.cos(rotation),s=Math.sin(rotation);
      return points.map(([u,v])=>{
        const x=u*length,y=v*width;
        return [cx+x*c-y*s,cy+x*s+y*c,z];
      });
    };
    return [face(transform(half,angle),color,outline,1.25),face(transform(half,angle+Math.PI),color,outline,1.25)];
  };
  function scene(){
    const faces=[];
    /* Viewed from above: M4/M2 front, M3/M1 rear (Quad X motor order). */
    const motors=[[-1.48,1.42,4],[1.48,1.42,2],[-1.48,-1.42,3],[1.48,-1.42,1]];
    motors.forEach(([x,y])=>faces.push(...arm(x,y)));
    const bodyBase=roundedOutline([[-.52,-.62],[.52,-.62],[.62,.46],[.38,.68],[0,.8],[-.38,.68],[-.62,.46]],.28);
    const bodyCrown=bodyBase.map(([x,y])=>[x*.78,y*.82]);
    faces.push(...shell(bodyBase,bodyCrown,-.2,.035,.25,
      ["#13232d","#294853","#466773","#7d9ca7"]));
    motors.forEach(([x,y])=>{
      faces.push(...cylinder(x,y,.02,.26,.23));
      faces.push(...blade(x,y,.3,(x*y>0?.28:-.28),y<0?"#49df8b":"#ffd83d"));
    });
    return {faces,motors};
  }
  const model=scene();
  function draw(q=lastQuaternion){
    lastQuaternion=q;
    const rect=canvas.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
    if(canvas.width!==Math.round(rect.width*dpr)||canvas.height!==Math.round(rect.height*dpr)){
      canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,rect.width,rect.height);
    const rendered=[];
    for(const surface of model.faces){
      const p=surface.points.map(v=>project(v,rect.width,rect.height,q));
      if(surface.cullBack){
        const area=p.reduce((sum,point,i)=>{
          const next=p[(i+1)%p.length];
          return sum+point.x*next.y-next.x*point.y;
        },0);
        if(area<=0)continue;
      }
      const depth=p.reduce((sum,point)=>sum+point.depth,0)/p.length;
      rendered.push({...surface,p,depth});
    }
    rendered.sort((a,b)=>b.depth-a.depth);
    rendered.forEach(f=>{ctx.beginPath();ctx.moveTo(f.p[0].x,f.p[0].y);f.p.slice(1).forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();ctx.fillStyle=f.fill;ctx.fill();ctx.strokeStyle=f.stroke;ctx.lineWidth=f.width;ctx.stroke();});
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="800 11px monospace";
    model.motors.forEach(([x,y,label])=>{const p=project([x,y,.28],rect.width,rect.height,q);ctx.fillStyle="#0a171c";ctx.fillText(label,p.x,p.y);});
    const fc=project([0,0,.23],rect.width,rect.height,q);ctx.fillStyle="#eaffff";ctx.font="900 15px monospace";ctx.fillText("FC",fc.x,fc.y);
    const nose=project([0,.92,.26],rect.width,rect.height,q);ctx.fillStyle="#ff8a42";ctx.beginPath();ctx.arc(nose.x,nose.y,3.5,0,Math.PI*2);ctx.fill();
  }
  window.addEventListener("resize",()=>draw());
  window.quadRenderer={render:draw,reset:()=>draw([1,0,0,0])};
  requestAnimationFrame(()=>draw());
})();

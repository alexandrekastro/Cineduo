'use strict';

function shuffledMovies(movies){
  const copy=movies.slice();
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}

function wheelAngle(index,count){
  return -360*(index+.5)/count;
}

function normalizeDegrees(angle){
  return (angle%360+360)%360;
}

function wheelIndex(angle,count){
  // The top pointer is fixed. The slices move clockwise underneath it.
  return Math.floor(normalizeDegrees(-angle)*count/360);
}

function spinAngle(start,target,t,reduced){
  const travel=(reduced?360:1800)+normalizeDegrees(target-start);
  return start+travel*(1-(1-t)**3);
}

// Two staggered rows for ten capsules. Positions are sorted along the rail
// so the arrow keys and tapping a capsule both aim at the same target.
function capsuleSlots(count){
  if(!count)return [];
  const columns=Math.min(count,Math.max(6,Math.ceil(Math.sqrt(count*3))));
  const rows=Math.ceil(count/columns);
  const radius=Math.min(38,245/(columns+.5),93/rows);
  const spacing=radius*2.08;
  return Array.from({length:count},(_,i)=>{
    const row=Math.floor(i/columns);
    const length=Math.min(columns,count-row*columns);
    const shift=rows>1?(row%2?.25:-.25):0;
    return {x:300+spacing*(i%columns+Math.floor((columns-length)/2)-(columns-1)/2+shift),
      y:373-radius-row*spacing*.90,radius};
  }).sort((a,b)=>a.x-b.x||a.y-b.y);
}

const drawGame=(()=>{
  const stage=()=>$('draw-stage');
  const play=()=>$('draw-play');
  const message=()=>$('draw-message');
  const colors=['#ffca42','#4271ca','#ff7976','#217773','#e6adff','#4e478d','#89e6ce'];
  let frame=0, busy=false;

  function stop(){
    cancelAnimationFrame(frame);
    document.removeEventListener('keydown',keys);
    busy=false;
  }

  function animate(duration,paint,done,reducedDuration=0){
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduced)duration=reducedDuration;
    let start;
    function step(now){
      start??=now;
      const t=duration?Math.min(1,(now-start)/duration):1;
      paint(t,reduced);
      if(t<1)frame=requestAnimationFrame(step);
      else done();
    }
    frame=requestAnimationFrame(step);
  }

  function lock(value){
    busy=value;
    play().disabled=value;
    $('draw-pool').classList.toggle('locked',value);
    $('draw-pool').inert=value;
    $('claw-left').disabled=$('claw-right').disabled=value;
  }

  function win(movie){
    lock(false);
    const src=posterUrl(movie.poster);
    message().innerHTML=`<div class="draw-winner">
      ${src?`<img src="${h(src)}" alt="">`:''}
      <div><small>★ FILME DA NOITE ★</small>
        <strong>${h(movie.title)}${movie.year?' ('+h(movie.year)+')':''}</strong></div>
      ${movie.imdb_id?`<a class="btn ghost" href="https://www.imdb.com/title/${h(movie.imdb_id)}/" target="_blank" rel="noopener noreferrer">IMDb ↗</a>`:''}
    </div>`;
    play().textContent='Jogar de novo';
    if(message().getBoundingClientRect().bottom>window.innerHeight){
      message().parentElement.scrollIntoView({block:'nearest'});
    }
    document.querySelectorAll('#draw-list .is-winner').forEach(row=>row.classList.remove('is-winner'));
    document.querySelector(`[data-remove="${movie.id}"]`)?.closest('.draw-film').classList.add('is-winner');
  }

  function wheel(movies){
    const count=movies.length;
    const point=degrees=>{
      const radians=degrees*Math.PI/180;
      return [164*Math.cos(radians),164*Math.sin(radians)].join(' ');
    };
    const wedges=movies.map((movie,i)=>{
      const from=i*360/count-90,to=(i+1)*360/count-90;
      const color=i===count-1&&i%colors.length===0?2:i%colors.length;
      const font=Math.min(15,340/count);
      const title=movie.title;
      const words=title.split(' ');
      const lines=[''];
      for(const word of words){
        if(lines[0]&&lines.length===1&&count<=15&&lines[0].length+word.length>12)lines.push('');
        const line=lines.length-1;
        lines[line]+=(lines[line]?' ':'')+word;
      }
      return `<g fill="${colors[color]}">
        <title>${h(title)}</title>
        ${count===1?'<circle r="164"/>':`<path stroke="#161727" stroke-width="1.4" d="M0 0 L${point(from)} A164 164 0 0 1 ${point(to)} Z"/>`}
        <g transform="rotate(${(from+to)/2})" fill="${color%2?'white':'#161727'}" text-anchor="middle" font-size="${font}" font-weight="800">
        ${lines.map((s,j)=>`<text x="100" y="${(j-(lines.length-1)/2)*font*1.07+font*.32}">${h(s)}</text>`).join('')}
        </g></g>`;
    }).join('');
    let angle=wheelAngle(0,count);
    stage().innerHTML=`<button type="button" class="draw-wheel" aria-label="Rodar a roleta">
      <svg viewBox="-190 -190 380 380" aria-hidden="true">
        <circle r="187" fill="#13151f" stroke="#e1b04b" stroke-width="3"/>
        <circle r="177" fill="none" stroke="#ffe09a" stroke-linecap="round" stroke-width="5" stroke-dasharray="0.1 23.07"/>
        <circle r="165" fill="none" stroke="#ffdc85" stroke-width="3"/>
        <g id="draw-rotor" transform="rotate(${angle})">${wedges}</g>
        <circle r="34" fill="#151624" stroke="#ffe192" stroke-width="4"/>
        <circle r="26" fill="none" stroke="#78643a"/>
        <path d="M-8 -15L16 0 -8 15Z" fill="#ffcf49"/>
      </svg>
      <svg class="draw-pointer" viewBox="0 0 44 54"><path d="M3 17A19 16 0 1 1 41 17L22 51Z" fill="#ffd54e" stroke="#20170f" stroke-width="3"/><circle cx="22" cy="17" r="6" fill="#332812"/></svg>
    </button>`;
    for(const text of $('draw-rotor').querySelectorAll('text')){
      if(text.getComputedTextLength()>115){
        text.setAttribute('textLength',115);
        text.setAttribute('lengthAdjust','spacingAndGlyphs');
      }
    }
    play().textContent='Girar roleta';
    message().textContent='Todos os filmes têm a mesma chance.';
    const button=stage().querySelector('button');
    play().onclick=button.onclick=()=>{
      if(busy)return;
      lock(true);
      button.disabled=true;
      const start=normalizeDegrees(angle);
      const target=wheelAngle(Math.floor(Math.random()*count),count);
      document.querySelector('#draw-list .is-winner')?.classList.remove('is-winner');
      message().textContent='Girando…';
      const rotor=$('draw-rotor');
      // A requested spin remains visible with reduced motion, at a gentler speed.
      animate(4000,(t,reduced)=>{
        angle=spinAngle(start,target,t,reduced);
        rotor.setAttribute('transform',`rotate(${angle})`);
      },()=>{
        button.disabled=false;
        win(movies[wheelIndex(angle,count)]);
      },3000);
    };
  }

  function cards(movies){
    const hand=shuffledMovies(movies);
    const grid=document.createElement('div');
    grid.className='draw-hand';
    stage().replaceChildren(grid);
    let left=hand.length;
    function turn(button,i,final){
      const movie=hand[i], src=posterUrl(movie.poster);
      const face=button.querySelector('.card-face');
      face.innerHTML=`${src?`<img src="${h(src)}" alt="">`:''}<span>${h(movie.title)}</span>`;
      button.classList.add('flipped',final?'last-card':'out-card');
      button.disabled=true;
      button.setAttribute('aria-label',(final?'Vencedor ':'Eliminado ')+movie.title);
    }
    function last(){
      const button=grid.querySelector('button:not(.flipped)');
      const i=Number(button.dataset.card);
      button.scrollIntoView({block:'nearest'});
      turn(button,i,true);
      animate(480,()=>{},()=>win(hand[i]));
    }
    hand.forEach((movie,i)=>{
      const button=document.createElement('button');
      button.type='button';
      button.dataset.card=i;
      button.setAttribute('aria-label','Virar carta '+(i+1));
      button.innerHTML=`<span class="card-back"><span>✦</span><b><svg viewBox="0 0 24 24"><path d="M6 2L22 12 6 22Z" fill="currentColor"/></svg></b><span>✦</span></span><span class="card-face"></span>`;
      button.onclick=()=>{
        if(busy||button.disabled)return;
        lock(true);
        turn(button,i,false);
        left--;
        animate(480,()=>{},()=>{
          message().textContent=`${movie.title} saiu da rodada. ${left===1?'Última carta!':left+' cartas restantes.'}`;
          if(left===1)animate(550,()=>{},last);
          else lock(false);
        });
      };
      grid.append(button);
    });
    message().textContent='Vire uma carta por vez para eliminar filmes. A última vence!';
    play().textContent='Embaralhar de novo';
    play().onclick=()=>start('cards',movies);
    if(left===1){lock(true);last()}
  }

  function keys(event){
    if(busy||event.altKey||event.ctrlKey||event.metaKey||event.target.closest('input,textarea,select,dialog')||document.querySelector('dialog[open],#modal-backdrop:not(.hidden)'))return;
    const action={ArrowLeft:'claw-left',ArrowRight:'claw-right'}[event.key];
    if(action&&!$(action).classList.contains('hidden')){
      event.preventDefault();
      $(action).click();
    }
  }

  function start(mode,movies){
    stop();
    lock(false);
    document.querySelectorAll('#draw-list .is-winner').forEach(row=>row.classList.remove('is-winner'));
    $('claw-left').classList.toggle('hidden',mode!=='claw'||!movies.length);
    $('claw-right').classList.toggle('hidden',mode!=='claw'||!movies.length);
    if(!movies.length){
      stage().innerHTML='<div class="draw-empty"><span aria-hidden="true">✦</span>Quais filmes vocês querem ver?</div>';
      message().textContent='Busque pelo código IMDb ou inclua um título manualmente.';
      play().textContent='Adicionar filme';
      play().onclick=()=>{
        if(!state.settings.has_key)$('draw-offline').open=true;
        $(state.settings.has_key?'draw-query':'draw-title').focus();
      };
    }else if(mode==='wheel')wheel(movies);
    else if(mode==='cards')cards(movies);
    else claw(movies);
  }

  function claw(movies){
    const hand=shuffledMovies(movies);
    const slots=capsuleSlots(hand.length);
    let aim=Math.floor(hand.length/2);
    const lights=Array.from({length:18},(_,i)=>`<circle cx="${54+i*29}" cy="393" r="3.5" fill="#fff4b5"/>`).join('');
    const balls=slots.map((slot,i)=>`
      <g class="capsule" data-ball="${i}" aria-label="Bola ${i+1}" role="button" tabindex="0">
        <circle r="39" fill="#121329" opacity=".5" cy="3"/>
        <g class="cap-bottom">
          <path d="M-38 0a38 38 0 0 0 76 0Z" fill="url(#silver)"/>
          <path d="M-37 1Q0 14 37 1" stroke="#273754" stroke-width="5" fill="none"/>
        </g>
        <g class="cap-top">
          <path d="M-38 0a38 38 0 0 1 76 0Q0 11-38 0" fill="${colors[i%colors.length]}"/>
          <path d="M-38 0a38 38 0 0 1 76 0Q0 11-38 0" fill="url(#glaze)"/>
          <path d="M-27 -17Q-20 -29-7 -30" stroke="white" stroke-opacity=".75" stroke-width="5" stroke-linecap="round" fill="none"/>
          <circle r="16" fill="#fff7df" stroke="#262039" stroke-width="2"/>
          <text y="6" font-size="${i<99?18:12}" text-anchor="middle" font-weight="900" fill="#17172d">${i+1}</text>
        </g>
      </g>`).join('');
    stage().innerHTML=`<svg class="claw-machine" viewBox="0 0 600 410" role="group" aria-label="Máquina de garra">
      <defs>
        <linearGradient id="case" x2="0" y2="1"><stop stop-color="#ff9682"/><stop offset=".14" stop-color="#c4424e"/><stop offset=".9" stop-color="#6d283f"/><stop offset="1" stop-color="#e65951"/></linearGradient>
        <linearGradient id="glass" x2="0" y2="1"><stop stop-color="#121835"/><stop offset=".75" stop-color="#343068"/><stop offset="1" stop-color="#5e468c"/></linearGradient>
        <radialGradient id="glaze" cx=".36" cy=".21" r=".8"><stop stop-color="white" stop-opacity=".48"/><stop offset=".5" stop-opacity="0"/><stop offset="1" stop-color="#18072d" stop-opacity=".48"/></radialGradient>
        <linearGradient id="silver" x2=".25" y2="1"><stop stop-color="#8993b2"/><stop offset=".4" stop-color="#f6f8ff"/><stop offset="1" stop-color="#8794bd"/></linearGradient>
        <pattern id="dots" width="32" height="32" patternUnits="userSpaceOnUse"><circle cx="16" cy="16" r="1.6" fill="#c6d3ff" opacity=".24"/></pattern>
        <clipPath id="window"><rect x="25" y="67" width="550" height="310" rx="8"/></clipPath>
      </defs>
      <rect x="7" y="5" width="586" height="400" rx="25" fill="url(#case)" stroke="#fd9384" stroke-width="3"/>
      <rect x="18" y="14" width="564" height="43" rx="15" fill="#241834" stroke="#ffbc72" stroke-width="2"/>
      <text x="300" y="44" text-anchor="middle" fill="#ffdb72" font-size="25" font-weight="900" letter-spacing="5">CINE ★ DUO</text>
      <path d="M42 35H160M440 35H558" stroke="#fff29e" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 18"/>
      <rect x="23" y="65" width="554" height="314" rx="10" fill="url(#glass)" stroke="#ffd585" stroke-width="4"/>
      <g clip-path="url(#window)">
        <rect x="25" y="67" width="550" height="310" fill="url(#dots)"/>
        <path d="M110 65h48L39 379h-48zM180 65h14L75 379H61zM531 65h26L438 379h-26z" fill="#ffffff" opacity=".05"/>
        <path d="M26 83H575" stroke="#929cc4" stroke-width="9"/>
        <path d="M26 368H575" stroke="#82edf9" stroke-width="5"/>
        <g id="aim-guide">
          <path id="aim-line" stroke="#ffe775" stroke-width="2" stroke-dasharray="5 6"/>
          <circle id="aim-ring" fill="none" stroke="#ffea6f" stroke-width="4"/>
        </g>
        <g id="capsules">${balls}</g>
        <g id="crane" pointer-events="none">
          <rect x="-30" y="73" width="60" height="21" rx="8" fill="#ffbe47" stroke="#171831" stroke-width="3"/>
          <path id="cable" stroke="#ced6f4" stroke-width="6"/>
          <g id="gripper">
            ${[-1,1].map(side=>`<g transform="scale(${side} 1)"><g class="prong">
              <path d="M10 2L43 31 34 64 19 72" stroke="#15192d" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
              <path d="M10 2L43 31 34 64 19 72" stroke="url(#silver)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
              <circle cx="43" cy="31" r="6" fill="#f7b82d" stroke="#292839" stroke-width="2"/>
            </g></g>`).join('')}
            <rect x="-22" y="-14" width="44" height="27" rx="10" fill="#f2ab30" stroke="#282036" stroke-width="3"/>
            <circle r="8" fill="#202641"/><circle r="4" fill="#77fbff"/>
          </g>
        </g>
        <g id="prize-rays" opacity="0" transform="translate(300 228)">
          ${Array.from({length:16},(_,i)=>`<path transform="rotate(${i*22.5})" d="M-3 88L0 133 3 88Z" fill="#ffdf76"/>`).join('')}
          <text y="14" fill="white" font-size="42" font-weight="900" text-anchor="middle">★</text>
        </g>
      </g>
      ${lights}
    </svg>`;
    const nodes=Array.from(stage().querySelectorAll('[data-ball]'));
    const prongs=stage().querySelectorAll('.prong');
    const transform=(el,x,y,s=1)=>el.setAttribute('transform',`translate(${x} ${y}) scale(${s})`);
    const clamp=t=>Math.max(0,Math.min(1,t));
    const ease=t=>t*t*(3-2*t);
    const phase=(t,a,b)=>ease(clamp((t-a)/(b-a)));
    function arm(x,y,s,closed){
      transform($('crane'),x,0);
      $('cable').setAttribute('d',`M0 92V${y}`);
      transform($('gripper'),0,y,s);
      prongs.forEach(p=>p.setAttribute('transform',`rotate(${-19*(1-closed)} 10 2)`));
    }
    function point(index){
      if(busy)return;
      aim=(index+slots.length)%slots.length;
      const {x,y,radius}=slots[aim];
      arm(x,115,radius/38,0);
      $('aim-line').setAttribute('d',`M${x} 131V${y-radius}`);
      transform($('aim-ring'),x,y);
      $('aim-ring').setAttribute('r',radius+3);
      nodes.forEach((el,i)=>el.setAttribute('aria-pressed',i===aim));
      message().textContent=`Bola ${aim+1} de ${hand.length} · Toque em uma bola ou use as setas para mirar.`;
    }
    $('claw-left').onclick=()=>point(aim-1);
    $('claw-right').onclick=()=>point(aim+1);
    document.addEventListener('keydown',keys);
    nodes.forEach((el,i)=>{
      el.onclick=()=>point(i);
      el.onkeydown=e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault();point(i)}
      };
    });
    point(aim);
    lock(true);
    play().textContent='Pegar bola';
    message().textContent='Carregando as bolas…';
    $('aim-guide').setAttribute('opacity',0);
    // Stagger the falls and damp the bounce when each capsule lands.
    animate(1350,t=>{
      slots.forEach(({x,y,radius},i)=>{
        const delay=.16*i/slots.length+.24*(373-y)/180;
        const f=clamp((t-delay)/.6);
        const drop=Math.min(1,f/.72);
        const bounce=f>.72?Math.abs(Math.sin((f-.72)*Math.PI*7))*(1-f)*radius*1.8:0;
        transform(nodes[i],x,(y+50)*drop*drop-50-bounce,radius/38);
      });
    },()=>{
      lock(false);
      $('aim-guide').setAttribute('opacity',1);
      point(aim);
    });

    play().onclick=()=>{
      if(busy)return;
      lock(true);
      $('aim-guide').setAttribute('opacity',0);
      message().textContent='Pegando a bola '+(aim+1)+'…';
      const {x,y,radius}=slots[aim], s=radius/38;
      const node=nodes[aim], top=node.querySelector('.cap-top'), bottom=node.querySelector('.cap-bottom');
      $('capsules').append(node);
      const grip=y-43*s;
      animate(4000,t=>{
        const down=phase(t,0,.2),close=phase(t,.2,.29),up=phase(t,.29,.49);
        const slide=phase(t,.49,.65),release=phase(t,.65,.71);
        const drop=clamp((t-.7)/.13)**2, open=phase(t,.83,1);
        const cx=x+(300-x)*slide,cy=115+(grip-115)*down*(1-up);
        arm(cx,cy,s,close-release);
        const ballY=up===0?y:cy+43*s;
        transform(node,cx,ballY+(228-ballY)*drop,s+(1.65-s)*drop);
        if(drop>0){
          $('gripper').setAttribute('opacity',1-drop);
          $('cable').setAttribute('opacity',1-drop);
          $('prize-rays').setAttribute('opacity',open);
          node.firstElementChild.setAttribute('opacity',1-open);
          transform(top,0,-43*open);
          transform(bottom,0,43*open);
        }
      },()=>{
        nodes.forEach(el=>{el.onclick=null;el.onkeydown=null;el.setAttribute('tabindex','-1')});
        $('claw-left').classList.add('hidden');
        $('claw-right').classList.add('hidden');
        win(hand[aim]);
        play().onclick=()=>start('claw',movies);
      });
    };
  }
  return {start,stop};
})();

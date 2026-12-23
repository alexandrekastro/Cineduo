'use strict';

// Each selected movie owns the same arc. On large wheels adjacent tickets
// share a label so that the numbers are still readable on a phone.
function wheelRanges(count){
  const size=Math.min(12,count);
  return Array.from({length:size},(_,i)=>({
    start:Math.floor(i*count/size),
    end:Math.floor((i+1)*count/size)
  }));
}

function wheelAngle(index,count){
  return -360*(index+0.5)/count;
}

function dealTickets(count){
  const tickets=Array.from({length:count},(_,i)=>i);
  const hand=[];
  while(tickets.length&&hand.length<3){
    const index=Math.floor(Math.random()*tickets.length);
    hand.push(tickets.splice(index,1)[0]);
  }
  return hand;
}

const movieDraw=(()=>{
  let mode='wheel';
  let entries=[], selected=[], hand=[];
  const excluded=new Set();
  const extras=[];
  let nextId=1;
  let timer=null, ticker=null, rotation=0;
  const ticket=i=>String(i+1).padStart(2,'0');
  const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const actions={wheel:'Girar roleta',number:'Sortear número',cards:'Embaralhar cartas'};

  function wheel(){
    const count=selected.length;
    const palette=['#ffca35','#253b68','#e96657','#226666','#e5acff','#394070'];
    const point=degrees=>{
      const radians=degrees*Math.PI/180;
      return [164*Math.cos(radians),164*Math.sin(radians)].join(' ');
    };
    const wedges=wheelRanges(count).map(({start,end},i)=>{
      const from=start*360/count-90, to=end*360/count-90;
      const fill=palette[i%palette.length];
      const ink=i%2?'#fff':'#1c1422';
      const label=end===start+1?ticket(start):ticket(start)+'–'+ticket(end-1);
      const title=selected[start].title;
      const short=title.length>13?title.slice(0,12)+'…':title;
      const showTitle=count<=12;
      return `<g fill="${fill}" stroke="#171821" stroke-width="2">
        ${count===1?'<circle r="164"/>':`<path d="M0 0 L${point(from)} A164 164 0 0 1 ${point(to)} Z"/>`}
        <g transform="rotate(${(from+to)/2})" fill="${ink}" stroke="none" text-anchor="middle" font-weight="800">
          <text x="106" y="${showTitle?0:6}" font-size="${showTitle?21:count>=100?14:18}">${label}</text>
          ${showTitle?`<text x="106" y="17" font-size="12">${h(short)}</text>`:''}
        </g>
      </g>`;
    }).join('');
    rotation=wheelAngle(0,count);
    return `<button type="button" class="draw-wheel" aria-label="Rodar a roleta">
      <svg aria-hidden="true" viewBox="-190 -190 380 380">
        <circle r="187" fill="#13151f" stroke="#e1b04b" stroke-width="3"/>
        <circle r="177" fill="none" stroke="#ffe09a" stroke-linecap="round" stroke-width="5" stroke-dasharray="0.1 23.07"/>
        <circle r="165" fill="none" stroke="#ffdc85" stroke-width="3"/>
        <g id="draw-rotor" transform="rotate(${rotation})">${wedges}</g>
        <circle r="40" fill="#151624" stroke="#ffe192" stroke-width="4"/>
        <circle r="32" fill="none" stroke="#78643a" stroke-width="1"/>
        <path d="M-8 -15L16 0 -8 15Z" fill="#ffcf49"/>
      </svg>
      <svg class="draw-pointer" viewBox="0 0 44 54"><path d="M3 17A19 16 0 1 1 41 17L22 51Z" fill="#ffd54e" stroke="#20170f" stroke-width="3"/><circle cx="22" cy="17" r="6" fill="#332812"/></svg>
    </button>`;
  }

  function numberTicket(){
    return `<div class="draw-ticket" aria-hidden="true">
      <span>CINE<strong>DUO</strong> &nbsp; / &nbsp; INGRESSO</span>
      <b id="draw-digits">??</b><span>Nº 01 &nbsp; — &nbsp; ${ticket(selected.length-1)}</span>
    </div>`;
  }

  function cards(){
    hand=dealTickets(selected.length);
    return `<div class="draw-hand">${hand.map((_,i)=>`
      <button type="button" data-card="${i}" aria-label="Virar carta ${i+1}">
        <span class="card-back"><span>✦</span><b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2L22 12 6 22Z" fill="currentColor"/></svg></b><span>✦</span></span>
        <span class="card-face"></span>
      </button>`).join('')}</div>`;
  }

  function stop(){
    clearTimeout(timer);
    clearInterval(ticker);
    timer=ticker=null;
    $('draw-pool').disabled=false;
    $('draw-play').disabled=false;
    const wheelButton=document.querySelector('.draw-wheel');
    if(wheelButton)wheelButton.disabled=false;
  }

  function reset(){
    stop();
    document.querySelectorAll('[data-mode]').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.mode===mode));
    const stage=$('draw-stage'), message=$('draw-message');
    $('draw-play').textContent=actions[mode];
    $('draw-play').disabled=!selected.length;
    if(!selected.length){
      stage.innerHTML='<div class="draw-empty"><span aria-hidden="true">✦</span>Quais filmes estão na disputa?</div>';
      message.textContent='Marque um filme da lista ou inclua uma sugestão.';
      return;
    }
    stage.innerHTML=mode==='wheel'?wheel():mode==='number'?numberTicket():cards();
    const instructions={
      wheel:selected.length>12?'Cada faixa reúne números da lista. Todos os filmes têm a mesma chance.':'Cada fatia representa um filme da lista.',
      number:'O número sorteado corresponde a um filme da lista.',
      cards:'Escolha uma carta para revelar o filme.'
    };
    message.textContent=instructions[mode];
  }

  function reveal(index){
    stop();
    const item=selected[index];
    if(mode==='number')$('draw-digits').textContent=ticket(index);
    const poster=posterUrl(item.poster_url);
    $('draw-message').innerHTML=`<div class="draw-winner">
      ${poster?`<img src="${h(poster)}" alt="">`:''}
      <div><small>FILME DA NOITE · Nº ${ticket(index)}</small>
        <strong>${h(item.title)}${item.year?' ('+h(item.year)+')':''}</strong></div>
      ${item.extra?'':`<button type="button" class="btn ghost" data-open="${item.id}">Abrir ficha</button>`}
    </div>`;
    $('draw-play').textContent=mode==='cards'?'Jogar de novo':mode==='wheel'?'Girar de novo':'Sortear de novo';
    document.querySelectorAll('#draw-list .is-winner').forEach(row=>row.classList.remove('is-winner'));
    document.querySelector('#draw-list [data-entry="'+item.id+'"]')?.classList.add('is-winner');
  }

  function play(card){
    if(timer!==null||!selected.length)return;
    if(mode==='cards'&&card===undefined){reset();return}
    const index=mode==='cards'?hand[card]:Math.floor(Math.random()*selected.length);
    $('draw-play').disabled=true;
    $('draw-pool').disabled=true;
    $('draw-message').textContent='Sorteando…';
    const duration=reduced()?0:{wheel:3200,number:1250,cards:520}[mode];
    if(mode==='wheel'){
      document.querySelector('.draw-wheel').disabled=true;
      const rotor=$('draw-rotor');
      const next=wheelAngle(index,selected.length);
      const end=next+360*(5+Math.floor(rotation/360));
      rotor.setAttribute('transform',`rotate(${end})`);
      if(duration)rotor.animate([{transform:`rotate(${rotation}deg)`},{transform:`rotate(${end}deg)`}],
        {duration,easing:'cubic-bezier(.14,.68,.13,1)'});
      rotation=end;
    }else if(mode==='number'&&duration){
      ticker=setInterval(()=>{$('draw-digits').textContent=ticket(Math.floor(Math.random()*selected.length))},90);
    }else if(mode==='cards'){
      document.querySelectorAll('[data-card]').forEach(btn=>{
        btn.disabled=true;
        if(Number(btn.dataset.card)===card){
          btn.querySelector('.card-face').textContent='Nº '+ticket(index);
          btn.classList.add('flipped');
        }
      });
    }
    timer=setTimeout(()=>reveal(index),duration);
  }

  function matches(entry){
    return norm([entry.title,entry.original_title,entry.year].join(' ')).includes(norm(val('draw-filter')));
  }

  function showList(){
    const numbers=new Map(selected.map((m,i)=>[m.id,ticket(i)]));
    const list=$('draw-list');
    list.innerHTML=entries.filter(matches).map(item=>{
      const number=numbers.get(item.id);
      return `<div data-entry="${item.id}">
        <label><input type="checkbox" value="${item.id}" ${number?'checked':''}>
          <b>${number||'–'}</b><span>${h(item.title)} ${item.year?`<small>(${h(item.year)})</small>`:''}</span>
        </label>
        ${item.extra?`<button type="button" data-remove="${item.id}" aria-label="Remover sugestão ${h(item.title)}">×</button>`:''}
      </div>`;
    }).join('')||`<p>${entries.length?'Nenhum filme encontrado.':'Inclua suas sugestões acima para começar.'}</p>`;
    $('draw-count').textContent=selected.length+' de '+entries.length;
    $('draw-all').textContent=val('draw-filter')?'Marcar visíveis':'Marcar todos';
    $('draw-none').textContent=val('draw-filter')?'Desmarcar visíveis':'Limpar seleção';
  }

  function refresh(){
    selected=entries.filter(m=>!excluded.has(m.id));
    showList();
    reset();
  }

  function update(movies){
    entries=[...extras,...movies.filter(m=>m.content_type!=='series')];
    refresh();
  }

  function init(){
    document.querySelector('.draw-modes').addEventListener('click',event=>{
      const button=event.target.closest('[data-mode]');
      if(button&&mode!==button.dataset.mode){mode=button.dataset.mode;reset()}
    });
    $('draw-play').onclick=()=>play();
    $('draw-stage').onclick=event=>{
      if(event.target.closest('.draw-wheel'))return play();
      const card=event.target.closest('[data-card]');
      if(card&&!card.disabled)play(Number(card.dataset.card));
    };
    $('draw-filter').oninput=showList;
    $('draw-list').onchange=event=>{
      const box=event.target;
      const id=Number(box.value);
      if(box.checked)excluded.delete(id);
      else excluded.add(id);
      refresh();
      $('draw-list').querySelector('input[value="'+id+'"]').focus({preventScroll:true});
    };
    $('draw-list').onclick=event=>{
      const remove=event.target.closest('[data-remove]');
      if(!remove)return;
      const id=Number(remove.dataset.remove);
      extras.splice(extras.findIndex(m=>m.id===id),1);
      excluded.delete(id);
      update(state.movies);
    };
    for(const action of ['all','none']){
      $('draw-'+action).onclick=()=>{
        for(const item of entries.filter(matches)){
          if(action==='all')excluded.delete(item.id);
          else excluded.add(item.id);
        }
        refresh();
      };
    }
    $('draw-suggestion').onsubmit=event=>{
      event.preventDefault();
      const title=val('draw-title');
      if(!title)return toast('Digite um título para incluir.','error');
      const existing=entries.find(m=>norm(m.title)===norm(title));
      if(existing){
        if(!excluded.delete(existing.id))return toast('Este filme já participa do sorteio.','error');
      }else extras.unshift({id:-nextId++,title,extra:true});
      $('draw-title').value=$('draw-filter').value='';
      update(state.movies);
      $('draw-list').scrollTop=0;
      $('draw-title').focus();
    };
  }
  return {init,update,stop};
})();

'use strict';

const movieDraw=(()=>{
  let current=null, lists=[], mode='wheel', revision=0, query=0;
  let pending=false;

  function poster(movie){
    const src=posterUrl(movie.poster);
    return src?`<img src="${h(src)}" alt="" loading="lazy">`:'<span class="draw-placeholder" aria-hidden="true"></span>';
  }

  function showLibrary(){
    $('draw-detail').classList.add('hidden');
    $('draw-library').classList.remove('hidden');
    $('current-count').textContent='('+lists.length+')';
    $('draw-library').innerHTML=`<button class="draw-create" type="button" id="draw-create">
      <span aria-hidden="true">＋</span>Criar sorteio</button>`+
      lists.map(draw=>{
        const active=draw.movies.filter(m=>!m.watched);
        const covers=active.filter(m=>m.poster).slice(0,3);
        return `<button class="draw-folder" type="button" data-draw="${draw.id}">
          <span><strong>${h(draw.name)}</strong><small>${filmCountLabel(active.length)} na disputa</small>
            <b>Abrir sorteio →</b></span>
          <span class="draw-fan" aria-hidden="true">${[0,1,2].map(i=>poster(covers[i]||{})).join('')}</span>
        </button>`;
      }).join('');
  }

  function start(){
    const active=current.movies.filter(m=>!m.watched);
    $('draw-count').textContent=filmCountLabel(active.length);
    document.querySelectorAll('[data-mode]').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.mode===mode));
    drawGame.start(mode,active);
  }

  function showDetail(draw){
    const changed=current?.id!==draw.id;
    current=draw;
    if(changed){
      mode='wheel';
      $('draw-manual').reset();
      $('draw-offline').open=!state.settings.has_key;
      $('draw-query').value='';
    }
    query++;
    $('draw-results').replaceChildren();
    $('draw-search').querySelector('button').disabled=false;
    $('draw-name').textContent=draw.name;
    $('current-count').textContent='';
    $('draw-detail').classList.remove('hidden');
    $('draw-library').classList.add('hidden');
    $('draw-list').innerHTML=draw.movies.map(m=>`
      <div class="draw-film ${m.watched?'draw-watched':''}">
        ${poster(m)}
        <div><strong>${h(m.title)}</strong>
          <small>${h([m.year,m.imdb_id,m.watched?'Já no ranking · fora do sorteio':''].filter(Boolean).join(' · '))}</small></div>
        <button type="button" data-remove="${m.id}" title="Retirar do sorteio" aria-label="Retirar ${h(m.title)}">×</button>
      </div>`).join('')||'<p>Os filmes incluídos aqui ficam salvos neste sorteio.</p>';
    start();
    if(changed)$('draw-detail').scrollIntoView({block:'start'});
  }

  function stop(){
    revision++;
    query++;
    current=null;
    drawGame.stop();
    if($('draw-dialog').open)$('draw-dialog').close();
  }

  async function update(id=current?.id){
    const request=++revision;
    try{
      const data=await api('/api/draws');
      if(request!==revision)return;
      lists=data;
      const draw=lists.find(item=>item.id===id);
      if(draw)showDetail(draw);
      else{
        current=null;
        showLibrary();
      }
    }catch(e){
      if(request!==revision)return;
      stop();
      showLibrary();
      $('draw-library').innerHTML=`<p>${h(e.message)}</p><button class="btn ghost" id="draw-retry">Tentar novamente</button>`;
    }
  }

  function home(){
    stop();
    showLibrary();
    update();
  }

  async function change(path,method,body){
    if(pending)return;
    pending=true;
    const before=revision;
    const id=current?.id;
    try{
      const result=await api('/api/draws'+path,method,body);
      if(before!==revision)return;
      $('draw-dialog').close();
      $('draw-query').value='';
      $('draw-manual').reset();
      await update(result.id||id);
    }catch(e){
      if($('draw-dialog').open)$('draw-warning').textContent=e.message;
      else toast(e.message,'error');
    }finally{pending=false}
  }

  function editDialog(remove){
    const input=$('draw-new-name');
    $('draw-dialog-title').textContent=remove?'Excluir sorteio?':'Novo sorteio';
    $('draw-name-field').classList.toggle('hidden',remove);
    input.disabled=remove;
    input.required=!remove;
    input.value='';
    $('draw-warning').textContent=remove?`“${current.name}” e sua lista de filmes serão apagados. Seu ranking será mantido.`:'';
    $('draw-confirm').textContent=remove?'Excluir sorteio':'Criar sorteio';
    $('draw-confirm').className=remove?'btn danger':'btn primary';
    $('draw-dialog-form').onsubmit=e=>{
      e.preventDefault();
      if(remove)change('/'+current.id,'DELETE');
      else change('','POST',{name:input.value.trim()});
    };
    $('draw-dialog').showModal();
    (remove?$('draw-cancel'):input).focus();
  }

  async function search(e){
    e.preventDefault();
    const term=val('draw-query');
    const results=$('draw-results');
    const button=$('draw-search').querySelector('button');
    const request=++query;
    button.disabled=true;
    results.textContent='Buscando filmes…';
    try{
      const id=term.match(/^(?:https?:\/\/(?:www\.)?imdb\.com\/(?:[a-z-]+\/)?title\/)?(tt\d{7,10})(?:[/?#].*)?$/i);
      const data=await api('/api/search?type=movie&q='+encodeURIComponent(id?id[1]:term));
      if(request!==query)return;
      const options=(data.Search||[]).filter(m=>m.Type==='movie');
      if(!options.length)throw Error('Nenhum filme encontrado. Confira o código ou o título.');
      results.replaceChildren();
      for(const option of options){
        const movie={title:option.Title,year:option.Year?.match(/^\d{4}/)?.[0]||'',
          imdb_id:option.imdbID,poster:posterUrl(option.Poster)};
        const row=document.createElement('div');
        row.className='draw-film';
        row.innerHTML=`${poster(movie)}<div><strong>${h(movie.title)}</strong>
          <small>${h(movie.year)} · ${h(movie.imdb_id)}</small></div><button type="button" class="btn ghost">Incluir</button>`;
        row.querySelector('button').onclick=()=>change('/'+current.id,'POST',movie);
        results.append(row);
      }
    }catch(error){
      if(request===query)results.textContent=error.message;
    }finally{
      if(request===query)button.disabled=false;
    }
  }

  function init(){
    $('draw-library').onclick=e=>{
      if(e.target.closest('#draw-create'))return editDialog(false);
      if(e.target.closest('#draw-retry'))return update();
      const folder=e.target.closest('[data-draw]');
      if(folder)update(Number(folder.dataset.draw));
    };
    $('draw-back').onclick=home;
    $('draw-delete').onclick=()=>editDialog(true);
    $('draw-cancel').onclick=()=>$('draw-dialog').close();
    $('draw-search').onsubmit=search;
    $('draw-query').oninput=()=>{
      query++;
      $('draw-results').replaceChildren();
      $('draw-search').querySelector('button').disabled=false;
    };
    $('draw-manual').onsubmit=e=>{
      e.preventDefault();
      change('/'+current.id,'POST',{title:val('draw-title'),year:val('draw-year')});
    };
    $('draw-list').onclick=e=>{
      const remove=e.target.closest('[data-remove]');
      if(remove)change('/'+current.id+'/movies/'+remove.dataset.remove,'DELETE');
    };
    document.querySelector('.draw-modes').onclick=e=>{
      const button=e.target.closest('[data-mode]');
      if(button&&button.dataset.mode!==mode){
        mode=button.dataset.mode;
        start();
      }
    };
  }
  return {init,update,home,stop};
})();

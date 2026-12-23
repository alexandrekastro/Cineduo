"""Franchise discovery, catalog grouping, and average scores."""

from __future__ import annotations

from urllib.error import HTTPError
from urllib.error import URLError
from urllib.parse import urlencode
import re

from .database import connection, get_setting
from .library import all_movies, get_movie
from .providers import external_json
from .saga_data import SAGA_CATALOG, SAGA_STORY_ORDER, SAGA_STORY_YEARS
from .utils import imdb_id_from_input, now, safe_title

def saga_part_key(part):
    """Identificador estável para guardar a ordem manual de cada pasta."""
    if part.get('imdb_id'):return 'imdb:'+str(part['imdb_id']).lower()
    if part.get('tmdb_id'):return 'tmdb:'+str(part['tmdb_id'])
    return 'title:'+re.sub(r'[^a-z0-9]+','-',safe_title(part.get('title') or '')).strip('-')+':'+str(part.get('year') or '')

def get_saga(key):
    folder = next((x for x in saga_list() if x['key'] == key), None)
    if not folder:
        raise ValueError('Saga não encontrada.')
    return folder


def save_order(db, key, parts):
    db.execute('DELETE FROM saga_part_order WHERE saga_key=?', (key,))
    db.executemany('INSERT INTO saga_part_order(saga_key,part_key,sort_index) VALUES(?,?,?)',
                   [(key, saga_part_key(part), i) for i, part in enumerate(parts)])


def reorder_saga(key,index,action):
    if action not in ('up','down'):raise ValueError('Movimento inválido.')
    folder = get_saga(key)
    parts = folder['parts']
    index=int(index)
    other=index+(-1 if action=='up' else 1)
    if index<0 or index>=len(parts) or other<0 or other>=len(parts):return {'ok':True}
    parts[index],parts[other]=parts[other],parts[index]
    with connection() as db:
        customize(db, folder)
        save_order(db, key, parts)
    return {'ok':True}


def saga_norm(s):
    return re.sub(r'[^a-z0-9]+',' ',safe_title(s)).strip()

def saga_movie_match(part,m):
    imdb=part.get('imdb_id')
    if imdb and m.get('imdb_id'):
        return imdb==str(m['imdb_id']).lower()
    # Comparamos ano e títulos normalizados para não confundir remakes homônimos.
    year=str(part.get('year') or '')[:4];myear=str(m.get('year') or '')[:4]
    if year and myear and year!=myear: return False
    names={saga_norm(a) for a in [m.get('title'),m.get('original_title')] if a}
    aliases={saga_norm(a) for a in [part.get('title')]+part.get('aliases',[]) if a}
    return bool(names & aliases)

def curated_folders():
    for slug, data in SAGA_CATALOG.items():
        order = {imdb:i for i,imdb in enumerate(SAGA_STORY_ORDER.get(slug,[]))}
        entries = sorted(data['parts'], key=lambda p:order.get(p[2],1000))
        parts = [{'title':p[0], 'year':str(p[1]), 'imdb_id':p[2], 'aliases':p[3],
                  'tmdb_id':None, 'poster':None, 'timeline_year':SAGA_STORY_YEARS.get(p[2])}
                 for p in entries]
        yield {'key':'known:'+slug, 'name':data['name'], 'source':'curated',
               'order_basis':'story' if order else 'series', 'parts':parts}


def same_part(part, candidate):
    return (saga_part_key(part) == saga_part_key(candidate)
            or saga_movie_match(part, candidate)
            or (part.get('movie') and saga_movie_match(candidate, part['movie'])))


def safe_numeric_rating(raw, low, high):
    """Converte valores OMDb ou notas já registradas, ignorando N/A e inválidos.

    Nunca converte 0 para ausência: Metascore 0 e nota pessoal 0 são válidos.
    """
    if raw is None or isinstance(raw, bool):return None
    value=str(raw).strip().replace(',', '.')
    if not value or value.lower() in ('n/a','none','null','—','-'):return None
    try: number=float(value)
    except (ValueError,OverflowError):return None
    import math
    if not math.isfinite(number) or not low<=number<=high:return None
    return number

def numeric_average(values):
    return round(sum(values)/len(values)+1e-9, 1) if values else None

def saga_list():
    """Calcula médias ao vivo pelos títulos CADASTRADOS, nunca por nota manual.

    IMDb e Metascore não são inventados para filmes que ainda não constam do
    catálogo pessoal. Uma saga está completa quando todos os filmes listados
    nela foram adicionados ao ranking, mesmo que falte nota externa.
    """
    movies=[m for m in all_movies() if m.get('content_type')!='series']
    with connection() as db:
        rows = {r['saga_key']:dict(r) for r in db.execute('SELECT * FROM saga_folders')}
        parts = {}
        for r in db.execute('SELECT * FROM saga_parts ORDER BY part_order,id'):
            parts.setdefault(r['saga_key'], []).append(dict(r))
        excluded = {(r['saga_key'],r['part_key']) for r in db.execute('SELECT * FROM saga_exclusions')}
        mappings = {r['movie_id']:r['tmdb_id'] for r in db.execute('SELECT * FROM movie_tmdb')}
        manual_order = {}
        for item in db.execute('SELECT saga_key,part_key,sort_index FROM saga_part_order'):
            manual_order.setdefault(item['saga_key'],{})[item['part_key']]=item['sort_index']

    # As pastas conhecidas são virtuais. Só as alterações ficam no SQLite.
    folders = list(curated_folders())
    manual_names = {saga_norm(r['name']) for r in rows.values() if r['source']=='manual'}
    for key, row in rows.items():
        if not key.startswith('known:'):
            folders.append({'key':key, 'name':row['name'], 'source':row['source'],
                            'order_basis':'release' if row['source']=='tmdb' else 'manual', 'parts':[]})
    movies_by_id = {m['id']:m for m in movies}
    result = []
    matching_known = set()
    for folder in folders:
        key, source = folder['key'], folder['source']
        row = rows.get(key, {})
        if row.get('hidden'):
            continue
        if source=='curated' and not row and saga_norm(folder['name']) in manual_names:
            continue
        folder['name'] = row.get('name', folder['name'])
        entries = folder['parts'] + parts.get(key, [])
        if source == 'tmdb':
            # Priorizar capítulos inseridos pelo usuário se a TMDb os descobrir depois.
            entries.sort(key=lambda p:bool(p.get('tmdb_id')))
        folder['parts'] = []
        seen_keys, linked_ids = set(), set()
        for part in entries:
            part_key = saga_part_key(part)
            if (key,part_key) in excluded or part_key in seen_keys:
                continue
            if source=='tmdb' and part.get('tmdb_id') and any(
                    not p.get('tmdb_id') and same_part(p, part) for p in folder['parts']):
                continue
            linked = movies_by_id.get(part.get('movie_id'))
            if not linked:
                linked = next((m for m in movies if
                               (part['tmdb_id'] and mappings.get(m['id'])==part['tmdb_id'])
                               or saga_movie_match(part,m)), None)
            if linked:
                if linked['id'] in linked_ids:
                    continue
                linked_ids.add(linked['id'])
            seen_keys.add(part_key)
            part.update(movie=linked, part_key=part_key)
            folder['parts'].append(part)
        if source=='curated':
            matching_known.update(linked_ids)
        if source!='manual' and not row.get('customized'):
            if not linked_ids or (source=='tmdb' and linked_ids <= matching_known):
                continue
        result.append(folder)
    for folder in result:
        overrides=manual_order.get(folder['key']) or {}
        if overrides:
            folder['parts'].sort(key=lambda part:(overrides.get(saga_part_key(part),10_000),))
            folder['order_basis']='custom'
        viewed=[part for part in folder['parts'] if part.get('movie')]
        folder['registered']=len(viewed);folder['total']=len(folder['parts'])
        folder['missing']=folder['total']-folder['registered']
        folder['complete']=bool(folder['total']>=2 and folder['missing']==0)
        # Os três conjuntos usam SOMENTE os filmes registrados. As médias
        # independem de votos de saga de versões antigas.
        fields=(('movie_average','personal_rating',0,10),
                ('imdb_average','imdb_rating',0,10),
                ('metascore_average','metascore',0,100))
        for output, field, low, high in fields:
            values=[v for part in viewed if (v:=safe_numeric_rating(
                part['movie'].get(field),low,high)) is not None]
            folder[output]=numeric_average(values)
            folder[output+'_count']=len(values)
        # Alias para clientes que esperam um campo rating. Não salva nada.
        folder['rating']=folder['movie_average']
    result.sort(key=lambda d:(d['movie_average'] is None,
                   -(d['movie_average'] if d['movie_average'] is not None else 0),
                   not d['complete'],-d['registered'],saga_norm(d['name'])))
    return result

def validate_name(name):
    name = str(name or '').strip()
    if not 2 <= len(name) <= 100:
        raise ValueError('Informe o nome da saga (2–100 caracteres).')
    return name


def saga_create(name):
    import secrets
    name = validate_name(name)
    key = 'manual:'+secrets.token_hex(7)
    with connection() as db:
        db.execute('INSERT INTO saga_folders(saga_key,name,source,created_at) VALUES(?,?,?,?)',
                   (key, name, 'manual', now()))
    return {'key':key, 'name':name}


def customize(db, folder):
    db.execute('INSERT INTO saga_folders(saga_key,name,source,created_at,customized) '
               'VALUES(?,?,?,?,1) ON CONFLICT(saga_key) DO UPDATE SET customized=1',
               (folder['key'], folder['name'], folder['source'], now()))


def saga_rename(key, name):
    folder = get_saga(key)
    name = validate_name(name)
    with connection() as db:
        customize(db, folder)
        db.execute('UPDATE saga_folders SET name=? WHERE saga_key=?', (name, key))
    return {'key':key, 'name':name}


def saga_delete(key):
    folder = get_saga(key)
    with connection() as db:
        db.execute('DELETE FROM saga_part_order WHERE saga_key=?', (key,))
        db.execute('DELETE FROM saga_exclusions WHERE saga_key=?', (key,))
        db.execute('DELETE FROM saga_parts WHERE saga_key=?', (key,))
        if folder['source']=='manual':
            db.execute('DELETE FROM saga_folders WHERE saga_key=?', (key,))
        else:
            # Não recriar pastas excluídas na próxima descoberta.
            customize(db, folder)
            db.execute('UPDATE saga_folders SET hidden=1 WHERE saga_key=?', (key,))
    return {'ok':True}


def saga_remove_part(key, part_key):
    folder = get_saga(key)
    part = next((p for p in folder['parts'] if p['part_key']==part_key), None)
    if not part:
        raise ValueError('Filme não encontrado na pasta.')
    with connection() as db:
        customize(db, folder)
        if part.get('id') and not part.get('tmdb_id'):
            db.execute('DELETE FROM saga_parts WHERE id=?', (part['id'],))
        else:
            db.execute('INSERT INTO saga_exclusions VALUES(?,?)', (key, part_key))
        db.execute('DELETE FROM saga_part_order WHERE saga_key=? AND part_key=?', (key, part_key))
    return {'ok':True}


def saga_add_part(key, title, year=None, imdb_id=None, movie_id=None, after=None):
    folder = get_saga(key)
    parts = folder['parts']
    if movie_id is not None:
        movie = get_movie(int(movie_id))
        if movie['content_type']=='series':
            raise ValueError('Escolha um filme do catálogo.')
        title, year, imdb_id = movie['title'], str(movie['year'] or '')[:4], movie['imdb_id']
        movie_id = movie['id']
    title = str(title or '').strip()
    if not 1 <= len(title) <= 250:
        raise ValueError('Informe o título do filme.')
    year = str(year or '').strip()
    if year and not re.fullmatch(r'(?:18|19|20)\d{2}', year):
        raise ValueError('Informe um ano válido.')
    imdb_id = imdb_id_from_input(imdb_id) or None
    candidate = {'title':title, 'year':year, 'imdb_id':imdb_id}
    if any(same_part(p, candidate) or (movie_id and (p['movie'] or {}).get('id')==movie_id) for p in parts):
        raise ValueError('Este filme já está na pasta.')
    position = len(parts)
    if after is not None:
        indices = {p['part_key']:i+1 for i,p in enumerate(parts)}
        if after and after not in indices:
            raise ValueError('A ordem da pasta mudou. Abra a saga novamente.')
        position = indices.get(after, 0)
    with connection() as db:
        customize(db, folder)
        # Ao reinserir um capítulo original, recuperar também seus aliases e sua capa.
        restored = db.execute('DELETE FROM saga_exclusions WHERE saga_key=? AND part_key=?',
                              (key, saga_part_key(candidate))).rowcount
        if not restored:
            db.execute('INSERT INTO saga_parts(saga_key,title,year,imdb_id,movie_id,part_order) '
                       'VALUES(?,?,?,?,?,?)', (key, title, year or None, imdb_id, movie_id, position))
        parts.insert(position, candidate)
        save_order(db, key, parts)
    return {'ok':True}


def saga_scan_tmdb(limit=6,offset=0):
    """TMDb: IMDb ID → filme → belongs_to_collection → todas as partes.

    O usuário deve configurar sua chave API v3; sem ela o catálogo local
    continua acessível e editável. Não altera nenhuma nota do ranking.
    """
    key=get_setting('tmdb_key')
    if not key:raise ValueError('Para descobrir automaticamente sagas além do catálogo inicial, configure a chave gratuita da TMDb em Ajustes.')
    all_eligible=[m for m in all_movies() if m.get('content_type')!='series' and re.fullmatch(r'tt\d{7,10}',str(m.get('imdb_id') or ''))]
    total=len(all_eligible)
    offset=max(0,min(int(offset),total))
    limit=max(1,min(int(limit),8))
    movies=all_eligible[offset:offset+limit]
    found={};processed=0;errors=[]
    for m in movies:
        try:
            doc=external_json('https://api.themoviedb.org/3/find/'+m['imdb_id']+'?'+urlencode({'api_key':key,'external_source':'imdb_id'}),timeout=8)
            match=next((x for x in doc.get('movie_results',[]) if isinstance(x.get('id'),int)),None)
            if not match:continue
            internal=match['id']
            with connection() as db:db.execute('INSERT INTO movie_tmdb(movie_id,tmdb_id) VALUES(?,?) ON CONFLICT(movie_id) DO UPDATE SET tmdb_id=excluded.tmdb_id',(m['id'],internal))
            detail=external_json('https://api.themoviedb.org/3/movie/'+str(internal)+'?'+urlencode({'api_key':key,'language':'pt-BR'}),timeout=8)
            coll=detail.get('belongs_to_collection') or {}
            if isinstance(coll.get('id'),int):found[coll['id']]=coll.get('name','Coleção')
            processed+=1
        except (ValueError,TypeError,HTTPError,URLError,OSError,TimeoutError) as e:
            errors.append(m['title']+': '+type(e).__name__)
    new=0
    for cid,name in found.items():
        try:
            doc=external_json('https://api.themoviedb.org/3/collection/'+str(cid)+'?'+urlencode({'api_key':key,'language':'pt-BR'}),timeout=8)
            entries=doc.get('parts') or []
            if len(entries)<2:continue
            slug='tmdb:'+str(cid)
            with connection() as db:
                previous=db.execute('SELECT hidden,customized FROM saga_folders WHERE saga_key=?',(slug,)).fetchone()
                if previous and previous['hidden']:continue
                if not previous:
                    db.execute('INSERT INTO saga_folders(saga_key,name,source,tmdb_collection_id,created_at) VALUES(?,?,?,?,?)',
                               (slug,str(doc.get('name') or name)[:100],'tmdb',cid,now()))
                    new+=1
                elif not previous['customized']:db.execute('UPDATE saga_folders SET name=? WHERE saga_key=?',(str(doc.get('name') or name)[:100],slug))
                # Recolhe as partes; não remove as edições e avaliações próprias.
                for i,p in enumerate(sorted(entries,key=lambda x:(x.get('release_date') or '9999',x.get('id') or 0))):
                    tmdb_id=p.get('id');title=p.get('title') or p.get('name')
                    if not isinstance(tmdb_id,int) or not title:continue
                    year=(p.get('release_date') or '')[:4]
                    cover=p.get('poster_path') or ''
                    poster=('https://image.tmdb.org/t/p/w342'+cover if re.fullmatch(r'/[A-Za-z0-9_./-]+\.(?:jpg|png)',cover,re.I) else None)
                    existing=db.execute('SELECT id FROM saga_parts WHERE saga_key=? AND tmdb_id=?',(slug,tmdb_id)).fetchone()
                    if existing:
                        db.execute('UPDATE saga_parts SET title=?,year=?,poster=?,part_order=? WHERE id=?',(str(title)[:220],year,poster,i,existing[0]))
                    else:
                        db.execute('INSERT INTO saga_parts(saga_key,title,year,tmdb_id,poster,part_order) VALUES(?,?,?,?,?,?)',
                                   (slug,str(title)[:220],year,tmdb_id,poster,i))
        except (ValueError,TypeError,HTTPError,URLError,OSError,TimeoutError) as e:
            errors.append(name+': '+type(e).__name__)
    return {'scanned':processed,'total':total,'attempted':len(movies),'collections':len(found),'new':new,'errors':errors[:10],
            'message':'Sagas pesquisadas na TMDb; títulos já vistos permanecem intactos.'}
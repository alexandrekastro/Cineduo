"""Named watchlists for movie draws, independent of the ranking."""
from __future__ import annotations

import re
from .database import connection
from .utils import imdb_id_from_input, safe_title


def clean_name(value):
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= 100:
        raise ValueError('Informe um nome de até 100 caracteres.')
    return value.strip()


def clean_movie(item):
    if not isinstance(item, dict) or item.get('type', 'movie') != 'movie':
        raise ValueError('Escolha um filme para o sorteio.')
    title = item.get('title')
    if not isinstance(title, str) or not 1 <= len(title.strip()) <= 250:
        raise ValueError('Informe um título de até 250 caracteres.')
    year = str(item.get('year') or '').strip()
    if year and not re.fullmatch(r'\d{4}', year):
        raise ValueError('Use quatro dígitos para o ano.')
    poster = str(item.get('poster') or '')
    if len(poster) > 1500 or not poster.startswith('https://'):
        poster = ''
    return dict(title=title.strip(), year=year, poster=poster,
                imdb_id=imdb_id_from_input(item.get('imdb_id')) or None)


def same_movie(candidate, other):
    if candidate['imdb_id'] and other['imdb_id']:
        return candidate['imdb_id'] == other['imdb_id']
    if candidate['year'] and other['year'] and candidate['year'] != str(other['year'])[:4]:
        return False
    key = safe_title(candidate['title'])
    return key in (safe_title(other['title']), safe_title(other.get('original_title')))


def catalog(db):
    return [dict(r) for r in db.execute(
        "SELECT title, original_title, imdb_id, year FROM movies WHERE content_type='movie'")]


def list_draws(db, *, backup=False):
    draws = {r['id']: dict(r, movies=[]) for r in db.execute('SELECT id,name FROM draws ORDER BY id DESC')}
    watched = [] if backup else catalog(db)
    for row in db.execute('SELECT * FROM draw_movies ORDER BY id'):
        item = dict(row)
        draw = draws[item.pop('draw_id')]
        if not backup:
            item['watched'] = any(same_movie(item, m) for m in watched)
        draw['movies'].append(item)
    return list(draws.values())


def insert_movie(db, draw_id, item):
    db.execute('INSERT INTO draw_movies(draw_id,title,year,imdb_id,poster) '
               'VALUES(?,?,?,?,?)', (draw_id, item['title'], item['year'], item['imdb_id'], item['poster']))


def restore_draws(db, draws):
    if not isinstance(draws, list):
        raise ValueError('Lista de sorteios inválida.')
    db.execute('DELETE FROM draw_movies')
    db.execute('DELETE FROM draws')
    for draw in reversed(draws):
        if not isinstance(draw, dict) or not isinstance(draw.get('movies'), list):
            raise ValueError('Sorteio inválido no backup.')
        name = clean_name(draw.get('name'))
        draw_id = db.execute('INSERT INTO draws(name) VALUES(?)', (name,)).lastrowid
        for movie in draw['movies']:
            insert_movie(db, draw_id, clean_movie(movie))


def draw_api(method, draw_id, movie_id, data):
    with connection() as db:
        if method == 'GET' and draw_id is None:
            return list_draws(db)
        if not isinstance(data, dict):
            raise ValueError('Dados do sorteio inválidos.')
        db.execute('BEGIN IMMEDIATE')
        if method == 'POST' and draw_id is None:
            name = clean_name(data.get('name'))
            return {'id': db.execute('INSERT INTO draws(name) VALUES(?)', (name,)).lastrowid}
        if not db.execute('SELECT 1 FROM draws WHERE id=?', (draw_id,)).fetchone():
            raise ValueError('Sorteio não encontrado. Atualize a página.')
        if method == 'DELETE' and movie_id:
            db.execute('DELETE FROM draw_movies WHERE draw_id=? AND id=?', (draw_id, movie_id))
        elif method == 'DELETE' and movie_id is None:
            db.execute('DELETE FROM draw_movies WHERE draw_id=?', (draw_id,))
            db.execute('DELETE FROM draws WHERE id=?', (draw_id,))
        elif method == 'POST' and movie_id is None:
            movie = clean_movie(data)
            if any(same_movie(movie, m) for m in catalog(db)):
                raise ValueError('Este filme já está no ranking. Escolha um filme que vocês ainda querem ver.')
            rows = db.execute('SELECT * FROM draw_movies WHERE draw_id=?', (draw_id,))
            if any(same_movie(movie, dict(m)) for m in rows):
                raise ValueError('Este filme já está no sorteio.')
            insert_movie(db, draw_id, movie)
        else:
            raise ValueError('Operação de sorteio inválida.')
        return {'ok': True}

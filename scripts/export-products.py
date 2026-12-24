"""Extracts from Open Food Facts the products known in one language and sold where it is spoken.

    pip install duckdb
    python3 scripts/export-products.py en es de it pt

Reads only the useful columns of the 8 GB file, remotely or from the copy given by SOURCE, then writes one <language>.csv.gz per language in the
folder given by OUT (default: products-export) for scripts/build-products.mjs.
"""
import os
import sys

import duckdb

SOURCE = os.environ.get('SOURCE', 'https://huggingface.co/datasets/openfoodfacts/product-database/resolve/main/food.parquet')
OUT = os.environ.get('OUT', 'products-export')
COUNTRIES = {
    'en': {'united-kingdom': 'gb', 'united-states': 'us', 'ireland': 'ie', 'canada': 'ca', 'australia': 'au'},
    'es': {'spain': 'es', 'mexico': 'mx', 'argentina': 'ar', 'colombia': 'co', 'chile': 'cl'},
    'de': {'germany': 'de', 'austria': 'at', 'switzerland': 'ch'},
    'it': {'italy': 'it'},
    'pt': {'brazil': 'br', 'portugal': 'pt'},
}

db = duckdb.connect()
db.execute('SET threads=16')  # Mostly waiting for the network.
if SOURCE.startswith('http'):
    db.execute('INSTALL httpfs; LOAD httpfs')
    if os.environ.get('HTTPS_PROXY'):
        db.execute(f"SET http_proxy='{os.environ['HTTPS_PROXY']}'")
    if os.environ.get('SSL_CERT_FILE'):
        db.execute(f"SET ca_cert_file='{os.environ['SSL_CERT_FILE']}'")

langs = sys.argv[1:]
countries = [f'en:{c}' for lang in langs for c in COUNTRIES[lang]]
nutriment = lambda name: f"list_filter(nutriments, lambda n: n.name = '{name}')[1].\"100g\""
db.execute(f"""
    CREATE TEMP TABLE sold AS
    SELECT product_name AS names, lang, brands, countries_tags, unique_scans_n AS scans,
           list_filter(popularity_tags, lambda t: regexp_matches(t, '^top-[0-9]+-[a-z][a-z]-scans-')) AS tops,
           {nutriment('energy-kcal')} AS kcal, {nutriment('proteins')} AS proteins,
           {nutriment('carbohydrates')} AS carbs, {nutriment('fat')} AS fat
    FROM read_parquet(?)
    WHERE list_has_any(countries_tags, ?::VARCHAR[]) AND unique_scans_n > 0
""", [SOURCE, countries])

os.makedirs(OUT, exist_ok=True)
for lang in langs:
    # Open Food Facts counts scans for the whole world and only publishes a rank per country ("top-1000-es-scans-2026").
    # The best rank of the last years gives a figure close to the scans of the French base.
    codes = '|'.join(COUNTRIES[lang].values())
    db.execute(f"""
        COPY (
            SELECT * FROM (
                SELECT regexp_replace(coalesce(
                           list_filter(names, lambda n: n.lang = '{lang}')[1].text,
                           CASE WHEN lang = '{lang}' THEN list_filter(names, lambda n: n.lang = 'main')[1].text END
                       ), '\\s+', ' ', 'g') AS product_name,
                       regexp_replace(coalesce(brands, ''), '\\s+', ' ', 'g') AS brands,
                       round(2000 * sqrt(10 / list_min(list_transform(
                           list_filter(tops, lambda t: regexp_matches(t, '-({codes})-scans-') AND right(t, 4)::INT >= year(current_date) - 2),
                           lambda t: split_part(t, '-', 2)::INT)))) AS unique_scans_n,
                       scans,
                       kcal AS "energy-kcal_100g", proteins AS proteins_100g, carbs AS carbohydrates_100g, fat AS fat_100g
                FROM sold WHERE list_has_any(countries_tags, {[f'en:{c}' for c in COUNTRIES[lang]]}::VARCHAR[])
            ) WHERE product_name <> '' AND unique_scans_n > 0
            ORDER BY unique_scans_n DESC, scans DESC
        ) TO '{OUT}/{lang}.csv.gz' (HEADER, DELIMITER '\t', QUOTE '', ESCAPE '', COMPRESSION gzip)
    """)
    print(lang, db.execute(f"SELECT count(*) FROM read_csv('{OUT}/{lang}.csv.gz', delim='\t', quote='', header=true, ignore_errors=true)").fetchone()[0])

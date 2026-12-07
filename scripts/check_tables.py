import psycopg2

conn = psycopg2.connect(host="127.0.0.1", port=5432, user="postgres", password="postgres", dbname="procurement_db")
cur = conn.cursor()
cur.execute("SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name;")
tables = [t[0] for t in cur.fetchall()]
print(f"Total tables: {len(tables)}")
for t in tables:
    cur.execute(f'SELECT count(*) FROM "{t}"')
    cnt = cur.fetchone()[0]
    print(f"  {t}: {cnt}")
cur.close()
conn.close()

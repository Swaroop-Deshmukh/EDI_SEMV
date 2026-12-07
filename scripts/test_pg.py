import psycopg2

passwords = ["postgres", "admin", "root", "", "postgrespassword"]
connected = False
for pw in passwords:
    try:
        conn = psycopg2.connect(host="127.0.0.1", port=5432, user="postgres", password=pw, dbname="postgres")
        print(f"Connected to postgres on 5432 with password: '{pw}'")
        cur = conn.cursor()
        cur.execute(
            "SELECT datname FROM pg_database WHERE datname IN ('procurement_db', 'procurement_test', 'procurement_test_db');"
        )
        print("Found databases:", cur.fetchall())
        cur.close()
        conn.close()
        connected = True
        break
    except Exception as e:
        print(f"Failed with password '{pw}':", str(e).strip())

if not connected:
    print("Could not connect with standard test passwords.")

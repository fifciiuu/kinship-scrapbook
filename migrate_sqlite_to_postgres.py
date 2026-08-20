"""One-time copy of an existing scrapbook.db into the Postgres database in $DATABASE_URL.

Usage:
    DATABASE_URL=postgresql://... python migrate_sqlite_to_postgres.py [path/to/scrapbook.db]

Creates the Postgres schema if needed, then copies users, albums, roster, ratings and
notifications. Rows whose primary key already exists in Postgres are skipped, so the
script can be re-run safely.
"""

import os
import sys
import sqlite3

import psycopg2
import psycopg2.extras

TABLES = {
    'users': ['user_id', 'display_name', 'bio', 'avatar_data', 'current_streak', 'max_streak',
              'last_login_date', 'streak_restores_left', 'last_restore_reset_month',
              'streak_color_pref', 'streak_needs_restore', 'created_at'],
    'albums': ['id', 'owner_id', 'album_index', 'album_name'],
    'roster': ['id', 'owner_id', 'album_index', 'name', 'score', 'message', 'image_data',
               'comm_score', 'trust_score', 'support_score', 'values_score', 'enjoy_score',
               'created_at'],
    'ratings': ['id', 'target_id', 'source_id', 'score', 'rater_name', 'rater_message',
                'comm_score', 'trust_score', 'support_score', 'values_score', 'enjoy_score',
                'quiz_data', 'ip_address', 'created_at'],
    'notifications': ['id', 'user_id', 'title', 'message', 'link', 'is_read', 'created_at'],
}

SEQUENCES = {
    'albums': 'albums_id_seq',
    'roster': 'roster_id_seq',
    'ratings': 'ratings_id_seq',
    'notifications': 'notifications_id_seq',
}


def main():
    database_url = os.environ.get('DATABASE_URL')
    if not database_url:
        sys.exit('DATABASE_URL is required (the Postgres connection string).')

    sqlite_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        os.path.dirname(os.path.abspath(__file__)), 'scrapbook.db')
    if not os.path.exists(sqlite_path):
        sys.exit(f'SQLite database not found: {sqlite_path}')

    schema_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'schema_postgres.sql')
    with open(schema_path, 'r', encoding='utf-8') as f:
        schema_sql = f.read()

    source = sqlite3.connect(sqlite_path)
    source.row_factory = sqlite3.Row
    target = psycopg2.connect(database_url)

    try:
        with target.cursor() as cur:
            cur.execute(schema_sql)

            for table, columns in TABLES.items():
                rows = source.execute(f"SELECT {', '.join(columns)} FROM {table}").fetchall()
                if not rows:
                    print(f'{table}: nothing to copy')
                    continue

                conflict_target = 'user_id' if table == 'users' else 'id'
                sql = (
                    f"INSERT INTO {table} ({', '.join(columns)}) VALUES %s "
                    f"ON CONFLICT ({conflict_target}) DO NOTHING"
                )
                psycopg2.extras.execute_values(cur, sql, [tuple(r) for r in rows])
                print(f'{table}: copied up to {len(rows)} rows')

            for table, sequence in SEQUENCES.items():
                cur.execute(
                    f"SELECT setval('{sequence}', COALESCE((SELECT MAX(id) FROM {table}), 1))"
                )

        target.commit()
        print('Migration complete.')
    finally:
        source.close()
        target.close()


if __name__ == '__main__':
    main()

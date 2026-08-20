import os
import sqlite3
import json
import logging
import datetime
import image_utils

try:
    import psycopg2
    import psycopg2.extras
except ImportError:
    psycopg2 = None

logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.environ.get('DATA_DIR') or BASE_DIR
os.makedirs(DATA_DIR, exist_ok=True)
DATABASE = os.environ.get('DATABASE_PATH') or os.path.join(DATA_DIR, 'scrapbook.db')

DATABASE_URL = os.environ.get('DATABASE_URL')
USE_POSTGRES = bool(DATABASE_URL)

class Connection:
    """Thin wrapper so the same SQL runs on SQLite (local) and Postgres (hosted)."""

    def __init__(self):
        if USE_POSTGRES:
            if psycopg2 is None:
                raise RuntimeError('DATABASE_URL is set but psycopg2 is not installed')
            self._raw = psycopg2.connect(DATABASE_URL, cursor_factory=psycopg2.extras.RealDictCursor)
        else:
            self._raw = sqlite3.connect(DATABASE)
            self._raw.row_factory = sqlite3.Row
            self._raw.execute("PRAGMA foreign_keys = ON;")

    def execute(self, sql, params=()):
        if USE_POSTGRES:
            cursor = self._raw.cursor()
            cursor.execute(sql.replace('?', '%s'), params)
            return cursor
        return self._raw.execute(sql, params)

    def insert_returning_id(self, sql, params=()):
        if USE_POSTGRES:
            return self.execute(sql + ' RETURNING id', params).fetchone()['id']
        return self.execute(sql, params).lastrowid

    def executescript(self, script):
        if USE_POSTGRES:
            self._raw.cursor().execute(script)
        else:
            self._raw.executescript(script)

    def commit(self):
        self._raw.commit()

    def close(self):
        self._raw.close()

def get_db_connection():
    return Connection()

def row_to_dict(row):
    """Postgres returns datetime objects where SQLite returns strings; templates expect strings."""
    result = dict(row)
    for key, value in result.items():
        if isinstance(value, datetime.datetime):
            result[key] = value.strftime('%Y-%m-%d %H:%M:%S')
        elif isinstance(value, datetime.date):
            result[key] = value.isoformat()
    return result

def init_db():
    schema_file = 'schema_postgres.sql' if USE_POSTGRES else 'schema.sql'
    schema_path = os.path.join(BASE_DIR, schema_file)
    if os.path.exists(schema_path):
        with open(schema_path, 'r', encoding='utf-8') as f:
            schema_sql = f.read()
        conn = get_db_connection()
        try:
            conn.executescript(schema_sql)
            conn.commit()
        finally:
            conn.close()

def update_user_streak(user_id):
    conn = get_db_connection()
    try:
        user = conn.execute('SELECT current_streak, max_streak, last_login_date, streak_restores_left, last_restore_reset_month, streak_needs_restore FROM users WHERE user_id = ?', (user_id,)).fetchone()
        if not user:
            return
        
        today = datetime.date.today()
        current_month = today.month
        last_reset_month = user['last_restore_reset_month']
        restores_left = user['streak_restores_left']
        
        if last_reset_month != current_month:
            restores_left = 3
            conn.execute('UPDATE users SET streak_restores_left = 3, last_restore_reset_month = ? WHERE user_id = ?', (current_month, user_id))

        last_login_str = user['last_login_date']
        if not last_login_str:
            conn.execute('UPDATE users SET last_login_date = ? WHERE user_id = ?', (today.isoformat(), user_id))
            conn.commit()
            return

        try:
            last_login = datetime.date.fromisoformat(last_login_str)
        except ValueError:
            last_login = today

        delta_days = (today - last_login).days
        if delta_days == 0:
            conn.commit()
            return
        elif delta_days == 1:
            if user['streak_needs_restore'] == 0:
                new_streak = user['current_streak'] + 1
                new_max = max(user['max_streak'], new_streak)
                conn.execute('UPDATE users SET current_streak = ?, max_streak = ?, last_login_date = ? WHERE user_id = ?', (new_streak, new_max, today.isoformat(), user_id))
            else:
                conn.execute('UPDATE users SET last_login_date = ? WHERE user_id = ?', (today.isoformat(), user_id))
        else:
            if restores_left > 0:
                conn.execute('UPDATE users SET streak_needs_restore = 1, last_login_date = ? WHERE user_id = ?', (today.isoformat(), user_id))
            else:
                conn.execute('UPDATE users SET current_streak = 1, streak_needs_restore = 0, last_login_date = ? WHERE user_id = ?', (today.isoformat(), user_id))
                msg = "Your streak reset to zero. Nobody is coming to mourn it."
                conn.execute('INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)', (user_id, "Streak Dead", msg, f"/profile/{user_id}"))

        conn.commit()
    except Exception:
        pass
    finally:
        conn.close()

def ensure_user_exists(user_id):
    conn = get_db_connection()
    user_exists = False
    try:
        user = conn.execute('SELECT user_id FROM users WHERE user_id = ?', (user_id,)).fetchone()
        today = datetime.date.today()
        if not user:
            conn.execute('INSERT INTO users (user_id, last_login_date, last_restore_reset_month) VALUES (?, ?, ?) ON CONFLICT (user_id) DO NOTHING', (user_id, today.isoformat(), today.month))
            conn.execute('INSERT INTO albums (owner_id, album_index, album_name) VALUES (?, 1, ?) ON CONFLICT (owner_id, album_index) DO NOTHING', (user_id, 'ALBUM 1'))
            conn.commit()
        else:
            user_exists = True
    finally:
        conn.close()
        
    if user_exists:
        update_user_streak(user_id)

def get_user_profile(user_id):
    update_user_streak(user_id)
    conn = get_db_connection()
    try:
        user = conn.execute('SELECT * FROM users WHERE user_id = ?', (user_id,)).fetchone()
        if not user:
            return None
        
        profile = row_to_dict(user)
        ratings = conn.execute('SELECT * FROM ratings WHERE target_id = ?', (user_id,)).fetchall()
        roster = conn.execute('SELECT * FROM roster WHERE owner_id = ?', (user_id,)).fetchall()
        albums = conn.execute('SELECT * FROM albums WHERE owner_id = ?', (user_id,)).fetchall()
    finally:
        conn.close()
    
    comm_list = [r['comm_score'] for r in ratings if r['comm_score'] is not None]
    trust_list = [r['trust_score'] for r in ratings if r['trust_score'] is not None]
    support_list = [r['support_score'] for r in ratings if r['support_score'] is not None]
    values_list = [r['values_score'] for r in ratings if r['values_score'] is not None]
    enjoy_list = [r['enjoy_score'] for r in ratings if r['enjoy_score'] is not None]
    
    avg_comm = sum(comm_list) / len(comm_list) if comm_list else 0.0
    avg_trust = sum(trust_list) / len(trust_list) if trust_list else 0.0
    avg_support = sum(support_list) / len(support_list) if support_list else 0.0
    avg_values = sum(values_list) / len(values_list) if values_list else 0.0
    avg_enjoy = sum(enjoy_list) / len(enjoy_list) if enjoy_list else 0.0
    
    profile['radar'] = {
        'comm': avg_comm,
        'trust': avg_trust,
        'support': avg_support,
        'values': avg_values,
        'enjoy': avg_enjoy
    }
    
    radar_avg = (avg_comm + avg_trust + avg_support + avg_values + avg_enjoy) / 5.0
    if radar_avg <= 3.5:
        profile['overall_vibe'] = "Distant Acquaintance"
    elif radar_avg <= 6.5:
        profile['overall_vibe'] = "Friendly Associates"
    elif radar_avg <= 9.5:
        profile['overall_vibe'] = "Close Inner Circle"
    else:
        profile['overall_vibe'] = "Unbreakable Codependency"
        
    transcendental_count = len([f for f in roster if f['score'] is not None and f['score'] > 10.0])
    
    profile['stats'] = {
        'friends_count': len(roster),
        'albums_count': max(1, len(albums)),
        'transcendental_count': transcendental_count,
        'ratings_count': len(ratings)
    }
    
    return profile

def update_user_profile(user_id, display_name, bio, safe_image_path, remove_image):
    conn = get_db_connection()
    try:
        current_user = conn.execute('SELECT avatar_data FROM users WHERE user_id = ?', (user_id,)).fetchone()
        old_avatar = current_user['avatar_data'] if current_user else None

        if remove_image:
            if old_avatar:
                image_utils.delete_physical_image(old_avatar)
            conn.execute('UPDATE users SET display_name = ?, bio = ?, avatar_data = NULL WHERE user_id = ?', (display_name, bio, user_id))
        elif safe_image_path:
            if old_avatar and old_avatar != safe_image_path:
                image_utils.delete_physical_image(old_avatar)
            conn.execute('UPDATE users SET display_name = ?, bio = ?, avatar_data = ? WHERE user_id = ?', (display_name, bio, safe_image_path, user_id))
        else:
            conn.execute('UPDATE users SET display_name = ?, bio = ? WHERE user_id = ?', (display_name, bio, user_id))
        conn.commit()
        return True
    except Exception:
        return False
    finally:
        conn.close()

def restore_user_streak(user_id):
    conn = get_db_connection()
    try:
        user = conn.execute('SELECT streak_restores_left, current_streak FROM users WHERE user_id = ?', (user_id,)).fetchone()
        if not user or user['streak_restores_left'] <= 0:
            return False
        conn.execute('UPDATE users SET streak_needs_restore = 0, streak_restores_left = streak_restores_left - 1 WHERE user_id = ?', (user_id,))
        msg = "You used a restore token. Cheating death will not fix your bad memory though."
        conn.execute('INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)', (user_id, "Streak Saved", msg, f"/profile/{user_id}"))
        conn.commit()
        return True
    except Exception:
        return False
    finally:
        conn.close()

def notify_streak_loss(user_id):
    conn = get_db_connection()
    try:
        msg = "Your streak reset to zero. Nobody is coming to mourn it."
        conn.execute('INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)', (user_id, "Streak Dead", msg, f"/profile/{user_id}"))
        conn.commit()
    except Exception:
        pass
    finally:
        conn.close()

def toggle_user_streak_color(user_id):
    conn = get_db_connection()
    try:
        user = conn.execute('SELECT streak_color_pref FROM users WHERE user_id = ?', (user_id,)).fetchone()
        current_color = user['streak_color_pref'] if user else 'purple'
        new_color = 'pink' if current_color == 'purple' else 'purple'
        conn.execute('UPDATE users SET streak_color_pref = ? WHERE user_id = ?', (new_color, user_id))
        conn.commit()
        return new_color
    finally:
        conn.close()

def get_unread_mail_count(user_id):
    conn = get_db_connection()
    try:
        row = conn.execute('SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0', (user_id,)).fetchone()
        return row['count'] if row else 0
    finally:
        conn.close()

def get_user_notifications(user_id):
    conn = get_db_connection()
    try:
        rows = conn.execute('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC', (user_id,)).fetchall()
        return [row_to_dict(r) for r in rows]
    finally:
        conn.close()

def mark_all_mail_read(user_id):
    conn = get_db_connection()
    try:
        conn.execute('UPDATE notifications SET is_read = 1 WHERE user_id = ?', (user_id,))
        conn.commit()
        return True
    except Exception:
        return False
    finally:
        conn.close()

def delete_notification(mail_id, user_id):
    conn = get_db_connection()
    try:
        conn.execute('DELETE FROM notifications WHERE id = ? AND user_id = ?', (mail_id, user_id))
        conn.commit()
        return True
    except Exception:
        return False
    finally:
        conn.close()

def delete_all_notifications(user_id):
    conn = get_db_connection()
    try:
        conn.execute('DELETE FROM notifications WHERE user_id = ?', (user_id,))
        conn.commit()
        return True
    except Exception:
        return False
    finally:
        conn.close()

def check_existing_vote(target_id, ip_address):
    conn = get_db_connection()
    try:
        row = conn.execute('SELECT id FROM ratings WHERE target_id = ? AND ip_address = ?', (target_id, ip_address)).fetchone()
        return row is not None
    finally:
        conn.close()

def check_submetric_milestones(target_id):
    conn = get_db_connection()
    try:
        ratings = conn.execute('SELECT comm_score, trust_score, support_score, values_score, enjoy_score FROM ratings WHERE target_id = ? ORDER BY id ASC', (target_id,)).fetchall()
        if not ratings or len(ratings) < 2:
            return

        def calculate_averages(rows):
            results = {}
            for key in ['comm', 'trust', 'support', 'values', 'enjoy']:
                col = f"{key}_score"
                vals = [r[col] for r in rows if r[col] is not None]
                results[key] = (sum(vals) / len(vals)) if vals else None
            return results

        current_avgs = calculate_averages(ratings)
        prev_avgs = calculate_averages(ratings[:-1])

        submetric_notifs = []
        metrics_meta = [
            ('comm', 'Radio Silence', 'Your communication average dropped to {val:.1f}. They would probably appreciate it if you spoke up more.',
                     'Certified Yapper', 'Your communication average hit {val:.1f}. Everyone agrees you yap way too much.'),
            ('trust', 'Trust Issues', 'Your average trust score dropped to {val:.1f}. People probably hide their food around you.',
                      'Incognito Mode Personified', 'Your trust average hit {val:.1f}. Do you really keep their secrets or do you just forget them?'),
            ('support', 'Zero Comfort', 'Your support rating dropped to {val:.1f}. You are officially useless in an emotional crisis.',
                        'Emotional Crutch', 'Your support average hit {val:.1f}. You are basically an unpaid therapist at this point.'),
            ('values', 'Moral Deficit', 'Your values average dropped to {val:.1f}. Your moral compass is completely broken.',
                       'Saint Status', 'Your values average hit {val:.1f}. Stop acting so self-righteous.'),
            ('enjoy', 'Party Pooper', 'Your enjoyment average dropped to {val:.1f}. You are a literal vibe killer.',
                      'Impulse Enabler', 'Your enjoyment average hit {val:.1f}. Hanging out with you leads to terrible life decisions.')
        ]

        for key, low_title, low_tmpl, high_title, high_tmpl in metrics_meta:
            curr_val = current_avgs[key]
            prev_val = prev_avgs[key]

            if curr_val is not None:
                if 0.0 <= curr_val <= 3.0:
                    if prev_val is None or prev_val > 3.0:
                        submetric_notifs.append((low_title, low_tmpl.format(val=curr_val)))
                elif curr_val >= 8.0:
                    if prev_val is None or prev_val < 8.0:
                        submetric_notifs.append((high_title, high_tmpl.format(val=curr_val)))

        for title, msg in submetric_notifs:
            conn.execute('INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)',
                         (target_id, title, msg, f"/profile/{target_id}"))

        conn.commit()
    except Exception:
        pass
    finally:
        conn.close()

def insert_rating(target_id, score, rater_name, rater_message, comm_score, trust_score, support_score, values_score, enjoy_score, quiz_data_str, user_ip, source_id):
    conn = get_db_connection()
    try:
        conn.execute('''
            INSERT INTO ratings (target_id, source_id, score, rater_name, rater_message, comm_score, trust_score, support_score, values_score, enjoy_score, quiz_data, ip_address)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (target_id, source_id, score, rater_name, rater_message, comm_score, trust_score, support_score, values_score, enjoy_score, quiz_data_str, user_ip))
        
        display_rater = rater_name if rater_name else "An anonymous friend"
        
        if score > 10.0:
            title = "Unhealthy Bond"
            msg = f"{display_rater} gave you a 10+. This level of attachment is somewhat concerning."
        elif score > 7.0:
            display_score = f"{score:.1f}".rstrip('0').rstrip('.')
            title = "Decent Rating"
            msg = f"{display_rater} gave you a {display_score}. You actually made a good impression for once."
        elif score > 4.0:
            display_score = f"{score:.1f}".rstrip('0').rstrip('.')
            title = "Average Rating"
            msg = f"{display_rater} rated you {display_score}. Completely average. Nothing to celebrate or cry about."
        else:
            display_score = f"{score:.1f}".rstrip('0').rstrip('.')
            title = "Bad News"
            msg = f"{display_rater} gave you a {display_score}. That is pretty rough. You might want to evaluate your life choices."

        link = f"/dashboard/{target_id}"
        conn.execute('INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)', (target_id, title, msg, link))
        
        conn.commit()
    except Exception:
        logger.exception('Failed to insert rating for target %s', target_id)
        return False
    finally:
        conn.close()
        
    check_submetric_milestones(target_id)
    return True

def get_dashboard_results(target_id):
    conn = get_db_connection()
    try:
        rows = conn.execute('SELECT * FROM ratings WHERE target_id = ? ORDER BY created_at DESC', (target_id,)).fetchall()
    finally:
        conn.close()
    
    results = []
    for r in rows:
        row_dict = row_to_dict(r)
        quiz_data = row_dict.get('quiz_data')
        if isinstance(quiz_data, str) and quiz_data.strip():
            try:
                parsed = json.loads(quiz_data)
                row_dict['quiz_data'] = parsed if isinstance(parsed, dict) else {}
            except Exception:
                row_dict['quiz_data'] = {}
        elif not isinstance(quiz_data, dict):
            row_dict['quiz_data'] = {}
        results.append(row_dict)
    return results

def get_roster_friends(owner_id):
    conn = get_db_connection()
    try:
        rows = conn.execute('SELECT * FROM roster WHERE owner_id = ? ORDER BY id ASC', (owner_id,)).fetchall()
        return [row_to_dict(r) for r in rows]
    finally:
        conn.close()

def get_roster_friend(item_id):
    conn = get_db_connection()
    try:
        row = conn.execute('SELECT * FROM roster WHERE id = ?', (item_id,)).fetchone()
        return row_to_dict(row) if row else None
    finally:
        conn.close()

def get_albums(owner_id):
    conn = get_db_connection()
    try:
        rows = conn.execute('SELECT album_index, album_name FROM albums WHERE owner_id = ?', (owner_id,)).fetchall()
        return {r['album_index']: r['album_name'] for r in rows}
    finally:
        conn.close()

def get_valid_albums(owner_id):
    conn = get_db_connection()
    try:
        rows = conn.execute('''
            SELECT album_index FROM roster 
            WHERE owner_id = ? AND (comm_score IS NOT NULL OR trust_score IS NOT NULL OR support_score IS NOT NULL OR values_score IS NOT NULL OR enjoy_score IS NOT NULL)
            GROUP BY album_index HAVING COUNT(*) >= 2
        ''', (owner_id,)).fetchall()
        return [r['album_index'] for r in rows]
    finally:
        conn.close()

def check_and_notify_album_capacity(owner_id, album_index):
    if not owner_id:
        return
    conn = get_db_connection()
    try:
        count_row = conn.execute('SELECT COUNT(*) as count FROM roster WHERE owner_id = ? AND album_index = ?', (owner_id, album_index)).fetchone()
        friend_count = count_row['count'] if count_row else 0
        if friend_count == 12:
            album_row = conn.execute('SELECT album_name FROM albums WHERE owner_id = ? AND album_index = ?', (owner_id, album_index)).fetchone()
            album_name = album_row['album_name'] if album_row else f"ALBUM {album_index}"
            msg = f"Album '{album_name}' has 12 polaroids now. Stop crowding people in this folder and make a new album."
            link = f"/roster/{owner_id}"
            conn.execute('INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)', (owner_id, "Album Full", msg, link))
            conn.commit()
    except Exception:
        pass
    finally:
        conn.close()

def insert_roster_friend(owner_id, album_index, name, score, message, safe_image_path, comm_score, trust_score, support_score, values_score, enjoy_score):
    conn = get_db_connection()
    try:
        new_id = conn.insert_returning_id('''
            INSERT INTO roster (owner_id, album_index, name, score, message, image_data, comm_score, trust_score, support_score, values_score, enjoy_score)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (owner_id, album_index, name, score, message, safe_image_path, comm_score, trust_score, support_score, values_score, enjoy_score))
        conn.commit()
    except Exception:
        logger.exception('Failed to insert roster friend for owner %s', owner_id)
        return None
    finally:
        conn.close()
        
    check_and_notify_album_capacity(owner_id, album_index)
    return new_id

def update_roster_friend(item_id, album_index, name, score, message, safe_image_path, comm_score, trust_score, support_score, values_score, enjoy_score):
    conn = get_db_connection()
    owner_id = None
    old_album_index = None
    try:
        existing = conn.execute('SELECT owner_id, album_index FROM roster WHERE id = ?', (item_id,)).fetchone()
        if existing:
            owner_id = existing['owner_id']
            old_album_index = existing['album_index']

        conn.execute('''
            UPDATE roster SET album_index = ?, name = ?, score = ?, message = ?, image_data = ?, comm_score = ?, trust_score = ?, support_score = ?, values_score = ?, enjoy_score = ?
            WHERE id = ?
        ''', (album_index, name, score, message, safe_image_path, comm_score, trust_score, support_score, values_score, enjoy_score, item_id))
        conn.commit()
    except Exception:
        return False
    finally:
        conn.close()
        
    if owner_id and old_album_index is not None and old_album_index != album_index:
        check_and_notify_album_capacity(owner_id, album_index)
    return True

def insert_duplicate_roster_friend(owner_id, new_album_index, name, score, message, image_data, comm_score, trust_score, support_score, values_score, enjoy_score):
    dup_image_path = image_utils.duplicate_physical_image(image_data) if image_data else None
    return insert_roster_friend(owner_id, new_album_index, name, score, message, dup_image_path, comm_score, trust_score, support_score, values_score, enjoy_score)

def delete_roster_friend(item_id):
    conn = get_db_connection()
    try:
        conn.execute('DELETE FROM roster WHERE id = ?', (item_id,))
        conn.commit()
        return True
    except Exception:
        return False
    finally:
        conn.close()

def rename_album(owner_id, album_index, album_name):
    conn = get_db_connection()
    try:
        existing = conn.execute('SELECT id FROM albums WHERE owner_id = ? AND album_index = ?', (owner_id, album_index)).fetchone()
        conn.execute('''
            INSERT INTO albums (owner_id, album_index, album_name) VALUES (?, ?, ?)
            ON CONFLICT(owner_id, album_index) DO UPDATE SET album_name = excluded.album_name
        ''', (owner_id, album_index, album_name))
        
        if existing is None and album_index == 10:
            msg = "You reached 10 albums. You can stop making new ones now."
            link = f"/roster/{owner_id}"
            conn.execute('INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)', (owner_id, "Max Capacity", msg, link))
            
        conn.commit()
        return True
    except Exception:
        return False
    finally:
        conn.close()

def get_album_image_paths(owner_id, album_index):
    conn = get_db_connection()
    try:
        rows = conn.execute('SELECT image_data FROM roster WHERE owner_id = ? AND album_index = ?', (owner_id, album_index)).fetchall()
        return [r['image_data'] for r in rows if r['image_data']]
    finally:
        conn.close()

def delete_album_and_reindex(owner_id, album_index):
    conn = get_db_connection()
    try:
        conn.execute('DELETE FROM roster WHERE owner_id = ? AND album_index = ?', (owner_id, album_index))
        conn.execute('DELETE FROM albums WHERE owner_id = ? AND album_index = ?', (owner_id, album_index))
        
        albums = conn.execute('SELECT album_index, album_name FROM albums WHERE owner_id = ? ORDER BY album_index ASC', (owner_id,)).fetchall()
        
        for idx, alb in enumerate(albums, start=1):
            old_idx = alb['album_index']
            conn.execute('UPDATE albums SET album_index = ? WHERE owner_id = ? AND album_index = ?', (-idx, owner_id, old_idx))
            conn.execute('UPDATE roster SET album_index = ? WHERE owner_id = ? AND album_index = ?', (-idx, owner_id, old_idx))
            
        for idx, _ in enumerate(albums, start=1):
            conn.execute('UPDATE albums SET album_index = ? WHERE owner_id = ? AND album_index = ?', (idx, owner_id, -idx))
            conn.execute('UPDATE roster SET album_index = ? WHERE owner_id = ? AND album_index = ?', (idx, owner_id, -idx))
                
        conn.commit()
        return True
    except Exception:
        return False
    finally:
        conn.close()

def get_roster_friends_with_metrics(owner_id):
    conn = get_db_connection()
    try:
        rows = conn.execute('''
            SELECT * FROM roster 
            WHERE owner_id = ? AND (comm_score IS NOT NULL OR trust_score IS NOT NULL OR support_score IS NOT NULL OR values_score IS NOT NULL OR enjoy_score IS NOT NULL)
            ORDER BY id ASC
        ''', (owner_id,)).fetchall()
        return [row_to_dict(r) for r in rows]
    finally:
        conn.close()

def clone_template_db(source_id, new_id):
    conn = get_db_connection()
    try:
        source_user = conn.execute('SELECT * FROM users WHERE user_id = ?', (source_id,)).fetchone()
        if not source_user:
            return False
            
        conn.execute('INSERT INTO users (user_id, display_name, bio, avatar_data) VALUES (?, ?, ?, ?)',
                     (new_id, source_user['display_name'], source_user['bio'], source_user['avatar_data']))
        
        albums = conn.execute('SELECT * FROM albums WHERE owner_id = ?', (source_id,)).fetchall()
        for alb in albums:
            conn.execute('INSERT INTO albums (owner_id, album_index, album_name) VALUES (?, ?, ?)',
                         (new_id, alb['album_index'], alb['album_name']))
                         
        if len(albums) == 10:
            msg = "You reached 10 albums. You can stop making new ones now."
            link = f"/roster/{new_id}"
            conn.execute('INSERT INTO notifications (user_id, title, message, link) VALUES (?, ?, ?, ?)', (new_id, "Max Capacity", msg, link))
                         
        roster = conn.execute('SELECT * FROM roster WHERE owner_id = ?', (source_id,)).fetchall()
        for f in roster:
            dup_img = image_utils.duplicate_physical_image(f['image_data']) if f['image_data'] else None
            conn.execute('''
                INSERT INTO roster (owner_id, album_index, name, score, message, image_data, comm_score, trust_score, support_score, values_score, enjoy_score)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ''', (new_id, f['album_index'], f['name'], f['score'], f['message'], dup_img, f['comm_score'], f['trust_score'], f['support_score'], f['values_score'], f['enjoy_score']))
            
        conn.commit()
        return True
    except Exception:
        return False
    finally:
        conn.close()
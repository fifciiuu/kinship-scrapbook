import os
import uuid
import json
import time
import threading
from functools import wraps
from flask import Flask, render_template, request, jsonify, make_response, redirect, url_for
import db_helper
import image_utils

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY', 'your-fallback-secret-key-change-in-production')

rate_limit_tracker = {}
rate_limit_lock = threading.Lock()

db_helper.init_db()

def clamp_value(val, allow_none=False):
    if val is None or val == "":
        return None if allow_none else 0.0
    try:
        return max(0.0, min(10.5, float(val)))
    except (ValueError, TypeError):
        return None if allow_none else 0.0

def clean_rate_limits():
    current_time = time.time()
    with rate_limit_lock:
        expired_ips = []
        for ip, timestamps in list(rate_limit_tracker.items()):
            valid_ts = [ts for ts in timestamps if current_time - ts < 60]
            if valid_ts:
                rate_limit_tracker[ip] = valid_ts
            else:
                expired_ips.append(ip)
        for ip in expired_ips:
            rate_limit_tracker.pop(ip, None)

def get_session_user_id():
    return request.cookies.get('user_id')

def is_valid_user_id(value):
    try:
        uuid.UUID(str(value))
    except (ValueError, AttributeError, TypeError):
        return False
    return True

def require_session_owner(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        data = request.get_json() or {}
        session_user_id = get_session_user_id()
        owner_id = data.get('owner_id') or data.get('user_id') or data.get('userId') or kwargs.get('owner_id')
        
        if not session_user_id or (owner_id and session_user_id != owner_id):
            return jsonify({'status': 'error', 'message': 'Unauthorized action'}), 403
        return f(*args, **kwargs)
    return decorated_function

@app.route('/')
def home():
    my_id = get_session_user_id()
    is_new = False
    
    if not my_id:
        my_id = str(uuid.uuid4())
        is_new = True

    db_helper.ensure_user_exists(my_id)
    unread_count = db_helper.get_unread_mail_count(my_id)
        
    share_link = f"{request.host_url.rstrip('/')}{url_for('rate_friend', target_id=my_id)}"
    
    response = make_response(render_template('home.html', my_id=my_id, share_link=share_link, unread_count=unread_count))
    if is_new:
        response.set_cookie('user_id', my_id, max_age=60*60*24*365, path='/', httponly=False, samesite='Lax')
    return response

@app.route('/api/mail')
def fetch_mail():
    user_id = get_session_user_id()
    if not user_id:
        return jsonify({'status': 'error', 'message': 'User ID required', 'notifications': [], 'unread_count': 0}), 400
    
    notifications = db_helper.get_user_notifications(user_id)
    unread_count = db_helper.get_unread_mail_count(user_id)
    return jsonify({'status': 'success', 'notifications': notifications, 'unread_count': unread_count})

@app.route('/api/mail/read_all', methods=['POST'])
def mark_mail_read():
    user_id = get_session_user_id()
    if not user_id:
        return jsonify({'status': 'error', 'message': 'User ID required'}), 400
        
    success = db_helper.mark_all_mail_read(user_id)
    if success:
        return jsonify({'status': 'success'})
    return jsonify({'status': 'error', 'message': 'Database operation failed'}), 500

@app.route('/api/mail/delete/<int:mail_id>', methods=['POST'])
def delete_single_mail(mail_id):
    user_id = get_session_user_id()
    if not user_id:
        return jsonify({'status': 'error', 'message': 'User ID required'}), 400
        
    success = db_helper.delete_notification(mail_id, user_id)
    unread_count = db_helper.get_unread_mail_count(user_id)
    if success:
        return jsonify({'status': 'success', 'unread_count': unread_count})
    return jsonify({'status': 'error', 'message': 'Database operation failed'}), 500

@app.route('/api/mail/delete_all', methods=['POST'])
def delete_all_mail():
    user_id = get_session_user_id()
    if not user_id:
        return jsonify({'status': 'error', 'message': 'User ID required'}), 400
        
    success = db_helper.delete_all_notifications(user_id)
    if success:
        return jsonify({'status': 'success', 'unread_count': 0})
    return jsonify({'status': 'error', 'message': 'Database operation failed'}), 500

@app.route('/profile/<owner_id>')
def profile_view(owner_id):
    db_helper.ensure_user_exists(owner_id)
    profile = db_helper.get_user_profile(owner_id)
    if not profile:
        return redirect(url_for('home'))
    return render_template('profile.html', owner_id=owner_id, profile=profile)

@app.route('/api/profile/update', methods=['POST'])
@require_session_owner
def update_profile():
    data = request.get_json()
    if not data:
        return jsonify({'status': 'error', 'message': 'Invalid Payload'}), 400

    user_id = data.get('user_id')
    display_name = (data.get('display_name') or '').strip()
    bio = (data.get('bio') or '').strip()
    image_data = data.get('image_data')
    image_action = data.get('image_action', 'keep')

    if not display_name or len(display_name) < 1 or len(display_name) > 20:
        return jsonify({'status': 'error', 'message': 'Name must be between 1 and 20 characters.'}), 400

    safe_image_path = None
    remove_image = False

    if image_action == 'remove':
        remove_image = True
    elif image_action == 'update' and image_data and image_data.startswith('data:image'):
        safe_image_path = image_utils.process_image(image_data)

    success = db_helper.update_user_profile(user_id, display_name, bio, safe_image_path, remove_image)
    if success:
        return jsonify({'status': 'success'})
    return jsonify({'status': 'error', 'message': 'Failed to update profile'}), 500

@app.route('/api/profile/restore_streak', methods=['POST'])
@require_session_owner
def restore_streak():
    data = request.get_json()
    user_id = data.get('user_id')
    success = db_helper.restore_user_streak(user_id)
    if success:
        return jsonify({'status': 'success'})
    return jsonify({'status': 'error', 'message': 'Cannot restore streak'}), 400

@app.route('/api/profile/toggle_color', methods=['POST'])
@require_session_owner
def toggle_streak_color():
    data = request.get_json()
    user_id = data.get('user_id')
    new_color = db_helper.toggle_user_streak_color(user_id)
    return jsonify({'status': 'success', 'new_color': new_color})

@app.route('/rate/<target_id>')
def rate_friend(target_id):
    if not is_valid_user_id(target_id):
        return redirect(url_for('home'))
    db_helper.ensure_user_exists(target_id)
    return render_template('rate_friend.html', target_id=target_id)

@app.route('/quiz/<target_id>')
def take_quiz(target_id):
    if not is_valid_user_id(target_id):
        return redirect(url_for('home'))
    db_helper.ensure_user_exists(target_id)
    return render_template('quiz.html', target_id=target_id)

@app.route('/submit', methods=['POST'])
def submit_score():
    user_ip = request.headers.get('X-Forwarded-For', request.remote_addr)
    if user_ip:
        user_ip = user_ip.split(',')[0].strip()
        
    clean_rate_limits()

    with rate_limit_lock:
        if user_ip not in rate_limit_tracker:
            rate_limit_tracker[user_ip] = []
        if len(rate_limit_tracker[user_ip]) >= 5:
            return jsonify({'status': 'error', 'message': 'Too Many Requests.'}), 429

    data = request.get_json()
    if not data:
        return jsonify({'status': 'error', 'message': 'Invalid Data'}), 400
    
    score = clamp_value(data.get('score'))
    target_id = data.get('target_id')
    source_id = data.get('source_id', str(uuid.uuid4()))
    rater_name = (data.get('rater_name') or '')[:50]
    rater_message = (data.get('rater_message') or '')[:500]
    
    if not target_id:
        return jsonify({'status': 'error', 'message': 'Target ID Required'}), 400

    if not is_valid_user_id(target_id):
        return jsonify({'status': 'error', 'message': 'Invalid Target ID'}), 400

    db_helper.ensure_user_exists(target_id)
    
    comm_score = clamp_value(data.get('comm_score'), allow_none=True)
    trust_score = clamp_value(data.get('trust_score'), allow_none=True)
    support_score = clamp_value(data.get('support_score'), allow_none=True)
    values_score = clamp_value(data.get('values_score'), allow_none=True)
    enjoy_score = clamp_value(data.get('enjoy_score'), allow_none=True)
    
    quiz_data = data.get('quiz_data')
    quiz_data_str = json.dumps(quiz_data) if quiz_data else None
    
    if db_helper.check_existing_vote(target_id, user_ip):
        return jsonify({'status': 'error', 'message': 'You Already Voted!'}), 429

    with rate_limit_lock:
        rate_limit_tracker[user_ip].append(time.time())
        
    success = db_helper.insert_rating(target_id, score, rater_name, rater_message, comm_score, trust_score, support_score, values_score, enjoy_score, quiz_data_str, user_ip, source_id)
    
    if success:
        return jsonify({'status': 'success'})
    return jsonify({'status': 'error', 'message': 'Database Processing Failed.'}), 500

@app.route('/dashboard/<target_id>')
def dashboard(target_id):
    parsed_results = db_helper.get_dashboard_results(target_id)
    
    total = sum([row['score'] for row in parsed_results])
    average = (total / len(parsed_results)) if parsed_results else 0.0
    
    return render_template('dashboard.html', results=parsed_results, average=average, target_id=target_id)

@app.route('/roster/<owner_id>')
def roster_editor(owner_id):
    friends = db_helper.get_roster_friends(owner_id)
    albums_dict = db_helper.get_albums(owner_id)
    valid_albums = db_helper.get_valid_albums(owner_id)
    can_compare = len(valid_albums) > 0
    
    return render_template('roster_editor.html', owner_id=owner_id, friends=friends, albums=albums_dict, can_compare=can_compare, valid_albums=valid_albums)

@app.route('/roster/add', methods=['POST'])
@require_session_owner
def add_roster_friend():
    data = request.get_json()
    if not data:
        return jsonify({'status': 'error', 'message': 'Invalid Payload'}), 400
    
    owner_id = data.get('owner_id')
    name = (data.get('name') or '')[:50]
    message = (data.get('message') or '')[:500]
    album_index = int(data.get('album_index', 1))
    
    if not name:
        return jsonify({'status': 'error', 'message': 'Name required'}), 400
    
    score = clamp_value(data.get('score'))
    comm_score = clamp_value(data.get('comm_score'), allow_none=True)
    trust_score = clamp_value(data.get('trust_score'), allow_none=True)
    support_score = clamp_value(data.get('support_score'), allow_none=True)
    values_score = clamp_value(data.get('values_score'), allow_none=True)
    enjoy_score = clamp_value(data.get('enjoy_score'), allow_none=True)
    
    image_data = data.get('image_data')
    safe_image_path = image_utils.process_image(image_data)
    
    new_id = db_helper.insert_roster_friend(
        owner_id, album_index, name, score, message, 
        safe_image_path, comm_score, trust_score, support_score, values_score, enjoy_score
    )
    if new_id:
        return jsonify({'status': 'success', 'id': new_id})
    return jsonify({'status': 'error', 'message': 'Failed To Add Friend'}), 500

@app.route('/roster/update/<int:item_id>', methods=['POST'])
def update_roster_friend(item_id):
    data = request.get_json()
    if not data:
        return jsonify({'status': 'error', 'message': 'Invalid Payload'}), 400
    
    existing_item = db_helper.get_roster_friend(item_id)
    if not existing_item:
        return jsonify({'status': 'error', 'message': 'Item Not Found'}), 404

    session_user_id = get_session_user_id()
    if not session_user_id or session_user_id != existing_item['owner_id']:
        return jsonify({'status': 'error', 'message': 'Unauthorized action'}), 403

    album_index = int(data.get('album_index', existing_item['album_index']))
    name = (data.get('name') or '')[:50]
    message = (data.get('message') or '')[:500]
    score = clamp_value(data.get('score'))
    comm_score = clamp_value(data.get('comm_score'), allow_none=True)
    trust_score = clamp_value(data.get('trust_score'), allow_none=True)
    support_score = clamp_value(data.get('support_score'), allow_none=True)
    values_score = clamp_value(data.get('values_score'), allow_none=True)
    enjoy_score = clamp_value(data.get('enjoy_score'), allow_none=True)
    
    image_data = data.get('image_data')
    image_action = data.get('image_action', 'keep')
    old_image_path = existing_item['image_data']
    
    safe_image_path = old_image_path

    if image_action == 'remove' or (image_data is None and 'image_data' in data):
        if old_image_path:
            image_utils.delete_physical_image(old_image_path)
        safe_image_path = None
    elif image_data and isinstance(image_data, str) and image_data.startswith('data:image'):
        if old_image_path:
            image_utils.delete_physical_image(old_image_path)
        safe_image_path = image_utils.process_image(image_data)
    elif isinstance(image_data, str) and image_data.startswith('/static/'):
        safe_image_path = image_data

    success = db_helper.update_roster_friend(
        item_id, album_index, name, score, message, 
        safe_image_path, comm_score, trust_score, support_score, values_score, enjoy_score
    )
    if success:
        return jsonify({'status': 'success'})
    return jsonify({'status': 'error', 'message': 'Failed To Update Friend'}), 500

@app.route('/roster/duplicate/<int:item_id>', methods=['POST'])
def duplicate_roster_friend(item_id):
    data = request.get_json()
    if not data or 'album_index' not in data:
        return jsonify({'status': 'error', 'message': 'Invalid Payload'}), 400
    
    row = db_helper.get_roster_friend(item_id)
    if not row:
        return jsonify({'status': 'error', 'message': 'Item Not Found'}), 404

    session_user_id = get_session_user_id()
    if not session_user_id or session_user_id != row['owner_id']:
        return jsonify({'status': 'error', 'message': 'Unauthorized action'}), 403

    new_album_index = int(data.get('album_index'))
    new_id = db_helper.insert_duplicate_roster_friend(
        row['owner_id'], new_album_index, row['name'], row['score'], row['message'], 
        row['image_data'], row['comm_score'], row['trust_score'], 
        row['support_score'], row['values_score'], row['enjoy_score']
    )
    if new_id:
        return jsonify({'status': 'success', 'new_id': new_id})
    return jsonify({'status': 'error', 'message': 'Duplicate Failed'}), 500

@app.route('/roster/delete/<int:item_id>', methods=['POST'])
def delete_roster_friend(item_id):
    existing_item = db_helper.get_roster_friend(item_id)
    if not existing_item:
        return jsonify({'status': 'error', 'message': 'Item Not Found'}), 404

    session_user_id = get_session_user_id()
    if not session_user_id or session_user_id != existing_item['owner_id']:
        return jsonify({'status': 'error', 'message': 'Unauthorized action'}), 403

    image_path = existing_item['image_data']
    image_utils.delete_physical_image(image_path)
            
    success = db_helper.delete_roster_friend(item_id)
    if success:
        return jsonify({'status': 'success'})
    return jsonify({'status': 'error', 'message': 'Failed To Delete Friend'}), 500

@app.route('/album/rename', methods=['POST'])
@require_session_owner
def rename_album():
    data = request.get_json()
    owner_id = data.get('owner_id')
    album_index = data.get('album_index')
    album_name = (data.get('album_name') or '')[:40]
    
    if album_index is None or not album_name:
        return jsonify({'status': 'error', 'message': 'Missing Parameters'}), 400

    success = db_helper.rename_album(owner_id, int(album_index), album_name)
    if success:
        return jsonify({'status': 'success'})
    return jsonify({'status': 'error', 'message': 'Failed To Rename Album'}), 500

@app.route('/album/delete', methods=['POST'])
@require_session_owner
def delete_album():
    data = request.get_json()
    owner_id = data.get('owner_id')
    album_index = data.get('album_index')
    
    if album_index is None:
        return jsonify({'status': 'error', 'message': 'Missing Parameters'}), 400

    album_index = int(album_index)
    image_paths = db_helper.get_album_image_paths(owner_id, album_index)
    for img_path in image_paths:
        image_utils.delete_physical_image(img_path)

    success = db_helper.delete_album_and_reindex(owner_id, album_index)
    if success:
        return jsonify({'status': 'success'})
    return jsonify({'status': 'error', 'message': 'Failed To Delete Album'}), 500

@app.route('/compare/<owner_id>')
def compare_page(owner_id):
    valid_albums = db_helper.get_valid_albums(owner_id)
    
    if not valid_albums:
        return redirect(url_for('roster_editor', owner_id=owner_id))
        
    friends = db_helper.get_roster_friends_with_metrics(owner_id)
    albums_dict = db_helper.get_albums(owner_id)
    
    return render_template('compare.html', owner_id=owner_id, friends=friends, albums=albums_dict, valid_albums=valid_albums)

@app.route('/api/clone_template', methods=['POST'])
def clone_template():
    data = request.get_json()
    if not data:
        return jsonify({'status': 'error', 'message': 'Invalid Payload'}), 400
        
    source_id = data.get('sourceId')
    if not source_id:
        return jsonify({'status': 'error', 'message': 'Source ID Required'}), 400
        
    new_id = str(uuid.uuid4())
    success = db_helper.clone_template_db(source_id, new_id)
    
    if success:
        return jsonify({'status': 'success', 'newId': new_id})
    return jsonify({'status': 'error', 'message': 'Failed To Clone Template'}), 500

@app.route('/view/<owner_id>')
def view_only(owner_id):
    friends = db_helper.get_roster_friends(owner_id)
    albums_dict = db_helper.get_albums(owner_id)
    
    return render_template('view_only.html', owner_id=owner_id, friends=friends, albums=albums_dict)

@app.route('/template/<owner_id>')
def template_gateway(owner_id):
    return render_template('template_gateway.html', owner_id=owner_id)

if __name__ == '__main__':
    debug_mode = os.environ.get('FLASK_DEBUG', 'False').lower() == 'true'
    app.run(debug=debug_mode)
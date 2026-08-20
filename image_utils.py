import os
import io
import uuid
import base64
import shutil
import logging
import requests
from PIL import Image

logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_FOLDER = os.path.join(BASE_DIR, 'static', 'uploads')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

SUPABASE_URL = (os.environ.get('SUPABASE_URL') or '').rstrip('/')
SUPABASE_SERVICE_ROLE_KEY = os.environ.get('SUPABASE_SERVICE_ROLE_KEY')
SUPABASE_BUCKET = os.environ.get('SUPABASE_BUCKET', 'scrapbook-uploads')
USE_SUPABASE_STORAGE = bool(SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)

def _public_url(filename):
    return f"{SUPABASE_URL}/storage/v1/object/public/{SUPABASE_BUCKET}/{filename}"

def _remote_filename(image_path):
    prefix = f"{SUPABASE_URL}/storage/v1/object/public/{SUPABASE_BUCKET}/"
    if USE_SUPABASE_STORAGE and isinstance(image_path, str) and image_path.startswith(prefix):
        return image_path[len(prefix):]
    return None

def _supabase_request(method, filename, **kwargs):
    url = f"{SUPABASE_URL}/storage/v1/object/{SUPABASE_BUCKET}/{filename}"
    headers = {'Authorization': f"Bearer {SUPABASE_SERVICE_ROLE_KEY}"}
    headers.update(kwargs.pop('headers', {}))
    return requests.request(method, url, headers=headers, timeout=30, **kwargs)

def _store_bytes(data, ext='.jpg', content_type='image/jpeg'):
    filename = f"{uuid.uuid4().hex}{ext}"

    if USE_SUPABASE_STORAGE:
        response = _supabase_request('POST', filename, data=data, headers={'Content-Type': content_type})
        if not response.ok:
            logger.error('Supabase upload failed (%s): %s', response.status_code, response.text[:200])
            return None
        return _public_url(filename)

    filepath = os.path.join(UPLOAD_FOLDER, filename)
    with open(filepath, 'wb') as f:
        f.write(data)
    return f"/static/uploads/{filename}"

def _resolve_upload_path(image_path):
    if not image_path or not isinstance(image_path, str):
        return None
    
    clean_path = image_path.strip().lstrip('/')
    if not clean_path.startswith('static/uploads/'):
        return None
    
    full_path = os.path.join(BASE_DIR, clean_path)
    
    try:
        if os.path.commonpath([full_path, UPLOAD_FOLDER]) == UPLOAD_FOLDER and os.path.exists(full_path):
            return full_path
    except ValueError:
        return None
    return None

def delete_physical_image(image_path):
    remote_filename = _remote_filename(image_path)
    if remote_filename:
        try:
            _supabase_request('DELETE', remote_filename)
        except requests.RequestException:
            logger.exception('Supabase delete failed for %s', remote_filename)
        return

    full_path = _resolve_upload_path(image_path)
    if full_path:
        try:
            os.remove(full_path)
        except OSError:
            pass

def duplicate_physical_image(image_path):
    remote_filename = _remote_filename(image_path)
    if remote_filename:
        try:
            response = requests.get(image_path, timeout=30)
            if not response.ok:
                return image_path
            ext = os.path.splitext(remote_filename)[1] or '.jpg'
            return _store_bytes(response.content, ext, response.headers.get('Content-Type', 'image/jpeg')) or image_path
        except requests.RequestException:
            logger.exception('Supabase duplicate failed for %s', remote_filename)
            return image_path

    full_path = _resolve_upload_path(image_path)
    if not full_path:
        return image_path
    
    try:
        ext = os.path.splitext(full_path)[1] or ".jpg"
        new_filename = f"{uuid.uuid4().hex}{ext}"
        new_filepath = os.path.join(UPLOAD_FOLDER, new_filename)
        shutil.copy2(full_path, new_filepath)
        return f"/static/uploads/{new_filename}"
    except OSError:
        return image_path

def process_image(b64_string):
    if not b64_string or not isinstance(b64_string, str) or not b64_string.startswith('data:image'):
        return b64_string
    if len(b64_string) > 5 * 1024 * 1024:
        return None
        
    try:
        _, encoded = b64_string.split(",", 1)
        image_bytes = base64.b64decode(encoded)
        
        with io.BytesIO(image_bytes) as byte_stream:
            with Image.open(byte_stream) as img:
                img = img.convert("RGB")
                clean_img = Image.new("RGB", img.size)
                clean_img.paste(img)
                clean_img.thumbnail((800, 800), Image.Resampling.LANCZOS)
                
                with io.BytesIO() as out:
                    clean_img.save(out, "JPEG", quality=85)
                    return _store_bytes(out.getvalue())
    except Exception:
        logger.exception('Failed to process uploaded image')
        return None

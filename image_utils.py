import os
import io
import uuid
import base64
import shutil
from PIL import Image

UPLOAD_FOLDER = os.path.abspath(os.path.join('static', 'uploads'))
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

def _resolve_upload_path(image_path):
    if not image_path or not isinstance(image_path, str):
        return None
    
    clean_path = image_path.strip().lstrip('/')
    if not clean_path.startswith('static/uploads/'):
        return None
    
    full_path = os.path.abspath(clean_path)
    
    try:
        if os.path.commonpath([full_path, UPLOAD_FOLDER]) == UPLOAD_FOLDER and os.path.exists(full_path):
            return full_path
    except ValueError:
        return None
    return None

def delete_physical_image(image_path):
    full_path = _resolve_upload_path(image_path)
    if full_path:
        try:
            os.remove(full_path)
        except OSError:
            pass

def duplicate_physical_image(image_path):
    full_path = _resolve_upload_path(image_path)
    if not full_path:
        return image_path
    
    try:
        ext = os.path.splitext(full_path)[1] or ".jpg"
        new_filename = f"{uuid.uuid4().hex}{ext}"
        new_filepath = os.path.join(UPLOAD_FOLDER, new_filename)
        shutil.copy2(full_path, new_filepath)
        return "/" + os.path.relpath(new_filepath).replace("\\", "/")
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
                
                filename = f"{uuid.uuid4().hex}.jpg"
                filepath = os.path.join(UPLOAD_FOLDER, filename)
                clean_img.save(filepath, "JPEG", quality=85)
                return "/" + os.path.relpath(filepath).replace("\\", "/")
    except Exception:
        return None
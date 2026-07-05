import requests
import os
import time
import threading
import bcrypt
import psycopg2
from psycopg2 import pool
import cv2

from flask import Flask, Response, jsonify, request
from ultralytics import YOLO

# ==============================
# WEBCAM LAPTOP STREAM
# ==============================
WEBCAM_INDEX = 1 # Gunakan 0 untuk webcam utama laptop

class VideoStream:
    def __init__(self, src):
        self.cap = cv2.VideoCapture(src, cv2.CAP_DSHOW)
        self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        self.frame = None
        self.lock = threading.Lock()
        self.stopped = False

    def start(self):
        threading.Thread(target=self.update, daemon=True).start()
        return self

    def update(self):
        while not self.stopped:
            ret, frame = self.cap.read()
            if ret:
                with self.lock:
                    self.frame = frame
            time.sleep(0.01)

    def read(self):
        with self.lock:
            return None if self.frame is None else self.frame.copy()

# Menjalankan stream menggunakan webcam laptop
vs = VideoStream(WEBCAM_INDEX).start()

# ==============================
# LOAD YOLO MODEL
# ==============================
model = YOLO("best800.pt")

# ==============================
# CONFIGURATION THRESHOLD (0.75 sampai 0.90)
# ==============================
CONF_MIN = 0.75  # Batas minimal 75%
CONF_MAX = 0.90  # Batas maksimal 90%

# ==============================
# KIRIM TELEGRAM
# ==============================
TELEGRAM_BOT_TOKEN = "8406695939:AAFvE0B6h5vNA1q2JByOwyyXz8YyFKGs8Ow"
TELEGRAM_CHAT_ID = "1849385285"

# ==============================
# FLASK APP
# ==============================
app = Flask(__name__)

# =========================
# POSTGRESQL CONFIG + POOL
# =========================
DB_CONFIG = {
    "host": "localhost",
    "database": "smartfarming",
    "user": "zaky",
    "password": "zaky12345",
    "port": 5432
}

db_pool = psycopg2.pool.SimpleConnectionPool(1, 10, **DB_CONFIG)

def get_db():
    return db_pool.getconn()

def release_db(conn):
    db_pool.putconn(conn)

# =========================
# SAVE IMAGE
# =========================
DETECTIONS_DIR = os.path.join(os.path.dirname(__file__), "detections")
os.makedirs(DETECTIONS_DIR, exist_ok=True)

def save_detection_frame(frame):
    timestamp = time.strftime("%Y%m%d_%H%M%S")
    filename = f"kuncup_{timestamp}.jpg"
    path = os.path.join(DETECTIONS_DIR, filename)
    cv2.imwrite(path, frame)
    return filename

# ==============================
# PENGIRIMAN GAMBAR
# ==============================
def send_telegram_photo(frame, caption="🌼 Deteksi Kuncup"):
    try:
        _, buffer = cv2.imencode(".jpg", frame)
        image_bytes = buffer.tobytes()

        url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendPhoto"
        files = {"photo": ("kuncup.jpg", image_bytes)}
        data = {"chat_id": TELEGRAM_CHAT_ID, "caption": caption}

        response = requests.post(url, files=files, data=data, timeout=10)
        if response.status_code == 200:
            print("📨 Telegram terkirim sukses!")
        else:
            print(f"❌ Telegram gagal respons: {response.text}")
    except Exception as e:
        print("❌ Telegram error:", e)

# =========================
# INSERT DATABASE
# =========================
def store_to_postgres(status, confidence, image_name, inference_ms):
    conn = None
    try:
        conn = get_db()
        cur = conn.cursor()

        query = """
        INSERT INTO flower_logs 
        (status, confidence, image_url, inference_ms) 
        VALUES (%s, %s, %s, %s)
        """
        cur.execute(query, (status, confidence, image_name, inference_ms))
        conn.commit()
        cur.close()
        print(f"✅ Log tersimpan ke DB (Inference: {inference_ms:.1f} ms) | Conf: {confidence*100:.1f}%")
    except Exception as e:
        print("❌ DB ERROR:", e)
    finally:
        if conn:
            release_db(conn)

# ==========================================
# GLOBAL STATE UNTUK THREAD PEMROSESAN
# ==========================================
latest_annotated_frame = None
frame_lock = threading.Lock()

last_save_time = 0
last_telegram_time = 0
INTERVAL_5_MENIT = 300  # 300 detik = 5 menit

# ==========================================
# BACKGROUND PROCESSING LOOP (Mencegah Spam/Duplikasi)
# ==========================================
def processing_loop():
    global latest_annotated_frame, last_save_time, last_telegram_time

    print("🤖 Background Object Detection Thread Started...")
    while True:
        frame = vs.read()
        if frame is None:
            time.sleep(0.01)
            continue

        frame = cv2.resize(frame, (640, 480))
        # Jalankan model dengan dasar conf=0.5 agar semua probabilitas ditangkap dulu sebelum difilter manual
        results = model(frame, imgsz=320, conf=0.3, verbose=False)

        inference_ms = 0.0
        if len(results) > 0 and hasattr(results[0], 'speed'):
            inference_ms = results[0].speed.get('inference', 0.0)

        now = time.time()
        detected_kuncup = False
        best_conf = 0
        
        # Buat copy frame khusus untuk anotasi/gambaran box
        annotated_frame = frame.copy()

        for r in results:
            for box in r.boxes:
                cls = int(box.cls[0])
                label = model.names[cls]
                conf = float(box.conf[0])

                if label.lower() == "kuncup":
                    # FILTER KETAT: Hanya deteksi yang bernilai 75% sampai 90% (0.75 - 0.90)
                    if CONF_MIN <= conf <= CONF_MAX:
                        detected_kuncup = True
                        best_conf = max(best_conf, conf)

                        x1, y1, x2, y2 = map(int, box.xyxy[0])
                        # Gambar bounding box di frame
                        cv2.rectangle(annotated_frame, (x1, y1), (x2, y2), (0, 0, 255), 2)
                        cv2.putText(
                            annotated_frame,
                            f"{label} {conf*100:.1f}% ({inference_ms:.1f}ms)",
                            (x1, y1 - 5),
                            cv2.FONT_HERSHEY_SIMPLEX,
                            0.5,
                            (255, 255, 255),
                            1
                        )

        # Update frame terbaru yang akan dilihat di halaman web
        with frame_lock:
            latest_annotated_frame = annotated_frame.copy()

        # Pemicu simpan DB dan Kirim Telegram secara bersamaan (Maksimal 1 gambar per 5 menit)
        if detected_kuncup:
            if (now - last_save_time >= INTERVAL_5_MENIT) and (now - last_telegram_time >= INTERVAL_5_MENIT):
                # Update timestamp terlebih dahulu untuk mengunci thread agar tidak kebobolan spam
                last_save_time = now
                last_telegram_time = now

                # Eksekusi simpan gambar fisik & database
                filename = save_detection_frame(annotated_frame)
                store_to_postgres("kuncup", best_conf, filename, inference_ms)

                # Eksekusi kirim ke Telegram
                caption_msg = f"🌼 Kuncup Terdeteksi (Rentang Tinggi)!\n🎯 Confidence: {best_conf*100:.1f}%\n⚡ Speed: {inference_ms:.1f}ms"
                send_telegram_photo(annotated_frame, caption=caption_msg)

        # Beri jeda kecil agar CPU laptop tidak overload 100%
        time.sleep(0.03)

# Menjalankan background thread pemrosesan objek
threading.Thread(target=processing_loop, daemon=True).start()

# =========================
# REGISTER USER
# =========================
@app.route('/register', methods=['POST'])
def register():
    data = request.json
    name = data.get("name")
    email = data.get("email").strip().lower()
    password = data.get("password")
    conn = None
    try:
        conn = get_db()
        cur = conn.cursor()
        cur.execute("SELECT * FROM users WHERE email=%s", (email,))
        if cur.fetchone():
            return jsonify({"error": "Email already exists"}), 400

        hashed = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt())
        cur.execute(
            "INSERT INTO users (name, email, password) VALUES (%s, %s, %s)",
            (name, email, hashed.decode('utf-8'))
        )
        conn.commit()
        cur.close()
        return jsonify({"message": "Register success"}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        if conn:
            release_db(conn)

# =========================
# GET LOGS
# =========================
@app.route('/logs', methods=['GET'])
def get_logs():
    conn = None
    try:
        conn = get_db()
        cur = conn.cursor()
        cur.execute("""
            SELECT id, status, confidence, image_url, inference_ms, created_at 
            FROM flower_logs 
            ORDER BY created_at DESC 
            LIMIT 20
        """)
        rows = cur.fetchall()
        result = []
        for r in rows:
            result.append({
                "id": r[0],
                "status": r[1],
                "confidence": float(r[2]) if r[2] is not None else 0,
                "image": r[3],
                "inference_ms": float(r[4]) if r[4] is not None else 0,
                "time": str(r[5])
            })
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)})
    finally:
        if conn:
            release_db(conn)

# =========================
# GENERATE FRAMES (Hanya menyalurkan gambar dari thread utama)
# =========================
def generate_frames():
    while True:
        with frame_lock:
            if latest_annotated_frame is None:
                time.sleep(0.03)
                continue
            frame_to_send = latest_annotated_frame.copy()

        ret, buffer = cv2.imencode(".jpg", frame_to_send)
        if not ret:
            continue

        yield (
            b"--frame\r\n"
            b"Content-Type: image/jpeg\r\n\r\n" +
            buffer.tobytes() +
            b"\r\n"
        )
        time.sleep(0.03)  # Membatasi streaming FPS di web agar hemat bandwidth

# =========================
# ROUTE STREAM
# =========================
@app.route('/video')
def video():
    return Response(
        generate_frames(),
        mimetype='multipart/x-mixed-replace; boundary=frame'
    )

# =========================
# RUN
# =========================
if __name__ == "__main__":
    print("🚀 Local  : http://127.0.0.1:5000/video")
    app.run(host="0.0.0.0", port=5000, debug=False)
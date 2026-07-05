import os
import time
import threading
import bcrypt
import psycopg2
from psycopg2 import pool
import cv2
import requests

from flask import Flask, Response, jsonify, request
from ultralytics import YOLO

# ==============================
# RTSP STREAM & CONFIG
# ==============================
RTSP_URL = "rtsp://admin:RNHWSD@192.168.0.102:554/Streaming/Channels/102"

THRESHOLD_KUNCUP = 0.75   # Batas minimal masuk DB & Telegram
TELEGRAM_BOT_TOKEN = "8406695939:AAFvE0B6h5vNA1q2JByOwyyXz8YyFKGs8Ow"
TELEGRAM_CHAT_ID = "1849385285"

class VideoStream:
    def __init__(self, src):
        self.cap = cv2.VideoCapture(src, cv2.CAP_FFMPEG)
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
            else:
                time.sleep(0.01)

    def read(self):
        with self.lock:
            return None if self.frame is None else self.frame.copy()

vs = VideoStream(RTSP_URL).start()

# ==============================
# LOAD YOLO MODEL
# ==============================
model = YOLO("best800.pt")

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
# FUNGSI KIRIM TELEGRAM
# ==============================
def send_telegram_photo(frame, caption):
    try:
        _, buffer = cv2.imencode(".jpg", frame)
        image_bytes = buffer.tobytes()

        url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendPhoto"
        files = {"photo": ("kuncup.jpg", image_bytes)}
        data = {"chat_id": TELEGRAM_CHAT_ID, "caption": caption, "parse_mode": "Markdown"}

        response = requests.post(url, files=files, data=data, timeout=10)
        if response.status_code == 200:
            print("📨 Telegram sukses terkirim!")
        else:
            print(f"❌ Telegram gagal: {response.text}")
    except Exception as e:
        print("❌ Telegram error:", e)

# =========================
# INSERT DATABASE (+ inference_ms)
# =========================
def store_to_postgres(status, confidence, inference_ms, image_name):
    conn = None
    try:
        conn = get_db()
        cur = conn.cursor()

        # Query disesuaikan agar menerima kolom inference_ms
        query = """
        INSERT INTO flower_logs (status, confidence, inference_ms, image_url)
        VALUES (%s, %s, %s, %s)
        """
        cur.execute(query, (status, confidence, inference_ms, image_name))
        conn.commit()
        cur.close()
        print(f"✅ Log tersimpan (Inference: {inference_ms:.1f} ms)")

    except Exception as e:
        print("❌ DB ERROR:", e)
    finally:
        if conn:
            release_db(conn)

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
            SELECT id, status, confidence, inference_ms, image_url, created_at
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
                "confidence": float(r[2]) if r[2] is not None else 0.0,
                "inference_ms": float(r[3]) if r[3] is not None else 0.0,
                "image": r[4],
                "time": str(r[5])
            })
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)})
    finally:
        if conn:
            release_db(conn)

# =========================
# ANTI SPAM SAVE
# =========================
last_save_time = 0
SAVE_INTERVAL = 20  # interval penyimpanan dalam detik

# =========================
# GENERATE FRAMES
# =========================
def generate_frames():
    global last_save_time
    prev_time = 0

    while True:
        frame = vs.read()
        if frame is None:
            continue

        frame = cv2.resize(frame, (640, 360))

        # conf=0.4 agar objek ter-render di monitor web terlebih dahulu
        results = model(frame, imgsz=320, conf=0.4, verbose=False)

        # Ambil data real-time inference speed dari YOLO
        inference_ms = 0.0
        if len(results) > 0 and hasattr(results[0], 'speed'):
            inference_ms = results[0].speed.get('inference', 0.0)

        db_telegram_trigger = False
        detected_conf = 0

        for r in results:
            for box in r.boxes:
                cls = int(box.cls[0])
                label = model.names[cls]

                if label.lower() == "kuncup":
                    conf = float(box.conf[0])
                    x1, y1, x2, y2 = map(int, box.xyxy[0])

                    # --- FILTER THRESHOLD VALIDASI ---
                    if conf >= THRESHOLD_KUNCUP:
                        color = (0, 255, 0)  # Hijau (Lolos Validasi)
                        db_telegram_trigger = True
                        detected_conf = max(detected_conf, conf)
                    else:
                        color = (0, 0, 255)  # Merah (Hanya Tampil di Layar)

                    text = f"{label} {conf*100:.1f}%"
                    cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
                    cv2.putText(frame, text, (x1, y1 - 5),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 1)

        # Aksi simpan & kirim HANYA jika dipicu oleh kotak hijau (>= THRESHOLD_KUNCUP)
        if db_telegram_trigger and (time.time() - last_save_time > SAVE_INTERVAL):
            last_save_time = time.time()
            
            # 1. Simpan Gambar Lokal & PostgreSQL
            filename = save_detection_frame(frame)
            store_to_postgres("kuncup", detected_conf, inference_ms, filename)

            # 2. Kirim Notifikasi ke Telegram
            caption_msg = (
                f"🌼 *Deteksi Kuncup Valid!*\n"
                f"🎯 Confidence: `{detected_conf*100:.1f}%` (>= {int(THRESHOLD_KUNCUP*100)}%)\n"
                f"⚡ Waktu Inferensi: `{inference_ms:.1f} ms`"
            )
            # Menggunakan threading agar proses HTTP request Telegram tidak membuat web-stream nge-lag
            threading.Thread(target=send_telegram_photo, args=(frame.copy(), caption_msg), daemon=True).start()

        # Tambahkan Info FPS & Inferensi Ke Monitor Layar Web
        curr_time = time.time()
        fps = 1 / (curr_time - prev_time) if prev_time else 0
        prev_time = curr_time
        cv2.putText(frame, f"FPS: {fps:.1f} | Inf: {inference_ms:.1f}ms", (10, 25),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 255), 1)

        ret, buffer = cv2.imencode(".jpg", frame)
        if not ret:
            continue

        yield (
            b"--frame\r\n"
            b"Content-Type: image/jpeg\r\n\r\n" +
            buffer.tobytes() +
            b"\r\n"
        )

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
    print("🚀 Network: http://192.168.0.100:5000/video")

    app.run(
        host="0.0.0.0",
        port=5000,
        debug=False
    )
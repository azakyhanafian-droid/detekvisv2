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
# RTSP STREAM
# ==============================
RTSP_URL = "rtsp://admin:RNHWSD@192.168.0.102:554/Streaming/Channels/102"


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

    def read(self):
        with self.lock:
            return None if self.frame is None else self.frame.copy()


vs = VideoStream(RTSP_URL).start()

# ==============================
# LOAD YOLO MODEL
# ==============================
model = YOLO("best800.pt")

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
DETECTIONS_DIR = os.path.join(
    os.path.dirname(__file__),
    "detections"
)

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

        files = {
            "photo": ("kuncup.jpg", image_bytes)
        }

        data = {
            "chat_id": TELEGRAM_CHAT_ID,
            "caption": caption
        }

        requests.post(url, files=files, data=data, timeout=10)

        print("📨 Telegram terkirim")

    except Exception as e:
        print("❌ Telegram error:", e)

# =========================
# INSERT DATABASE
# =========================
def store_to_postgres(status, confidence, image_name):
    conn = None

    try:
        conn = get_db()
        cur = conn.cursor()

        query = """
        INSERT INTO flower_logs
        (status, confidence, image_url)
        VALUES (%s, %s, %s)
        """

        cur.execute(query, (
            status,
            confidence,
            image_name
        ))

        conn.commit()
        cur.close()

        print("✅ Log tersimpan")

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

        # cek email
        cur.execute(
            "SELECT * FROM users WHERE email=%s",
            (email,)
        )

        if cur.fetchone():
            return jsonify({
                "error": "Email already exists"
            }), 400

        # hash password
        hashed = bcrypt.hashpw(
            password.encode('utf-8'),
            bcrypt.gensalt()
        )

        cur.execute(
            """
            INSERT INTO users
            (name, email, password)
            VALUES (%s, %s, %s)
            """,
            (
                name,
                email,
                hashed.decode('utf-8')
            )
        )

        conn.commit()
        cur.close()

        return jsonify({
            "message": "Register success"
        }), 201

    except Exception as e:
        return jsonify({
            "error": str(e)
        }), 500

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
            SELECT *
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
                "confidence": float(r[2]),
                "image": r[3],
                "time": str(r[4])
            })

        return jsonify(result)

    except Exception as e:
        return jsonify({
            "error": str(e)
        })

    finally:
        if conn:
            release_db(conn)

# =========================
# ANTI SPAM SAVE
# =========================
last_save_time = 0
SAVE_INTERVAL = 300  # detik

last_telegram_time = 0
TELEGRAM_INTERVAL = 300  # 5 menit

# =========================
# GENERATE FRAMES
# =========================
def generate_frames():
    global last_save_time, last_telegram_time

    while True:
        frame = vs.read()
        if frame is None:
            continue

        frame = cv2.resize(frame, (640, 360))
        results = model(frame, imgsz=320, conf=0.5, verbose=False)

        now = time.time()
        detected_kuncup = False
        best_conf = 0

        # ======================
        # DETEKSI LOOP
        # ======================
        for r in results:
            for box in r.boxes:

                cls = int(box.cls[0])
                label = model.names[cls]

                if label.lower() == "kuncup":
                    detected_kuncup = True
                    conf = float(box.conf[0])
                    best_conf = max(best_conf, conf)

                    x1, y1, x2, y2 = map(int, box.xyxy[0])

                    cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 0, 255), 2)
                    cv2.putText(
                        frame,
                        f"{label} {conf*100:.1f}%",
                        (x1, y1 - 5),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.5,
                        (255, 255, 255),
                        1
                    )

        # ======================
        # SAVE + DB (1x per event)
        # ======================
        if detected_kuncup and (now - last_save_time > SAVE_INTERVAL):
            filename = save_detection_frame(frame)
            store_to_postgres("kuncup", best_conf, filename)
            last_save_time = now

        # ======================
        # TELEGRAM (1x per event)
        # ======================
        if detected_kuncup and (now - last_telegram_time > TELEGRAM_INTERVAL):
            send_telegram_photo(
                frame,
                caption=f"🌼 Kuncup detected ({best_conf*100:.1f}%)"
            )
            last_telegram_time = now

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
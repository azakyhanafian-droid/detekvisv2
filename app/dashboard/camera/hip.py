from flask import Flask, Response, request, jsonify
from pathlib import Path
import cv2
from ultralytics import YOLO
import time
import os
import psycopg2
from psycopg2 import pool
import bcrypt
import requests

# =========================
# MODEL YOLO
# =========================
BASE_DIR = Path(__file__).parent
MODEL_PATH = BASE_DIR / "pgabunganv3.pt"

model = YOLO(MODEL_PATH)
names = model.names

# ==========================================
# CONFIGURATION THRESHOLD & TELEGRAM
# ==========================================
THRESHOLD_KUNCUP = 0.75   # Batas minimal masuk DB & Telegram
TELEGRAM_BOT_TOKEN = "8406695939:AAFvE0B6h5vNA1q2JByOwyyXz8YyFKGs8Ow"
TELEGRAM_CHAT_ID = "1849385285"

# ==========================================
# CONFIGURATION IP CAMERA (RTSP)
# ==========================================
RTSP_URL = "rtsp://admin:RNHWSD@192.168.0.200:554/Streaming/Channels/102"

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
# FLASK APP
# =========================
app = Flask(__name__)

# =========================
# CAMERA (IP CAMERA RTSP)
# =========================
def open_camera():
    print(f"🔄 Menghubungkan ke IP Kamera: {RTSP_URL} ...")
    
    # Menggunakan URL RTSP untuk IP Camera
    cap = cv2.VideoCapture(RTSP_URL) 

    # Optimasi untuk RTSP: Memperkecil buffer internal OpenCV agar tidak delay/lag
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

    # Catatan: Resolusi dan FPS default biasanya diatur langsung pada sisi IP Cam/NVR,
    # namun properti di bawah ini tetap dipasang sebagai fallback standard.
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
    cap.set(cv2.CAP_PROP_FPS, 30)

    if not cap.isOpened():
        print("❌ IP Kamera tidak bisa dibuka. Periksa URL, Jaringan, atau Akun Kamera.")
    else:
        print("✅ IP Kamera RTSP Aktif & Terhubung")

    return cap

cap = open_camera()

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

# ============================================
# INSERT DATABASE
# ============================================
def store_to_postgres(status, confidence, inference_ms, image_name):
    conn = None
    try:
        conn = get_db()
        cur = conn.cursor()

        query = """
        INSERT INTO flower_logs (status, confidence, inference_ms, image_url)
        VALUES (%s, %s, %s, %s)
        """

        cur.execute(query, (status, confidence, inference_ms, image_name))
        conn.commit()

        cur.close()
        print(f"✅ Log kuncup tersimpan (Inference: {inference_ms:.1f} ms)")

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

# ============================================
# GET LOGS
# ============================================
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
SAVE_INTERVAL = 20  # detik

# =========================
# DETECTION LOOP
# =========================
def generate_frames():
    global cap, last_save_time
    prev_time = 0

    while True:
        if not cap.isOpened():
            print("🔁 Reconnect IP Kamera...")
            cap.release()
            time.sleep(2)  # Diberi jeda sedikit lebih lama untuk inisialisasi jaringan RTSP
            cap = open_camera()
            continue

        ret, frame = cap.read()

        if not ret:
            print("⚠️ Frame RTSP error / kosong")
            time.sleep(0.1) # Mencegah perulangan tanpa jeda yang membebani CPU saat stream putus
            continue

        # conf=0.4 agar model sensitif mendeteksi objek awal di layar monitor
        results = model.predict(frame, conf=0.4, imgsz=640, device='cpu', verbose=False)

        # Mengambil data real-time inference_ms dari YOLO
        inference_ms = 0.0
        if len(results) > 0 and hasattr(results[0], 'speed'):
            inference_ms = results[0].speed.get('inference', 0.0)

        db_telegram_trigger = False
        detected_conf = 0

        for r in results:
            for box in r.boxes:
                conf = float(box.conf[0])
                cls = int(box.cls[0])
                label_name = names[cls]

                # --- 1. FILTER HANYA UNTUK KUNCUP ---
                if label_name.strip().lower() == "kuncup":
                    
                    # --- 2. FILTER AKURASI UNTUK DATABASE & TELEGRAM ---
                    if conf >= THRESHOLD_KUNCUP:
                        color = (0, 255, 0) # Kotak Hijau (Valid masuk sistem)
                        db_telegram_trigger = True
                        detected_conf = max(detected_conf, conf)
                    else:
                        color = (0, 0, 255) # Kotak Merah (Hanya tampil di monitor, diblokir dari sistem)

                    # Gambar kotak kuncup di layar web
                    x1, y1, x2, y2 = map(int, box.xyxy[0])
                    cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
                    cv2.putText(frame, f"{label_name} {conf*100:.1f}%",
                                (x1, y1 - 10),
                                cv2.FONT_HERSHEY_SIMPLEX,
                                0.5, color, 2)

        # Aksi simpan & kirim HANYA jika dipicu oleh kotak hijau (>= 75%)
        if db_telegram_trigger and (time.time() - last_save_time > SAVE_INTERVAL):
            last_save_time = time.time()
            
            # 1. Simpan gambar lokal dan database
            image_name = save_detection_frame(frame)
            store_to_postgres("kuncup", detected_conf, inference_ms, image_name)
            
            # 2. Kirim Notifikasi ke Telegram
            caption_msg = (
                f"🌼 *Deteksi Kuncup Valid!*\n"
                f"🎯 Confidence: `{detected_conf*100:.1f}%` (>= 75%)\n"
                f"⚡ Waktu Inferensi: `{inference_ms:.1f} ms`"
            )
            send_telegram_photo(frame, caption_msg)

        # FPS Tampilan
        curr_time = time.time()
        fps = 1 / (curr_time - prev_time) if prev_time else 0
        prev_time = curr_time

        cv2.putText(frame, f"FPS: {fps:.1f} | Speed: {inference_ms:.1f}ms", (10, 30),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)

        ret, buffer = cv2.imencode('.jpg', frame)
        if not ret:
            continue

        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' +
               buffer.tobytes() + b'\r\n')

# =========================
# ROUTE STREAM
# =========================
@app.route('/video')
def video():
    return Response(generate_frames(),
                    mimetype='multipart/x-mixed-replace; boundary=frame')

# =========================
# RUN
# =========================
if __name__ == "__main__":
    print("🚀 Buka di browser: http://localhost:5000/video")
    app.run(host="0.0.0.0", port=5000, debug=True)
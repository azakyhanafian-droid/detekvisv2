from flask import Flask, Response, request, jsonify
from pathlib import Path
import cv2
from ultralytics import YOLO
import time
import os
import psycopg2
from psycopg2 import pool
import bcrypt

# =========================
# MODEL YOLO
# =========================
BASE_DIR = Path(__file__).parent
MODEL_PATH = BASE_DIR / "pgabunganv3.pt"

model = YOLO(MODEL_PATH)
names = model.names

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
# CAMERA (WEBCAM)
# =========================
def open_camera():
    cap = cv2.VideoCapture(1)  # 0 = webcam laptop

    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
    cap.set(cv2.CAP_PROP_FPS, 30)

    if not cap.isOpened():
        print("❌ Kamera tidak bisa dibuka")
    else:
        print("✅ Kamera laptop aktif")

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

# =========================
# INSERT DATABASE
# =========================
def store_to_postgres(status, confidence, image_name):
    conn = None
    try:
        conn = get_db()
        cur = conn.cursor()

        query = """
        INSERT INTO flower_logs (status, confidence, image_url)
        VALUES (%s, %s, %s)
        """

        cur.execute(query, (status, confidence, image_name))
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

        cur.execute("SELECT * FROM flower_logs ORDER BY created_at DESC LIMIT 20")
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
        return jsonify({"error": str(e)})

    finally:
        if conn:
            release_db(conn)

# =========================
# ANTI SPAM SAVE
# =========================
last_save_time = 0
SAVE_INTERVAL = 5  # detik

# =========================
# DETECTION LOOP
# =========================
def generate_frames():
    global cap, last_save_time
    prev_time = 0

    while True:

        if not cap.isOpened():
            print("🔁 Reconnect Kamera...")
            cap.release()
            time.sleep(1)
            cap = open_camera()
            continue

        ret, frame = cap.read()

        if not ret:
            print("⚠️ Frame error")
            continue

        results = model.predict(frame, conf=0.4, imgsz=640, device='cpu', verbose=False)

        kuncup_found = False
        detected_conf = 0

        for r in results:
            for box in r.boxes:
                x1, y1, x2, y2 = map(int, box.xyxy[0])
                conf = float(box.conf[0])
                cls = int(box.cls[0])

                label_name = names[cls]

                if label_name.lower() == "kuncup":
                    color = (0, 255, 0)
                    kuncup_found = True
                    detected_conf = conf
                else:
                    color = (0, 0, 255)

                # gambar kotak
                cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)

                # label
                cv2.putText(frame, f"{label_name} {conf:.2f}",
                            (x1, y1 - 10),
                            cv2.FONT_HERSHEY_SIMPLEX,
                            0.5, color, 2)

        # simpan jika terdeteksi
        if kuncup_found and (time.time() - last_save_time > SAVE_INTERVAL):
            image_name = save_detection_frame(frame)
            store_to_postgres("kuncup", detected_conf, image_name)
            last_save_time = time.time()

        # FPS
        curr_time = time.time()
        fps = 1 / (curr_time - prev_time) if prev_time else 0
        prev_time = curr_time

        cv2.putText(frame, f"FPS: {fps:.1f}", (10, 30),
                    cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 0), 2)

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
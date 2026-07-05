// Load environment variables dari file .env
require('dotenv').config();

const mqtt = require("mqtt");
const { Pool } = require("pg");

// Konfigurasi Database menggunakan Environment Variables
const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432"),
  database: process.env.DB_NAME || "smartfarming",
  user: process.env.DB_USER || "zaky",
  password: process.env.DB_PASSWORD || "zaky12345",
});

// Konfigurasi MQTT
const MQTT_BROKER = process.env.MQTT_BROKER || "mqtt://broker.hivemq.com:1883";
const TOPIC = process.env.MQTT_TOPIC || "greenhouse/sensor01";

const client = mqtt.connect(MQTT_BROKER);

// Interval 5 menit (dalam milidetik)
const SAVE_INTERVAL = 5 * 60 * 1000;

// Waktu terakhir simpan
let lastSaveTime = 0;

client.on("connect", () => {
  console.log("=================================");
  console.log("MQTT Connected");
  console.log("Broker:", MQTT_BROKER);
  console.log("Topic :", TOPIC);
  console.log("=================================");

  client.subscribe(TOPIC);
});

client.on("message", async (topic, message) => {
  try {
    const data = JSON.parse(message.toString());
    console.log("Data Received:", data);

    // =================================
    // CEK INTERVAL 5 MENIT
    // =================================
    const now = Date.now();

    if (lastSaveTime !== 0) {
      const diff = now - lastSaveTime;

      if (diff < SAVE_INTERVAL) {
        console.log(
          `Skip Save (${Math.floor(diff / 1000)} detik sejak penyimpanan terakhir)`
        );
        return;
      }
    }

    // UPDATE DI SINI: Set waktu sekarang sebelum query ke database.
    // Tujuannya agar jika DB error/down, program tidak melakukan spamming query setiap detik.
    lastSaveTime = now;

    // =================================
    // PARSING RELAY
    // =================================
    const relayMoist = data.relay?.moist ?? false;
    const relayPH    = data.relay?.ph    ?? false;
    const relayPump  = data.relay?.pump  ?? false;
    const relayN     = data.relay?.N     ?? false;
    const relayP     = data.relay?.P     ?? false;
    const relayK     = data.relay?.K     ?? false;

    console.log("Relay Parsed:", {
      relayMoist,
      relayPH,
      relayPump,
      relayN,
      relayP,
      relayK,
    });

    // =================================
    // INSERT DATABASE
    // =================================
    await pool.query(
      `
      INSERT INTO sensors (
        moisture_modbus, moisture_analog, ph_modbus, ph_analog,
        nitrogen, phosphorus, potassium,
        relay_moist, relay_ph, relay_pump, relay_n, relay_p, relay_k
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13
      )
      `,
      [
        data.moisture_modbus ?? 0,
        data.moisture_analog ?? 0,
        data.ph_modbus       ?? 0,
        data.ph_analog       ?? 0,
        data.nitrogen        ?? 0,
        data.phosphorus      ?? 0,
        data.potassium       ?? 0,
        relayMoist,
        relayPH,
        relayPump,
        relayN,
        relayP,
        relayK,
      ]
    );

    console.log("=================================");
    console.log("Saved to PostgreSQL");
    console.log("Time:", new Date().toLocaleString());
    console.log("=================================");

  } catch (err) {
    console.error("ERROR PROCESSING MESSAGE:", err.message);
  }
});
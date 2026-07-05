module.exports = {
  apps: [
    {
      // ==================
      // NEXT.JS APP
      // ==================
      name: "detekvis-nextjs",
      script: "npm",
      args: "start",
      cwd: "./",
      instances: 1,
      exec_mode: "cluster",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
      env_development: {
        NODE_ENV: "development",
        PORT: 3000,
      },
      error_file: "./logs/nextjs-error.log",
      out_file: "./logs/nextjs-out.log",
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      merge_logs: true,
      autorestart: true,
      watch: false,
      max_memory_restart: "1G",
      ignore_watch: ["node_modules", ".next", "logs"],
    },

    {
      // ==================
      // PYTHON FLASK APP
      // ==================
      name: "detekvis-python",
      script: "./venv/bin/python",
      args: "app/dashboard/camera/BARU.py",
      cwd: "./",
      instances: 1,
      exec_mode: "fork",
      env: {
        FLASK_ENV: "production",
        FLASK_APP: "app/dashboard/camera/BARU.py",
        PYTHONUNBUFFERED: 1,
      },
      env_development: {
        FLASK_ENV: "development",
        FLASK_DEBUG: 1,
        PYTHONUNBUFFERED: 1,
      },
      error_file: "./logs/python-error.log",
      out_file: "./logs/python-out.log",
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      merge_logs: true,
      autorestart: true,
      watch: false,
      max_memory_restart: "500M",
      ignore_watch: ["node_modules", "venv", "logs"],
    },
  ],

  // ==================
  // DEPLOY CONFIG
  // ==================
  deploy: {
    production: {
      user: "zaky",
      host: "zaky-server",
      ref: "origin/main",
      repo: "git@github.com:username/detekvis.git",
      path: "/home/zaky/project/detekvis2",
      "post-deploy": "npm install && npm run build && pip install -r app/dashboard/camera/requirements.txt && pm2 restart ecosystem.config.js --env production",
    },
  },
};


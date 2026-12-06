module.exports = {
  apps: [
    {
      name:        'medicine-inventory',
      script:      './server.js',
      cwd:         __dirname,
      restart_delay: 3000,      // 崩溃后 3 秒重启
      max_restarts:  10,        // 连续崩溃 10 次后停止
      autorestart:   true,
      watch:         false,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      out_file:    './logs/out.log',
      error_file:  './logs/error.log',
      merge_logs:  true,
    },
  ],
};

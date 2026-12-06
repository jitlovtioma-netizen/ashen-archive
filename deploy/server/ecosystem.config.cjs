// pm2: процесс сайта. Кладётся в ~/ashen/ecosystem.config.cjs.
// Слушает только 127.0.0.1 — снаружи сайт доступен через Angie.
const ROOT = process.env.ASHEN_ROOT || `${process.env.HOME}/ashen`

module.exports = {
  apps: [
    {
      name: 'ashen-archive',
      cwd: `${ROOT}/current/.next/standalone`,
      script: 'server.js',
      node_args: `--env-file=${ROOT}/shared/.env`,
      env: {
        NODE_ENV: 'production',
        PORT: process.env.ASHEN_PORT || '30200',
        HOSTNAME: '127.0.0.1',
      },
      max_memory_restart: '700M',
      restart_delay: 3000,
    },
  ],
}

module.exports = {
    apps: [
        {
            name: 'sistema-dashboard',
            cwd: __dirname,
            script: './src/server.js',
            interpreter: 'node',
            node_args: '--env-file=.env',
            instances: 1,
            exec_mode: 'fork',
            autorestart: true,
            watch: false,
            restart_delay: 3000,
            kill_timeout: 15000,
            max_memory_restart: '512M',
            time: true,
            env: {
                NODE_ENV: 'development'
            },
            env_production: {
                NODE_ENV: 'production'
            }
        }
    ]
};

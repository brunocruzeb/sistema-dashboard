const assert = require('node:assert/strict');
const test = require('node:test');

const { criarBootstrap } = require('../src/bootstrap');

function criarDependencias({ erroConexao = null, erroServidor = null, erroPool = null } = {}) {
    const eventos = [];
    const sinais = new Map();
    const processApi = {
        exitCode: null,
        once(sinal, handler) {
            eventos.push(`registrar ${sinal}`);
            sinais.set(sinal, handler);
        }
    };
    const logger = {
        log(mensagem) {
            eventos.push(`log ${mensagem}`);
        },
        error(mensagem) {
            eventos.push(`erro ${mensagem}`);
        }
    };
    const database = {
        db: { nome: 'db-falso' },
        async verificarConexao() {
            eventos.push('verificar banco');
            if (erroConexao) throw erroConexao;
        },
        async encerrarConexoes() {
            eventos.push('encerrar banco');
            if (erroPool) throw erroPool;
        }
    };
    const servidor = {
        close(callback) {
            eventos.push('encerrar servidor');
            callback(erroServidor);
        }
    };
    const app = {
        listen(porta, callback) {
            eventos.push(`listen ${porta}`);
            callback();
            return servidor;
        }
    };
    const criarApp = opcoes => {
        eventos.push(['criar app', opcoes]);
        return app;
    };
    const criarServicoEmail = () => {
        eventos.push('criar email');
        return {
            smtpConfigurado: false,
            enviarEmail: async () => false
        };
    };

    return {
        criarApp,
        criarServicoEmail,
        database,
        eventos,
        logger,
        processApi,
        sinais
    };
}

function instanciarBootstrap(dependencias, env = {}) {
    return criarBootstrap({
        ...dependencias,
        env: {
            NODE_ENV: 'test',
            SESSION_SECRET: 'segredo-do-bootstrap',
            ...env
        },
        porta: 4321
    });
}

test('bootstrap verifica o banco antes de criar a aplicação e abrir a porta', async () => {
    const dependencias = criarDependencias();
    const bootstrap = instanciarBootstrap(dependencias);

    await bootstrap.iniciarAplicacao();

    assert.deepEqual(dependencias.eventos.slice(0, 5), [
        'verificar banco',
        'log ✅ Node.js conectado com sucesso ao MariaDB da Host!',
        'criar email',
        ['criar app', {
            db: dependencias.database.db,
            smtpConfigurado: false,
            enviarEmail: dependencias.eventos[3][1]?.enviarEmail,
            sessionSecret: 'segredo-do-bootstrap',
            emProducao: false,
            env: {
                NODE_ENV: 'test',
                SESSION_SECRET: 'segredo-do-bootstrap'
            }
        }],
        'listen 4321'
    ]);
    assert.deepEqual([...dependencias.sinais.keys()], ['SIGINT', 'SIGTERM']);
});

test('encerramento por sinal fecha o servidor antes do pool', async () => {
    const dependencias = criarDependencias();
    const bootstrap = instanciarBootstrap(dependencias);
    await bootstrap.iniciarAplicacao();

    await dependencias.sinais.get('SIGTERM')();

    assert.deepEqual(dependencias.eventos.slice(-2), [
        'encerrar servidor',
        'encerrar banco'
    ]);
});

test('falha de conexão não cria app, não abre porta e encerra o pool', async () => {
    const dependencias = criarDependencias({ erroConexao: new Error('falha simulada') });
    const bootstrap = instanciarBootstrap(dependencias);

    const servidor = await bootstrap.executarAplicacao();

    assert.equal(servidor, null);
    assert.equal(dependencias.eventos.includes('criar email'), false);
    assert.equal(dependencias.eventos.some(evento => String(evento).startsWith('listen')), false);
    assert.deepEqual(dependencias.eventos, [
        'verificar banco',
        'erro ❌ Não foi possível iniciar a aplicação.',
        'encerrar banco'
    ]);
    assert.equal(dependencias.processApi.exitCode, 1);
});

test('falha ao fechar servidor ainda tenta encerrar o pool', async () => {
    const dependencias = criarDependencias({ erroServidor: new Error('falha simulada') });
    const bootstrap = instanciarBootstrap(dependencias);
    await bootstrap.iniciarAplicacao();

    await dependencias.sinais.get('SIGINT')();

    assert.deepEqual(dependencias.eventos.slice(-3), [
        'encerrar servidor',
        'encerrar banco',
        'erro ❌ Não foi possível encerrar a aplicação corretamente.'
    ]);
    assert.equal(dependencias.processApi.exitCode, 1);
});

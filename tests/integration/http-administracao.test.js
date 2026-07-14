const assert = require('node:assert/strict');
const http = require('node:http');
const test = require('node:test');

const { criarApp } = require('../../src/app');

function criarDbFake({ usuarios, configuracao, conflitoLogo = false }) {
    const usuariosPorEmail = new Map(usuarios.map(usuario => [usuario.email, usuario]));
    const usuariosPorId = new Map(usuarios.map(usuario => [usuario.id, usuario]));
    const cargos = new Set([1, 2, 4, 5]);
    const eventos = [];

    return {
        eventos,
        configuracao,
        obterUsuario(id) {
            return usuariosPorId.get(id);
        },
        async execute(sql, parametros = []) {
            eventos.push({ operacao: 'execute', sql, parametros });

            if (sql === 'SELECT nome_empresa, logo_url, descricao FROM configuracoes WHERE id = 1') {
                return [[{ ...configuracao }]];
            }

            if (sql === 'SELECT * FROM usuarios WHERE email = ?') {
                const usuario = usuariosPorEmail.get(parametros[0]);
                return [usuario ? [usuario] : []];
            }

            if (sql === 'SELECT cargo_id, status FROM usuarios WHERE id = ?') {
                const usuario = usuariosPorId.get(parametros[0]);
                return [usuario ? [{ cargo_id: usuario.cargo_id, status: usuario.status }] : []];
            }

            if (sql === 'SELECT nome_empresa, descricao, logo_url FROM configuracoes WHERE id = 1') {
                return [[{ ...configuracao }]];
            }

            if (sql === 'UPDATE configuracoes SET nome_empresa = ?, descricao = ? WHERE id = 1') {
                configuracao.nome_empresa = parametros[0];
                configuracao.descricao = parametros[1];
                return [{ affectedRows: 1 }];
            }

            if (sql.startsWith('UPDATE configuracoes\n')) {
                if (conflitoLogo) return [{ affectedRows: 0 }];
                configuracao.nome_empresa = parametros[0];
                configuracao.descricao = parametros[1];
                configuracao.logo_url = parametros[2];
                return [{ affectedRows: 1 }];
            }

            throw new Error(`Consulta inesperada no teste HTTP administrativo: ${sql}`);
        },
        async getConnection() {
            eventos.push({ operacao: 'getConnection' });

            return {
                async beginTransaction() {
                    eventos.push({ operacao: 'beginTransaction' });
                },
                async execute(sql, parametros = []) {
                    eventos.push({ operacao: 'executeTransacional', sql, parametros });

                    if (sql === 'SELECT id FROM usuarios WHERE cargo_id = 1 FOR UPDATE') {
                        return [[...usuariosPorId.values()]
                            .filter(usuario => usuario.cargo_id === 1)
                            .map(usuario => ({ id: usuario.id }))];
                    }

                    if (sql === 'SELECT email, cargo_id FROM usuarios WHERE id = ? FOR UPDATE') {
                        const usuario = usuariosPorId.get(parametros[0]);
                        return [usuario ? [{ email: usuario.email, cargo_id: usuario.cargo_id }] : []];
                    }

                    if (sql === 'SELECT id FROM cargos WHERE id = ?') {
                        return [cargos.has(parametros[0]) ? [{ id: parametros[0] }] : []];
                    }

                    if (sql === 'UPDATE usuarios SET cargo_id = ? WHERE id = ?') {
                        usuariosPorId.get(parametros[1]).cargo_id = parametros[0];
                        return [{ affectedRows: 1 }];
                    }

                    throw new Error(`Consulta transacional inesperada no teste HTTP: ${sql}`);
                },
                async commit() {
                    eventos.push({ operacao: 'commit' });
                },
                async rollback() {
                    eventos.push({ operacao: 'rollback' });
                },
                release() {
                    eventos.push({ operacao: 'release' });
                }
            };
        }
    };
}

function criarAplicacaoTeste({ db, enviarEmail, processarLogo, salvarLogoLocal, removerLogoLocal }) {
    return criarApp({
        db,
        sessionSecret: 'segredo-isolado-dos-testes-http-administrativos',
        env: { SMTP_FROM: 'sistema@example.test' },
        enviarEmail,
        processarLogo,
        salvarLogoLocal,
        removerLogoLocal,
        bcryptApi: {
            async compare(senha, hash) {
                return senha === 'senha-correta' && hash === 'hash-de-teste';
            }
        }
    });
}

async function iniciarServidorTeste(t, app) {
    const servidor = http.createServer(app);
    await new Promise((resolve, reject) => {
        servidor.once('error', reject);
        servidor.listen(0, '127.0.0.1', resolve);
    });
    t.after(() => new Promise((resolve, reject) => {
        servidor.close(erro => erro ? reject(erro) : resolve());
    }));
    return servidor.address().port;
}

function requisitar(porta, {
    caminho,
    metodo = 'GET',
    cookie = null,
    formulario = null,
    corpo = null,
    contentType = null
}) {
    const payload = corpo || (formulario ? Buffer.from(new URLSearchParams(formulario).toString()) : null);
    const headers = {};

    if (cookie) headers.Cookie = cookie;
    if (payload) {
        headers['Content-Type'] = contentType || 'application/x-www-form-urlencoded';
        headers['Content-Length'] = payload.length;
    }

    return new Promise((resolve, reject) => {
        const req = http.request({
            host: '127.0.0.1',
            port: porta,
            path: caminho,
            method: metodo,
            headers
        }, res => {
            const partes = [];
            res.on('data', parte => partes.push(parte));
            res.on('end', () => resolve({
                statusCode: res.statusCode,
                headers: res.headers,
                corpo: Buffer.concat(partes).toString('utf8')
            }));
        });

        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
    });
}

function criarMultipart({ campos, arquivo }) {
    const boundary = '----codex-http-administracao';
    const partes = [];

    for (const [nome, valor] of Object.entries(campos)) {
        partes.push(Buffer.from(
            `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="${nome}"\r\n\r\n` +
            `${valor}\r\n`
        ));
    }

    partes.push(Buffer.from(
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="logo"; filename="logo.png"\r\n` +
        'Content-Type: image/png\r\n\r\n'
    ));
    partes.push(arquivo);
    partes.push(Buffer.from(`\r\n--${boundary}--\r\n`));

    return {
        corpo: Buffer.concat(partes),
        contentType: `multipart/form-data; boundary=${boundary}`
    };
}

function extrairCookie(resposta) {
    return resposta.headers['set-cookie']?.[0].split(';', 1)[0] || null;
}

function extrairCsrf(corpo) {
    return corpo.match(/name="csrfToken" value="([a-f0-9]{64})"/)?.[1];
}

async function autenticarAdmin(porta, email) {
    return requisitar(porta, {
        caminho: '/login',
        metodo: 'POST',
        formulario: { email, senha: 'senha-correta' }
    });
}

const admin = {
    id: 1,
    nome: 'Admin HTTP',
    email: 'admin@example.test',
    senha: 'hash-de-teste',
    cargo_id: 1,
    status: 'ativo'
};

function criarConfiguracao() {
    return {
        nome_empresa: 'Empresa HTTP',
        logo_url: '/uploads/logos/anterior.png',
        descricao: 'Descrição HTTP'
    };
}

test('aprovação HTTP exige CSRF e confirma a transação antes do e-mail', async t => {
    const pendente = {
        id: 25,
        nome: 'Pendente HTTP',
        email: 'pendente@example.test',
        senha: 'hash-de-teste',
        cargo_id: 5,
        status: 'ativo'
    };
    const db = criarDbFake({
        usuarios: [admin, pendente],
        configuracao: criarConfiguracao()
    });
    const app = criarAplicacaoTeste({
        db,
        async enviarEmail(mensagem) {
            db.eventos.push({ operacao: 'enviarEmail', mensagem });
            return true;
        }
    });
    const porta = await iniciarServidorTeste(t, app);
    const login = await autenticarAdmin(porta, admin.email);
    const cookie = extrairCookie(login);
    const dashboard = await requisitar(porta, { caminho: '/dashboard', cookie });
    const csrfToken = extrairCsrf(dashboard.corpo);

    const csrfInvalido = await requisitar(porta, {
        caminho: '/admin/aprovar-usuario',
        metodo: 'POST',
        cookie,
        formulario: { usuarioId: '25', cargoId: '4', csrfToken: 'inválido' }
    });
    const conexoesAntes = db.eventos.filter(evento => evento.operacao === 'getConnection').length;
    const aprovacao = await requisitar(porta, {
        caminho: '/admin/aprovar-usuario',
        metodo: 'POST',
        cookie,
        formulario: { usuarioId: '25', cargoId: '4', csrfToken }
    });

    assert.match(csrfToken, /^[a-f0-9]{64}$/);
    assert.equal(csrfInvalido.statusCode, 403);
    assert.equal(conexoesAntes, 0);
    assert.equal(aprovacao.statusCode, 302);
    assert.equal(aprovacao.headers.location, '/dashboard');
    assert.equal(db.obterUsuario(25).cargo_id, 4);

    const operacoes = db.eventos.map(evento => evento.operacao);
    const indiceCommit = operacoes.lastIndexOf('commit');
    const indiceRelease = operacoes.lastIndexOf('release');
    const indiceEmail = operacoes.lastIndexOf('enviarEmail');
    assert.ok(indiceCommit < indiceRelease && indiceRelease < indiceEmail);
});

test('configurações HTTP atualizam campos sem substituir a logo', async t => {
    const configuracao = criarConfiguracao();
    const db = criarDbFake({ usuarios: [admin], configuracao });
    const app = criarAplicacaoTeste({ db });
    const porta = await iniciarServidorTeste(t, app);
    const login = await autenticarAdmin(porta, admin.email);
    const cookie = extrairCookie(login);
    const pagina = await requisitar(porta, { caminho: '/configuracoes', cookie });
    const csrfToken = extrairCsrf(pagina.corpo);

    const resposta = await requisitar(porta, {
        caminho: '/configuracoes/atualizar',
        metodo: 'POST',
        cookie,
        formulario: {
            nomeEmpresa: '  Empresa atualizada  ',
            descricao: '  Descrição atualizada  ',
            csrfToken
        }
    });

    assert.equal(resposta.statusCode, 302);
    assert.equal(resposta.headers.location, '/configuracoes?sucesso=1');
    assert.deepEqual(configuracao, {
        nome_empresa: 'Empresa atualizada',
        descricao: 'Descrição atualizada',
        logo_url: '/uploads/logos/anterior.png'
    });
});

test('conflito otimista HTTP com multipart compensa somente a nova logo', async t => {
    const configuracao = criarConfiguracao();
    const db = criarDbFake({ usuarios: [admin], configuracao, conflitoLogo: true });
    const removidas = [];
    const bufferLogo = Buffer.from('logo recebida via multipart');
    const novaLogoUrl = `/uploads/logos/${'f'.repeat(64)}.png`;
    const app = criarAplicacaoTeste({
        db,
        async processarLogo(buffer) {
            assert.deepEqual(buffer, bufferLogo);
            return { buffer: Buffer.from('logo processada'), extensao: 'png' };
        },
        async salvarLogoLocal() {
            return novaLogoUrl;
        },
        async removerLogoLocal(logoUrl) {
            removidas.push(logoUrl);
        }
    });
    const porta = await iniciarServidorTeste(t, app);
    const login = await autenticarAdmin(porta, admin.email);
    const cookie = extrairCookie(login);
    const pagina = await requisitar(porta, { caminho: '/configuracoes', cookie });
    const csrfToken = extrairCsrf(pagina.corpo);
    const multipart = criarMultipart({
        campos: {
            nomeEmpresa: 'Empresa concorrente',
            descricao: 'Descrição concorrente',
            csrfToken
        },
        arquivo: bufferLogo
    });

    const resposta = await requisitar(porta, {
        caminho: '/configuracoes/atualizar',
        metodo: 'POST',
        cookie,
        ...multipart
    });

    assert.equal(resposta.statusCode, 409);
    assert.equal(
        resposta.corpo,
        'As configurações foram alteradas por outra operação. Recarregue a página e tente novamente.'
    );
    assert.deepEqual(removidas, [novaLogoUrl]);
    assert.deepEqual(configuracao, criarConfiguracao());
});

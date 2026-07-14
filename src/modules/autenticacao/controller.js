const bcrypt = require('bcrypt');
const {
    criarHashTokenRecuperacao,
    gerarTokenRecuperacao,
    tokenRecuperacaoValido
} = require('./token-recuperacao');

function regenerarSessao(req) {
    return new Promise((resolve, reject) => {
        req.session.regenerate(erro => {
            if (erro) return reject(erro);
            resolve();
        });
    });
}

function validarNovaSenha(novaSenha, confirmarSenha) {
    if (typeof novaSenha !== 'string' || typeof confirmarSenha !== 'string') {
        return 'Informe e confirme a nova senha.';
    }
    if (novaSenha !== confirmarSenha) return 'As senhas informadas não coincidem.';
    if (novaSenha.length < 8) return 'A nova senha deve possuir pelo menos 8 caracteres.';
    if (Buffer.byteLength(novaSenha, 'utf8') > 72) return 'A nova senha deve possuir no máximo 72 bytes.';
    return null;
}

function criarAutenticacaoController({
    repositorio,
    smtpConfigurado = false,
    enviarEmail = async () => false,
    env = process.env,
    bcryptApi = bcrypt
} = {}) {
    function exibirLogin(req, res) {
        return res.render('login', { erro: req.query.erro || null });
    }

    async function autenticar(req, res) {
        const { email, senha } = req.body;
        try {
            const usuario = await repositorio.buscarUsuarioPorEmail(email);
            if (!usuario || !(await bcryptApi.compare(senha, usuario.senha))) return res.redirect('/login?erro=Email+ou+senha+incorretos.');
            if (usuario.cargo_id === 5) return res.redirect('/login?erro=Seu+cadastro+ainda+está+aguardando+aprovação.');
            if (usuario.status === 'inativo') return res.redirect('/login?erro=Seu+acesso+está+inativo.');
            await regenerarSessao(req);
            req.session.usuarioId = usuario.id;
            req.session.usuarioNome = usuario.nome;
            return res.redirect('/dashboard');
        } catch {
            return res.redirect('/login');
        }
    }

    function exibirRecuperacaoSenha(req, res) {
        return res.render('esqueci-senha');
    }

    async function solicitarRecuperacaoSenha(req, res) {
        if (!smtpConfigurado) {
            return res.status(503).send('A recuperação de senha por e-mail está temporariamente indisponível.');
        }

        const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        if (!email || email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).send('Informe um e-mail válido.');
        }

        const token = gerarTokenRecuperacao();
        const tokenHash = criarHashTokenRecuperacao(token);
        const respostaGenerica = 'Se o e-mail estiver cadastrado, enviaremos as instruções para redefinir a senha.';

        try {
            const linhasAfetadas = await repositorio.gravarTokenRecuperacao(email, tokenHash);

            if (linhasAfetadas === 0) {
                return res.send(respostaGenerica);
            }

            const emailEnviado = await enviarEmail({
                from: `"FD Técnicos" <${env.SMTP_FROM || env.SMTP_USER}>`,
                to: email,
                subject: 'Redefinição de Senha',
                text: `Olá, recebemos uma solicitação de redefinição de senha. Acesse o link abaixo para criar uma nova senha:\n\n${env.APP_BASE_URL || 'http://localhost:3000'}/redefinir-senha/${token}`
            });

            if (!emailEnviado) {
                await repositorio.invalidarTokenRecuperacao(tokenHash);
                return res.status(503).send('Não foi possível enviar o e-mail de recuperação. Tente novamente mais tarde.');
            }

            return res.send(respostaGenerica);
        } catch {
            return res.status(500).send('Erro ao processar solicitação.');
        }
    }

    async function exibirRedefinicaoSenha(req, res) {
        const { token } = req.params;
        if (!tokenRecuperacaoValido(token)) {
            return res.status(400).render('resetar-senha', {
                token: null,
                erro: 'O link de recuperação é inválido ou expirou.'
            });
        }

        try {
            const usuario = await repositorio.buscarUsuarioPorTokenValido(criarHashTokenRecuperacao(token));
            if (!usuario) {
                return res.status(400).render('resetar-senha', {
                    token: null,
                    erro: 'O link de recuperação é inválido ou expirou.'
                });
            }

            return res.render('resetar-senha', { token, erro: null });
        } catch {
            return res.status(500).render('resetar-senha', {
                token: null,
                erro: 'Não foi possível validar o link. Tente novamente mais tarde.'
            });
        }
    }

    async function redefinirSenha(req, res) {
        const { token, novaSenha, confirmarSenha } = req.body;
        if (!tokenRecuperacaoValido(token)) {
            return res.status(400).render('resetar-senha', {
                token: null,
                erro: 'O link de recuperação é inválido ou expirou.'
            });
        }

        const erroValidacao = validarNovaSenha(novaSenha, confirmarSenha);
        if (erroValidacao) {
            return res.status(400).render('resetar-senha', { token, erro: erroValidacao });
        }

        try {
            const hashSenha = await bcryptApi.hash(novaSenha, 10);
            const linhasAfetadas = await repositorio.redefinirSenhaPorToken({
                tokenHash: criarHashTokenRecuperacao(token),
                hashSenha
            });

            if (linhasAfetadas === 0) {
                return res.status(400).render('resetar-senha', {
                    token: null,
                    erro: 'O link de recuperação é inválido ou expirou.'
                });
            }

            return res.render('aviso', {
                titulo: 'Senha Redefinida',
                mensagem: 'Sua senha foi redefinida com sucesso. Você já pode entrar com a nova senha.'
            });
        } catch {
            return res.status(500).render('resetar-senha', {
                token,
                erro: 'Não foi possível redefinir a senha. Tente novamente mais tarde.'
            });
        }
    }

    function exibirCadastro(req, res) {
        return res.render('cadastro', { erro: req.query.erro || null });
    }

    async function cadastrar(req, res) {
        const { nome, email, senha } = req.body;
        try {
            if (await repositorio.emailJaCadastrado(email)) {
                return res.redirect('/cadastro?erro=Este+e-mail+já+está+em+uso.');
            }

            const hashSenha = await bcryptApi.hash(senha, 10);

            await repositorio.criarUsuarioPendente({ nome, email, hashSenha });

            await enviarEmail({
                from: `"FD Técnicos" <${env.SMTP_FROM || env.SMTP_USER}>`,
                to: email,
                subject: 'Solicitação de Acesso Recebida',
                text: `Olá ${nome}, recebemos sua solicitação de acesso. Nosso sistema está analisando seus dados e, em breve, você receberá uma notificação em seu e-mail confirmando a liberação do seu acesso.`
            });

            return res.render('aviso', {
                titulo: 'Cadastro em Análise',
                mensagem: 'Sua solicitação foi enviada com sucesso! Agora, nossa equipe administrativa irá analisar seu perfil. Fique atento ao seu e-mail, pois entraremos em contato assim que o acesso for liberado.'
            });
        } catch (err) {
            console.error('Erro no cadastro:', err);
            return res.redirect('/cadastro?erro=Ocorreu+um+erro+interno.+Tente+novamente+mais+tarde.');
        }
    }

    return {
        exibirLogin,
        autenticar,
        exibirRecuperacaoSenha,
        solicitarRecuperacaoSenha,
        exibirRedefinicaoSenha,
        redefinirSenha,
        exibirCadastro,
        cadastrar
    };
}

module.exports = {
    criarAutenticacaoController
};

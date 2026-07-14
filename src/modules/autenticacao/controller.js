const bcrypt = require('bcrypt');
const crypto = require('crypto');

function regenerarSessao(req) {
    return new Promise((resolve, reject) => {
        req.session.regenerate(erro => {
            if (erro) return reject(erro);
            resolve();
        });
    });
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

        const { email } = req.body;
        const token = crypto.randomBytes(20).toString('hex');

        try {
            const linhasAfetadas = await repositorio.gravarTokenRecuperacao(email, token);

            if (linhasAfetadas === 0) {
                return res.send('E-mail não encontrado.');
            }

            const emailEnviado = await enviarEmail({
                from: `"FD Técnicos" <${env.SMTP_FROM || env.SMTP_USER}>`,
                to: email,
                subject: 'Redefinição de Senha',
                text: `Olá, recebemos uma solicitação de redefinição de senha. Acesse o link abaixo para criar uma nova senha:\n\n${env.APP_BASE_URL || 'http://localhost:3000'}/redefinir-senha/${token}`
            });

            if (!emailEnviado) {
                return res.status(503).send('Não foi possível enviar o e-mail de recuperação. Tente novamente mais tarde.');
            }

            return res.send('Um e-mail foi enviado com as instruções para redefinir sua senha.');
        } catch (err) {
            console.error(err);
            return res.send('Erro ao processar solicitação.');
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
        exibirCadastro,
        cadastrar
    };
}

module.exports = {
    criarAutenticacaoController
};

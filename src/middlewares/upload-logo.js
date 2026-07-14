const multer = require('multer');

const limitesUploadLogo = Object.freeze({
    fileSize: 2 * 1024 * 1024,
    files: 1,
    fields: 3,
    parts: 5,
    fieldSize: 1024
});

const uploadLogoPadrao = multer({
    storage: multer.memoryStorage(),
    limits: limitesUploadLogo
});

function criarMiddlewareReceberLogo(uploadLogo = uploadLogoPadrao, logger = console) {
    return function receberLogo(req, res, next) {
        uploadLogo.single('logo')(req, res, (err) => {
            if (!err) return next();

            if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
                return res.status(400).send('A logo deve ter no máximo 2 MB.');
            }

            logger.warn('Upload rejeitado:', err.code || err.message);
            return res.status(400).send('Não foi possível processar a logo enviada.');
        });
    };
}

const receberLogo = criarMiddlewareReceberLogo();

module.exports = {
    criarMiddlewareReceberLogo,
    limitesUploadLogo,
    receberLogo
};

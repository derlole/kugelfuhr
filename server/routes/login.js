const { createGame } = require('../../ext/initGame');

module.exports = (io) => {
    const express = require('express');
    const router = express.Router();

    router.post('/admin', (req, res) => {
        //impl
    })
    router.post('/create', (req, res) => {
        const requireInviteToken = req.body.protected === true;
        const game = createGame(global.lifecycle, requireInviteToken);
        global.scheduleGameBackup();
        const inviteParams = new URLSearchParams({ gameIndex: String(game.gameId) });
        if (game.inviteToken) inviteParams.set('token', game.inviteToken);
        const inviteUrl = `${req.protocol}://${req.get('host')}/index?${inviteParams.toString()}`;
        return res.status(201).json({
            game: {
                gameId: game.gameId,
                name: game.name,
                protected: Boolean(game.inviteToken),
                gameStatus: game.gameStatus,
                occupiedColors: []
            },
            inviteToken: game.inviteToken,
            inviteUrl
        });
    })
    router.post('/join', (req, res) => { //display errors properly
        var data = req.body
        let game = global.games[data.gameIndex]; 
        if (!game) {
            return res.status(400).json({ message: 'Kein Spiel gefunden', code: 1500})
        }
        if (!data.name || !data.color) {
            return res.status(400).json({ message: 'Ungültige Daten', code: 1502})
        }
        if (game.inviteToken && String(data.token || '') !== game.inviteToken) {
            return res.status(403).json({ message: 'Der Einladungscode ist ungültig.', code: 1504 });
        }
        if(!(game.checkColorFree(data.color.toLowerCase(), data.name))){
            return res.status(400).json({ message: 'Die Farbe ist schon vergeben', code: 1503 });
        }
        global.scheduleGameBackup();
        return res.sendStatus(200)
    })

    return router
}
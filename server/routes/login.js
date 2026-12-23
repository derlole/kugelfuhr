const { createGame } = require('../../ext/initGame');
const { isAdminConfigured, isAdminRequestValid } = require('../services/adminAuth');

module.exports = (io) => {
    const express = require('express');
    const router = express.Router();

    router.post('/admin', (req, res) => {
        if (!isAdminConfigured()) {
            return res.status(503).json({ message: 'Admin-Zugang ist nicht konfiguriert.', code: 1700 });
        }
        if (!isAdminRequestValid(req.body.username, req.body.password)) {
            return res.status(401).json({ message: 'Admin-Benutzername oder Passwort ist falsch.', code: 1701 });
        }
        return res.sendStatus(200);
    })
    router.delete('/games/:gameId', (req, res) => {
        if (!isAdminConfigured()) {
            return res.status(503).json({ message: 'Admin-Zugang ist nicht konfiguriert.', code: 1700 });
        }
        if (!isAdminRequestValid(req.body.username, req.body.password)) {
            return res.status(401).json({ message: 'Admin-Benutzername oder Passwort ist falsch.', code: 1701 });
        }

        const gameId = Number(req.params.gameId);
        const game = Number.isInteger(gameId) ? global.games[gameId] : null;
        if (!game) {
            return res.status(404).json({ message: 'Spiel nicht gefunden.', code: 1702 });
        }

        delete global.games[gameId];
        global.scheduleGameBackup();
        io.emit('game_deleted', { gameId });
        return res.sendStatus(204);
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
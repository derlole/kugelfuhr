module.exports = (io, socket) => {
    function authorize(game, player) {
        socket.data.players = socket.data.players || {};
        socket.data.players[game.gameId] = player.playerid;
    }

    socket.on('admin_join', (data) => {
        let game = global.games[data.gameIndex];
        if (!game) {
            io.emit('backend_error', { message: 'Kein Spiel gefunden', code: 1500, gameIndex: data.gameIndex });
            return;
        }
        if (!data.name || !data.color) {
            io.emit('backend_error', { message: 'Ungültige Daten', code: 1502, gameIndex: data.gameIndex });
            return;
        }
        var player = game.players.filter(player => player.color.toLowerCase() == data.color.toLowerCase());

        if (!player || player.length == 0) {
            io.emit('backend_warning', { message: 'Farbe existiert nicht', code: 1405, gameIndex: data.gameIndex });
            return;
        }
        player = player[0]
        player.name = data.name
        player.regeneratePlayerId()
        authorize(game, player)
        game.checkStartable()
        console.log('[PLAYER--] Joined Player ', player.name, 'new PlayerId: ', player.playerid)
        //io.emit('new_game_state', { changeString: 'player', changedObject: player, newGame: game, init: 'none' });
        io.emit('backend_info', { message: `${data.name} dem Spiel beigetreten (Admin)`, code: 9999, gameIndex: data.gameIndex });
    });
    socket.on('join_game', (data, acknowledge) => {

        let game = global.games[data.gameIndex];
        if (!game) {
            io.emit('backend_error', { message: 'Kein Spiel gefunden', code: 1500, gameIndex: data.gameIndex });
            if (acknowledge) acknowledge({ error: 'Kein Spiel gefunden.' });
            return;
        }
        if (!data.name || !data.color) {
            io.emit('backend_error', { message: 'Ungültige Daten', code: 1502, gameIndex: data.gameIndex });
            if (acknowledge) acknowledge({ error: 'Ungültige Daten.' });
            return;
        }
        if (game.inviteToken && String(data.token || '') !== game.inviteToken) {
            io.emit('backend_warning', { message: 'Der Einladungscode ist ungültig.', code: 1504, gameIndex: data.gameIndex });
            if (acknowledge) acknowledge({ error: 'Der Einladungscode ist ungültig.' });
            return;
        }
        var targetPlayer = game.addPlayer(data.name, data.color.toLowerCase())
        
        if(!targetPlayer){
            io.emit('backend_warning', { message: 'Farbe bereits vergeben', code: 1400, gameIndex: data.gameIndex });
            if (acknowledge) acknowledge({ error: 'Die Farbe wurde soeben vergeben.' });
            return;
        }
        if(game.startableGame){
            if (!game.resumeAfterPlayerReturns()) {
                game.initStartGame()
            }
        }
        authorize(game, targetPlayer)
        global.scheduleGameBackup();
        if(!global.games.length == 0){
            io.emit("field_baseinit", game)
        }
        io.emit('new_game_state', { changeString: 'player', changedObject: targetPlayer, newGame: game, init: 'all' });
        io.emit('backend_info', { message: `${data.name} dem Spiel beigetreten`, code: 9999, gameIndex: data.gameIndex });
        if (acknowledge) acknowledge({ success: true });
    });

    socket.on('leave_game', (data, acknowledge) => {
        const game = global.games[data.gameId];
        const player = game && game.players.find(candidate =>
            candidate.playerid === data.playerId &&
            socket.data.players &&
            socket.data.players[data.gameId] === candidate.playerid
        );
        if (!game || !player) {
            if (acknowledge) acknowledge({ error: 'Spiel oder Spieler nicht gefunden.' });
            return;
        }

        const playerName = player.name;
        if (!game.removePlayer(player)) {
            if (acknowledge) acknowledge({ error: 'Spieler ist diesem Spiel nicht mehr zugeordnet.' });
            return;
        }
        delete socket.data.players[data.gameId];
        global.scheduleGameBackup();
        io.emit('new_game_state', {
            changeString: 'player',
            changedObject: player,
            newGame: game,
            init: 'all'
        });
        io.emit('backend_info', {
            message: `${playerName} hat das Spiel verlassen.`,
            code: 9999,
            gameIndex: game.gameId
        });
        if (acknowledge) acknowledge({ success: true });
    });

    socket.on('rejoin_player', (data, acknowledge) => {
        let game = global.games[data.gameIndex];
        if (!game) {
            const message = 'Kein Spiel gefunden';
            io.emit('backend_error', { message, code: 1500, gameIndex: data.gameIndex });
            if (acknowledge) acknowledge({ error: message });
            return;
        }
        if(!(game.rejoinPlayer(data.name, data.color.toLowerCase()))){
            io.emit('backend_info', { message: `Spiel wiedereintritt des Spielers ${data.name} wurde verweigert.`, code: 1502, gameIndex: data.gameIndex})
            if (acknowledge) acknowledge({ error: 'Spieler oder Identität wurden nicht erkannt.' });
            return
        }
        const player = game.players.find(candidate =>
            candidate.color === data.color.toLowerCase()
        );
        authorize(game, player)
        if (player === game.currentPlayer &&
            player.playedCard !== null &&
            !player.pendingDiscard) {
            game.flowControl.state1.state = 2;
            game.flowControl.state2.state = 2;
            game.flowControl.state3.state = 1;
            game.flowControl.state4.state = 0;
            game.flowControl.state5.state = 0;
        }
        if (acknowledge) acknowledge({ game });
        io.emit('backend_info', { message: `${data.name} ist dem Spiel wieder beigetreten`, code: 9999, gameIndex: data.gameIndex });
    });
};

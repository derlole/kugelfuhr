const { getControlledSpheres } = require('../models/rules');

function getGameAndPlayer(socket, data) {
  const game = global.games[data.gameId];
  const player = game && game.players.find(candidate =>
    candidate &&
    candidate.playerid === data.playerId &&
    socket.data.players &&
    socket.data.players[data.gameId] === candidate.playerid
  );
  return { game, player };
}

function reject(io, gameId, message, code = 1600) {
  io.emit('backend_warning', { message, code, gameIndex: gameId });
}

function allowMoveReselection(io, game) {
  game.flowControl.state1.state = 2;
  game.flowControl.state2.state = 2;
  game.flowControl.state3.state = 1;
  game.flowControl.state4.state = 0;
  game.flowControl.state5.state = 0;
  io.emit('new_game_state', {
    changeString: 'flow',
    changedObject: null,
    newGame: game,
    init: 'all'
  });
}

function rejectOutdatedMove(io, game, player, data) {
  if (game.currentPlayer !== player) {
    io.emit('new_game_state', {
      changeString: 'game',
      changedObject: game,
      newGame: game,
      init: 'all'
    });
    reject(io, data.gameId, 'Der Spielzustand hat sich geändert. Bitte den Zug neu prüfen.', 1602);
    return true;
  }
  return false;
}

module.exports = (io, socket) => {
  socket.on('move_sphere', (data) => {
    const { game, player } = getGameAndPlayer(socket, data);
    if (!game || !player) {
      reject(io, data.gameId, 'Spiel oder Spieler nicht gefunden.', 1500);
      return;
    }

    const sphere = getControlledSpheres(player, game).find(candidate =>
      candidate.sphereId === Number(data.sphereId)
    );
    if (!sphere) {
      reject(io, game.gameId, 'Kugel nicht gefunden.');
      return;
    }
    if (rejectOutdatedMove(io, game, player, data)) return;

    const check = sphere.checkMove(game, data, player);
    if (!check.test) {
      reject(io, game.gameId, check.message);
      allowMoveReselection(io, game);
      return;
    }
    if (!sphere.moveSphere(game, Number(data.destinationId))) {
      io.emit('backend_error', {
        message: 'Der Zug konnte nicht ausgeführt werden.',
        code: 1601,
        gameIndex: game.gameId
      });
      return;
    }

    const result = game.completeTurn();
    io.emit('new_game_state', {
      changeString: 'sphere',
      changedObject: sphere,
      newGame: game,
      init: 'all'
    });
    io.emit('backend_info', {
      message: result === 'game' ? 'Das Team hat gewonnen.' : 'Zug ausgeführt, Kugel bewegt.',
      code: 9999,
      gameIndex: game.gameId
    });
  });

  socket.on('swap_sphere', (data) => {
    const { game, player: ownPlayer } = getGameAndPlayer(socket, data);
    if (!game || !ownPlayer) {
      reject(io, data.gameId, 'Spiel oder Spieler nicht gefunden.', 1500);
      return;
    }
    const foreignPlayer = game.players.find(candidate =>
      candidate.color === String(data.foreignColor).toLowerCase()
    );
    if (!foreignPlayer) {
      reject(io, game.gameId, 'Zweiter Spieler nicht gefunden.', 1511);
      return;
    }
    if (rejectOutdatedMove(io, game, ownPlayer, data)) return;
    const ownSphere = getControlledSpheres(ownPlayer, game).find(candidate =>
      candidate.sphereId === Number(data.ownSphereId)
    );
    if (!ownSphere) {
      reject(io, game.gameId, 'Eigene Kugel nicht gefunden.');
      return;
    }

    const check = ownSphere.checkSwap(data, ownPlayer, foreignPlayer, game);
    if (!check.test) {
      reject(io, game.gameId, check.message, 1700);
      allowMoveReselection(io, game);
      return;
    }
    if (!ownSphere.swapSphere(check.foreignSphere, game)) {
      io.emit('backend_error', {
        message: 'Der Tausch konnte nicht ausgeführt werden.',
        code: 1701,
        gameIndex: game.gameId
      });
      return;
    }

    const result = game.completeTurn();
    io.emit('new_game_state', {
      changeString: 'spheres',
      changedObject: [ownSphere, check.foreignSphere],
      newGame: game,
      init: 'all'
    });
    io.emit('backend_info', {
      message: result === 'game' ? 'Das Team hat gewonnen.' : 'Zug ausgeführt, Kugeln getauscht.',
      code: 9999,
      gameIndex: game.gameId
    });
  });

  socket.on('move_spheres_seven', (data) => {
    const { game, player } = getGameAndPlayer(socket, data);
    if (!game || !player) {
      reject(io, data.gameId, 'Spiel oder Spieler nicht gefunden.', 1500);
      return;
    }
    if (data.cardId !== player.playedCard) {
      reject(io, game.gameId, 'Karte stimmt nicht mit der gespielten Karte überein.');
      return;
    }
    if (rejectOutdatedMove(io, game, player, data)) return;

    const check = player.checkMoveSpheresSeven(game, data.spheres);
    if (!check.test) {
      reject(io, game.gameId, check.message, 1610);
      allowMoveReselection(io, game);
      return;
    }
    game.applySevenSnapshot(check.snapshot);
    const result = game.completeTurn();
    io.emit('new_game_state', {
      changeString: 'sphere',
      changedObject: null,
      newGame: game,
      init: 'all'
    });
    io.emit('backend_info', {
      message: result === 'game' ? 'Das Team hat gewonnen.' : 'Zug ausgeführt, 7 Schritte bewegt.',
      code: 9999,
      gameIndex: game.gameId
    });
  });

  socket.on('end_turn_and_do_nothing', (data) => {
    const { game, player } = getGameAndPlayer(socket, data);
    if (!game || !player) {
      reject(io, data.gameId, 'Spiel oder Spieler nicht gefunden.', 1500);
      return;
    }
    if (game.currentPlayer !== player || !player.pendingDiscard || !player.playedCard) {
      reject(io, game.gameId, 'Der Zug kann derzeit nicht durch Abwerfen beendet werden.', 3001);
      return;
    }

    const result = game.completeTurn();
    io.emit('new_game_state', {
      changeString: 'game',
      changedObject: player,
      newGame: game,
      init: 'all'
    });
    io.emit('backend_info', {
      message: result === 'round' ? 'Runde beendet.' : 'Zug beendet.',
      code: 9999,
      gameIndex: game.gameId
    });
  });
};

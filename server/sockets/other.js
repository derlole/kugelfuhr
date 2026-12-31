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

function emitError(io, gameId, message, code = 2200) {
  io.emit('backend_warning', { message, code, gameIndex: gameId });
}

module.exports = (io, socket) => {
  socket.on('throw_card', (data) => {
    const { game, player } = getGameAndPlayer(socket, data);
    if (!game || !player) {
      emitError(io, data.gameId, 'Spiel oder Spieler nicht gefunden.', 2100);
      return;
    }
    if (!player.checkCardThrowable(data.cardId, data.cardIndex, game)) {
      emitError(io, game.gameId, 'Karte nicht abwerfbar: Es gibt noch einen spielbaren Zug.');
      return;
    }
    if (!player.throwCard(data.cardId, data.cardIndex, game.playedCards)) {
      emitError(io, game.gameId, 'Karte konnte nicht abgeworfen werden.');
      return;
    }

    game.flowControl.state1.state = 2;
    game.flowControl.state2.state = 2;
    game.flowControl.state3.state = 2;
    game.flowControl.state4.state = 2;
    game.flowControl.state5.state = 1;
    io.emit('backend_info', {
      message: 'Karte abgeworfen; Zug kann bestätigt werden.',
      code: 9999,
      gameIndex: game.gameId
    });
    io.emit('new_game_state', {
      changeString: 'game',
      changedObject: player,
      newGame: game,
      init: 'player_other'
    });
  });

  socket.on('play_card', (data) => {
    const { game, player } = getGameAndPlayer(socket, data);
    if (!game || !player) {
      emitError(io, data.gameId, 'Spiel oder Spieler nicht gefunden.', 2100);
      return;
    }
    const playability = player.getCardPlayability(data.cardId, data.cardIndex, game);
    if (!playability.playable) {
      emitError(io, game.gameId, playability.message);
      return;
    }
    if (!player.playCard(data.cardId, data.cardIndex, game.playedCards)) {
      emitError(io, game.gameId, 'Karte konnte nicht gespielt werden.');
      return;
    }

    game.flowControl.state1.state = 2;
    game.flowControl.state2.state = 2;
    game.flowControl.state3.state = 1;
    game.flowControl.state4.state = 0;
    game.flowControl.state5.state = 0;
    io.emit('backend_info', {
      message: 'Karte gespielt.',
      code: 9999,
      gameIndex: game.gameId
    });
    io.emit('new_game_state', {
      changeString: 'game',
      changedObject: player,
      newGame: game,
      init: 'player_other'
    });
  });

  socket.on('requestStateChange', (data) => {
    const { game, player } = getGameAndPlayer(socket, data);
    if (!game || !player || player !== game.currentPlayer || game.gameStatus !== 1) {
      return;
    }
    const states = [1, 2, 3, 4, 5].map(index => data.states && data.states[`state${index}`]);
    const allowedTransitions = new Set([
      '2,2,1,0,0',
      '2,2,2,1,0',
      '2,2,2,2,1',
      '2,2,1,0,1',
      '2,2,2,2,2',
      '1,0,0,0,0'
    ]);
    const transition = states.join(',');
    if (!allowedTransitions.has(transition)) return;
    if (transition === '1,0,0,0,0' && player.playedCard !== null) return;

    game.flowControl.states.forEach((state, index) => {
      state.state = states[index];
    });
    io.emit('new_game_state', {
      changeString: 'game',
      changedObject: game,
      newGame: game,
      init: 'other'
    });
  });

  socket.on('confirm_exchange', (data) => {
    const game = global.games[data.gameId];
    if (!game || game.gameStatus !== 5) {
      emitError(io, data.gameId, 'Gerade werden keine Karten getauscht.', 2110);
      return;
    }
    const player = game.players.find(candidate =>
      candidate.color === String(data.col).toLowerCase() &&
      candidate.playerid === data.playerId &&
      socket.data.players &&
      socket.data.players[data.gameId] === candidate.playerid
    );
    if (!player) {
      emitError(io, game.gameId, 'Spieler nicht gefunden.', 1531);
      return;
    }
    if (!player.cardForChange(data.cardId, data.cardIndex)) {
      emitError(io, game.gameId, 'Die Karte kann nicht für den Tausch verwendet werden.', 2222);
      return;
    }

    if (game.players.every(candidate => candidate.changingState === 2)) {
      game.changeCards();
      game.goIntoMainState();
    }
    io.emit('backend_info', {
      message: 'Karte für den Partner ausgewählt.',
      code: 9999,
      gameIndex: game.gameId
    });
    io.emit('new_game_state', {
      changeString: 'game',
      changedObject: game,
      newGame: game,
      init: 'all'
    });
  });

  socket.on('check_round_end_and_execute', () => {
    // Turn and round transitions are completed atomically by the backend action.
  });
};

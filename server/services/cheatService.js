const { Card, Deck } = require('../models/deck');
const cardCatalog = new Deck(false);
const cardByValue = new Map(
  cardCatalog.values.map(value => [value.value, value])
);
const suitByName = new Map(
  cardCatalog.suits.map(suit => [suit.name, suit])
);

function getCheatPlayer(game, color) {
  return game.players.find(player =>
    player.color === String(color || '').toLowerCase()
  ) || null;
}

function applyCheatOperation(game, operation) {
  if (!game.cheatEnabled) {
    const error = new Error('Cheat-Modus ist für dieses Spiel nicht aktiviert.');
    error.status = 403;
    throw error;
  }

  switch (operation.type) {
    case 'set-current-player': {
      const player = getCheatPlayer(game, operation.color);
      if (!player) throw cheatInputError('Unbekannter Spieler.');
      game.currentPlayer = player;
      game.startingPlayer = player;
      game.flowControl.resetStatesForNextPlayer();
      return;
    }
    case 'set-game-status': {
      const status = Number(operation.status);
      if (!Number.isInteger(status) || status < 0 || status > 6) {
        throw cheatInputError('Ungültiger Spielstatus.');
      }
      game.gameStatus = status;
      return;
    }
    case 'give-card': {
      const player = getCheatPlayer(game, operation.color);
      const value = cardByValue.get(String(operation.value));
      const suit = suitByName.get(String(operation.suit));
      if (!player || !value || !suit) {
        throw cheatInputError('Spieler, Kartenwert oder Farbe ist ungültig.');
      }
      player.deck.cards.push(new Card(
        suit,
        value.value,
        value.description,
        value.gameValue,
        value.name,
        value.sortValue
      ));
      return;
    }
    case 'move-sphere': {
      const player = getCheatPlayer(game, operation.color);
      const sphere = player && player.ownedSpheres.find(candidate =>
        candidate.sphereId === Number(operation.sphereId)
      );
      const point = game.field.getPointById(Number(operation.pointId));
      if (!sphere || !point) {
        throw cheatInputError('Kugel oder Zielfeld ist ungültig.');
      }
      sphere.setPosition(game, point.pointId);
      game.syncBoard();
      return;
    }
    case 'clear-turn': {
      const player = getCheatPlayer(game, operation.color);
      if (!player) throw cheatInputError('Unbekannter Spieler.');
      const playedCardId = player.playedCard;
      const playedCardIndex = game.playedCards.findIndex(card => card.id === playedCardId);
      if (playedCardIndex >= 0) {
        const [playedCard] = game.playedCards.splice(playedCardIndex, 1);
        player.deck.cards.push(playedCard);
      }
      player.clearTurn();
      return;
    }
    case 'clear-hand': {
      const player = getCheatPlayer(game, operation.color);
      if (!player) throw cheatInputError('Unbekannter Spieler.');
      player.deck.cards = [];
      player.clearTurn();
      return;
    }
    default:
      throw cheatInputError('Unbekannte Cheat-Aktion.');
  }
}

function cheatInputError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function getCheatSnapshot(game) {
  return {
    gameId: game.gameId,
    name: game.name,
    cheatEnabled: game.cheatEnabled,
    gameStatus: game.gameStatus,
    currentPlayer: game.currentPlayer?.color || null,
    startingPlayer: game.startingPlayer?.color || null,
    players: game.players.map(player => ({
      color: player.color,
      name: player.name,
      cards: player.deck.cards.map(card => ({
        id: card.id,
        value: card.value,
        suit: card.suit.name,
        symbol: card.suit.symbol
      })),
      spheres: player.ownedSpheres.map(sphere => ({
        sphereId: sphere.sphereId,
        pointId: sphere.position,
        home: sphere.home,
        finish: sphere.finish
      }))
    })),
    points: game.field.points.map(point => point.pointId),
    cardValues: cardCatalog.values.map(value => value.value),
    suits: cardCatalog.suits
  };
}

module.exports = {
  applyCheatOperation,
  getCheatSnapshot
};

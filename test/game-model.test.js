const test = require('node:test');
const assert = require('node:assert/strict');
const { Game } = require('../server/models/game');
const { Deck, Card } = require('../server/models/deck');

function createCard(value = '2', gameValue = [2], suit = 'spades') {
  const suits = {
    spades: { symbol: '♠', name: 'spades' },
    hearts: { symbol: '♥', name: 'hearts' }
  };
  return new Card(suits[suit], value, value, gameValue, value, 2);
}

function createGame() {
  const game = new Game('test');
  game.gameId = 0;
  game.currentPlayer = game.player1red;
  game.startingPlayer = game.player1red;
  game.givingPlayer = game.player4green;
  game.gameStatus = 1;
  game.syncBoard();
  return game;
}

function occupy(game, sphere, pointId) {
  sphere.setPosition(game, pointId);
  game.syncBoard();
}

function nameAllPlayers(game) {
  game.addPlayer('Rot', 'red');
  game.addPlayer('Blau', 'blue');
  game.addPlayer('Gelb', 'yellow');
  game.addPlayer('Grün', 'green');
}

test('game switches between exchange and normal states', () => {
  const game = createGame();
  game.goIntoChangingState();
  assert.equal(game.gameStatus, 5);
  assert.deepEqual(game.flowControl.states.map(state => state.state), [0, 0, 0, 0, 0]);

  game.goIntoMainState();
  assert.equal(game.gameStatus, 1);
  assert.deepEqual(game.flowControl.states.map(state => state.state), [1, 0, 0, 0, 0]);
});

test('game exchanges partner cards and clears exchange state', () => {
  const game = createGame();
  const redCard = createCard('2');
  const yellowCard = createCard('3', [3], 'hearts');
  const blueCard = createCard('4', [-4]);
  const greenCard = createCard('5', [5]);
  game.player1red.changingCard = redCard;
  game.player3yellow.changingCard = yellowCard;
  game.player2blue.changingCard = blueCard;
  game.player4green.changingCard = greenCard;

  game.changeCards();

  assert.equal(game.player1red.deck.cards.at(-1), yellowCard);
  assert.equal(game.player3yellow.deck.cards.at(-1), redCard);
  assert.equal(game.player2blue.deck.cards.at(-1), greenCard);
  assert.equal(game.player4green.deck.cards.at(-1), blueCard);
  assert.equal(game.players.every(player =>
    player.changingCard === null && player.changingState === -1
  ), true);
});

test('board synchronization reflects all sphere positions', () => {
  const game = createGame();
  occupy(game, game.player1red.ownedSpheres[0], 1001);
  occupy(game, game.player2blue.ownedSpheres[0], 1003);

  assert.equal(game.field.getPointById(1001).sphereColorOn, 'red');
  assert.equal(game.field.getPointById(1003).sphereColorOn, 'blue');
  assert.equal(game.field.getPointById(11).isSphereOn, false);
  assert.equal(game.field.getPointById(12).isSphereOn, true);
});

test('current player can be changed and round starters rotate', () => {
  const game = createGame();
  game.currentPlayerChange(2);
  assert.equal(game.currentPlayer, game.player3yellow);
  assert.equal(game.startingPlayer, game.player3yellow);

  game.endRound();
  assert.equal(game.round, 1);
  assert.equal(game.currentPlayer, game.player4green);
  assert.equal(game.startingPlayer, game.player4green);
  assert.equal(game.gameStatus, 5);
  assert.equal(game.players.every(player => player.deck.cards.length === 4), true);
});

test('end round resets an exhausted deck and clears played cards', () => {
  const game = createGame();
  game.playedCards.push(createCard('A', [1]));
  game.deck.cards = [];

  game.endRound();

  assert.equal(game.roundDealCount, 5);
  assert.equal(game.playedCards.length, 0);
  assert.equal(game.players.every(player => player.deck.cards.length === 5), true);
  assert.equal(game.deck.cards.length, 32);
});

test('players can join only free valid colors and be rejoined by identity', () => {
  const game = createGame();
  assert.equal(game.addPlayer('Rot', 'red'), game.player1red);
  assert.equal(game.addPlayer('Jemand anderes', 'red'), false);
  assert.equal(game.checkColorFree('red', 'Rot'), true);
  assert.equal(game.checkColorFree('red', 'Blau'), false);
  assert.equal(game.addPlayer('Unbekannt', 'purple'), null);
  assert.equal(game.startableGame, false);

  game.addPlayer('Blau', 'blue');
  game.addPlayer('Gelb', 'yellow');
  game.addPlayer('Grün', 'green');
  assert.equal(game.startableGame, true);
  assert.equal(game.rejoinPlayer('Rot', 'red'), true);
  assert.equal(game.rejoinPlayer('Falsch', 'red'), null);
  assert.equal(game.rejoinPlayer('Rot', 'orange'), null);
});

test('removing a player pauses and returning a replacement restores flow', () => {
  const game = createGame();
  nameAllPlayers(game);
  const outside = new PlayerNotFound();
  assert.equal(game.removePlayer(outside), false);
  assert.equal(game.removePlayer(game.player1red), true);
  assert.equal(game.removePlayer(game.player1red), false);
  assert.equal(game.gameStatus, 6);
  assert.equal(game.pausedFromStatus, 1);
  assert.deepEqual(game.flowControl.states.map(state => state.state), [0, 0, 0, 0, 0]);

  game.addPlayer('Rot 2', 'red');
  assert.equal(game.resumeAfterPlayerReturns(), true);
  assert.equal(game.gameStatus, 1);
  assert.equal(game.flowControl.state1.state, 1);
  assert.equal(game.resumeAfterPlayerReturns(), false);
});

test('resume restores discard, played-card, and exchange flow', () => {
  for (const scenario of ['discard', 'played', 'exchange']) {
    const game = createGame();
    game.gameStatus = scenario === 'exchange' ? 5 : 1;
    game.pausedFromStatus = game.gameStatus;
    game.startableGame = true;
    if (scenario === 'discard') {
      game.currentPlayer.pendingDiscard = true;
    } else if (scenario === 'played') {
      game.currentPlayer.playedCard = 'card';
    }

    assert.equal(game.resumeAfterPlayerReturns(), true);
    if (scenario === 'discard') {
      assert.deepEqual(game.flowControl.states.map(state => state.state), [2, 2, 2, 2, 1]);
    } else if (scenario === 'played') {
      assert.deepEqual(game.flowControl.states.map(state => state.state), [2, 2, 1, 0, 0]);
    } else {
      assert.deepEqual(game.flowControl.states.map(state => state.state), [0, 0, 0, 0, 0]);
    }
  }
});

test('initial game start deals once and rejects invalid repeat starts', () => {
  const game = createGame();
  game.gameStatus = 6;
  assert.equal(game.initStartGame(), true);
  assert.equal(game.gameStatus, 5);
  assert.equal(game.round, 1);
  assert.equal(game.players.every(player => player.deck.cards.length === 5), true);
  assert.equal(game.players.every(player => player.changingState === 0), true);
  assert.equal(game.initStartGame(), false);
});

test('next player skips empty hands and completes ordinary turns', () => {
  const game = createGame();
  game.player1red.deck.cards = [createCard()];
  game.player2blue.deck.cards = [];
  game.player3yellow.deck.cards = [createCard('3', [3])];
  game.player4green.deck.cards = [createCard('4', [-4])];
  game.player1red.pendingDiscard = true;

  assert.equal(game.nextPlayer(), true);
  assert.equal(game.currentPlayer, game.player3yellow);
  assert.equal(game.player1red.pendingDiscard, false);
  assert.deepEqual(game.flowControl.states.map(state => state.state), [1, 0, 0, 0, 0]);
  assert.equal(game.returnNextPlayer(game.player4green), game.player1red);
  assert.equal(game.returnNextPlayer({}), undefined);
});

test('capture helper handles missing, empty, occupied, and inconsistent points', () => {
  const game = createGame();
  assert.deepEqual(
    game.executeKillBumpDestroySendHomeTurnLightOffKnockOffMurderAssasinateSlaughterSlaySphere(9999),
    { exec: false, message: 'Internal Server Error' }
  );
  assert.deepEqual(
    game.executeKillBumpDestroySendHomeTurnLightOffKnockOffMurderAssasinateSlaughterSlaySphere(1001),
    { exec: true, message: '' }
  );

  occupy(game, game.player2blue.ownedSpheres[0], 1002);
  assert.deepEqual(
    game.executeKillBumpDestroySendHomeTurnLightOffKnockOffMurderAssasinateSlaughterSlaySphere(1002),
    { exec: true, message: '' }
  );
  assert.equal(game.player2blue.ownedSpheres[0].home, true);

  const point = game.field.getPointById(1003);
  point.isSphereOn = true;
  point.sphereColorOn = 'green';
  assert.deepEqual(
    game.executeKillBumpDestroySendHomeTurnLightOffKnockOffMurderAssasinateSlaughterSlaySphere(1003),
    { exec: false, message: 'Internal Server Error' }
  );
});

test('complete turn reports win, round, and normal turn outcomes', () => {
  const game = createGame();
  const ownCard = createCard();
  game.players.forEach(player => player.deck.cards.push(createCard()));
  game.player1red.ownedSpheres.forEach((sphere, index) => occupy(game, sphere, 15 + index));
  game.player3yellow.ownedSpheres.forEach((sphere, index) => occupy(game, sphere, 35 + index));
  assert.equal(game.completeTurn(), 'game');
  assert.equal(game.gameStatus, 4);

  const roundGame = createGame();
  roundGame.currentPlayer = roundGame.player1red;
  roundGame.startingPlayer = roundGame.player1red;
  assert.equal(roundGame.completeTurn(), 'round');
  assert.equal(roundGame.gameStatus, 5);

  const turnGame = createGame();
  turnGame.players.forEach(player => player.deck.cards.push(ownCard));
  assert.equal(turnGame.completeTurn(), 'turn');
  assert.equal(turnGame.currentPlayer, turnGame.player2blue);
});

test('deck defaults create, sort, draw, reset, stringify, and clear metadata', () => {
  const deck = new Deck(false);
  assert.equal(deck.cards.length, 52);
  assert.match(deck.cards[0].toString(), /.+\(.+\)/);

  deck.cards = [
    createCard('A', [1], 'hearts'),
    createCard('2', [2], 'spades')
  ];
  deck.sort();
  assert.equal(deck.cards[0].value, '2');
  assert.equal(deck.draw().value, 'A');
  assert.equal(deck.isEmpty(), false);
  deck.draw();
  assert.equal(deck.draw(), undefined);
  assert.equal(deck.isEmpty(), true);

  deck.reset();
  assert.equal(deck.cards.length, 52);
  deck.removeUnnecessaryDeckInformation();
  assert.equal(deck.values, null);
  assert.equal(deck.suits, null);
});

test('player default helpers cover sphere groups, card lookup, and draw failures', () => {
  const game = createGame();
  const player = game.player1red;
  occupy(game, player.ownedSpheres[0], 1001);
  occupy(game, player.ownedSpheres[1], 15);

  assert.deepEqual(player.getSpheresNotInHome(), [player.ownedSpheres[0], player.ownedSpheres[1]]);
  assert.equal(player.getSpheresNotInFinish().length, 3);
  assert.deepEqual(player.getSpheresOnlyInField(), [player.ownedSpheres[0]]);
  assert.equal(player.getSpheresGeneralMovable().length, 4);

  const drawn = createCard();
  const sourceDeck = { draw: () => drawn };
  assert.equal(player.drawCard(sourceDeck), drawn);
  assert.equal(player.getCard(drawn.id, 99), drawn);
  assert.equal(player.getCard('missing', 99), null);
  assert.equal(player.drawCard({ draw: () => null }), null);
});

class PlayerNotFound {
  constructor() {
    this.name = 'outside';
  }
}

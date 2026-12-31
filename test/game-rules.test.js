const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const os = require('node:os');
const { GameStore } = require('../server/services/gameStore');
const {
  applyCheatOperation,
  getCheatSnapshot
} = require('../server/services/cheatService');
const { createInviteToken, getNextGameId } = require('../ext/initGame');
const express = require('express');
const { Game } = require('../server/models/game');
const { Card } = require('../server/models/deck');
const {
  getJackMoves,
  getControlledSpheres,
  swapPairKey,
  getMaximumSevenSteps,
  getNormalMoveDestinations,
  validateSevenPlan
} = require('../server/models/rules');

function card(value, gameValue) {
  return new Card(
    { symbol: '♠', name: 'spades' },
    value,
    value,
    gameValue,
    value,
    0
  );
}

function runningGame() {
  const game = new Game('test');
  game.gameStatus = 1;
  game.currentPlayer = game.player1red;
  game.startingPlayer = game.player1red;
  game.round = 1;
  game.syncBoard();
  return game;
}

function put(sphere, game, pointId) {
  sphere.setPosition(game, Number(pointId));
  game.syncBoard();
}

test('each player enters the matching finish lane', () => {
  const game = runningGame();
  const cases = [
    [game.player1red, 1098, 15],
    [game.player2blue, 1023, 25],
    [game.player3yellow, 1048, 35],
    [game.player4green, 1073, 45]
  ];

  for (const [player, entry, finish] of cases) {
    const sphere = player.ownedSpheres[0];
    put(sphere, game, entry);
    assert.ok(getNormalMoveDestinations(game, sphere, 1).includes(finish));
  }
});

test('balls can pass empty finish fields but cannot pass occupied finish fields', () => {
  const game = runningGame();
  const green = game.player4green.ownedSpheres[0];
  const otherGreen = game.player4green.ownedSpheres[1];
  put(green, game, 45);

  assert.ok(getNormalMoveDestinations(game, green, 2).includes(47));

  put(otherGreen, game, 46);
  assert.deepEqual(getNormalMoveDestinations(game, green, 2), []);
});

test('normal movement captures the destination and clears the origin', () => {
  const game = runningGame();
  const red = game.player1red.ownedSpheres[0];
  const blue = game.player2blue.ownedSpheres[0];
  put(red, game, 1002);
  put(blue, game, 1004);
  const two = card('2', [2]);
  game.player1red.playedCard = two.id;
  game.playedCards.push(two);

  const check = red.checkMove(game, {
    color: 'red',
    sphereId: 1,
    pointId: 1002,
    destinationId: 1004,
    cardId: two.id
  }, game.player1red);

  assert.equal(check.test, true);
  assert.equal(red.moveSphere(game, 1004), true);
  assert.equal(red.position, 1004);
  assert.equal(blue.position, 21);
  assert.equal(game.field.getPointById(1002).isSphereOn, false);
  assert.equal(game.field.getPointById(1004).sphereColorOn, 'red');
});

test('a playable card prevents discarding while an unplayable hand may be discarded', () => {
  const game = runningGame();
  const ace = card('A', [1, 11, 0]);
  const five = card('5', [5]);
  game.player1red.deck.cards.push(ace, five);

  assert.equal(game.player1red.checkCardThrowable(five.id, 1, game), false);
  game.player1red.deck.cards = [five];
  assert.equal(game.player1red.checkCardThrowable(five.id, 0, game), true);
});

test('an Ace remains playable when the client hand index is stale', () => {
  const game = runningGame();
  const filler = card('2', [2]);
  const ace = card('A', [1, 11, 0]);
  game.player1red.deck.cards = [filler, ace];

  assert.equal(game.player1red.checkCardPlayable(ace.id, 0, game), true);
  assert.equal(game.player1red.playCard(ace.id, 0, game.playedCards), ace);
  assert.deepEqual(game.player1red.deck.cards, [filler]);
});

test('seven steps may be split across balls, but all seven are required when possible', () => {
  const game = runningGame();
  const [first, second] = game.player1red.ownedSpheres;
  put(first, game, 1001);
  put(second, game, 1010);

  assert.equal(getMaximumSevenSteps(game.player1red, game), 7);
  const valid = validateSevenPlan(game.player1red, game, [
    { sphereId: 1, pointId: 1001, destinationId: 1003 },
    { sphereId: 2, pointId: 1010, destinationId: 1015 }
  ]);
  const invalid = validateSevenPlan(game.player1red, game, [
    { sphereId: 1, pointId: 1001, destinationId: 1007 }
  ]);

  assert.equal(valid.valid, true);
  assert.equal(invalid.valid, false);
});

test('seven uses only the maximum possible number of steps when seven is blocked', () => {
  const game = runningGame();
  const first = game.player1red.ownedSpheres[0];
  put(first, game, 15);

  assert.equal(getMaximumSevenSteps(game.player1red, game), 3);
  assert.equal(validateSevenPlan(game.player1red, game, [
    { sphereId: 1, pointId: 15, destinationId: 18 }
  ]).valid, true);
  assert.equal(validateSevenPlan(game.player1red, game, [
    { sphereId: 1, pointId: 15, destinationId: 17 }
  ]).valid, false);
});

test('seven may leave unused steps after filling the final finish fields', () => {
  const game = runningGame();
  const outside = game.player1red.ownedSpheres[0];
  const inFinish = game.player1red.ownedSpheres[1];
  put(outside, game, 1098);
  put(inFinish, game, 17);

  assert.equal(getMaximumSevenSteps(game.player1red, game), 7);

  const result = validateSevenPlan(game.player1red, game, [
    { sphereId: 2, pointId: 17, destinationId: 18 },
    { sphereId: 1, pointId: 1098, destinationId: 17 }
  ]);

  assert.equal(result.valid, true);
  assert.equal(result.usedSteps, 4);
  game.applySevenSnapshot(result.snapshot);
  assert.equal(inFinish.position, 18);
  assert.equal(outside.position, 17);
});

test('seven may not stop early when a controlled sphere can still move', () => {
  const game = runningGame();
  put(game.player1red.ownedSpheres[0], game, 1098);
  put(game.player1red.ownedSpheres[1], game, 17);

  const result = validateSevenPlan(game.player1red, game, [
    { sphereId: 2, pointId: 17, destinationId: 18 }
  ]);

  assert.equal(result.valid, false);
});

test('seven can continue with the partner after the last own sphere finishes', () => {
  const game = runningGame();
  const [first, second, third, last] = game.player1red.ownedSpheres;
  const partner = game.player3yellow.ownedSpheres[0];
  put(first, game, 16);
  put(second, game, 17);
  put(third, game, 18);
  put(last, game, 1098);
  put(partner, game, 1051);

  const result = validateSevenPlan(game.player1red, game, [
    {
      sphereId: last.sphereId,
      color: 'red',
      pointId: 1098,
      destinationId: 15
    },
    {
      sphereId: partner.sphereId,
      color: 'yellow',
      pointId: 1051,
      destinationId: 1057
    }
  ]);

  assert.equal(result.valid, true);
  assert.equal(result.usedSteps, 7);
  game.applySevenSnapshot(result.snapshot);
  assert.equal(last.position, 15);
  assert.equal(partner.position, 1057);
});

test('frontend selects the partner for the remaining seven steps', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'js', 'baseFunctions.js'),
    'utf8'
  );
  const emitted = [];
  const context = vm.createContext({
    document: {
      querySelectorAll: () => []
    },
    showAndAutoHide() {},
    socket: {
      emit(event, data) {
        emitted.push({ event, data });
      }
    }
  });
  vm.runInContext(source, context);
  const game = runningGame();
  game.player1red.ownedSpheres.forEach((sphere, index) => {
    sphere.finish = true;
    sphere.position = 16 + index;
  });
  game.player1red.ownedSpheres[3].finish = false;
  game.player1red.ownedSpheres[3].position = 1098;
  game.player3yellow.ownedSpheres[0].position = 1051;
  context.gameInFront = game;
  context.fieldsSlectedInStates34OnSeven = [
    [1098, 15, 'red', 4],
    [1051, 1057, 'yellow', 1]
  ];
  context.getSphereIdAtPoint = pointId => pointId === 1098 ? 4 : 1;
  context.getSphereColorAtPoint = pointId => pointId === 1098 ? 'red' : 'yellow';

  assert.equal(
    vm.runInContext('getSevenActingPlayer(gameInFront).color', context),
    'yellow'
  );

  const seven = card('7', [7, 6, 5, 4, 3, 2, 1]);
  game.currentPlayer.playedCard = seven.id;
  game.playedCards = [seven];
  game.flowControl.state5.state = 1;
  vm.runInContext('checkoutTurn()', context);

  assert.equal(
    emitted.some(entry =>
      entry.event === 'move_spheres_seven' &&
      entry.data.spheres.some(move => move.color === 'red' && move.sphereId === 4) &&
      entry.data.spheres.some(move => move.color === 'yellow' && move.sphereId === 1)
    ),
    true
  );
});

test('seven sends every ball it passes over back home', () => {
  const game = runningGame();
  const red = game.player1red.ownedSpheres[0];
  const blue = game.player2blue.ownedSpheres[0];
  put(red, game, 1001);
  put(blue, game, 1003);

  const result = validateSevenPlan(game.player1red, game, [
    { sphereId: 1, pointId: 1001, destinationId: 1008 }
  ]);
  assert.equal(result.valid, true);
  game.applySevenSnapshot(result.snapshot);
  assert.equal(red.position, 1008);
  assert.equal(blue.position, 21);
});

test('Jack swaps one own and one foreign ball, respects protected starts and round locks', () => {
  const game = runningGame();
  const red = game.player1red.ownedSpheres[0];
  const otherRed = game.player1red.ownedSpheres[1];
  const blue = game.player2blue.ownedSpheres[0];
  put(red, game, 1001);
  put(otherRed, game, 1003);
  put(blue, game, 1002);

  const moves = getJackMoves(game.player1red, game);
  assert.equal(moves.some(move =>
    move.ownSphere === red && move.foreignSphere === blue
  ), true);
  assert.equal(moves.some(move =>
    move.ownSphere === red && move.foreignSphere === otherRed
  ), false);

  const green = game.player4green.ownedSpheres[0];
  put(green, game, 1005);
  game.roundSwapLog.push(swapPairKey(red, blue));
  assert.equal(getJackMoves(game.player1red, game).some(move =>
    move.ownSphere === red && move.foreignSphere === blue
  ), false);
  assert.equal(getJackMoves(game.player1red, game).some(move =>
    move.ownSphere === red && move.foreignSphere === green
  ), true);
  assert.equal(getJackMoves(game.player2blue, game).some(move =>
    move.ownSphere === blue && move.foreignSphere === red
  ), false);

  game.roundSwapLog = [];
  put(blue, game, 1026);
  assert.equal(getJackMoves(game.player1red, game).some(move =>
    move.foreignSphere === blue
  ), false);
});

test('Jack cannot swap balls in home or finish', () => {
  const game = runningGame();
  const red = game.player1red.ownedSpheres[0];
  const homeBlue = game.player2blue.ownedSpheres[0];
  const finishedYellow = game.player3yellow.ownedSpheres[0];
  put(red, game, 1002);
  put(finishedYellow, game, 35);

  const moves = getJackMoves(game.player1red, game);
  assert.equal(moves.some(move => move.foreignSphere === homeBlue), false);
  assert.equal(moves.some(move => move.foreignSphere === finishedYellow), false);
  assert.equal(moves.every(move => !move.foreignSphere.home && !move.foreignSphere.finish), true);
});

test('different same-color balls each may swap once with the same foreign ball', () => {
  const game = runningGame();
  const redOne = game.player1red.ownedSpheres[0];
  const redTwo = game.player1red.ownedSpheres[1];
  const yellow = game.player3yellow.ownedSpheres[0];
  put(redOne, game, 1002);
  put(redTwo, game, 1003);
  put(yellow, game, 1004);

  game.roundSwapLog.push(swapPairKey(redOne, yellow));

  const moves = getJackMoves(game.player1red, game);
  assert.equal(moves.some(move =>
    move.ownSphere === redOne && move.foreignSphere === yellow
  ), false);
  assert.equal(moves.some(move =>
    move.ownSphere === redTwo && move.foreignSphere === yellow
  ), true);
});

test('turns skip empty hands and rounds use the intended 5/4-card cycle', () => {
  const game = runningGame();
  game.player2blue.deck.cards.push(card('2', [2]));
  game.player3yellow.deck.cards.push(card('3', [3]));
  game.player4green.deck.cards.push(card('4', [-4]));
  game.player1red.deck.cards.push(card('5', [5]));
  game.player2blue.deck.cards = [];

  assert.equal(game.nextPlayer(), true);
  assert.equal(game.currentPlayer, game.player3yellow);

  game.players.forEach(player => player.deck.cards = []);
  game.endRound();
  assert.equal(game.roundDealCount, 4);
  assert.equal(game.players.every(player => player.deck.cards.length === 4), true);
  assert.equal(game.gameStatus, 5);

  game.deck.cards = [];
  game.players.forEach(player => player.deck.cards = []);
  game.endRound();
  assert.equal(game.roundDealCount, 5);
  assert.equal(game.players.every(player => player.deck.cards.length === 5), true);
});

test('a player controls partner balls after all own balls are finished', () => {
  const game = runningGame();
  game.player1red.ownedSpheres.forEach((sphere, index) => {
    put(sphere, game, 15 + index);
  });
  put(game.player3yellow.ownedSpheres[0], game, 1052);

  assert.deepEqual(
    getControlledSpheres(game.player1red, game),
    game.player3yellow.ownedSpheres
  );
  assert.equal(
    game.player1red.checkCardPlayable(
      (game.player1red.deck.cards[0] = card('2', [2])).id,
      0,
      game
    ),
    true
  );
});

test('finishing both team players records the winner and stops the game', () => {
  const game = runningGame();
  game.player1red.ownedSpheres.forEach((sphere, index) => put(sphere, game, 15 + index));
  game.player3yellow.ownedSpheres.forEach((sphere, index) => put(sphere, game, 35 + index));

  assert.equal(game.completeTurn(), 'game');
  assert.equal(game.gameStatus, 4);
  assert.deepEqual(game.winningTeam, ['red', 'yellow']);
});

test('frontend exposes the acting-player helper globally', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'js', 'baseFunctions.js'),
    'utf8'
  );
  const context = vm.createContext({});
  vm.runInContext(source, context);
  assert.equal(vm.runInContext('typeof getActingPlayer', context), 'function');
});

test('frontend calculates only the default main-track move hint', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'js', 'baseFunctions.js'),
    'utf8'
  );
  const context = vm.createContext({});
  vm.runInContext(source, context);
  const gameState = runningGame();
  put(gameState.player1red.ownedSpheres[0], gameState, 1010);
  const game = JSON.parse(JSON.stringify(gameState));
  const seven = card('7', [7]);
  game.currentPlayer.playedCard = seven.id;
  game.playedCards = [seven];
  context.game = game;

  assert.equal(
    vm.runInContext('getDefaultMoveHint(game, 1010)', context),
    1017
  );
  assert.equal(
    vm.runInContext('getDefaultMoveHint(game, 45)', context),
    null
  );

  const ace = card('A', [1, 11, 0]);
  game.currentPlayer.playedCard = ace.id;
  game.playedCards = [ace];
  assert.equal(
    vm.runInContext('getDefaultMoveHint(game, 12)', context),
    1001
  );
});

test('a rejected discard does not make the next card confirmation look like a discard', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'js', 'baseFunctions.js'),
    'utf8'
  );
  const emitted = [];
  const context = vm.createContext({
    document: {
      getElementById() {
        return {
          classList: {
            contains: () => true
          }
        };
      },
      querySelectorAll: () => []
    },
    showAndAutoHide() {},
    socket: {
      emit(event, data) {
        emitted.push({ event, data });
      }
    }
  });
  vm.runInContext(source, context);

  const game = runningGame();
  const discardedCandidate = card('2', [2]);
  game.currentPlayer.deck.cards.push(discardedCandidate);
  context.gameInFront = game;
  context.activeCardId = discardedCandidate.id;
  context.activeCardIndex = game.currentPlayer.deck.cards.length - 1;

  vm.runInContext('throwCardTrigger()', context);

  game.currentPlayer.playedCard = discardedCandidate.id;
  game.currentPlayer.pendingDiscard = false;
  game.playedCards.push(discardedCandidate);
  game.flowControl.state5.state = 1;
  put(game.currentPlayer.ownedSpheres[0], game, 1001);
  vm.runInContext(`
    fieldSelectedInState3 = 1001;
    fieldSelectedInState4 = 1003;
    checkoutTurn();
  `, context);

  assert.equal(
    emitted.some(entry => entry.event === 'end_turn_and_do_nothing'),
    false
  );
  assert.equal(
    emitted.some(entry => entry.event === 'move_sphere'),
    true
  );
});

test('a pending discard can be confirmed after a frontend reload', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'js', 'baseFunctions.js'),
    'utf8'
  );
  const emitted = [];
  const context = vm.createContext({
    document: {
      getElementById() {
        throw new Error('Discard confirmation must not depend on the rendered UI');
      },
      querySelectorAll: () => []
    },
    showAndAutoHide() {},
    socket: {
      emit(event, data) {
        emitted.push({ event, data });
      }
    }
  });
  vm.runInContext(source, context);

  const game = runningGame();
  game.flowControl.state5.state = 1;
  game.currentPlayer.pendingDiscard = true;
  game.currentPlayer.playedCard = null;
  game.playedCards = [];
  context.gameInFront = game;

  vm.runInContext('checkoutTurn()', context);

  assert.deepEqual(
    emitted.map(entry => entry.event),
    ['end_turn_and_do_nothing', 'check_round_end_and_execute']
  );
});

test('rejoining during a played move restores sphere selection', () => {
  const game = runningGame();
  const player = game.player1red;
  const played = player.deck.cards[0] || card('2', [2]);
  player.deck.cards = [played];
  player.playCard(played.id, 0, game.playedCards);
  game.flowControl.state1.state = 2;
  game.flowControl.state2.state = 2;
  game.flowControl.state3.state = 2;
  game.flowControl.state4.state = 2;
  game.flowControl.state5.state = 1;

  const handlers = {};
  const socket = {
    data: {},
    on(event, handler) {
      handlers[event] = handler;
    }
  };
  const messages = [];
  const io = {
    emit(event, data) {
      messages.push({ event, data });
    }
  };
  global.games = [game];
  game.gameId = 0;
  const registerLoginHandlers = require('../server/sockets/login');
  registerLoginHandlers(io, socket);

  let response;
  handlers.rejoin_player(
    { gameIndex: 0, name: player.name, color: player.color },
    result => {
      response = result;
    }
  );

  assert.equal(response.game, game);
  assert.deepEqual(
    game.flowControl.states.map(state => state.state),
    [2, 2, 1, 0, 0]
  );
  assert.equal(player.playedCard, played.id);
});

test('unfinished games are restored with live methods and private invite tokens', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kugelfuhr-store-'));
  const game = runningGame();
  game.gameId = 4;
  game.name = 'Gesicherter Tintenfisch';
  game.inviteToken = '123456';
  game.cheatEnabled = true;
  const finished = new Game('old-lifecycle');
  finished.gameId = 5;
  finished.gameStatus = 4;
  const store = new GameStore(dataDir);

  try {
    store.save([, , , , game, finished]);
    const restored = store.load('new-lifecycle');
    const restoredGame = restored[4];

    assert.equal(restored[5], undefined);
    assert.equal(restoredGame.lifecycleId, 'new-lifecycle');
    assert.equal(restoredGame.inviteToken, '123456');
    assert.equal(restoredGame.cheatEnabled, true);
    assert.equal(restoredGame.currentPlayer, restoredGame.player1red);
    assert.equal(restoredGame.startingPlayer, restoredGame.player1red);
    assert.equal(typeof restoredGame.completeTurn, 'function');
    assert.equal(typeof restoredGame.field.getPointById, 'function');
    assert.equal(typeof restoredGame.currentPlayer.drawCard, 'function');
    assert.equal(getNextGameId(restored), 5);
    assert.equal(JSON.stringify(restoredGame).includes('123456'), false);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('invite tokens are exactly six digits', () => {
  for (let index = 0; index < 20; index++) {
    assert.match(createInviteToken(), /^\d{6}$/);
  }
});

test('only configured admin credentials can delete a game', async () => {
  const previousUsername = process.env.ADMIN_USERNAME;
  const previousPassword = process.env.ADMIN_PASSWORD;
  process.env.ADMIN_USERNAME = 'admin';
  process.env.ADMIN_PASSWORD = 'secret';
  const previousGames = global.games;
  const previousSchedule = global.scheduleGameBackup;
  const game = runningGame();
  game.gameId = 0;
  global.games = [game];
  global.scheduleGameBackup = () => {};
  const broadcasts = [];
  const io = {
    emit(event, data) {
      broadcasts.push({ event, data });
    }
  };
  const app = express();
  app.use(express.json());
  app.use('/logonGame', require('../server/routes/login')(io));
  const server = app.listen(0);

  try {
    await new Promise(resolve => server.once('listening', resolve));
    const port = server.address().port;
    const request = credentials => fetch(
      `http://127.0.0.1:${port}/logonGame/games/0`,
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials)
      }
    );

    assert.equal((await request({ username: 'admin', password: 'wrong' })).status, 401);
    assert.equal(global.games[0], game);
    assert.equal((await request({ username: 'admin', password: 'secret' })).status, 204);
    assert.equal(global.games[0], undefined);
    assert.deepEqual(broadcasts, [{ event: 'game_deleted', data: { gameId: 0 } }]);
  } finally {
    await new Promise(resolve => server.close(resolve));
    global.games = previousGames;
    global.scheduleGameBackup = previousSchedule;
    if (previousUsername === undefined) delete process.env.ADMIN_USERNAME;
    else process.env.ADMIN_USERNAME = previousUsername;
    if (previousPassword === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = previousPassword;
  }
});

test('view calibration clamps and persists card and flow scales', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'js', 'viewCalibration.js'),
    'utf8'
  );
  const elements = {};
  const createElement = id => ({
    id,
    disabled: false,
    textContent: '',
    addEventListener() {},
    showModal() {},
    close() {}
  });
  [
    'viewCalibrationDialog',
    'viewScaleOutput',
    'viewSettingsButton',
    'closeViewCalibration',
    'decreaseViewScale',
    'increaseViewScale',
    'resetViewScale'
  ].forEach(id => {
    elements[id] = createElement(id);
  });
  const stored = new Map([['kugelfuhr-content-scale', '0.6']]);
  const context = vm.createContext({
    console,
    document: {
      documentElement: {
        style: {
          values: {},
          setProperty(name, value) {
            this.values[name] = value;
          }
        }
      },
      getElementById(id) {
        return elements[id];
      }
    },
    localStorage: {
      getItem(key) {
        return stored.get(key) || null;
      },
      setItem(key, value) {
        stored.set(key, value);
      }
    }
  });

  vm.runInContext(source, context);
  assert.equal(
    context.document.documentElement.style.values['--card-content-scale'],
    0.7
  );
  assert.equal(
    context.document.documentElement.style.values['--flow-content-scale'],
    0.7
  );
  assert.equal(elements.decreaseViewScale.disabled, true);
  assert.equal(elements.viewScaleOutput.textContent, '70%');

  vm.runInContext('setViewScale(5)', context);
  assert.equal(stored.get('kugelfuhr-content-scale'), '1.1');
  assert.equal(elements.increaseViewScale.disabled, true);
  assert.equal(elements.viewScaleOutput.textContent, '110%');
});

test('leaving a running game frees the color and pauses until it is replaced', () => {
  const game = runningGame();
  const player = game.player3yellow;
  player.name = 'Gelb';
  player.regeneratePlayerId();
  game.player1red.name = 'Rot';
  game.player2blue.name = 'Blau';
  game.player4green.name = 'Grün';
  game.checkStartable();
  const cardCount = player.deck.cards.length;
  const spherePositions = player.ownedSpheres.map(sphere => sphere.position);

  assert.equal(game.removePlayer(player), true);
  assert.equal(player.name, null);
  assert.equal(game.startableGame, false);
  assert.equal(game.gameStatus, 6);
  assert.equal(game.pausedFromStatus, 1);
  assert.deepEqual(game.flowControl.states.map(state => state.state), [0, 0, 0, 0, 0]);

  const replacement = game.addPlayer('Neu Gelb', 'yellow');
  assert.equal(replacement, player);
  assert.equal(game.startableGame, true);
  assert.equal(game.resumeAfterPlayerReturns(), true);
  assert.equal(game.gameStatus, 1);
  assert.equal(game.pausedFromStatus, null);
  assert.equal(player.deck.cards.length, cardCount);
  assert.deepEqual(
    player.ownedSpheres.map(sphere => sphere.position),
    spherePositions
  );
  assert.deepEqual(game.flowControl.states.map(state => state.state), [1, 0, 0, 0, 0]);
});

test('exchange panel is mounted above the discard pile and locks after exchange', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'js', 'exchangeGen.js'),
    'utf8'
  );
  const mount = {
    children: [],
    appendChild(child) {
      this.children.push(child);
    }
  };
  const elements = { exchangeBoxMount: mount };
  function createElement(tag) {
    return {
      tag,
      id: '',
      innerText: '',
      innerHTML: '',
      disabled: false,
      className: '',
      classList: {
        add() {},
        remove() {}
      },
      children: [],
      append(...children) {
        this.children.push(...children);
      },
      appendChild(child) {
        this.children.push(child);
      },
      remove() {}
    };
  }
  const context = vm.createContext({
    document: {
      createElement,
      getElementById(id) {
        return elements[id] || null;
      }
    },
    capitalizeFirst(value) {
      return value.charAt(0).toUpperCase() + value.slice(1);
    },
    confirmExchange() {},
    wantedColor: 'red'
  });
  vm.runInContext(source, context);
  const game = runningGame();
  game.gameStatus = 5;
  game.player1red.name = 'Rot';
  game.player1red.changingState = 2;
  game.player3yellow.name = 'Gelb';
  context.gameInFront = game;

  vm.runInContext('generateExchangeBox()', context);

  assert.equal(mount.children.length, 1);
  const panel = mount.children[0];
  const confirmButton = panel.children.find(child => child.id === 'changeCardConfirm');
  const successLabel = panel.children.find(child =>
    child.classList && child.innerText === 'Erfolgreich getauscht'
  );
  assert.equal(confirmButton, undefined);
  assert.ok(successLabel);
});

test('confirming an exchange clears its instruction text immediately', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'js', 'baseFunctions.js'),
    'utf8'
  );
  const infoText = { innerHTML: 'Wähle eine Karte aus.' };
  const confirmButton = {
    disabled: false,
    classList: { remove() {} }
  };
  const context = vm.createContext({
    document: {
      querySelector: selector => selector === '.exchangeInfo' ? infoText : null,
      getElementById: id => id === 'changeCardConfirm' ? confirmButton : null
    },
    showAndAutoHide() {},
    wantedColor: 'red',
    activeCardIndex: 0,
    activeCardId: 'card-id',
    socket: {
      emit() {}
    },
    getPlayerFromGameAndColor() {
      return { playerid: 'red-player' };
    }
  });
  vm.runInContext(source, context);
  context.gameInFront = {
    gameStatus: 5,
    gameId: 0,
    player1red: { playerid: 'red-player' }
  };

  vm.runInContext('confirmExchange()', context);

  assert.equal(infoText.innerHTML, '');
  assert.equal(confirmButton.disabled, true);
});

test('discard pile removes stale cards before rendering latest cards', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'js', 'cardGen.js'),
    'utf8'
  );
  const spaces = [1, 2, 3].map(() => ({
    innerHTML: 'old',
    hidden: false,
    classList: {
      add() { this.owner.hidden = true; },
      remove() { this.owner.hidden = false; }
    },
    style: {},
    appendChild() {}
  }));
  spaces.forEach(space => {
    space.classList.owner = space;
  });
  const context = vm.createContext({
    document: {
      getElementById(id) {
        const match = /^ablageCard([123])$/.exec(id);
        return match ? spaces[Number(match[1]) - 1] : null;
      }
    },
    genCard() {
      return {};
    }
  });
  vm.runInContext(source, context);

  vm.runInContext('renderAblage([])', context);

  assert.equal(spaces.every(space => space.hidden && space.innerHTML === ''), true);
});

test('message handlers ignore broadcasts before game initialization', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'js', 'messageHandler.js'),
    'utf8'
  );
  const handlers = {};
  const context = vm.createContext({
    io: () => ({
      on(event, handler) {
        handlers[event] = handler;
      }
    }),
    document: {
      getElementById() {
        throw new Error('UI should not be touched without a game');
      }
    },
    setTimeout() {},
    console,
    gameInFront: undefined
  });
  vm.runInContext(source, context);

  assert.doesNotThrow(() => handlers.backend_error({ gameIndex: 0 }));
  assert.doesNotThrow(() => handlers.backend_warning({ gameIndex: 0 }));
  assert.doesNotThrow(() => handlers.backend_info({ gameIndex: 0 }));
});

test('player indicator uses starting player during card exchange', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'js', 'infoGen.js'),
    'utf8'
  );
  const playerRows = ['red', 'blue', 'yellow', 'green'].map(color => ({
    dataset: { playerColor: color },
    active: false,
    classList: {
      toggle() {}
    }
  }));
  playerRows.forEach((row, index) => {
    const thisRow = row;
    row.classList.toggle = (name, enabled) => {
      if (name === 'playerNameActive') thisRow.active = enabled;
    };
  });
  const context = vm.createContext({
    document: {
      querySelectorAll() {
        return playerRows;
      }
    }
  });
  vm.runInContext(source, context);
  const game = runningGame();
  game.gameStatus = 5;
  game.currentPlayer = game.player4green;
  game.startingPlayer = game.player3yellow;
  context.game = game;

  vm.runInContext('updateActivePlayerIndicator(game)', context);

  assert.equal(playerRows.find(row => row.active).dataset.playerColor, 'yellow');
  game.gameStatus = 1;
  vm.runInContext('updateActivePlayerIndicator(game)', context);
  assert.equal(playerRows.find(row => row.active).dataset.playerColor, 'green');
});

test('cheat operations change only explicitly enabled games', () => {
  const game = runningGame();
  game.cheatEnabled = false;

  assert.throws(
    () => applyCheatOperation(game, { type: 'set-game-status', status: 5 }),
    error => error.status === 403
  );

  game.cheatEnabled = true;
  const cardCount = game.player2blue.deck.cards.length;
  applyCheatOperation(game, {
    type: 'give-card',
    color: 'blue',
    value: '7',
    suit: 'hearts'
  });
  applyCheatOperation(game, {
    type: 'move-sphere',
    color: 'green',
    sphereId: 3,
    pointId: 1076
  });
  applyCheatOperation(game, {
    type: 'set-current-player',
    color: 'yellow'
  });

  assert.equal(game.player2blue.deck.cards.length, cardCount + 1);
  assert.equal(game.player2blue.deck.cards.at(-1).value, '7');
  assert.equal(game.player2blue.deck.cards.at(-1).suit.name, 'hearts');
  assert.equal(game.player4green.ownedSpheres[2].position, 1076);
  assert.equal(game.currentPlayer, game.player3yellow);
  assert.equal(getCheatSnapshot(game).cheatEnabled, true);

  const played = card('2', [2]);
  game.player3yellow.deck.cards.push(played);
  game.player3yellow.playCard(
    played.id,
    game.player3yellow.deck.cards.indexOf(played),
    game.playedCards
  );
  applyCheatOperation(game, {
    type: 'clear-turn',
    color: 'yellow'
  });
  assert.equal(game.player3yellow.playedCard, null);
  assert.equal(game.playedCards.includes(played), false);
  assert.equal(game.player3yellow.deck.cards.includes(played), true);
});

test('cheat route requires admin credentials and preserves enabled-only access', async () => {
  const previousUsername = process.env.ADMIN_USERNAME;
  const previousPassword = process.env.ADMIN_PASSWORD;
  const previousGames = global.games;
  const previousSchedule = global.scheduleGameBackup;
  process.env.ADMIN_USERNAME = 'admin';
  process.env.ADMIN_PASSWORD = 'secret';
  const game = runningGame();
  game.gameId = 0;
  game.cheatEnabled = true;
  global.games = [game];
  global.scheduleGameBackup = () => {};
  const broadcasts = [];
  const io = {
    emit(event, data) {
      broadcasts.push({ event, data });
    }
  };
  const app = express();
  app.use(express.json());
  app.use('/logonGame', require('../server/routes/login')(io));
  const server = app.listen(0);

  try {
    await new Promise(resolve => server.once('listening', resolve));
    const url = `http://127.0.0.1:${server.address().port}/logonGame/games/0/cheat`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin',
        password: 'wrong',
        operation: { type: 'get-state' }
      })
    });
    assert.equal(response.status, 401);

    const accepted = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin',
        password: 'secret',
        operation: {
          type: 'set-current-player',
          color: 'blue'
        }
      })
    });
    assert.equal(accepted.status, 200);
    assert.equal(game.currentPlayer, game.player2blue);
    assert.equal(broadcasts.length, 1);
    assert.equal(broadcasts[0].event, 'new_game_state');

    game.cheatEnabled = false;
    const disabled = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin',
        password: 'secret',
        operation: { type: 'get-state' }
      })
    });
    assert.equal(disabled.status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
    global.games = previousGames;
    global.scheduleGameBackup = previousSchedule;
    if (previousUsername === undefined) delete process.env.ADMIN_USERNAME;
    else process.env.ADMIN_USERNAME = previousUsername;
    if (previousPassword === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = previousPassword;
  }
});

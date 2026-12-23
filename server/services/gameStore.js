const fs = require('node:fs');
const path = require('node:path');
const { Game } = require('../models/game');
const { Player } = require('../models/player');
const { Deck, Card } = require('../models/deck');
const { Field } = require('../models/field');
const { Point } = require('../models/point');
const { FlowControl, State } = require('../models/flow');
const { Sphere } = require('../models/sphere');

const DEFAULT_DATA_DIR = path.join(process.cwd(), 'data');
const STORE_FILE_NAME = 'games.json';

function setPrototype(value, prototype) {
  return value && Object.setPrototypeOf(value, prototype);
}

function hydrateCard(rawCard) {
  return setPrototype(rawCard, Card.prototype);
}

function hydrateDeck(rawDeck) {
  if (!rawDeck) return rawDeck;
  setPrototype(rawDeck, Deck.prototype);
  rawDeck.cards = (rawDeck.cards || []).map(hydrateCard);
  return rawDeck;
}

function hydrateSphere(rawSphere) {
  return setPrototype(rawSphere, Sphere.prototype);
}

function hydratePlayer(rawPlayer) {
  if (!rawPlayer) return rawPlayer;
  setPrototype(rawPlayer, Player.prototype);
  rawPlayer.deck = hydrateDeck(rawPlayer.deck);
  rawPlayer.changingCard = rawPlayer.changingCard
    ? hydrateCard(rawPlayer.changingCard)
    : null;
  rawPlayer.ownedSpheres = (rawPlayer.ownedSpheres || []).map(hydrateSphere);
  return rawPlayer;
}

function hydrateField(rawField) {
  if (!rawField) return rawField;
  setPrototype(rawField, Field.prototype);
  rawField.points = (rawField.points || []).map(point =>
    setPrototype(point, Point.prototype)
  );
  return rawField;
}

function hydrateFlowControl(rawFlowControl) {
  if (!rawFlowControl) return rawFlowControl;
  setPrototype(rawFlowControl, FlowControl.prototype);
  for (let index = 1; index <= 5; index++) {
    setPrototype(rawFlowControl[`state${index}`], State.prototype);
  }
  rawFlowControl.states = [1, 2, 3, 4, 5].map(
    index => rawFlowControl[`state${index}`]
  );
  return rawFlowControl;
}

function hydrateGame(rawGame, lifecycleId) {
  const game = setPrototype(rawGame, Game.prototype);
  const colors = ['red', 'blue', 'yellow', 'green'];
  const players = colors.map((color, index) => {
    const property = `player${index + 1}${color}`;
    return hydratePlayer(game[property]);
  });

  [game.player1red, game.player2blue, game.player3yellow, game.player4green] =
    players;
  game.players = players;
  game.deck = hydrateDeck(game.deck);
  game.playedCards = (game.playedCards || []).map(hydrateCard);
  game.field = hydrateField(game.field);
  game.flowControl = hydrateFlowControl(game.flowControl);
  Object.defineProperty(game, 'inviteToken', {
    value: game.inviteToken || null,
    writable: true,
    configurable: true,
    enumerable: false
  });
  game.lifecycleId = lifecycleId;
  game.currentPlayer = players.find(player =>
    player.color === (rawGame.currentPlayer && rawGame.currentPlayer.color)
  ) || null;
  game.startingPlayer = players.find(player =>
    player.color === (rawGame.startingPlayer && rawGame.startingPlayer.color)
  ) || null;
  game.givingPlayer = players.find(player =>
    player.color === (rawGame.givingPlayer && rawGame.givingPlayer.color)
  ) || null;
  game.syncBoard();
  return game;
}

class GameStore {
  constructor(dataDir = process.env.KUGELFUHR_DATA_DIR || DEFAULT_DATA_DIR) {
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, STORE_FILE_NAME);
  }

  load(lifecycleId) {
    if (!fs.existsSync(this.filePath)) return [];

    const payload = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
    if (!Array.isArray(payload.games)) {
      throw new Error(`Invalid game backup format in ${this.filePath}.`);
    }

    const games = [];
    for (const rawGame of payload.games) {
      if (rawGame.gameStatus === 4) continue;
      if (!Number.isInteger(rawGame.gameId) || rawGame.gameId < 0) {
        throw new Error(`Invalid game ID in ${this.filePath}.`);
      }
      games[rawGame.gameId] = hydrateGame(rawGame, lifecycleId);
    }
    return games;
  }

  save(games) {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const unfinishedGames = games
      .filter(Boolean)
      .filter(game => game.gameStatus !== 4)
      .map(game => ({
        ...game,
        lifecycleId: undefined,
        inviteToken: game.inviteToken
      }));
    const temporaryPath = `${this.filePath}.tmp`;
    fs.writeFileSync(
      temporaryPath,
      JSON.stringify({ version: 1, games: unfinishedGames })
    );
    fs.renameSync(temporaryPath, this.filePath);
  }
}

module.exports = {
  GameStore,
  STORE_FILE_NAME,
  hydrateGame
};

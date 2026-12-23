const { Deck } = require('./deck');
const { Sphere } = require('./sphere');
const {
  HOME_EXIT_BY_COLOR,
  getPlayableCards,
  isCardPlayable,
  validateSevenPlan
} = require('./rules');

class Player {
  constructor(name, color) {
    this.name = name;
    this.playedCard = null;
    this.pendingDiscard = false;
    this.color = color;
    this.deck = new Deck(true);
    this.changingState = -1;
    this.changingCard = null;
    this.homeExitFieldId = HOME_EXIT_BY_COLOR[color];
    this.ownedSpheres = [1, 2, 3, 4].map(id => new Sphere(color, id));
    this.partnerColor = {
      red: 'yellow',
      yellow: 'red',
      blue: 'green',
      green: 'blue'
    }[color];
    this.playerid = `${this.name}_${this.color}`;
  }

  getSpheresNotInHome() {
    return this.ownedSpheres.filter(sphere => !sphere.home);
  }

  getSpheresNotInFinish() {
    return this.ownedSpheres.filter(sphere => !sphere.finish);
  }

  getSpheresOnlyInField() {
    return this.ownedSpheres.filter(sphere => !sphere.home && !sphere.finish);
  }

  getSpheresGeneralMovable() {
    return this.ownedSpheres.filter(sphere => !sphere.finallyNotMovable);
  }

  drawCard(deck) {
    const card = deck.draw();
    if (!card) return null;
    this.deck.cards.push(card);
    return card;
  }

  getCard(cardId, cardIndex) {
    const index = Number(cardIndex);
    if (Number.isInteger(index) && index >= 0 && index < this.deck.cards.length) {
      const indexedCard = this.deck.cards[index];
      if (indexedCard && indexedCard.id === cardId) return indexedCard;
    }
    return this.deck.cards.find(card => card.id === cardId) || null;
  }

  playCard(cardId, cardIndex, destination) {
    const selected = this.getCard(cardId, cardIndex);
    if (this.playedCard !== null || !selected) return null;
    const [card] = this.deck.cards.splice(this.deck.cards.indexOf(selected), 1);
    this.playedCard = card.id;
    this.pendingDiscard = false;
    destination.push(card);
    return card;
  }

  throwCard(cardId, cardIndex, destination) {
    const selected = this.getCard(cardId, cardIndex);
    if (this.playedCard !== null || !selected) return null;
    const [card] = this.deck.cards.splice(this.deck.cards.indexOf(selected), 1);
    this.playedCard = card.id;
    this.pendingDiscard = true;
    destination.push(card);
    return card;
  }

  clearTurn() {
    this.playedCard = null;
    this.pendingDiscard = false;
  }

  cardForChange(cardId, cardIndex) {
    const selected = this.getCard(cardId, cardIndex);
    if (this.changingCard !== null || !selected) return false;
    [this.changingCard] = this.deck.cards.splice(this.deck.cards.indexOf(selected), 1);
    this.changingState = 2;
    return true;
  }

  checkCardThrowable(cardId, cardIndex, game) {
    return Boolean(
      game.currentPlayer === this &&
      this.playedCard === null &&
      game.gameStatus === 1 &&
      this.getCard(cardId, cardIndex) &&
      getPlayableCards(this, game).length === 0
    );
  }

  checkCardPlayable(cardId, cardIndex, game) {
    return this.getCardPlayability(cardId, cardIndex, game).playable;
  }

  getCardPlayability(cardId, cardIndex, game) {
    if (game.gameStatus !== 1) {
      return { playable: false, message: 'Das Spiel ist noch nicht in der Zugphase.' };
    }
    if (game.currentPlayer !== this) {
      return { playable: false, message: 'Du bist nicht am Zug.' };
    }
    if (this.playedCard !== null) {
      return { playable: false, message: 'Für diesen Zug wurde bereits eine Karte gespielt.' };
    }
    const card = this.getCard(cardId, cardIndex);
    if (!card) {
      return { playable: false, message: 'Die ausgewählte Karte stimmt nicht mit deiner Hand überein.' };
    }
    if (!isCardPlayable(this, game, card)) {
      return { playable: false, message: 'Mit dieser Karte ist aktuell kein gültiger Zug möglich.' };
    }
    return { playable: true, message: '', card };
  }

  checkMoveSpheresSeven(game, moveProfiles) {
    if (game.gameStatus !== 1) {
      return { test: false, message: 'Spiel ist nicht im Spielmodus.' };
    }
    if (game.currentPlayer !== this) {
      return { test: false, message: 'Du bist nicht am Zug.' };
    }
    const card = game.playedCards.find(candidate => candidate.id === this.playedCard);
    if (!card || !card.gameValue.includes(7)) {
      return { test: false, message: 'Die gespielte Karte ist keine 7.' };
    }
    const result = validateSevenPlan(this, game, moveProfiles);
    return result.valid
      ? { test: true, snapshot: result.snapshot }
      : { test: false, message: result.message };
  }

  regeneratePlayerId() {
    this.playerid = `${this.name}_${this.color}`;
  }

  allSpheresFinished() {
    return this.ownedSpheres.every(sphere => sphere.finish);
  }
}

module.exports = { Player };

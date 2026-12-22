const {
  FINISH_FIELDS_BY_COLOR,
  HOME_FIELDS_BY_COLOR,
  HOME_EXIT_BY_COLOR,
  getJackMoves,
  getNormalMoveDestinations,
  isProtectedStart,
  swapPairKey
} = require('./rules');

class Sphere {
  constructor(color, sphereId) {
    this.color = color;
    this.sphereId = sphereId;
    this.home = true;
    this.finish = false;
    this.position = HOME_FIELDS_BY_COLOR[color][sphereId - 1];
    this.finallyNotMovable = false;
  }

  getHomePosition() {
    return HOME_FIELDS_BY_COLOR[this.color][this.sphereId - 1];
  }

  isFinalyNotMovable(game) {
    if (!FINISH_FIELDS_BY_COLOR[this.color].includes(this.position)) return false;
    const ownSpheres = game.players
      .find(player => player.color === this.color)
      .ownedSpheres;
    const fieldsAfter = FINISH_FIELDS_BY_COLOR[this.color]
      .slice(FINISH_FIELDS_BY_COLOR[this.color].indexOf(this.position) + 1);
    return fieldsAfter.every(field =>
      ownSpheres.some(sphere => sphere.position === field)
    );
  }

  setPosition(game, pointId) {
    this.position = Number(pointId);
    this.home = HOME_FIELDS_BY_COLOR[this.color].includes(this.position);
    this.finish = FINISH_FIELDS_BY_COLOR[this.color].includes(this.position);
    this.finallyNotMovable = this.isFinalyNotMovable(game);
  }

  sendHome(game) {
    this.setPosition(game, this.getHomePosition());
  }

  checkMove(game, moveProfile, player) {
    if (game.gameStatus !== 1) {
      return { test: false, message: 'Spiel ist nicht im Spielmodus.' };
    }
    if (game.currentPlayer !== player) {
      return { test: false, message: 'Du bist nicht am Zug.' };
    }
    if (moveProfile.color.toLowerCase() !== this.color ||
        Number(moveProfile.sphereId) !== this.sphereId ||
        Number(moveProfile.pointId) !== this.position) {
      return { test: false, message: 'Kugel oder Position stimmen nicht überein.' };
    }
    if (player.playedCard !== moveProfile.cardId) {
      return { test: false, message: 'Diese Karte wurde gerade nicht gespielt.' };
    }

    const card = game.playedCards.find(candidate => candidate.id === moveProfile.cardId);
    if (!card || card.gameValue.includes(7) || card.gameValue.includes(100)) {
      return { test: false, message: 'Diese Karte erfordert einen anderen Zugtyp.' };
    }

    const destinationAllowed = card.gameValue.some(value =>
      getNormalMoveDestinations(game, this, value)
        .includes(Number(moveProfile.destinationId))
    );
    if (!destinationAllowed) {
      return { test: false, message: 'Ungültiger Zielpunkt für diese Karte.' };
    }
    return { test: true, sphere: this, move: { from: this.position, to: Number(moveProfile.destinationId) } };
  }

  moveSphere(game, destinationId) {
    const destination = Number(destinationId);
    const origin = this.position;
    if (origin === destination) return false;

    const destinationPoint = game.field.points.find(point => point.pointId === destination);
    if (!destinationPoint) return false;

    const occupant = game.players
      .flatMap(player => player.ownedSpheres)
      .find(sphere => sphere !== this && sphere.position === destination);
    if (occupant) {
      if (isProtectedStart(destination, occupant)) return false;
      occupant.sendHome(game);
    }

    this.setPosition(game, destination);
    game.syncBoard();
    return true;
  }

  checkSwap(moveProfile, ownPlayer, foreignPlayer, game) {
    if (game.gameStatus !== 1) {
      return { test: false, message: 'Spiel ist nicht im Spielmodus.' };
    }
    if (game.currentPlayer !== ownPlayer) {
      return { test: false, message: 'Du bist nicht am Zug.' };
    }
    if (ownPlayer.playedCard !== moveProfile.cardId) {
      return { test: false, message: 'Diese Karte wurde gerade nicht gespielt.' };
    }
    const card = game.playedCards.find(candidate => candidate.id === moveProfile.cardId);
    if (!card || !card.gameValue.includes(100)) {
      return { test: false, message: 'Die gespielte Karte ist kein Bube.' };
    }

    const foreignSphere = foreignPlayer.ownedSpheres.find(sphere =>
      sphere.sphereId === Number(moveProfile.foreignSphereId)
    );
    if (!foreignSphere) {
      return { test: false, message: 'Die zweite Kugel wurde nicht gefunden.' };
    }
    if (moveProfile.ownColor.toLowerCase() !== this.color ||
        Number(moveProfile.ownPointId) !== this.position ||
        Number(moveProfile.foreignPointId) !== foreignSphere.position ||
        Number(moveProfile.ownSphereId) !== this.sphereId) {
      return { test: false, message: 'Kugel oder Position stimmen nicht überein.' };
    }
    if (this.color === foreignSphere.color) {
      return { test: false, message: 'Ein Bube darf nicht zwei eigene Kugeln tauschen.' };
    }

    const allowed = getJackMoves(ownPlayer, game).some(move =>
      move.ownSphere === this && move.foreignSphere === foreignSphere
    );
    if (!allowed) {
      return {
        test: false,
        message: isProtectedStart(foreignSphere.position, foreignSphere)
          ? 'Eine Kugel auf ihrem eigenen Startfeld kann nicht getauscht werden.'
          : 'Dieses Kugelpaar wurde in dieser Runde bereits getauscht oder ist nicht tauschbar.'
      };
    }
    return { test: true, message: '', ownSphere: this, foreignSphere };
  }

  swapSphere(foreignSphere, game) {
    if (foreignSphere === this) return false;
    const ownPosition = this.position;
    this.setPosition(game, foreignSphere.position);
    foreignSphere.setPosition(game, ownPosition);
    game.roundSwapLog.push(swapPairKey(this, foreignSphere));
    game.syncBoard();
    return true;
  }

  isSwappable(extended, game, otherSphere) {
    const base = !this.home && !this.finish;
    if (!base || !game) return base;
    const pairAvailable = !otherSphere ||
      !game.roundSwapLog.includes(swapPairKey(this, otherSphere));
    return pairAvailable &&
      (!extended || !isProtectedStart(this.position, this));
  }
}

module.exports = { Sphere };

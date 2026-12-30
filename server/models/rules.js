const HOME_FIELDS_BY_COLOR = {
  red: [11, 12, 13, 14],
  blue: [21, 22, 23, 24],
  yellow: [31, 32, 33, 34],
  green: [41, 42, 43, 44]
};

const HOME_EXIT_BY_COLOR = {
  red: 1001,
  blue: 1026,
  yellow: 1051,
  green: 1076
};

const FINISH_ENTRY_BY_COLOR = {
  red: 1098,
  blue: 1023,
  yellow: 1048,
  green: 1073
};

const FINISH_START_BY_COLOR = {
  red: 15,
  blue: 25,
  yellow: 35,
  green: 45
};

const FINISH_FIELDS_BY_COLOR = Object.fromEntries(
  Object.entries(FINISH_START_BY_COLOR).map(([color, start]) => [
    color,
    [start, start + 1, start + 2, start + 3]
  ])
);

function getPoint(game, pointId) {
  return game.field.points.find(point => point.pointId === Number(pointId));
}

function getSphereOwner(game, sphere) {
  return game.players.find(player =>
    player.ownedSpheres.some(candidate => candidate === sphere)
  );
}

function getSphereAt(game, pointId) {
  for (const player of game.players) {
    const sphere = player.ownedSpheres.find(candidate => candidate.position === Number(pointId));
    if (sphere) return sphere;
  }
  return null;
}

function isFinishPoint(pointId) {
  return Object.values(FINISH_FIELDS_BY_COLOR).some(fields =>
    fields.includes(Number(pointId))
  );
}

function isOwnHomeExit(pointId, color) {
  return HOME_EXIT_BY_COLOR[color] === Number(pointId);
}

function isProtectedStart(pointId, occupant) {
  return occupant && isOwnHomeExit(pointId, occupant.color);
}

function getForwardPointIds(game, pointId, color) {
  const point = getPoint(game, pointId);
  if (!point || point.isHomeField) return [];

  const next = point.nextPointId === null ? [] : [point.nextPointId];
  if (FINISH_ENTRY_BY_COLOR[color] === Number(pointId)) {
    return [FINISH_START_BY_COLOR[color], ...next];
  }
  return next;
}

function getBackwardPointIds(game, pointId) {
  const point = getPoint(game, pointId);
  return point && point.prevPointId !== null ? [point.prevPointId] : [];
}

function canMovePast(game, pointId) {
  const point = getPoint(game, pointId);
  if (!point) return false;
  const occupant = getSphereAt(game, pointId);
  if (point.isFinishPoint) return !occupant;
  return !isProtectedStart(pointId, occupant);
}

function getNormalMoveDestinations(game, sphere, value) {
  if (value === 0) {
    const destinationId = HOME_EXIT_BY_COLOR[sphere.color];
    const occupant = getSphereAt(game, destinationId);
    if (sphere.home && (!occupant || occupant.color !== sphere.color) &&
        !isProtectedStart(destinationId, occupant)) {
      return [destinationId];
    }
    return [];
  }

  if (sphere.home) return [];
  const isBackward = value < 0;
  if (isBackward && sphere.finish) return [];

  const distance = Math.abs(value);
  let paths = [{ pointId: sphere.position, path: [] }];

  for (let step = 1; step <= distance; step++) {
    const nextPaths = [];
    for (const pathState of paths) {
      const nextPointIds = isBackward
        ? getBackwardPointIds(game, pathState.pointId)
        : getForwardPointIds(game, pathState.pointId, sphere.color);

      for (const nextPointId of nextPointIds) {
        if (step < distance && !canMovePast(game, nextPointId)) continue;
        nextPaths.push({
          pointId: nextPointId,
          path: [...pathState.path, nextPointId]
        });
      }
    }
    paths = nextPaths;
  }

  const destinations = paths
    .map(pathState => pathState.pointId)
    .filter(pointId => {
      const occupant = getSphereAt(game, pointId);
      if (occupant && (occupant.color === sphere.color || isProtectedStart(pointId, occupant))) {
        return false;
      }
      return true;
    });

  return [...new Set(destinations)];
}

function getPlayableCards(player, game) {
  return player.deck.cards.filter(card => isCardPlayable(player, game, card));
}

function getControlledSpheres(player, game) {
  if (!player.ownedSpheres.every(sphere => sphere.finish)) {
    return player.ownedSpheres;
  }
  const partner = game.players.find(candidate =>
    candidate.color === player.partnerColor
  );
  return partner ? partner.ownedSpheres : player.ownedSpheres;
}

function isCardPlayable(player, game, card) {
  if (!card) return false;
  const values = card.gameValue || [];
  if (values.includes(100)) return getJackMoves(player, game).length > 0;
  if (values.includes(7)) return getMaximumSevenSteps(player, game) > 0;

  return getControlledSpheres(player, game).some(sphere =>
    values.some(value => getNormalMoveDestinations(game, sphere, value).length > 0)
  );
}

function sphereKey(sphere) {
  return `${sphere.color}:${sphere.sphereId}`;
}

function swapPairKey(firstSphere, secondSphere) {
  return [sphereKey(firstSphere), sphereKey(secondSphere)].sort().join('|');
}

function getJackMoves(player, game) {
  const moves = [];
  const controlledSpheres = getControlledSpheres(player, game);
  for (const ownSphere of controlledSpheres) {
    if (!isJackEligible(ownSphere)) continue;
    for (const opponent of game.players) {
      for (const foreignSphere of opponent.ownedSpheres) {
        if (foreignSphere.color === ownSphere.color) continue;
        if (!isJackEligible(foreignSphere)) continue;
        if (isProtectedStart(foreignSphere.position, foreignSphere)) continue;
        if (game.roundSwapLog.includes(swapPairKey(ownSphere, foreignSphere))) continue;
        moves.push({ ownSphere, foreignSphere });
      }
    }
  }
  return moves;
}

function isJackEligible(sphere) {
  return !sphere.home &&
    !sphere.finish;
}

function createSnapshot(game) {
  return new Map(game.players.flatMap(player =>
    player.ownedSpheres.map(sphere => [
      sphereKey(sphere),
      {
        key: sphereKey(sphere),
        color: sphere.color,
        sphereId: sphere.sphereId,
        pointId: sphere.position
      }
    ])
  ));
}

function homePosition(color, sphereId) {
  return HOME_FIELDS_BY_COLOR[color][sphereId - 1];
}

function cloneSnapshot(snapshot) {
  return new Map([...snapshot].map(([key, value]) => [key, { ...value }]));
}

function stateSignature(snapshot) {
  return [...snapshot.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(value => `${value.key}@${value.pointId}`)
    .join('|');
}

function snapshotOccupant(snapshot, pointId) {
  return [...snapshot.values()].find(value => value.pointId === Number(pointId)) || null;
}

function playerSpheresFinishedInSnapshot(player, snapshot) {
  return player.ownedSpheres.every(sphere => {
    const state = snapshot.get(sphereKey(sphere));
    return state && FINISH_FIELDS_BY_COLOR[sphere.color].includes(state.pointId);
  });
}

function getSevenControlledSpheres(player, game, snapshot) {
  if (!playerSpheresFinishedInSnapshot(player, snapshot)) {
    return player.ownedSpheres;
  }
  const partner = game.players.find(candidate =>
    candidate.color === player.partnerColor
  );
  return partner ? partner.ownedSpheres : player.ownedSpheres;
}

function nextSevenStates(game, snapshot, movingKey) {
  const moving = snapshot.get(movingKey);
  const currentPoint = moving && getPoint(game, moving.pointId);
  if (!moving || !currentPoint || currentPoint.isHomeField) return [];

  const results = [];
  for (const nextPointId of getForwardPointIds(game, moving.pointId, moving.color)) {
    const point = getPoint(game, nextPointId);
    if (!point) continue;
    const occupant = snapshotOccupant(snapshot, nextPointId);
    if (occupant && (
      point.isFinishPoint ||
      isOwnHomeExit(nextPointId, occupant.color)
    )) {
      continue;
    }

    const next = cloneSnapshot(snapshot);
    if (occupant) {
      next.get(occupant.key).pointId = homePosition(occupant.color, occupant.sphereId);
    }
    next.get(movingKey).pointId = nextPointId;
    results.push(next);
  }
  return results;
}

function getMaximumSevenSteps(player, game) {
  let best = 0;
  const initial = createSnapshot(game);
  const memo = new Set();

  function visit(snapshot, steps) {
    if (steps > best) best = steps;
    if (best === 7 || steps === 7) return;

    const signature = `${steps}:${stateSignature(snapshot)}`;
    if (memo.has(signature)) return;
    memo.add(signature);

    for (const sphere of getSevenControlledSpheres(player, game, snapshot)) {
      const key = sphereKey(sphere);
      for (const next of nextSevenStates(game, snapshot, key)) {
        visit(next, steps + 1);
      }
    }
  }

  visit(initial, 0);
  return best;
}

function findSevenSegmentStates(game, snapshot, movingKey, destinationId, remaining) {
  const results = [];
  const queue = [{ snapshot, steps: 0, enteredFinish: false }];
  const seen = new Set();

  while (queue.length > 0) {
    const current = queue.shift();
    if (current.steps > 0 &&
        current.snapshot.get(movingKey).pointId === Number(destinationId)) {
      results.push(current);
    }
    if (current.steps >= remaining) continue;

    for (const next of nextSevenStates(game, current.snapshot, movingKey)) {
      const nextPointId = next.get(movingKey).pointId;
      const movingColor = next.get(movingKey).color;
      const enteredFinish = current.enteredFinish ||
        FINISH_FIELDS_BY_COLOR[movingColor].includes(nextPointId);
      const signature = stateSignature(next);
      if (seen.has(`${movingKey}:${current.steps + 1}:${enteredFinish}:${signature}`)) continue;
      seen.add(`${movingKey}:${current.steps + 1}:${enteredFinish}:${signature}`);
      queue.push({
        snapshot: next,
        steps: current.steps + 1,
        enteredFinish
      });
    }
  }
  return results;
}

function hasSevenContinuation(game, snapshot, controlledKeys) {
  return controlledKeys.some(key => nextSevenStates(game, snapshot, key).length > 0);
}

function validateSevenPlan(player, game, profiles) {
  if (!Array.isArray(profiles) || profiles.length === 0 || profiles.length > 7) {
    return { valid: false, message: 'Keine gültigen 7er-Bewegungen angegeben.' };
  }

  const requiredSteps = getMaximumSevenSteps(player, game);
  if (requiredSteps === 0) {
    return { valid: false, message: 'Keine Kugel kann mit der 7 bewegt werden.' };
  }

  const partner = game.players.find(candidate =>
    candidate.color === player.partnerColor
  );
  const selectableSpheres = [
    ...player.ownedSpheres,
    ...(partner ? partner.ownedSpheres : [])
  ];

  function applyProfiles(snapshot, index, usedSteps, enteredFinish) {
    if (index === profiles.length) {
      const finishedWithBlockedFinishLane = enteredFinish &&
        !hasSevenContinuation(
          game,
          snapshot,
          getSevenControlledSpheres(player, game, snapshot).map(sphereKey)
        );
      return usedSteps === requiredSteps || finishedWithBlockedFinishLane
        ? { snapshot, usedSteps }
        : null;
    }

    const profile = profiles[index];
    const controlledKeys = new Set(
      getSevenControlledSpheres(player, game, snapshot).map(sphereKey)
    );
    const sphere = selectableSpheres.find(candidate =>
      candidate.sphereId === Number(profile.sphereId) &&
      (!profile.color || candidate.color === String(profile.color).toLowerCase())
    );
    if (!sphere) return null;
    const key = sphereKey(sphere);
    if (!controlledKeys.has(key)) return null;

    const current = snapshot.get(key);
    if (!current || current.pointId !== Number(profile.pointId)) return null;

    const candidates = findSevenSegmentStates(
      game,
      snapshot,
      key,
      profile.destinationId,
      requiredSteps - usedSteps
    );
    for (const candidate of candidates) {
      const result = applyProfiles(
        candidate.snapshot,
        index + 1,
        usedSteps + candidate.steps,
        enteredFinish || candidate.enteredFinish
      );
      if (result) return result;
    }
    return null;
  }

  const result = applyProfiles(createSnapshot(game), 0, 0, false);
  if (!result) {
    return {
      valid: false,
      message: `Die 7 muss so weit wie möglich gezogen werden; hier sind ${requiredSteps} Schritt(e) möglich.`
    };
  }
  return {
    valid: true,
    snapshot: result.snapshot,
    requiredSteps,
    usedSteps: result.usedSteps
  };
}

function applySnapshot(game, snapshot) {
  for (const player of game.players) {
    for (const sphere of player.ownedSpheres) {
      const value = snapshot.get(sphereKey(sphere));
      sphere.position = value.pointId;
      sphere.home = HOME_FIELDS_BY_COLOR[sphere.color].includes(value.pointId);
      sphere.finish = isFinishPoint(value.pointId);
      sphere.finallyNotMovable = sphere.finish && !getForwardPointIds(
        game,
        sphere.position,
        sphere.color
      ).length;
    }
  }
  game.syncBoard();
}

module.exports = {
  FINISH_ENTRY_BY_COLOR,
  FINISH_FIELDS_BY_COLOR,
  HOME_EXIT_BY_COLOR,
  HOME_FIELDS_BY_COLOR,
  applySnapshot,
  getJackMoves,
  getControlledSpheres,
  getMaximumSevenSteps,
  getNormalMoveDestinations,
  getPlayableCards,
  isCardPlayable,
  isProtectedStart,
  sphereKey,
  swapPairKey,
  validateSevenPlan
};

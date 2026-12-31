let cheatState = null;
let cheatCredentials = null;

function setOptions(element, values, selected) {
  element.innerHTML = '';
  values.forEach(value => {
    const option = document.createElement('option');
    option.value = value.value;
    option.textContent = value.label;
    element.appendChild(option);
  });
  if (selected !== undefined) element.value = String(selected);
}

function renderCheatState(state) {
  cheatState = state;
  document.getElementById('cheatControls').classList.remove('hidden');
  document.getElementById('cheatGameName').textContent = state.name;
  document.getElementById('cheatGameStatus').textContent = state.gameStatus;
  document.getElementById('cheatCurrentPlayer').textContent = state.currentPlayer || 'Keiner';
  document.getElementById('cheatStartingPlayer').textContent = state.startingPlayer || 'Keiner';
  document.getElementById('cheatStatusSelect').value = String(state.gameStatus);

  const players = state.players.map(player => ({
    value: player.color,
    label: `${player.color}${player.name ? ` (${player.name})` : ''}`
  }));
  document.querySelectorAll('.cheatPlayerInput, #cheatPlayerSelect').forEach(select => {
    const current = select.value || state.currentPlayer;
    setOptions(select, players, current);
  });
  setOptions(
    document.getElementById('cheatCardValue'),
    state.cardValues.map(value => ({ value, label: value })),
    'A'
  );
  setOptions(
    document.getElementById('cheatCardSuit'),
    state.suits.map(suit => ({
      value: suit.name,
      label: `${suit.symbol} ${suit.name}`
    })),
    'spades'
  );
  setOptions(
    document.getElementById('cheatPointId'),
    state.points.map(pointId => ({ value: pointId, label: String(pointId) })),
    state.points[0]
  );

  const playerContainer = document.getElementById('cheatPlayers');
  playerContainer.innerHTML = '';
  state.players.forEach(player => {
    const section = document.createElement('section');
    section.className = 'cheatPlayerState';
    const cards = player.cards.map(card => `${card.value}${card.symbol}`).join(', ') || 'keine';
    const spheres = player.spheres
      .map(sphere => `${sphere.sphereId}: ${sphere.pointId}`)
      .join(', ');
    section.innerHTML = `
      <strong>${player.color}${player.name ? ` (${player.name})` : ''}</strong>
      <span>Karten: ${cards}</span>
      <span>Kugeln: ${spheres}</span>
    `;
    playerContainer.appendChild(section);
  });
}

async function runCheatOperation(type) {
  const operation = { type };
  if (type === 'get-state') {
    // Reading state only.
  } else if (type === 'set-current-player') {
    operation.color = document.getElementById('cheatPlayerSelect').value;
  } else if (type === 'set-game-status') {
    operation.status = Number(document.getElementById('cheatStatusSelect').value);
  } else if (type === 'give-card') {
    operation.color = document.getElementById('cheatCardPlayer').value;
    operation.value = document.getElementById('cheatCardValue').value;
    operation.suit = document.getElementById('cheatCardSuit').value;
  } else if (type === 'move-sphere') {
    operation.color = document.getElementById('cheatSpherePlayer').value;
    operation.sphereId = Number(document.getElementById('cheatSphereId').value);
    operation.pointId = Number(document.getElementById('cheatPointId').value);
  } else {
    operation.color = document.getElementById('cheatResetPlayer').value;
  }

  const response = await fetch(`/logonGame/games/${window.cheatGameId}/cheat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...cheatCredentials, operation })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'Cheat-Aktion fehlgeschlagen.');
  renderCheatState(result);
}

document.getElementById('cheatLoginButton').addEventListener('click', async () => {
  const error = document.getElementById('cheatError');
  cheatCredentials = {
    username: document.getElementById('cheatAdminUsername').value,
    password: document.getElementById('cheatAdminPassword').value
  };
  try {
    await runCheatOperation('get-state');
    error.textContent = '';
  } catch (requestError) {
    cheatCredentials = null;
    error.textContent = requestError.message;
  }
});

document.querySelectorAll('[data-cheat-action]').forEach(button => {
  button.addEventListener('click', async () => {
    try {
      await runCheatOperation(button.dataset.cheatAction);
      document.getElementById('cheatError').textContent = '';
    } catch (requestError) {
      document.getElementById('cheatError').textContent = requestError.message;
    }
  });
});

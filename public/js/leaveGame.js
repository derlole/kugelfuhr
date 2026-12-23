function openLeaveGameDialog() {
    document.getElementById('leaveGameDialog').showModal();
}

function initializeLeaveGame() {
    const dialog = document.getElementById('leaveGameDialog');
    const confirmButton = document.getElementById('confirmLeaveGame');

    document.getElementById('cancelLeaveGame').addEventListener('click', () => {
        dialog.close();
    });

    confirmButton.addEventListener('click', () => {
        confirmButton.disabled = true;
        socket.timeout(5000).emit(
            'leave_game',
            {
                gameId: gameInFront.gameId,
                playerId: getPlayerFromGameAndColor(gameInFront, wantedColor).playerid
            },
            (timeoutError, response) => {
                if (timeoutError || !response || response.error) {
                    confirmButton.disabled = false;
                    showAndAutoHide(
                        'error-div',
                        response?.error || 'Verlassen des Spiels ist fehlgeschlagen.',
                        7000
                    );
                    return;
                }
                window.location.href = '/index';
            }
        );
    });

    dialog.addEventListener('click', event => {
        if (event.target === dialog) dialog.close();
    });
}

initializeLeaveGame();

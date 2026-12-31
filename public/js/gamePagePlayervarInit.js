let wantedColor = null // Red, Blue, Yellow, Green
let wantedName = null
let joinMethod = null // admin for no checks, rejoin, join
let joinedGame = null
let inviteToken = null

const data = JSON.parse(document.getElementById('playerVars').textContent)

wantedColor = data.color
joinedGame = data.gameIndex
wantedName = data.name
joinMethod = data.method || data.mehtod
inviteToken = data.token || null
async function getGame(){
    try {
        const response = await fetch(`/requestData/game?gameIndex=${encodeURIComponent(joinedGame)}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json'
            }
        });
        const gameData = await response.json();
        return gameData;
    } catch (error) {
        console.error('Error fetching game data:', error);
        return null;
    }
}
function finalRegistry(){
    console.log('[JOINMETH] ' + joinMethod)
    if((!wantedColor)||(!joinedGame)||(!wantedName)){
        showAndAutoHide('error-div', `Error-Message: Ein unbehandelter Frontend error wurde erkannt, Error-code: 4444`, 7000);
        return
    }
    if (joinMethod == 'admin'){
        socket.emit('admin_join', {name: wantedName, color: wantedColor, gameIndex: joinedGame})
    }else if (joinMethod == 'rejoin'){
        socket.timeout(5000).emit(
            'rejoin_player',
            {name: wantedName, color: wantedColor, gameIndex: joinedGame},
            (timeoutError, response) => {
                if(timeoutError || !response || response.error || !response.game){
                    showAndAutoHide('error-div', 'Spiel konnte nicht wiederhergestellt werden.', 7000);
                    return;
                }
                gameInFront = response.game;
                reInit('all', gameInFront);
            }
        )
    }else if(joinMethod == 'join'){
        socket.timeout(5000).emit(
            'join_game',
            {name: wantedName, color: wantedColor, gameIndex: joinedGame, token: inviteToken},
            (timeoutError, response) => {
                if(timeoutError || !response || response.error){
                    showAndAutoHide(
                        'error-div',
                        response?.error || 'Dem Spiel konnte nicht beigetreten werden.',
                        7000
                    )
                    setTimeout(() => {
                        window.location.href = `/index?gameIndex=${encodeURIComponent(joinedGame)}`
                    }, 1000)
                }
            }
        )
    }else{
        showAndAutoHide('error-div', `Error-Message: Ein unbehandelter Frontend error wurde erkannt (Auth), Error-code: 4444`, 7000);
    }
}
finalRegistry()
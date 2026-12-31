

let wantCol = null
let wantGameNr = null
let wantedName
let gameIdToDelete = null
function updateInviteToken(){
    document.getElementById('inviteTokenInput').value = [...document.querySelectorAll('.inviteTokenDigit')]
        .map(input => input.value)
        .join('')
}
function setInviteToken(token){
    const digits = String(token || '').replace(/\D/g, '').slice(0, 6)
    document.querySelectorAll('.inviteTokenDigit').forEach((input, index) => {
        input.value = digits[index] || ''
    })
    updateInviteToken()
}
function initializeInviteTokenInputs(){
    const inputs = [...document.querySelectorAll('.inviteTokenDigit')]
    inputs.forEach((input, index) => {
        input.addEventListener('input', event => {
            input.value = event.target.value.replace(/\D/g, '').slice(-1)
            updateInviteToken()
            if(input.value && inputs[index + 1]) inputs[index + 1].focus()
        })
        input.addEventListener('keydown', event => {
            if(event.key === 'Backspace' && !input.value && inputs[index - 1]) {
                inputs[index - 1].focus()
            }
        })
        input.addEventListener('paste', event => {
            const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
            if(!pasted) return
            event.preventDefault()
            setInviteToken(pasted)
            inputs[Math.min(pasted.length, 6) - 1].focus()
        })
    })
}
function setWantColor(col, element){
    wantCol = col
    const options = element.parentElement.querySelectorAll('div')
    options.forEach(div => {
        div.classList.remove('colorChoosen');
    });
    element.classList.add("colorChoosen")
}
function setWantGame(gameNr, element){
    wantGameNr = gameNr 

    const options = document.querySelectorAll('.gameOption')
    options.forEach(div => {
        div.classList.remove('chosenGame');
    });
    element.classList.add("chosenGame")
}
function devLogon(){
    wantCol = 'Red'
    wantGameNr = 0
    wantedName = 'MyName'
}
function openCreateGameDialog(){
    const dialog = document.getElementById('createGameDialog')
    document.getElementById('createGameForm').classList.remove('hidden')
    document.getElementById('inviteInfo').classList.add('hidden')
    document.getElementById('protectGame').checked = false
    document.getElementById('enableCheatMode').checked = false
    dialog.showModal()
}
function closeCreateGameDialog(){
    document.getElementById('createGameDialog').close()
}
function openDeleteGameDialog(event, game){
    event.stopPropagation()
    gameIdToDelete = game.gameId
    document.getElementById('deleteGameName').textContent = `„${game.name}“ wirklich löschen?`
    document.getElementById('adminUsername').value = ''
    document.getElementById('adminPassword').value = ''
    document.getElementById('deleteGameError').textContent = ''
    document.getElementById('deleteGameDialog').showModal()
}
function closeDeleteGameDialog(){
    document.getElementById('deleteGameDialog').close()
    gameIdToDelete = null
}
async function requestGameDeletion(){
    if(gameIdToDelete === null) return
    const response = await fetch(`/logonGame/games/${gameIdToDelete}`, {
        method: 'DELETE',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            username: document.getElementById('adminUsername').value,
            password: document.getElementById('adminPassword').value
        })
    })
    if(!response.ok){
        const result = await response.json()
        document.getElementById('deleteGameError').textContent =
            result.message || 'Spiel konnte nicht gelöscht werden.'
        return
    }

    globalGames = globalGames.filter(game => game.gameId !== gameIdToDelete)
    if(wantGameNr === gameIdToDelete) wantGameNr = null
    closeDeleteGameDialog()
    genGames(globalGames)
    showAndAutoHide('message-div', 'Spiel wurde gelöscht.', 5000)
}
socket.on('game_deleted', data => {
    globalGames = globalGames.filter(game => game.gameId !== Number(data.gameId))
    if(wantGameNr === Number(data.gameId)) wantGameNr = null
    genGames(globalGames)
})
async function requestGameCreation(){
    const protectedGame = document.getElementById('protectGame').checked
    const cheatEnabled = document.getElementById('enableCheatMode').checked
    const response = await fetch('/logonGame/create', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ protected: protectedGame, cheatEnabled })
    })
    if(!response.ok){
        showAndAutoHide('error-div', 'Das Spiel konnte nicht erstellt werden.', 7000)
        return
    }

    const result = await response.json()
    globalGames.push(result.game)
    genGames(globalGames)
    const option = document.querySelector(`[data-game-id="${result.game.gameId}"]`)
    if(option) setWantGame(result.game.gameId, option)

    const inviteInfo = document.getElementById('inviteInfo')
    const inviteToken = document.getElementById('inviteToken')
    const inviteTokenInput = document.getElementById('inviteTokenInput')
    const inviteLink = document.getElementById('inviteLink')
    inviteInfo.classList.remove('hidden')
    document.getElementById('createGameForm').classList.add('hidden')
    inviteToken.textContent = result.inviteToken || 'Keiner'
    setInviteToken(result.inviteToken || '')
    inviteLink.value = result.inviteUrl
}
async function copyInviteLink(){
    const inviteLink = document.getElementById('inviteLink').value
    try {
        await navigator.clipboard.writeText(inviteLink)
        showAndAutoHide('message-div', 'Einladungslink kopiert.', 3000)
    } catch (error) {
        document.getElementById('inviteLink').select()
        showAndAutoHide('warning-div', 'Link konnte nicht automatisch kopiert werden.', 5000)
    }
}
function requestGameJoin(){
    //uncomment in real application
    //devLogon()
    if(!(wantCol) || wantGameNr == null){
        showAndAutoHide('warning-div', `Wähle ein Spiel und die Farbe an, die du spielen willst`, 7000);
        return
    }
    if(!wantedName){
        wantedName = document.getElementById('playerName').value
    }
    if(!wantedName){
        showAndAutoHide('warning-div', `Du benötigst einen Namen, um dem Spiel beizutreten`, 7000);
        return
    }
    const inviteToken = document.getElementById('inviteTokenInput').value.trim()
    const data = {name: wantedName, color: wantCol, gameIndex: wantGameNr, token: inviteToken}
    fetch('/logonGame/join', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
    })
    .then(async response => {
        let json;
        try {
            json = await response.json();
        } catch (e) {
            json = null; // falls gar kein Body kommt
        }
        if (response.ok) {
            const params = new URLSearchParams({
            color: wantCol,
            gameIndex: wantGameNr,
            name: wantedName,
            token: inviteToken
            });
            window.location.href = `/dashboard?${params.toString()}`;
            return; 
        } else {
            return json
        }
    })
    .then(result => {
        if(!result) return
        if([1500, 1502, 1503, 1504].includes(result.code)){
            showAndAutoHide('error-div', `Error-Message: ${result.message}, Error-code: ${result.code}, Thrown by backend`, 7000);
            return
        }else{
            return window.location.href = '/index'
        }
    })
    .catch(error => {
        console.error('Error:', error);
    });
}
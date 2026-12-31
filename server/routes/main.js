const { stringify } = require("flatted");

module.exports = (io) => {
  const express = require('express');
  const router = express.Router();
  function getPlayerFromColor(color, gameIndex){
    var game = global.games[gameIndex]
    if(!game) return null
    switch (color.toLowerCase()) {
      case 'red':
        return game.player1red
      case 'blue':
        return game.player2blue;
      case 'yellow':
        return game.player3yellow;
      case 'green':
        return game.player4green;
      default:
        return null;
    }
  }
  function getPublicGames() {
    return global.games.filter(Boolean).map(game => ({
      gameId: game.gameId,
      name: game.name,
      protected: Boolean(game.inviteToken),
      cheatEnabled: Boolean(game.cheatEnabled),
      gameStatus: game.gameStatus,
      occupiedColors: game.players
        .filter(player => player.name !== null)
        .map(player => player.color)
    }));
  }
  function canJoinProtectedGame(game, name, color, token) {
    if (!game.inviteToken) return true;
    const player = getPlayerFromColor(color, game.gameId);
    if (player && player.name === name) return true;
    return String(token || '') === game.inviteToken;
  }
  router.get('/', (req, res) => {
    res.redirect('/dashboard');
  });

  router.get('/dashboard', (req, res) => {
    // Uncomment to require login:
    // if (!req.session.userId) {
    //   return res.redirect('/login');
    // }

    // Extract query parameters
    const { color, gameIndex, name, token } = req.query;
    var joinMethod
    if((!color)||(!gameIndex)||(!name)){
      return res.redirect('/index')
    }
    const game = global.games[gameIndex];
    if (!game || !canJoinProtectedGame(game, name, color, token)) {
      return res.redirect(`/index?gameIndex=${encodeURIComponent(gameIndex)}`)
    }
    var rejoinablePlayer = getPlayerFromColor(color, gameIndex)
    if(!rejoinablePlayer){
      return res.redirect('/index')
    }
    var rejoinablePlayerName = rejoinablePlayer.name
    if(rejoinablePlayerName){
      if(rejoinablePlayerName !== name){
        return res.redirect('/index')
      }
      joinMethod = 'rejoin'
    }else{
      joinMethod = 'join'
    }

    res.render('index', {
      title: 'Kugelfuhr',
      global: JSON.stringify(global.suits),
      data: JSON.stringify({
        color,
        gameIndex,
        name,
        method: joinMethod,
        token: token || null
      }),
      gameName: global.games[gameIndex].name
    }); 
  });
   router.get('/index', (req, res) => {
     res.render('logonGame', {
       title: 'Kugelfuhr',
       globalGames: JSON.stringify(getPublicGames()),
       selectedGame: req.query.gameIndex || '',
       inviteToken: req.query.token || ''
     }); // index.ejs im views-Ordner
  });
  router.get('/cheat', (req, res) => {
    const game = global.games[Number(req.query.gameIndex)];
    if (!game || !game.cheatEnabled) {
      return res.status(404).render('restartError', {
        title: 'Cheat-Modus nicht verfügbar'
      });
    }
    return res.render('cheat', {
      title: `Cheat - ${game.name}`,
      gameId: game.gameId,
      gameName: game.name
    });
  });
  router.get('/login', (req, res) => {
    res.redirect('/dashboard');
    //res.render('login', { title: "Login"}); // login.ejs im views-Ordner

  });
  const users = [
    { id: 1, username: 'admin', password: '1' }
  ]; 
  router.post('/login', (req, res) => {
    const { username, password } = req.body;
    const user = users.find(u => u.username === username && u.password === password);

    if (user) {
      // Session speichern
      req.session.userId = user.id;
      req.session.username = user.username;
      res.redirect('/dashboard');
    } else {
      res.render('login', { title: "login", error: 'Falscher Benutzername oder Passwort' });
    }
  });
  router.post('/logout', (req, res) => {
    req.session.destroy(err => {
      if (err) return res.status(500).send('Fehler beim Logout');
      res.redirect('/login');
    });
  });
  router.get('/win', (req, res) => {
    const game = global.games[req.query.gameIndex];
    if (!game || game.gameStatus !== 4) {
      return res.redirect('/index');
    }
    const winnerNames = game.winningTeam
      .map(color => game.players.find(player => player.color === color)?.name)
      .filter(Boolean);
    return res.render('win', {
      title: 'Kugelfuhr - Gewonnen',
      gameName: game.name,
      winnerNames
    });
  })
  router.get('/win-preview', (req, res) => {
    const winners = req.query.winners;
    const winnerNames = Array.isArray(winners)
      ? winners
      : String(winners || 'Rot, Gelb')
          .split(',')
          .map(name => name.trim())
          .filter(Boolean);

    return res.render('win', {
      title: 'Kugelfuhr - Gewinnvorschau',
      gameName: req.query.gameName || 'Kugelfuhr Vorschau',
      winnerNames
    });
  })
  router.get('/serverRestartError', (req, res) => {
    return res.render('restartError', {title: "sorry about that"})
  })

  return router;
}
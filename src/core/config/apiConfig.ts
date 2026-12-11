export const API_CONFIG = {
  goChampsBaseUrl: 'https://api.go-champs.com/v1',
  stagingBaseUrl: 'https://go-champs-api-staging.herokuapp.com',
  // The running score of a live game, the same service the public site polls.
  scoreboardBaseUrl: 'https://scoreboard.go-champs.com/v1',
  // A game the Play client records is read from the Read Plane instead, one
  // deployment per API environment (play-operations-ts-apps apps/read-plane).
  readPlaneBaseUrl: 'https://play-read.go-champs.com',
  stagingReadPlaneBaseUrl: 'https://play-read-staging.go-champs.com',
};

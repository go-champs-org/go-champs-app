export const API_CONFIG = {
  goChampsBaseUrl: 'https://api.go-champs.com/v1',
  stagingBaseUrl: 'https://go-champs-api-staging.herokuapp.com',
  // The running score of a live game, the same service the public site polls.
  scoreboardBaseUrl: 'https://scoreboard.go-champs.com/v1',
  // A game the Play client records is read from the Read Plane instead, one
  // deployment per API environment (play-operations-ts-apps apps/read-plane).
  readPlaneBaseUrl: 'https://play-read.go-champs.com',
  stagingReadPlaneBaseUrl: 'https://play-read-staging.go-champs.com',
  // The app's client key for each Read Plane (Read contract, Client keys;
  // GC-486), from the build's Expo config. Bound to no origin: a native app
  // sends none. Both ship in every build, because the deployment is picked per
  // tournament at run time. Empty where none is set, as in development, which
  // a Read Plane in `log` mode still answers.
  readPlaneKey: process.env.EXPO_PUBLIC_READ_PLANE_KEY ?? '',
  stagingReadPlaneKey: process.env.EXPO_PUBLIC_STAGING_READ_PLANE_KEY ?? '',
};

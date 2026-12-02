import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

function moduleConfig(packageName: string) {
  const packageDirectory = dirname(require.resolve(`${packageName}/package.json`));
  return JSON.parse(readFileSync(join(packageDirectory, 'expo-module.config.json'), 'utf8'));
}

it('registers ExpoApplication with the current iOS autolinker', () => {
  // SDK 58's current provider generator requires this explicit registration.
  expect(moduleConfig('expo-application').apple.modules).toContain('ApplicationModule');
});

// SDK 58 ships these Android configs without the modules analytics loads, so autolinking
// leaves them out and the release app crashes at launch. patches/ adds them back.
it.each([
  ['expo-application', 'expo.modules.application.ApplicationModule'],
  ['expo-crypto', 'expo.modules.crypto.CryptoModule'],
])('registers %s for the Android autolinker', (packageName, moduleClass) => {
  expect(moduleConfig(packageName).android.modules).toContain(moduleClass);
});

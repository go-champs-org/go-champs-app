import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import appConfig from '../../../../app.json';

// Release builds run R8. ExpoModulesV2Host loads the generated module list with Class.forName
// and calls its no-arg constructor through reflection. expo-modules-core 58.0.13 ships no keep
// rule for it, so R8 stripped the constructor, no v2 module (ExpoApplication, ExpoCrypto)
// loaded, and the Android app crashed at launch.
it('keeps the Expo Modules v2 classes that are loaded through reflection', () => {
  const plugin = appConfig.expo.plugins.find(
    (entry): entry is [string, { android: { extraProguardRules: string } }] =>
      Array.isArray(entry) && entry[0] === 'expo-build-properties',
  );

  const rules = plugin?.[1].android.extraProguardRules ?? '';
  expect(rules).toContain('-keep class expo.modules.ExpoModulesV2ModuleList { public <init>(); }');
  expect(rules).toContain('-keep class * extends io.github.expo.modules.v2.Module {');
  expect(rules).toContain('-keep class io.github.expo.kolibri.** { *; }');
});

// The prebuilt Android libraries of these v2 modules are compiled against a newer v2 runtime
// (io.github.expo.modules.v2.Enumerable, async.PromiseHandle) than expo-modules-core 58.0.13
// bundles, which fails R8 once the modules are kept. Building them from source compiles them
// against the bundled runtime. expo-crypto 58.0.8 sources use Enumerable, so it stays on 58.0.7.
// The real fix is expo 58.0.6+, which needs react-native 0.88.1.
it('builds the Expo Modules v2 packages from source on Android', () => {
  const packageJson = JSON.parse(readFileSync(join(__dirname, '../../../../package.json'), 'utf8'));
  expect(packageJson.expo.autolinking.android.buildFromSource).toEqual(
    expect.arrayContaining(['expo-application', 'expo-crypto', 'expo-haptics']),
  );
});

it('pins expo-crypto to a version whose sources fit the bundled v2 runtime', () => {
  const packageDirectory = dirname(require.resolve('expo-crypto/package.json'));
  const { version } = JSON.parse(readFileSync(join(packageDirectory, 'package.json'), 'utf8'));
  expect(version).toBe('58.0.7');
});

# Publicacao iOS

## Release de 2026-11-11

- PR #21 mergeado em `b899e7e`, com correcao do crash de inicializacao, nome Go Champs, splash oficial e botao voltar apenas com seta.
- CI main 43100892545 aprovado. Workflow iOS 43102031069 disparado automaticamente.
- Build 1.0.0 (16) `14ff35da-4046-4c64-8094-d83ef7a4e359` concluida: https://expo.dev/accounts/wagnerassis/projects/go-champs-app/builds/14ff35da-4046-4c64-8094-d83ef7a4e359.
- Submission `986f1c22-a981-4254-be0b-a6d6e09ebc72` FINISHED no EAS: envio ao App Store Connect confirmado. Processamento Apple e disponibilidade no TestFlight sao posteriores.
- Atualizacoes de status mantidas locais, sem push documental na main para nao disparar builds extras.

## Estado em 2026-10-29

- Projeto EAS: `wagnerassis/go-champs-app`, ID `07a87e62-c99e-4ceb-b2c4-0ff27a5544d5`.
- Bundle ID: `com.gochamps.app`; equipe Apple: `H859MRQ6UP`; App Store Connect: `6822873868`.
- Sessao local Expo e secret GitHub `EXPO_TOKEN` validados. Certificado/provisioning App Store ativos ate outubro/2027; chave APP_MANAGER associada ao EAS Submit.
- Build 1.0.0 (2) concluido e enviado ao App Store Connect: https://expo.dev/accounts/wagnerassis/projects/go-champs-app/builds/271444d1-70d5-4611-9482-decc0f9639b9.
- Workflow desse envio: https://github.com/go-champs-org/go-champs-app/actions/runs/40950067924.
- Icones iOS/Android mergeados pelo PR #6 em `384c904`. CI main 40961134971 e workflow de release 40961764716 aprovados. Build 1.0.0 (3) `a0ca3155-c421-4d9b-837e-d843b3092a38` concluido e enviado ao App Store Connect (submission `53a237c3-03cb-4665-87c7-9b6d2933befd`). Icone conferido dentro do IPA; Info.plist confirma versao/build. A disponibilidade no TestFlight depende do processamento Apple. Atualizacao documental de status mantida localmente para evitar build extra.

## Fluxo automatico

1. Abrir PR para main. A protecao exige branch atualizada e os checks `quality` e `expo_access` do CircleCI aprovados. Administradores mantem bypass; force push e exclusao estao desabilitados.
2. Fazer squash merge (unico metodo habilitado no repositorio).
3. CI roda na main (`.circleci/config.yml`) e valida TypeScript, cobertura, lint, fingerprints iOS e Android e E2E.
4. `queue_ios` roda depois de `quality` e `expo_access` no mesmo workflow, enfileira a build do SHA testado no EAS com incremento remoto e agenda envio ao TestFlight. Usa `--no-wait`: CI verde significa build aceita pelo EAS, nao concluida. Conferir o resultado no painel do Expo.
5. Disparo manual: rodar o pipeline `ci` na main com `release_platform` igual a `ios` (ou `android`; o padrao `all` enfileira os dois). Evitar novos pushes documentais durante um release para nao gerar builds extras.

## Versao e numero de build

- `CFBundleShortVersionString` (iOS) e `versionName` (Android) vem de `expo.version` em `app.json`. `ios/` e `android/` sao gerados (CNG) e ignorados pelo git; nao editar `MARKETING_VERSION` neles.
- `CFBundleVersion`/`versionCode` sao remotos (`appVersionSource: remote` + `autoIncrement` no perfil `production`): o EAS incrementa a cada build. Nao definir `ios.buildNumber` nem `android.versionCode` em `app.json`.
- Cada push na `main` gera uma build com a versao atual. Depois que uma versao e aprovada na App Store, o trem dela fecha: o proximo upload com a mesma versao e rejeitado (`ITMS-90186` / `ITMS-90062`), embora o CI e o EAS Submit terminem com sucesso.
- Por isso, assim que uma versao for aprovada (ou enviada para revisao), abrir um PR subindo `expo.version` em `app.json` (e `version` em `package.json`/`package-lock.json`) antes do proximo merge. Patch para correcoes, minor para funcionalidades.
- 1.0.0 aprovada; build 1.0.0 (32) rejeitada pelo trem fechado. Proxima versao: 1.0.1.

EAS Submit entrega o binario ao App Store Connect. Processamento, disponibilidade em TestFlight e revisao/publicacao publica sao etapas distintas. O build atual nao declara `ITSAppUsesNonExemptEncryption`; o App Store Connect pode exigir responder a classificacao de criptografia antes de liberar testes.

## Icones

Ver `assets/branding/README.md`. A fonte fornecida foi preservada em `source-logo.png`; `npm run icons:generate` produz os assets iOS, Android adaptativo/monocromatico e Google Play. Os assets nativos estao configurados em `app.json`.

## Credenciais e manutencao

Dentro de `go-champs-app`, com Node 22:

```sh
npx eas-cli@27.1.0 login
npx eas-cli@27.1.0 credentials:configure-build --platform ios --profile production
npx eas-cli@27.1.0 credentials --platform ios
```

Esses comandos configuram credenciais sem iniciar build. Selecionar a equipe Apple indicada acima. Senhas/2FA ficam no terminal; certificados, chaves privadas e tokens nao devem ser commitados.

## Validacao e problemas resolvidos

- Ultimo CI completo aprovado: 165 testes unitarios, 87 E2E (28/28 jornadas por plataforma), lint e TypeScript sem erros. Cobertura no escopo configurado: 98.82% linhas, 98.51% statements, 100% funcoes, 90.79% branches.
- `.npmrc` registra a resolucao de peers necessaria ao RN `0.88.0-rc.3` exigido pelo SDK atual.
- PR #4 introduziu CI/EAS; PR #5 removeu o override global incompativel de brace-expansion que quebrava o fingerprint e adicionou `check:fingerprint` ao CI/build.
- PR #3 (Fastlane/macOS) e uma alternativa separada; nao misturar workflows sem reconciliar a estrategia.

Referencias: https://docs.expo.dev/build/setup/ e https://docs.expo.dev/submit/ios/.

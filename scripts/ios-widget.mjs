#!/usr/bin/env node
/**
 * Añade los widgets de Neto al proyecto de Xcode que crea `npm run tauri ios init`.
 *
 * Tauri genera src-tauri/gen/apple (no se sube al repositorio) con XcodeGen a partir de
 * project.yml, y no deja declarar extensiones. Este script, que se ejecuta después de `init`:
 *   1. copia el código de los widgets (src-tauri/ios-widget/NetoWidget) al proyecto,
 *   2. añade a project.yml el objetivo «NetoWidget» (una extensión de WidgetKit) y lo mete en la app,
 *   3. da a la app y al widget el mismo grupo de apps, por el que la app le pasa sus cifras,
 *   4. copia la configuración de StoreKit de prueba (src-tauri/ios-storekit/Neto.storekit) y la pone
 *      en el esquema de la app: al ejecutar desde Xcode, los planes salen de ese archivo y no del
 *      App Store. No cambia nada en TestFlight ni en la App Store, que no usan el esquema.
 *   5. vuelve a generar el proyecto con XcodeGen.
 *
 * Se puede ejecutar las veces que haga falta: deja el mismo resultado.
 * `--sin-xcodegen` solo cambia project.yml (para probarlo fuera de un Mac).
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMap, parseDocument } from 'yaml';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const apple = process.env.NETO_APPLE_DIR ?? join(raiz, 'src-tauri/gen/apple');
const origen = join(raiz, 'src-tauri/ios-widget/NetoWidget');
const GRUPO = 'group.es.neto.app';
const STOREKIT = 'Neto.storekit';
const origenStoreKit = join(raiz, 'src-tauri/ios-storekit', STOREKIT);
const WIDGET = 'NetoWidget';

function fallar(texto) {
  console.error(`✗ ${texto}`);
  process.exit(1);
}

const yml = join(apple, 'project.yml');
if (!existsSync(yml)) fallar(`No está ${yml}. Ejecuta antes «npm run tauri ios init».`);

// 1. El código del widget, limpio en cada pasada.
const destino = join(apple, WIDGET);
rmSync(destino, { recursive: true, force: true });
mkdirSync(destino, { recursive: true });
for (const f of readdirSync(origen).filter((f) => f.endsWith('.swift'))) cpSync(join(origen, f), join(destino, f));

// 2 y 3. project.yml
const doc = parseDocument(readFileSync(yml, 'utf8'));
const objetivos = doc.get('targets');
if (!isMap(objetivos)) fallar('project.yml no tiene «targets».');
const app = objetivos.items.find(
  (p) => String(p.key.value ?? p.key) !== WIDGET && isMap(p.value) && p.value.get('type') === 'application',
);
if (!app) fallar('No encuentro la app en project.yml.');
const nombreApp = String(app.key.value ?? app.key);
const ruta = (...r) => ['targets', nombreApp, ...r];

const identificador = String(doc.getIn(['settingGroups', 'app', 'base', 'PRODUCT_BUNDLE_IDENTIFIER']) ?? 'es.neto.app');
const equipo = doc.getIn(['settingGroups', 'app', 'base', 'DEVELOPMENT_TEAM']) ?? process.env.APPLE_DEVELOPMENT_TEAM;
const version = String(doc.getIn(ruta('info', 'properties', 'CFBundleShortVersionString')) ?? '0.1.0');
const compilacion = String(doc.getIn(ruta('info', 'properties', 'CFBundleVersion')) ?? version);

const ajustes = {
  PRODUCT_NAME: WIDGET,
  PRODUCT_BUNDLE_IDENTIFIER: `${identificador}.widget`,
  SWIFT_VERSION: '5.0',
  TARGETED_DEVICE_FAMILY: '1,2',
  CODE_SIGN_STYLE: 'Automatic',
  SKIP_INSTALL: true,
  ...(equipo ? { DEVELOPMENT_TEAM: String(equipo) } : {}),
};
objetivos.set(
  WIDGET,
  doc.createNode({
    type: 'app-extension',
    platform: 'iOS',
    // Los widgets usan el fondo y la configuración de iOS 17; en iOS 16 la app va sin widgets.
    deploymentTarget: '17.0',
    sources: [{ path: WIDGET }],
    info: {
      path: `${WIDGET}/Info.plist`,
      properties: {
        CFBundleDisplayName: 'Neto',
        CFBundleShortVersionString: version,
        CFBundleVersion: compilacion,
        NSExtension: { NSExtensionPointIdentifier: 'com.apple.widgetkit-extension' },
      },
    },
    entitlements: {
      path: `${WIDGET}/${WIDGET}.entitlements`,
      properties: { 'com.apple.security.application-groups': [GRUPO] },
    },
    settings: { base: ajustes },
    dependencies: [{ sdk: 'WidgetKit.framework' }, { sdk: 'SwiftUI.framework' }],
  }),
);

// La app lleva dentro el widget…
let dependencias = doc.getIn(ruta('dependencies'));
if (!dependencias) {
  doc.setIn(ruta('dependencies'), doc.createNode([]));
  dependencias = doc.getIn(ruta('dependencies'));
}
if (!dependencias.items.some((d) => isMap(d) && d.get('target') === WIDGET))
  dependencias.add(doc.createNode({ target: WIDGET, embed: true, codeSign: true }));

// …y comparte con él el grupo de apps.
if (!doc.getIn(ruta('entitlements', 'path')))
  doc.setIn(ruta('entitlements', 'path'), `${nombreApp}/${nombreApp}.entitlements`);
const grupos = doc.getIn(ruta('entitlements', 'properties', 'com.apple.security.application-groups'));
if (!grupos)
  doc.setIn(ruta('entitlements', 'properties', 'com.apple.security.application-groups'), doc.createNode([GRUPO]));
else if (!grupos.items.some((g) => String(g.value ?? g) === GRUPO)) grupos.add(GRUPO);
// «Iniciar sesión con Apple» (la hoja nativa de la app).
doc.setIn(ruta('entitlements', 'properties', 'com.apple.developer.applesignin'), doc.createNode(['Default']));

// 4. StoreKit de prueba, junto a project.yml y en el esquema de la app.
cpSync(origenStoreKit, join(apple, STOREKIT));
if (!isMap(doc.getIn(ruta('scheme')))) doc.setIn(ruta('scheme'), doc.createNode({}));
doc.setIn(ruta('scheme', 'storeKitConfiguration'), STOREKIT);

writeFileSync(yml, doc.toString({ lineWidth: 0 }));
console.log(`✓ project.yml: ${WIDGET} dentro de ${nombreApp}, con el grupo ${GRUPO} y StoreKit de prueba`);

// 5. XcodeGen
if (process.argv.includes('--sin-xcodegen')) process.exit(0);
const r = spawnSync('xcodegen', ['generate', '--spec', 'project.yml'], { cwd: apple, stdio: 'inherit' });
if (r.error) fallar('No encuentro XcodeGen. Instálalo con «brew install xcodegen» y vuelve a ejecutar esto.');
if (r.status !== 0) fallar('XcodeGen no pudo generar el proyecto.');
console.log('✓ Proyecto de Xcode generado con los widgets');

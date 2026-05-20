/**
 * Cordova after_prepare hook.
 *
 * Patches platform files after `cordova prepare` regenerates them.
 * - cordova.gradle: adds groovy.xml.XmlParser import (Gradle 9 removed auto-import)
 * - gradle.properties: disables deprecated Jetifier
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CORDOVA_DIR = path.dirname(__dirname);
const ANDROID_DIR = path.join(CORDOVA_DIR, 'platforms', 'android');

// Gradle 9 removed auto-import of groovy.xml.XmlParser
const cordovaGradle = path.join(ANDROID_DIR, 'CordovaLib', 'cordova.gradle');
if (fs.existsSync(cordovaGradle)) {
  let content = fs.readFileSync(cordovaGradle, 'utf-8');
  if (!content.includes('import groovy.xml.XmlParser')) {
    content = content.replace(
      'import java.util.regex.Pattern',
      'import java.util.regex.Pattern\nimport groovy.xml.XmlParser'
    );
    fs.writeFileSync(cordovaGradle, content);
    console.log('[after_prepare] Patched cordova.gradle: added XmlParser import');
  }
}

// Disable deprecated Jetifier + suppress problems report
const gradleProps = path.join(ANDROID_DIR, 'gradle.properties');
if (fs.existsSync(gradleProps)) {
  let content = fs.readFileSync(gradleProps, 'utf-8');
  let changed = false;
  if (content.includes('android.enableJetifier=true')) {
    content = content.replace('android.enableJetifier=true', 'android.enableJetifier=false');
    changed = true;
  }
  if (changed) {
    fs.writeFileSync(gradleProps, content);
    console.log('[after_prepare] Patched gradle.properties');
  }
}

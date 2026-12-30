const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_SIGNING_CONFIG = `
        release {
            def uploadStoreFile = project.findProperty('ROAMCEYLONADMIN_UPLOAD_STORE_FILE')?.toString()?.trim()
            def uploadStorePassword = project.findProperty('ROAMCEYLONADMIN_UPLOAD_STORE_PASSWORD')?.toString()
            def uploadKeyAlias = project.findProperty('ROAMCEYLONADMIN_UPLOAD_KEY_ALIAS')?.toString()?.trim()
            def uploadKeyPassword = project.findProperty('ROAMCEYLONADMIN_UPLOAD_KEY_PASSWORD')?.toString()
            if (uploadStoreFile && uploadStorePassword && uploadKeyAlias && uploadKeyPassword) {
                storeFile file(uploadStoreFile)
                storePassword uploadStorePassword
                keyAlias uploadKeyAlias
                keyPassword uploadKeyPassword
            }
        }`;

const RELEASE_SIGNING_SELECTION = `def uploadStoreFile = project.findProperty('ROAMCEYLONADMIN_UPLOAD_STORE_FILE')?.toString()?.trim()
            def hasReleaseSigning = uploadStoreFile &&
                project.findProperty('ROAMCEYLONADMIN_UPLOAD_STORE_PASSWORD')?.toString() &&
                project.findProperty('ROAMCEYLONADMIN_UPLOAD_KEY_ALIAS')?.toString()?.trim() &&
                project.findProperty('ROAMCEYLONADMIN_UPLOAD_KEY_PASSWORD')?.toString() &&
                file(uploadStoreFile).exists()
            signingConfig hasReleaseSigning ? signingConfigs.release : signingConfigs.debug`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    if (!contents.includes('ROAMCEYLONADMIN_UPLOAD_STORE_FILE')) {
      // 1. Add release signingConfig right after the debug signingConfig block
      contents = contents.replace(
        /signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\}/,
        (match) => `${match}${RELEASE_SIGNING_CONFIG}`
      );

      // 2. Use release signingConfig inside buildTypes.release when credentials and keystore file exist, else fall back to debug
      contents = contents.replace(
        /(buildTypes\s*\{[\s\S]*?\n\s*release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
        `$1${RELEASE_SIGNING_SELECTION}`
      );
    }

    // 3. Allow CI to override Android versionCode via -PROAMCEYLONADMIN_VERSION_CODE or ORG_GRADLE_PROJECT_ROAMCEYLONADMIN_VERSION_CODE
    if (!contents.includes('ROAMCEYLONADMIN_VERSION_CODE')) {
      contents = contents.replace(
        /(defaultConfig\s*\{[\s\S]*?\bversionCode\s+)(\d+)/,
        `$1(project.findProperty('ROAMCEYLONADMIN_VERSION_CODE')?.toString()?.trim() ? project.property('ROAMCEYLONADMIN_VERSION_CODE').toInteger() : $2)`
      );
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });
};

import { readFileSync } from 'fs';
import { createRequire } from 'module';
import { homedir } from 'os';
import { join } from 'path';

const require = createRequire(import.meta.url);
const jwt = require('jsonwebtoken');

// --- Config ---
const KEY_PATH = join(process.cwd(), 'AuthKey_HV9JJM97T4.p8');
const KEY_ID = 'HV9JJM97T4';
const ISSUER_ID = '015917d6-488e-4d93-acee-523729e955c8';
const BUNDLE_ID = 'app.find.mobile';
const DEVICE_UDID = '00008030-00114D1E2E13402E';
const CERT_SERIAL = '7E682E647E28423AEA574C32EBE9508';

// --- Expo config ---
const expoState = JSON.parse(readFileSync(join(homedir(), '.expo', 'state.json'), 'utf8'));
const expoSession = expoState.auth.sessionSecret;
const EXPO_APP_ID = 'aca60ad5-4c1a-4df1-b63a-1d6462036c75';
const EXPO_BUILD_CRED_ID = '547e0248-e148-4f67-b1fa-e1e400a719c0';
const EXPO_ACCOUNT_ID = expoState.auth.userId;
const EXPO_APP_IDENTIFIER_ID = 'fca67965-b5fd-4368-9aa8-cc2a3c29937f'; // iosAppCredentials id

// --- Generate JWT for App Store Connect ---
function generateASCToken() {
  const privateKey = readFileSync(KEY_PATH, 'utf8');
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: ISSUER_ID,
    iat: now,
    exp: now + 1200, // 20 minutes
    aud: 'appstoreconnect-v1',
  };
  return jwt.sign(payload, privateKey, {
    algorithm: 'ES256',
    keyid: KEY_ID,
    header: { alg: 'ES256', kid: KEY_ID, typ: 'JWT' },
  });
}

const ascToken = generateASCToken();
const ASC_BASE = 'https://api.appstoreconnect.apple.com/v1';

async function ascApi(path, method = 'GET', body = null) {
  const opts = {
    method,
    headers: {
      'Authorization': `Bearer ${ascToken}`,
      'Content-Type': 'application/json',
    },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${ASC_BASE}${path}`, opts);
  if (res.status === 204) return { success: true };
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    console.error('Non-JSON response:', text);
    throw new Error(`ASC API error: ${res.status}`);
  }
}

async function expoGraphql(query, variables = {}) {
  const res = await fetch('https://api.expo.dev/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'expo-session': expoSession,
    },
    body: JSON.stringify({ query, variables }),
  });
  return res.json();
}

// --- Step 1: Find the Bundle ID on Apple ---
console.log('Step 1: Finding bundle ID on Apple Developer Portal...');
const bundleIds = await ascApi(`/bundleIds?filter[identifier]=${BUNDLE_ID}`);
if (!bundleIds.data || bundleIds.data.length === 0) {
  console.error('Bundle ID not found!');
  process.exit(1);
}
const bundleIdObj = bundleIds.data[0];
console.log(`  Found: ${bundleIdObj.attributes.identifier} (ID: ${bundleIdObj.id})`);

// --- Step 2: Check/enable Push Notifications capability ---
console.log('\nStep 2: Checking capabilities...');
const caps = await ascApi(`/bundleIds/${bundleIdObj.id}/bundleIdCapabilities`);
const hasPush = caps.data?.some(c => c.attributes.capabilityType === 'PUSH_NOTIFICATIONS');
console.log(`  Push Notifications enabled: ${hasPush}`);

if (!hasPush) {
  console.log('  Enabling Push Notifications...');
  const enableResult = await ascApi('/bundleIdCapabilities', 'POST', {
    data: {
      type: 'bundleIdCapabilities',
      attributes: {
        capabilityType: 'PUSH_NOTIFICATIONS',
        settings: [],
      },
      relationships: {
        bundleId: {
          data: { type: 'bundleIds', id: bundleIdObj.id },
        },
      },
    },
  });
  if (enableResult.errors) {
    console.error('Failed to enable push:', JSON.stringify(enableResult.errors, null, 2));
    process.exit(1);
  }
  console.log('  Push Notifications enabled!');
}

// --- Step 3: Find the distribution certificate ---
console.log('\nStep 3: Finding distribution certificate...');
const certs = await ascApi('/certificates?filter[certificateType]=IOS_DISTRIBUTION');
let certId = null;
for (const cert of certs.data || []) {
  if (cert.attributes.serialNumber?.toUpperCase() === CERT_SERIAL.toUpperCase()) {
    certId = cert.id;
    console.log(`  Found cert: ${cert.attributes.name} (ID: ${certId})`);
    break;
  }
}
if (!certId) {
  // Try without filter to see all cert types
  const allCerts = await ascApi('/certificates');
  for (const cert of allCerts.data || []) {
    if (cert.attributes.serialNumber?.toUpperCase() === CERT_SERIAL.toUpperCase()) {
      certId = cert.id;
      console.log(`  Found cert: ${cert.attributes.name} (ID: ${certId}, Type: ${cert.attributes.certificateType})`);
      break;
    }
  }
}
if (!certId) {
  console.error('Distribution certificate not found!');
  console.log('Available certs:', (certs.data || []).map(c => `${c.attributes.name} (${c.attributes.serialNumber})`));
  process.exit(1);
}

// --- Step 4: Find the device ---
console.log('\nStep 4: Finding registered device...');
const devices = await ascApi(`/devices?filter[udid]=${DEVICE_UDID}`);
let deviceId = null;
for (const dev of devices.data || []) {
  if (dev.attributes.udid?.toUpperCase() === DEVICE_UDID.toUpperCase()) {
    deviceId = dev.id;
    console.log(`  Found device: ${dev.attributes.name} (ID: ${deviceId})`);
    break;
  }
}
if (!deviceId) {
  console.error('Device not found!');
  process.exit(1);
}

// --- Step 5: Delete old provisioning profile on Apple if it exists ---
console.log('\nStep 5: Checking for old provisioning profile on Apple...');
const profiles = await ascApi(`/profiles?filter[name]=*[expo] ${BUNDLE_ID}`);
for (const profile of profiles.data || []) {
  console.log(`  Deleting old profile: ${profile.attributes.name} (ID: ${profile.id})`);
  await ascApi(`/profiles/${profile.id}`, 'DELETE');
  console.log('  Deleted!');
}

// --- Step 6: Create new provisioning profile ---
console.log('\nStep 6: Creating new Ad Hoc provisioning profile...');
const profileName = `*[expo] ${BUNDLE_ID} AdHoc ${Date.now()}`;
const createResult = await ascApi('/profiles', 'POST', {
  data: {
    type: 'profiles',
    attributes: {
      name: profileName,
      profileType: 'IOS_APP_ADHOC',
    },
    relationships: {
      bundleId: {
        data: { type: 'bundleIds', id: bundleIdObj.id },
      },
      certificates: {
        data: [{ type: 'certificates', id: certId }],
      },
      devices: {
        data: [{ type: 'devices', id: deviceId }],
      },
    },
  },
});

if (createResult.errors) {
  console.error('Failed to create profile:', JSON.stringify(createResult.errors, null, 2));
  process.exit(1);
}

const newProfile = createResult.data;
console.log(`  Created: ${newProfile.attributes.name}`);
console.log(`  Profile ID: ${newProfile.id}`);
console.log(`  UUID: ${newProfile.attributes.uuid}`);
console.log(`  State: ${newProfile.attributes.profileState}`);

// The profile content is base64-encoded
const profileContent = newProfile.attributes.profileContent;
console.log(`  Profile content length: ${profileContent.length} chars (base64)`);

// --- Step 7: Get the Apple App Identifier ID from Expo ---
console.log('\nStep 7: Getting Expo Apple App Identifier...');
const appIdentifierQuery = `
  query ($appId: String!) {
    app {
      byId(appId: $appId) {
        iosAppCredentials {
          id
          appleAppIdentifier {
            id
            bundleIdentifier
          }
        }
      }
    }
  }
`;
const appIdResult = await expoGraphql(appIdentifierQuery, { appId: EXPO_APP_ID });
const appleAppIdentifierId = appIdResult.data.app.byId.iosAppCredentials[0].appleAppIdentifier.id;
console.log(`  Apple App Identifier ID (Expo): ${appleAppIdentifierId}`);

// --- Step 8: Upload new provisioning profile to Expo ---
console.log('\nStep 8: Uploading new provisioning profile to Expo...');

// First, find the account ID
const accountQuery = `
  query {
    meActor {
      ... on User {
        id
        accounts {
          id
          name
        }
      }
    }
  }
`;
const accountResult = await expoGraphql(accountQuery);
console.log('  Account info:', JSON.stringify(accountResult.data?.meActor, null, 2));
const accountId = accountResult.data.meActor.accounts[0].id;

const createProfileMutation = `
  mutation ($input: AppleProvisioningProfileInput!, $accountId: ID!, $appleAppIdentifierId: ID!) {
    appleProvisioningProfile {
      createAppleProvisioningProfile(
        appleProvisioningProfileInput: $input,
        accountId: $accountId,
        appleAppIdentifierId: $appleAppIdentifierId
      ) {
        id
        developerPortalIdentifier
      }
    }
  }
`;

const createProfileResult = await expoGraphql(createProfileMutation, {
  input: {
    appleProvisioningProfile: profileContent,
    developerPortalIdentifier: newProfile.id,
  },
  accountId: accountId,
  appleAppIdentifierId: appleAppIdentifierId,
});

if (createProfileResult.errors) {
  console.error('Failed to upload to Expo:', JSON.stringify(createProfileResult.errors, null, 2));
  process.exit(1);
}

const expoProfileId = createProfileResult.data.appleProvisioningProfile.createAppleProvisioningProfile.id;
console.log(`  Uploaded! Expo Profile ID: ${expoProfileId}`);

// --- Step 9: Link the provisioning profile to the build credentials ---
console.log('\nStep 9: Linking profile to build credentials...');
const linkMutation = `
  mutation ($buildCredId: ID!, $profileId: ID!) {
    iosAppBuildCredentials {
      setProvisioningProfile(id: $buildCredId, provisioningProfileId: $profileId) {
        id
        provisioningProfile {
          id
          developerPortalIdentifier
        }
      }
    }
  }
`;

const linkResult = await expoGraphql(linkMutation, {
  buildCredId: EXPO_BUILD_CRED_ID,
  profileId: expoProfileId,
});

if (linkResult.errors) {
  console.error('Failed to link profile:', JSON.stringify(linkResult.errors, null, 2));
  process.exit(1);
}

console.log('  Linked!', JSON.stringify(linkResult.data, null, 2));
console.log('\n✅ Done! New provisioning profile with Push Notifications is ready.');
console.log('You can now run: npx eas build --profile development --platform ios --non-interactive');

import { readFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

const state = JSON.parse(readFileSync(join(homedir(), '.expo', 'state.json'), 'utf8'));
const sess = state.auth.sessionSecret;

async function graphql(query, variables = {}) {
  // Try multiple auth approaches
  const authHeaders = [
    { 'Cookie': `expo-session=${sess}` },
    { 'Cookie': `expo-session=${encodeURIComponent(sess)}` },
    { 'expo-session': sess },
    { 'Authorization': `Bearer ${sess}` },
  ];
  
  for (const authHeader of authHeaders) {
    const res = await fetch('https://api.expo.dev/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader,
      },
      body: JSON.stringify({ query, variables }),
    });
    const data = await res.json();
    if (!data.errors || !data.errors.some(e => e.extensions?.errorCode === 'UNAUTHORIZED_ERROR')) {
      return data;
    }
    console.log(`Auth approach failed: ${JSON.stringify(Object.keys(authHeader))}`);
  }
  
  // All failed, return the last error
  console.error('All auth approaches failed');
  process.exit(1);
}

// Step 1: Find iOS credentials
const appId = 'aca60ad5-4c1a-4df1-b63a-1d6462036c75';

const credQuery = `
  query ($appId: String!) {
    app {
      byId(appId: $appId) {
        id
        fullName
        iosAppCredentials {
          id
          appleAppIdentifier { bundleIdentifier }
          iosAppBuildCredentialsList {
            id
            iosDistributionType
            provisioningProfile {
              id
              developerPortalIdentifier
            }
          }
        }
      }
    }
  }
`;

console.log('Querying iOS credentials...');
const credResult = await graphql(credQuery, { appId });

if (credResult.errors) {
  console.error('Error querying credentials:', JSON.stringify(credResult.errors, null, 2));
  process.exit(1);
}

const app = credResult.data.app.byId;
console.log('App:', app.fullName);

const creds = app.iosAppCredentials;
console.log('iOS App Credentials:', JSON.stringify(creds, null, 2));

// Find the provisioning profile to delete
for (const appCred of creds) {
  for (const buildCred of appCred.iosAppBuildCredentialsList) {
    const pp = buildCred.provisioningProfile;
    if (pp && pp.developerPortalIdentifier === 'Q3XP46PDK8') {
      console.log(`\nFound target provisioning profile:`);
      console.log(`  ID: ${pp.id}`);
      console.log(`  Portal ID: ${pp.developerPortalIdentifier}`);
      console.log(`  Build Credential ID: ${buildCred.id}`);
      console.log(`  Distribution Type: ${buildCred.iosDistributionType}`);
      
      // Step 2: Delete the provisioning profile using the correct mutation signature
      console.log('\nDeleting provisioning profile from Expo...');
      
      const deleteMutation = `
        mutation ($id: ID!) {
          appleProvisioningProfile {
            deleteAppleProvisioningProfile(id: $id) {
              id
            }
          }
        }
      `;
      
      const deleteResult = await graphql(deleteMutation, { id: pp.id });
      
      if (!deleteResult.errors) {
        console.log('Successfully deleted/cleared provisioning profile from Expo!');
        console.log('You can now rebuild and EAS will create a new profile with push capabilities.');
      }
    }
  }
}

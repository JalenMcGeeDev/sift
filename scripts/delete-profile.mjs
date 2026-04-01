import { readFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

const state = JSON.parse(readFileSync(join(homedir(), '.expo', 'state.json'), 'utf8'));
const sess = state.auth.sessionSecret;

const profileId = '6418f003-7bbb-4d3f-a36a-ba3e81493ff7';

console.log('Deleting provisioning profile', profileId, '...');

const res = await fetch('https://api.expo.dev/graphql', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'expo-session': sess,
  },
  body: JSON.stringify({
    query: `mutation ($id: ID!) {
      appleProvisioningProfile {
        deleteAppleProvisioningProfile(id: $id) {
          id
        }
      }
    }`,
    variables: { id: profileId },
  }),
});

const data = await res.json();
console.log(JSON.stringify(data, null, 2));

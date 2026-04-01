import { readFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

const state = JSON.parse(readFileSync(join(homedir(), '.expo', 'state.json'), 'utf8'));
const sess = state.auth.sessionSecret;

const res = await fetch('https://api.expo.dev/graphql', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'expo-session': sess,
  },
  body: JSON.stringify({
    query: `query {
      app {
        byId(appId: "aca60ad5-4c1a-4df1-b63a-1d6462036c75") {
          iosAppCredentials {
            id
            iosAppBuildCredentialsList {
              id
              provisioningProfile {
                id
                developerPortalIdentifier
              }
            }
          }
        }
      }
    }`,
  }),
});

const data = await res.json();
console.log(JSON.stringify(data, null, 2));
